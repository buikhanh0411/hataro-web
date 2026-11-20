# Kiến trúc hataro-web

Tài liệu mô tả **đúng trạng thái code hiện tại** (Pure Django SSR ở ngay thư mục gốc repo, không còn tách `backend/` và `frontend/`).
Mọi thông tin dưới đây đọc trực tiếp từ `config/`, `apps/`, `templates/`, `static/`, không phải thiết kế mong muốn.

---

## 1. Sơ đồ tầng

```mermaid
flowchart TB
    CF["Cloudflare Tunnel<br/>kaizan.io.vn + y2mate./snaptik./snapsound."]
    NG["Nginx container<br/>listen 80, port host 8081"]
    GU["Gunicorn (2 workers, timeout 120)<br/>config.wsgi"]
    MW["Middleware chain<br/>CORS → Security → MultiSiteHost → WhiteNoise → ... → Auth"]
    subgraph Apps["Django apps"]
        DL["apps.downloader<br/>SEO pages + yt-dlp"]
        TL["apps.tools<br/>portfolio SSR + DRF API"]
        AC["apps.accounts<br/>SSR auth + JWT/allauth"]
    end
    DB[("DATABASE_URL<br/>Postgres/Supabase hoặc SQLite")]
    CDN["CDN gốc<br/>googlevideo / tiktok / soundcloud"]

    CF --> NG --> GU --> MW
    MW --> DL
    MW --> TL
    MW --> AC
    DL --> DB
    TL --> DB
    AC --> DB
    DL -.->|"stream byte qua server"| CDN
```

Điểm cần nhớ:

- **Không có frontend build**. `deploy/hataro-web/nginx/Dockerfile` chỉ copy `default.conf`, không build React.
- Toàn bộ HTML do Django render bằng `django.template.loader.render_to_string` + `HttpResponse`, **không** dùng `render()` (trừ admin).
- Portfolio không phải app riêng: view nằm ở `apps/tools/web_views.py`, template ở `templates/portfolio/`.

---

## 2. Cấu trúc thư mục

```text
hataro-web/
├── manage.py              # entrypoint của Django
├── requirements.txt       # danh sách thư viện Python
├── dev.ps1                # script chạy dev (collectstatic + runserver)
├── config/
│   ├── settings.py        # env loader tự viết (_load_env_file), ALLOWED_HOSTS, REST_FRAMEWORK, SIMPLE_JWT
│   ├── urls.py            # thứ tự URL QUAN TRỌNG (xem §3)
│   ├── handlers.py        # handler400/403/404/500 → luôn trả JSON
│   └── wsgi.py / asgi.py
├── apps/
│   ├── downloader/        # middleware.py, seo_catalog.py, services.py, streaming.py, models.py, views.py, urls.py, tests/
│   ├── tools/             # models, views (DRF), web_views (SSR), services, serializers, admin, seed_tools, tests/
│   └── accounts/          # models (UserProfile, VipSubscription), views (JWT/allauth), web_views (SSR), tests/
├── templates/             # base.html, portfolio/, downloader/ (site.html, pricing.html), accounts/
├── static/                # css/ (style.css, auth.css), img/ (logo.jpg, avatar.png, favicon.ico, favicon-32.png, apple-touch-icon.png)
├── staticfiles/           # output của collectstatic (bị .gitignore, WhiteNoise serve từ đây)
└── tools/make_icons.py    # script tạo bộ icon/avatar từ logo.jpg
```

`settings.py` chèn `BASE_DIR / "apps"` vào `sys.path`, nên import là `apps.downloader...`.

---

## 3. Multi-site routing

### 3.1 Subdomain rewriting — `apps/downloader/middleware.py`

`MultiSiteHostMiddleware` (đặt **sau** `SecurityMiddleware`, **trước** `WhiteNoiseMiddleware`):

```python
DOWNLOADER_SUBDOMAINS = {key: key for key in SITE_KEYS}   # y2mate, snaptik, snapsound
```

Với mỗi request:

1. `host = request.get_host().split(":")[0].lower()`
2. Nếu `host.startswith(sub_key + ".")` → set:
   - `request.downloader_site_key = sub_key`
   - `request.downloader_base_domain = host[len(sub_key)+1:]` (vd `kaizan.io.vn`)
3. Rewrite **chỉ 6 path chính xác**:

| Path nhận vào | `path_info` sau rewrite |
|---|---|
| `/` | `/{site_key}/` |
| `/en/` | `/en/{site_key}/` |
| `/vi/` | `/vi/{site_key}/` |
| `/vn/` | `/vi/{site_key}/` |
| `/download/` | `/{site_key}/download/` |
| `/sitemap.xml` | `/{site_key}/sitemap.xml` |

Mọi path khác **không** bị rewrite (`/y2mate/`, `/login/`, `/tools/` giữ nguyên).

Ví dụ: `GET https://snaptik.kaizan.io.vn/` → `path_info = /snaptik/` → `downloader_site_view(site_key="snaptik")`.

### 3.2 Route-based song song

Cùng một view phục vụ cả hai kiểu truy cập:

```python
# apps/downloader/urls.py
path("en/<str:site_key>/", views.downloader_site_view, {"lang": "en"}, name="site-en"),
path("vi/<str:site_key>/", views.downloader_site_view, {"lang": "vi"}, name="site-vi"),
path("vn/<str:site_key>/", views.downloader_site_view, {"lang": "vi"}, name="site-vn"),
path("<str:site_key>/", views.downloader_site_view, name="site"),
path("<str:site_key>/download/", views.downloader_download_view, name="download"),
path("<str:site_key>/sitemap.xml", views.downloader_sitemap_view, name="sitemap"),
```

→ `https://kaizan.io.vn/snaptik/`, `/en/snaptik/`, `/vi/snaptik/`, `/vn/snaptik/`, `/snaptik/download/`, `/snaptik/sitemap.xml` đều hoạt động (`/vn/` là alias tiện lợi cho `/vi/` vì nút chuyển ngôn ngữ trên UI hiển thị `VN`).

### 3.3 Subdomain thắng path

`views._resolve_site_key()`:

```python
sub = getattr(request, "downloader_site_key", None)
return sub if sub else site_key
```

Hệ quả (hành vi thật, không phải bug đã sửa): trên `snaptik.kaizan.io.vn`, truy cập `/y2mate/` vẫn render **SnapTik** (vì subdomain override), nhưng URL trên thanh địa chỉ là `/y2mate/`. Dropdown "☰ Tools" trong `downloader/site.html` dùng link tuyệt đối `/y2mate/`, `/snaptik/`, `/snapsound/` nên **không chuyển site được khi đang ở subdomain** — chỉ có tác dụng ở domain gốc (route-based).

Tương tự, `_SiteUrlBuilder.site_path(lang)` trả `"/en/"` hoặc `"/vi/"` khi request đến từ subdomain, và `"/en/{site_key}/"` hoặc `"/vi/{site_key}/"` khi route-based. Vì vậy canonical/hreflang/sitemap tự đúng theo từng kiểu truy cập; form tìm kiếm dùng lại chính giá trị này làm `action` (và tự cập nhật khi bấm nút chuyển ngôn ngữ EN/VN), để trang từ chối (403/429) không submit ngược vào endpoint tải.

### 3.4 Thứ tự URL trong `config/urls.py`

```
1. admin/
2. login/ register/ logout/                      ← SSR auth
3. api/auth/  api/  api/products/*               ← API + redirect cũ
4. robots.txt  sitemap.xml                       ← SEO files
5. theme/toggle/
6. pricing/   tools/<slug:slug>/   tools/   about/ ← pricing & portfolio
7. include('apps.downloader.urls')               ← /en/<site>/, /vi/<site>/, /<site>/ ...
8. '' home_view                                  ← path rỗng
```

**Vì sao portfolio phải đứng trước downloader include:** pattern `path("<str:site_key>/")` khớp *mọi* path một-segment như `/tools/`, `/about/`. Nếu include downloader đứng trước, `/tools/` sẽ vào `downloader_site_view` với `site_key="tools"` → trả plain-text **404 "Not Found"**. Comment trong code ghi đúng lý do này.

`/sitemap.xml` (mục 4) đứng **trước** include downloader, nên trên domain gốc nó trả portfolio sitemap. Trên subdomain, middleware đã rewrite thành `/{site_key}/sitemap.xml` nên rơi vào downloader sitemap. Hai route không giẫm nhau vì path khác nhau.

`path('', home_view)` đặt cuối: `include('apps.downloader.urls')` không có pattern rỗng nên `/` rơi xuống home.

`api/products/` và `api/products/<path:rest>` là `RedirectView(... permanent=True)` → **301** sang `/api/tools/`.

---

## 4. `seo_catalog.py` — dữ liệu SEO per-site

`SITE_KEYS = ("y2mate", "snaptik", "snapsound")`, catalog lồng `SEO_CATALOG[site_key][lang]` với `lang ∈ {"en","vi"}`.

Key thật trong mỗi entry (đủ 24 key, cả EN và VI):

| Key | Kiểu | Dùng ở đâu |
|---|---|---|
| `key`, `brand`, `badge`, `platform_name`, `accent_color`, `subdomain` | str | header + CSS variable `--accent` |
| `title` | str | `<title>`, og/twitter title |
| `meta_description` | str | meta description, og description |
| `keywords` | list[str] | `<meta name="keywords">` (join `, `) |
| `h1`, `subtitle` | str | hero |
| `placeholder`, `cta_button`, `supported_hint` | str | form search |
| `features_title`, `features` | str, list[{title, desc}] | grid 2 cột |
| `steps_title`, `steps` | str, list[{name, text}] | `<ol class="steps-list">` + HowTo JSON-LD |
| `faq_title`, `faqs` | str, list[{q, a}] | FAQ block + FAQPage JSON-LD |
| `playlist` *(chỉ `y2mate`, `snapsound`)* | dict `{title, body, cta, hint}` | khối Playlist SEO & heading upsell playlist |
| `seo_article_title`, `seo_article_body` | str | khối article cuối trang |

Hàm:

- `get_site_seo(site_key, lang)` — normalize: site lạ → `"y2mate"`, lang lạ → `"en"`. Không bao giờ raise.
- `build_site_json_ld(site_key, lang, canonical_url)` → list 3 schema `WebApplication`, `HowTo`, `FAQPage` (test khẳng định đúng 3 `@type` này).

JSON-LD được `json.dumps(..., ensure_ascii=False)` trong view và nhét vào `<script type="application/ld+json">{{ json_ld_json|safe }}</script>`.

---

## 5. Luồng yt-dlp

### 5.1 Thành phần (`apps/downloader/services.py`)

```mermaid
flowchart LR
    U["user URL"] --> V["URLValidator.validate(raw, site_key)"]
    V -->|"scheme/http(s) + domain allowlist"| Y["YtDlpService._run_ytdlp()<br/>skip_download=True"]
    Y -->|"info dict"| C["FormatClassifier.classify()"]
    C --> F["MediaFormatter<br/>duration / size / filename"]
    F --> O["{'title','uploader','duration_display',<br/>'video_formats'[:8],'audio_formats'[:6]}"]
```

- **`PLATFORM_DOMAINS`** — allowlist theo site: `y2mate` ↔ youtube.com/youtu.be/m.youtube.com/music.youtube.com/youtube-nocookie.com; `snaptik` ↔ tiktok.com + vm/vt/m; `snapsound` ↔ soundcloud.com + on.soundcloud.com + snd.sc. So khớp: `host == d` hoặc `host.endswith("." + d)`.
- **`URLValidator`** — `validate()` raise `DownloaderError` với 3 message cố định: rỗng → *"Please enter a valid media link."*; sai format → *"Invalid URL format. Link must start with https://"*; sai nền tảng → *"Unsupported link for this tool..."*. `is_playlist_url()` nhận diện `list=`//`/playlist` (y2mate) và `/sets/` (snapsound), TikTok luôn `False`.
- **`FormatClassifier`** — tách `video_formats` / `audio_formats`:
  - **Lọc protocol**: bỏ qua mọi format có `protocol` khác `"https"` / `"http"` (loại bỏ HLS manifest `m3u8_native`/`m3u8`, DASH manifest, storyboard `mhtml` vì không thể stream thành 1 file tải trực tiếp).
  - video: `vcodec != "none"` **và** site ≠ snapsound; effective height = `min(width, height)` khi cả hai dương (để video dọc 9:16 như `720x1280` hoặc `1080x1920` vẫn đúng bậc 720p/1080p); `no_watermark` chỉ đúng với snaptik khi format_note/format_id không chứa watermark/wm; quality label theo height (4K UHD / 2K QHD / 1080p Full HD / 720p HD / `{h}p` / "HD MP4").
  - audio: `acodec != "none"` **hoặc** site == snapsound; bitrate `round(abr or tbr)` mặc định 128; ext `mp3`/`mpeg` → `MP3`.
  - `MediaFormatter.format_size()` trả `"—"` (em-dash) khi `filesize` và `filesize_approx` đều trống/0.
  - dedup theo `(quality, ext, has_audio)` / `(quality, ext)`; video sort ưu tiên has_audio → no_watermark → height giảm dần; audio sort bitrate giảm dần.
- **`YtDlpService`** — orchestrator, opts cố định: `quiet, no_warnings, noplaylist, skip_download, extract_flat` (+ `playlistend` khi cần). Nếu info có `entries` (playlist 1 phần tử) → lấy `entries[0]`. Nếu không classify được format nào nhưng có `info["url"]` → `_fallback_format()` tạo 1 entry MP4 (hoặc MP3 320kbps cho snapsound). Entry MP4 đó lấy `height` từ chính info (`min(width, height)` khi có cả hai) và để **0 khi info không nói gì** — không bao giờ tự gán 720, vì height là ranh giới của quality gate.
- Giới hạn hiển thị: **8 video**, **6 audio**.

### 5.2 Map lỗi của `_run_ytdlp`

`_run_ytdlp` truyền `"no_color": True` vào `yt_dlp.YoutubeDL(opts)` và luôn qua bước `_clean_ytdlp_error()` để lột sạch mọi mã màu ANSI (`\x1b\[[0-9;]*m`) cùng tiền tố `ERROR: [extractor] id:` trước khi dịch lỗi:

| Chuỗi trong exception (sau khi làm sạch) | `DownloaderError` message |
|---|---|
| `"404"` / `"not available"` / `"video unavailable"` / `"has been removed"` | *"Track/video not found (404). It may have been deleted..."* |
| `"403"` / `"Forbidden"` / `"private video"` | *"Access denied. This content may be private or geo-restricted."* |
| khác | `"Could not extract media: {clean_err}"` |

Nhờ vậy các lỗi YouTube như `[0;31mERROR:[0m [youtube] _GGuteoP5Yo: This video is not available` không bao giờ rò rỉ mã màu terminal ra giao diện người dùng.

### 5.3 Luồng tải file — server **relay byte** hoặc **ffmpeg merge**, không redirect

`downloader_download_view` (`/<site_key>/download/`, subdomain `/download/`):

```
GET ?url=...&format_id=...
  ├─ site_key không hợp lệ  → 404 "Not Found"
  ├─ thiếu url              → 400 "Missing 'url' parameter."
  ├─ quota = QuotaService.for_request(request)
  ├─ resolve_download_stream(..., max_height=cap nếu format_id rỗng)  → DownloaderError → 400
  │     ├─ nếu video-only (has_audio=False) → ghép thêm audio_url từ _best_audio_for_merge()
  │     └─ không bản nào ≤ cap → QualityLockedError → 429 (nếu hết lượt) trước 403
  ├─ hết lượt video trong ngày → 429 (trang site + quota_notice)
  ├─ kết quả cuối vẫn quá cap   → 403 (trang site + quota_notice)
  ├─ re-check used_today trước khi mở stream → 429 nếu request song song vừa dùng hết
  ├─ Nhánh A: uses_merge (có audio_url VÀ server có ffmpeg)
  │     ├─ _try_record_download() (transaction.atomic + select_for_update) → 429 nếu hết lượt
  │     └─ streaming.merge_response() → 200, ffmpeg -c copy pipe:1 chunk 1MB
  └─ Nhánh B: Plain proxy (stream đã có sẵn cả tiếng, hoặc là audio, hoặc không có ffmpeg)
        ├─ streaming.upstream_body()  → DownloaderError / RequestException → 400
        ├─ _try_record_download(..., upstream=upstream) → đóng upstream nếu lỗi/429
        └─ attachment_response()      → 200, stream chunk 1MB
```

**Server giữ URL upstream.** `requests.get()` (hoặc `ffmpeg`) mở stream tới CDN, server đọc rồi ghi lại từng chunk xuống client — URL của CDN **không bao giờ tới browser**. Đây là điều làm cho quality gate có ý nghĩa: ẩn các row trong trang chỉ là ẩn UI, còn gate thật là ở view; nếu client tự dựng `?format_id=...` của 4K thì server vẫn từ chối (403).

`YtDlpService.resolve_download_stream()` gọi `extract_media()` đúng **một lần** (khi `format_id` rỗng và user có cap, view truyền thẳng `max_height=quota.max_height` để chọn bản cao nhất trong cap ngay trong một lần chạy `yt-dlp`, không gọi lại lần hai) và trả `{stream_url, audio_url, filename, ext, title, height, quality, is_video}`. Khi format được chọn là video-only (`has_audio=False`, rất phổ biến với YouTube 1080p/2K/4K), `_best_audio_for_merge()` tự chọn stream audio có container tương thích (MP4 ghép với M4A/MP4, WEBM ghép với WEBM; nếu không có thì lấy audio bitrate cao nhất) gán vào `audio_url`. View gate trên `height`/`is_video`, rồi mới stream. `format_id` rỗng = "bản tốt nhất"; `format_id` khác rỗng mà không khớp format nào là **lỗi 400**, không bao giờ fallback.

Tên file do `streaming.content_disposition()` dựng, theo cặp RFC 6266:

- `filename="..."` — fallback thuần ASCII (ký tự ngoài printable ASCII → `_`, gộp `_` lặp; title toàn non-ASCII thành `download.mp4` chứ không phải `.mp4`).
- `filename*=UTF-8''...` — tên thật percent-encoded (RFC 5987), **chỉ thêm khi tên thật khác fallback** (tên thuần ASCII chỉ có `filename=`).

Thiếu cặp này thì một title tiếng Việt/tiếng Nhật khiến Django RFC 2047-encode **toàn bộ** header, browser không decode `Content-Disposition` và mất luôn `attachment` — file mở inline với tên rác.

Chi tiết transport (`apps/downloader/streaming.py`):

- `CHUNK_SIZE = 1 MiB` — mỗi lần đọc 1 MB.
- `TIMEOUT = (10, 60)` — connect 10s, read 60s.
- **Plain proxy (`upstream_body` + `attachment_response`)**: gửi `Accept-Encoding: identity` để CDN không nén gzip làm lệch `Content-Length`, và biến **mọi** lỗi transport của riêng bước `requests.get()` và non-2xx thành `DownloaderError` → 400. `_chunks()` đóng upstream trong `finally`, kể cả khi client ngắt giữa stream. `Content-Length` được copy từ upstream khi có.
- **Zero-reencode `ffmpeg` merge (`can_merge` + `merge_response`)**: kiểm tra `FFMPEG_PATH = shutil.which("ffmpeg")` một lần khi import. Khi merge, chạy `subprocess.Popen` với `-c copy -map 0:v:0 -map 1:a:0` (không encode lại nên cực nhanh, không tốn CPU) và `-movflags frag_keyframe+empty_moov+faststart` (cho MP4) để xuất fragmented MP4 trực tiếp ra `pipe:1` mà **không cần file tạm trên đĩa**. Vì kích thước sau mux chưa biết trước, response này không có `Content-Length`. `_ffmpeg_chunks()` luôn đóng stdout/stderr và `process.wait()` trong `finally`.

**403/429 không phải plain text:** hai nhánh này render **chính trang site** (`downloader/site.html`) với `quota_notice` trong context (in đậm kèm link **Upgrade / Nâng cấp** trỏ tới `/pricing/`) — cùng template, không có bảng kết quả, và **không gọi yt-dlp lần hai**. Link Login/Logout và `#vip-upsell` dùng `auth_next` trỏ về trang site kèm `?url=...` chứ không trỏ lại `/download/`. 400/404 vẫn là body text thuần (message) — `HttpResponseBadRequest` chỉ set body + status, không render template.

**UX tải file ở client (`templates/downloader/site.html`):** khi người dùng bấm vào bất kỳ `.dl-link` nào, JS chặn điều hướng trực tiếp, bật popup tiến trình `#dlOverlay` (chạy thanh progress giả lập 3–6 giây qua 5 bước trạng thái song ngữ EN/VI + thông báo toast `#dlToast`), đồng thời bật `beforeunload` ngăn người dùng vô tình đóng/tải lại tab khi đang chuẩn bị file, sau đó kích hoạt tải thực sự qua một `<iframe style="display:none">` ẩn.

**Đánh đổi đã chấp nhận:** stream qua server tốn băng thông và giữ worker slot của server (RAM giữ phẳng nhờ chunk 1 MB), và một file 4K có thể vượt `--timeout 120` của Gunicorn (2 worker) — điều mà redirect cũ tránh được. Đó là cái giá để quality gate có hiệu lực, để mux video+audio 1080p/4K tự động, và để trả file với tên thật.

Link "Download" trong `templates/downloader/site.html` trỏ đúng `/{{ site_key }}/download/?url=...&format_id=...` cho cả format video/audio; link của **track trong playlist** cố ý **không** mang `format_id` — server chọn bản cao nhất trong cap thay vì từ chối.

---

## 6. i18n

- `LANGUAGE_CODE = "en-us"`, `USE_I18N = True`, **nhưng**: không có `LocaleMiddleware`, không có thư mục `locale/`, template không dùng `{% trans %}`.
- **Hỗ trợ cả route-based SEO và client-side toggle**:
  - Route rõ ràng: `en/<str:site_key>/` (`lang="en"`), `vi/<str:site_key>/` (`lang="vi"`), `vn/<str:site_key>/` (alias cho `lang="vi"`), và `/<str:site_key>/` (mặc định `lang="en"`).
  - View truyền cả `seo_en` và `seo_vi` từ `SEO_CATALOG` vào context, đồng thời render thẻ SEO `<head>` (`<title>`, meta, OpenGraph, JSON-LD) theo `lang` của route để crawler index chính xác.
  - Trong `site.html`, toàn bộ nội dung body được bọc bằng `<span data-lang="en">` / `<span data-lang="vi">` (hoặc `<div data-lang="...">`). CSS ẩn phần không khớp với `body[data-lang]`, cho phép người dùng bấm nút **EN / VN** chuyển ngôn ngữ tức thì ngay trên trang (lưu vào `localStorage` theo từng tool `dl_lang_<site_key>`).
- Khi endpoint `/<site_key>/download/` trả về trang lỗi 403/429, `_detect_lang(request)` tự nhận diện ngôn ngữ từ `path_info` (`/vi/`, `/vn/`, `/en/`) hoặc header `Referer` để render đúng ngôn ngữ người dùng đang xem.
- `<html lang="{{ lang }}">` + 3 `hreflang`: `en`, `vi`, `x-default` → **x-default luôn trỏ bản EN** (`/en/<site_key>/` hoặc `/en/` trên subdomain).
- Subdomain: EN = `/en/` (hoặc `/`), VI = `/vi/` (hoặc `/vn/`). Route-based: EN = `/en/{site}/` (hoặc `/{site}/`), VI = `/vi/{site}/` (hoặc `/vn/{site}/`).Canonical và `sitemap.xml` luôn phát URL chuẩn `/en/...` và `/vi/...`.
- Trang `/pricing/` cũng có 2 tab chuyển đổi **USD ($) / VNĐ (₫)** kèm song ngữ EN/VI client-side.
- Portfolio (`/`, `/tools/`, `/about/`, `/login/`, `/register/`) **chỉ có EN**, không có bản VI.

---

## 7. Auth

| Bề mặt | Cơ chế | Ghi chú |
|---|---|---|
| SSR (`/login/`, `/register/`, `/logout/`) | Django session (`django.contrib.auth`) | form POST thuần, không JS, `next` param |
| `/api/` | `JWTAuthentication` + `SessionAuthentication` | JWT access 1 ngày, refresh 7 ngày, `Bearer` |
| Social | `django-allauth` + `dj_rest_auth` | Google/GitHub, `SOCIAL_REDIRECT_URI` |

- SSR `register_view` tự validate (username/password ≥6/khớp/trùng) rồi `User.objects.create_user(...)` — **không tạo `UserProfile`** (khác API `RegisterSerializer`, có tạo profile + display_name/date_of_birth/gender).
- `logout_view` chấp nhận cả GET lẫn POST và `logout(request)` ngay → không có CSRF trên GET (rủi ro logout-CSRF, hiện là hành vi thật).
- `templates/base.html` và `downloader/site.html` chỉ hiển thị username + link Login/Logout, không có trang profile SSR.
- API `/api/auth/register/` trả luôn cặp JWT trong body (201).
- `PATCH /api/auth/me/` cập nhật `UserProfile` (display_name ≥3, avatar_url http(s), date_of_birth không tương lai, gender ∈ `Gender`).

---

## 8. Playlist & VIP — trạng thái thật

**Playlist:** `URLValidator.is_playlist_url()` và `YtDlpService.extract_playlist(max_items=5)` dựng `tracks`, `is_truncated`, từ chối TikTok. **Đã nối vào sản phẩm**: `downloader_site_view` gọi `extract_playlist(..., max_items=None if quota.unlimited_playlist else FREE_PLAYLIST_LIMIT)` (hằng số `FREE_PLAYLIST_LIMIT = 5` trong `views.py`), template render bảng track, và mỗi track có link tải. Track link **cố ý không mang `format_id`** — server degrade xuống chất lượng cao nhất còn trong cap thay vì từ chối, nên bản preview miễn phí vẫn dùng được. `is_truncated` bật khối upsell VIP.

**VIP:** `apps/accounts/models.py` có `VipSubscription` (OneToOne `related_name="vip"`), `VipPlan` (`one_time` 6.000đ / `monthly` $3/month), property `is_vip_active` (one_time hết hạn khi `downloads_used >= 1`; monthly theo `expires_at`), method `consume_one_time()`. Migration `0003_vipsubscription.py` đã có.

VIP giờ là **cơ chế thật**, không còn là badge:

| Tier | Cap | Lượt tải | Playlist |
|---|---|---|---|
| Khách (chưa đăng nhập) | 720p | không giới hạn | 5 track đầu |
| Đã đăng nhập, không VIP | 1080p | 5 video / ngày (UTC) | 5 track đầu |
| VIP | 4K, không cap | không giới hạn | toàn bộ |

- **`QuotaService.for_request()` là nguồn sự thật duy nhất.** Nó trả `DownloadQuota(max_height, remaining, is_vip, unlimited_playlist)`; view, `QualityGate` và template đều chỉ đọc named tuple đó. Hằng số: `GUEST_MAX_HEIGHT = 720`, `FREE_MAX_HEIGHT = 1080`, `VIP_MAX_HEIGHT = 1_000_000`, `DAILY_FREE_VIDEO_LIMIT = 5`.
- **Counter là chính các row `DownloadRecord`.** `used_today()` đếm row có `height > 0` và `created_at >= 00:00 UTC hôm nay` — không có field đếm riêng, nên row là ledger. Audio (`height == 0`) **không** tiêu quota và **không** bị quality gate. `remaining is None` nghĩa là không giới hạn (khách, VIP).
- **VIP one-time:** `consume_one_time()` được gọi bởi `QuotaService.record_download()` khi tải **video** (`is_video=True`, kể cả video không rõ height), không phải khi xem trang. Nó là một `UPDATE ... SET downloads_used = F("downloads_used") + 1 WHERE plan = one_time AND is_active AND downloads_used < 1` — vị từ giống hệt `is_vip_active`, nên điều kiện "còn dùng được" nằm ngay trong câu lệnh: hai request đồng thời cùng thấy pass còn hiệu lực thì chỉ request đầu tiêu được, request sau update 0 row. `record_download()` trả về `bool` cho biết request có được phép đi tiếp không; nếu thua race thì **không ghi row `DownloadRecord`** và view đóng upstream ngay, trả trang 403. Audio không tiêu lượt VIP.
- **`QualityGate.mark()`** chỉ thêm `locked` / `unlock_reason` (`"login"` khi cap là của khách, `"vip"` cho các cap còn lại) để template vẽ badge; gate thật nằm ở view. Video `height <= 0` (không có `bitrate`) bị khoá với mọi tier có cap và chỉ mở cho VIP, đồng bộ với fail-closed ở view; audio (`bitrate` không kèm `height`) luôn mở.
- **Trang bảng giá `/pricing/` và kích hoạt VIP:** Trang `/pricing/` (`pricing_view` → `templates/downloader/pricing.html`) hiển thị 3 gói theo tháng với 2 tab chuyển đổi **USD ($)** (`$1` Starter 50 lượt/ngày, `$2` Pro 100 lượt/ngày, `$2.5` Unlimited) và **VNĐ (₫)** (`25.000đ`, `50.000đ`, `60.000đ`) kèm song ngữ EN/VI. Banner thông báo quota trên trang downloader có nút **Upgrade / Nâng cấp** dẫn tới `/pricing/`. Tuy nhiên, các nút CTA mua gói trên `/pricing/` hiện trỏ `href="#"` (khi đã đăng nhập) hoặc `/login/?next=/pricing/` (khi chưa đăng nhập); phía sau chưa nối cổng thanh toán, nên `VipSubscription` hiện vẫn được tạo/kích hoạt thủ công trong Django Admin (`DownloadRecord` cũng đã đăng ký admin).

---

## 9. Xử lý lỗi

`config/handlers.py` gắn `handler400/403/404/500`. Tất cả đều trả **JSON** (`{"detail": ...}`), kể cả request HTML — tức trang lỗi hiển thị JSON thô cho người dùng cuối. `_wants_json()` chỉ đổi câu chữ (VI/EN), không đổi content type.

Lỗi ở downloader **không** đi qua handler: view tự trả response. 400 (thiếu `url`, validator, track bị xoá, private/geo, không có format, upstream lỗi) và 404 (`site_key` lạ) là plain text (`HttpResponseBadRequest` / `HttpResponse(..., status=404)`). 403 (chất lượng bị khoá) và 429 (hết lượt video trong ngày) render **trang site thật** (`downloader/site.html` + `quota_notice`), status tương ứng.

403 từ `CommentService.delete_comment` là `PermissionDenied` của DRF → 403 JSON của DRF.

---

## 10. Test

**159 test**, được chia nhỏ theo từng chức năng trong thư mục `tests/` của mỗi app:

- `apps/downloader/tests/` (128 test):
  - `test_quota_and_gate.py` — `DownloadRecord`, `QuotaService`, atomic one-time VIP pass race, `QualityGate`
  - `test_seo_and_branding.py` — `SEO_CATALOG`, JSON-LD, playlist SEO copy, favicons & avatar
  - `test_extraction_and_formats.py` — `URLValidator`, `YtDlpService` (kèm lọc ANSI & dịch lỗi unavailable), `FormatClassifier`, `resolve_download_stream`
  - `test_streaming.py` — `upstream_body`, chunked relay, RFC 6266 `Content-Disposition`
  - `test_download_endpoint.py` — `/<site_key>/download/` quality gate (403), daily quota (429), race conditions, trang từ chối 403/429
  - `test_site_views_and_routing.py` — multi-site subdomain & `/en/`, `/vi/`, `/vn/` routing, search form actions, locked badges
  - `test_playlist.py` — phát hiện URL playlist, `extract_playlist`, preview 5 bài vs VIP full playlist
- `apps/tools/tests/` (16 test):
  - `test_tools_api.py` — danh sách tool, phân trang, tags, lọc search/tag/is_paid, chi tiết, auto-slug
  - `test_comments_api.py` — bình luận, auth, cooldown 10 giây, phân quyền xóa
- `apps/accounts/tests/` (15 test):
  - `test_auth_api.py` — đăng ký JWT, validate profile, `PATCH /api/auth/me/`, đăng nhập token
  - `test_social_sync.py` — đồng bộ profile Google / GitHub OAuth
  - `test_auth_ssr.py` — giao diện `/login/`, `/register/` và static CSS

Tất cả chạy trên SQLite in-memory (`if "test" in sys.argv → NAME=":memory:"`), nên test không bao giờ chạm Postgres/Supabase.
yt-dlp được mock bằng `unittest.mock.patch` — test **không** gọi mạng.
