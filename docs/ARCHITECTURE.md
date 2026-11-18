# Kiến trúc hataro-web

Tài liệu mô tả **đúng trạng thái code hiện tại** (Pure Django SSR, không còn React SPA).
Mọi thông tin dưới đây đọc trực tiếp từ `backend/`, không phải thiết kế mong muốn.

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
    DL -.->|"302 redirect stream"| CDN
```

Điểm cần nhớ:

- **Không có frontend build**. `deploy/hataro-web/nginx/Dockerfile` chỉ copy `default.conf`, không build React.
- Toàn bộ HTML do Django render bằng `django.template.loader.render_to_string` + `HttpResponse`, **không** dùng `render()` (trừ admin).
- Portfolio không phải app riêng: view nằm ở `backend/apps/tools/web_views.py`, template ở `backend/templates/portfolio/`.

---

## 2. Cấu trúc thư mục backend

```
backend/
├── config/
│   ├── settings.py        # env loader tự viết (_load_env_file), ALLOWED_HOSTS, REST_FRAMEWORK, SIMPLE_JWT
│   ├── urls.py            # thứ tự URL QUAN TRỌNG (xem §3)
│   ├── handlers.py        # handler400/403/404/500 → luôn trả JSON
│   └── wsgi.py / asgi.py
├── apps/
│   ├── downloader/        # middleware.py, seo_catalog.py, services.py, views.py, urls.py
│   ├── tools/             # models, views (DRF), web_views (SSR), services, serializers, admin, seed_tools
│   └── accounts/          # models (UserProfile, VipSubscription), views (JWT/allauth), web_views (SSR)
├── templates/             # base.html, portfolio/, downloader/site.html, accounts/
├── static/                # css/style.css, img/logo.jpg  (CHỈ 2 file)
└── staticfiles/           # output của collectstatic (bị .gitignore, WhiteNoise serve từ đây)
```

`settings.py` chèn `BASE_DIR / "apps"` vào `sys.path`, nên import là `apps.downloader...`, không phải `backend.apps...`.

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
3. Rewrite **chỉ 4 path chính xác**:

| Path nhận vào | `path_info` sau rewrite |
|---|---|
| `/` | `/{site_key}/` |
| `/vi/` | `/vi/{site_key}/` |
| `/download/` | `/{site_key}/download/` |
| `/sitemap.xml` | `/{site_key}/sitemap.xml` |

Mọi path khác **không** bị rewrite (`/y2mate/`, `/login/`, `/tools/` giữ nguyên).

Ví dụ: `GET https://snaptik.kaizan.io.vn/` → `path_info = /snaptik/` → `downloader_site_view(site_key="snaptik")`.

### 3.2 Route-based song song

Cùng một view phục vụ cả hai kiểu truy cập:

```python
# apps/downloader/urls.py
path("vi/<str:site_key>/", views.downloader_site_view, {"lang": "vi"}, name="site-vi"),
path("<str:site_key>/", views.downloader_site_view, name="site"),
path("<str:site_key>/download/", views.downloader_download_view, name="download"),
path("<str:site_key>/sitemap.xml", views.downloader_sitemap_view, name="sitemap"),
```

→ `https://kaizan.io.vn/snaptik/`, `/vi/snaptik/`, `/snaptik/download/`, `/snaptik/sitemap.xml` đều hoạt động.

### 3.3 Subdomain thắng path

`views._resolve_site_key()`:

```python
sub = getattr(request, "downloader_site_key", None)
return sub if sub else site_key
```

Hệ quả (hành vi thật, không phải bug đã sửa): trên `snaptik.kaizan.io.vn`, truy cập `/y2mate/` vẫn render **SnapTik** (vì subdomain override), nhưng URL trên thanh địa chỉ là `/y2mate/`. Dropdown "☰ Tools" trong `downloader/site.html` dùng link tuyệt đối `/y2mate/`, `/snaptik/`, `/snapsound/` nên **không chuyển site được khi đang ở subdomain** — chỉ có tác dụng ở domain gốc (route-based).

Tương tự, `_SiteUrlBuilder._site_path()` trả `"/"` hoặc `"/vi/"` khi request đến từ subdomain, và `"/{site_key}/"` khi route-based. Vì vậy canonical/hreflang/sitemap tự đúng theo từng kiểu truy cập.

### 3.4 Thứ tự URL trong `config/urls.py`

```
1. admin/
2. login/ register/ logout/                      ← SSR auth
3. api/auth/  api/  api/products/*               ← API + redirect cũ
4. robots.txt  sitemap.xml                       ← SEO files
5. theme/toggle/
6. tools/<slug:slug>/   tools/   about/          ← portfolio
7. include('apps.downloader.urls')               ← /vi/<site>/ , /<site>/ ...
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
  - video: `vcodec != "none"` **và** site ≠ snapsound; `no_watermark` chỉ đúng với snaptik khi format_note/format_id không chứa watermark/wm; quality label theo height (4K UHD / 2K QHD / 1080p Full HD / 720p HD / `{h}p` / "HD MP4").
  - audio: `acodec != "none"` **hoặc** site == snapsound; bitrate `round(abr or tbr)` mặc định 128; ext `mp3`/`mpeg` → `MP3`.
  - dedup theo `(quality, ext, has_audio)` / `(quality, ext)`; video sort ưu tiên has_audio → no_watermark → height giảm dần; audio sort bitrate giảm dần.
- **`YtDlpService`** — orchestrator, opts cố định: `quiet, no_warnings, noplaylist, skip_download, extract_flat` (+ `playlistend` khi cần). Nếu info có `entries` (playlist 1 phần tử) → lấy `entries[0]`. Nếu không classify được format nào nhưng có `info["url"]` → `_fallback_format()` tạo 1 entry MP4 (hoặc MP3 320kbps cho snapsound).
- Giới hạn hiển thị: **8 video**, **6 audio**.

### 5.2 Map lỗi của `_run_ytdlp`

| Chuỗi trong exception | `DownloaderError` message |
|---|---|
| `"404"` | *"Track/video not found (404). It may have been deleted..."* |
| `"403"` / `"Forbidden"` | *"Access denied. This content may be private or geo-restricted."* |
| khác | `"Could not extract media: {exc}"` |

Đây là so khớp substring trên **text** exception, không dựa vào class của yt-dlp.

### 5.3 Luồng tải file — thực tế là **302 redirect, không phải proxy stream**

`downloader_download_view` (`/<site_key>/download/`, subdomain `/download/`):

```
GET ?url=...&format_id=... 
  ├─ thiếu url            → 400 plain text "Missing 'url' parameter."
  ├─ site_key không hợp lệ → 404 "Not Found"
  ├─ DownloaderError       → 400 plain text (message)
  └─ ok                    → 302 Location: <stream_url lấy từ yt-dlp>
```

`YtDlpService.resolve_download_stream()` **gọi lại `extract_media()`** (tức là chạy yt-dlp lần thứ hai cho cùng URL), chọn format theo `format_id` (không khớp thì lấy phần tử đầu), và trả `{stream_url, filename, ext, title}`. View **chỉ dùng `stream_url`**; `filename` bị bỏ — nên **không có `Content-Disposition`**, trình duyệt tự quyết tên file theo URL CDN.

**Vì sao redirect thay vì proxy:** server không phải trung chuyển byte (tiết kiệm băng thông + RAM, không giới hạn timeout 120s của Gunicorn khi file lớn), và không cần `ffmpeg` để mux vì URL trả về là stream đã có sẵn. Đánh đổi: file tải về có tên xấu, một số CDN chặn hotlink theo IP/referer, và UX không đồng nhất trên mobile.

**Trạng thái UI hiện tại (chưa nối):** link "Download" trong `templates/downloader/site.html` là
`?url={{ submitted_url|urlencode }}&format_id={{ fmt.format_id }}&direct=1` — trỏ về **chính trang site**, không trỏ `/download/`. `downloader_site_view` không đọc param `direct`, nên bấm Download chỉ **extract lại và render lại trang**. Endpoint `/download/` đã có + có test (`test_download_endpoint_redirects_with_resolved_stream` gọi trực tiếp endpoint) nhưng **chưa được template dùng**.

---

## 6. i18n

- `LANGUAGE_CODE = "en-us"`, `USE_I18N = True`, **nhưng**: không có `LocaleMiddleware`, không có thư mục `locale/`, template không dùng `{% trans %}`.
- VI được làm **thủ công theo route**: pattern `vi/<str:site_key>/` truyền `{"lang": "vi"}` vào view; chuỗi UI trong `site.html` switch bằng `{% if lang == 'vi' %}`; nội dung dài lấy từ `SEO_CATALOG[key]["vi"]`.
- `<html lang="{{ lang }}">` + 3 `hreflang`: `en`, `vi`, `x-default` → **x-default luôn trỏ bản EN**.
- Subdomain: EN = `/`, VI = `/vi/`. Route-based: EN = `/{site}/`, VI = `/vi/{site}/`.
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

**Playlist:** `URLValidator.is_playlist_url()` và `YtDlpService.extract_playlist(max_items=5)` **đã implement đầy đủ** (flatten `entries`, dựng `tracks`, `is_truncated`, từ chối TikTok). Nhưng **không view/URL/template nào gọi** — grep toàn repo chỉ thấy định nghĩa. ⇒ Tính năng playlist **chưa nối vào sản phẩm** (dead path).

**VIP:** `apps/accounts/models.py` có `VipSubscription` (OneToOne `related_name="vip"`), `VipPlan` (`one_time` 6.000đ / `monthly` $3), property `is_vip_active` (one_time hết hạn khi `downloads_used >= 1`; monthly theo `expires_at`), method `consume_one_time()`. Migration `0003_vipsubscription.py` đã có.

Trong code chỉ có **một** chỗ dùng: `downloader/views.py::_check_vip()` → truyền `is_vip` vào template để hiện badge `VIP`. **Không có** paywall, không giới hạn số lượt tải, `consume_one_time()` **không được gọi ở đâu**, không có endpoint mua/kích hoạt VIP (phải tạo tay trong admin). ⇒ VIP là **khung dữ liệu + badge**, chưa phải cơ chế tính phí.

---

## 9. Xử lý lỗi

`config/handlers.py` gắn `handler400/403/404/500`. Tất cả đều trả **JSON** (`{"detail": ...}`), kể cả request HTML — tức trang lỗi hiển thị JSON thô cho người dùng cuối. `_wants_json()` chỉ đổi câu chữ (VI/EN), không đổi content type.

Lỗi ở downloader **không** đi qua handler: view tự trả plain-text `HttpResponse(..., status=404)` và `HttpResponseBadRequest` (Django render HTML mặc định cho 400).

403 từ `CommentService.delete_comment` là `PermissionDenied` của DRF → 403 JSON của DRF.

---

## 10. Test

36 test, chia: `apps/downloader/tests.py` 9, `apps/tools/tests.py` 16, `apps/accounts/tests.py` 11.
Tất cả chạy trên SQLite in-memory (`if "test" in sys.argv → NAME=":memory:"`), nên test không bao giờ chạm Postgres/Supabase.
yt-dlp được mock bằng `unittest.mock.patch` — test **không** gọi mạng.
