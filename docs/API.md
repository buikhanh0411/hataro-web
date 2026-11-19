# API & Routes

Danh sách **toàn bộ** endpoint có trong `config/urls.py`, `apps/downloader/urls.py`, `apps/tools/urls.py`, `apps/accounts/urls.py`.
Không có endpoint nào khác. Base URL ví dụ dùng `http://127.0.0.1:8000` (dev) hoặc `https://kaizan.io.vn` (prod).

Ba loại bề mặt:

1. **HTML/SSR** — trả `text/html` (downloader dựng HTML bằng `render_to_string` cho trang site, và dùng `HttpResponse` với body chuỗi cho 400/404).
2. **Sitemap/robots** — `application/xml` / `text/plain`.
3. **DRF API** — `/api/...`, JSON, có pagination.

Mọi lỗi không khớp route đều rơi vào `config/handlers.py` → **JSON** `{"detail": "..."}` với status 400/403/404/500, kể cả khi client là trình duyệt.

---

## 1. Portfolio (HTML)

| Method | Path | Query / Body | Kết quả |
|---|---|---|---|
| GET | `/` | — | 200, 4 tool mới nhất (`order`, `-created_at`) |
| GET | `/tools/` | `q`, `tag`, `page` | 200, phân trang 12/trang |
| GET | `/tools/<slug>/` | `tab=content\|gallery\|specs\|changelog\|comments` | 200; slug sai → 404 |
| POST | `/tools/<slug>/` | form `content` | **chỉ khi đã đăng nhập** → 302 `/tools/<slug>/?tab=comments`; ẩn danh → render lại trang, comment bị bỏ qua (không lỗi) |
| GET | `/about/` | — | 200 |
| GET | `/theme/toggle/` | `next` | 302 về `next`, set cookie `theme=light\|dark`, `max-age=1 năm`, `SameSite=Lax` |
| GET/POST | `/login/` | `next`, `username`, `password` | 302 `next` nếu thành công; sai → 200 + câu "Invalid username or password." |
| GET/POST | `/register/` | `next`, `username`, `email`, `password`, `password2` | 302 nếu tạo được user; lỗi → 200 + message |
| GET/POST | `/logout/` | `next` | 302 `next` (luôn logout, kể cả GET) |
| GET | `/robots.txt` | — | `text/plain`, 4 dòng `Sitemap:` |
| GET | `/sitemap.xml` | — | `application/xml`, portfolio sitemap |
| GET | `/admin/` | — | Django admin |

`/sitemap.xml` (portfolio) hardcode base `https://kaizan.io.vn` và luôn liệt kê `/`, `/tools/`, `/about/`, + mỗi `/tools/<slug>/`.

`/robots.txt` hardcode:

```text
User-agent: *
Allow: /

Sitemap: https://kaizan.io.vn/sitemap.xml
Sitemap: https://y2mate.kaizan.io.vn/sitemap.xml
Sitemap: https://snaptik.kaizan.io.vn/sitemap.xml
Sitemap: https://snapsound.kaizan.io.vn/sitemap.xml
```

```bash
curl -s http://127.0.0.1:8000/tools/ | head -c 400
curl -s "http://127.0.0.1:8000/tools/?q=game&tag=CORE&page=1"
curl -s -i "http://127.0.0.1:8000/theme/toggle/?next=/tools/"
```

---

## 2. Downloader (HTML + XML)

`<site_key>` chỉ nhận `y2mate` | `snaptik` | `snapsound`. Giá trị khác → **404 plain text `Not Found`**.

| Method | Path (route-based) | Path (subdomain) | Query | Kết quả |
|---|---|---|---|---|
| GET | `/<site_key>/` | `/` | `url` (tuỳ chọn) | 200 HTML (mặc định EN, có nút toggle EN/VN client-side). `url` sai/không extract được → **vẫn 200**, lỗi hiện trong `.error-msg` |
| GET | `/en/<site_key>/` | `/en/` | `url` | 200 HTML bản EN (route rõ ràng cho SEO + toggle EN/VN) |
| GET | `/vi/<site_key>/` | `/vi/` | `url` | 200 HTML bản VI (route rõ ràng cho SEO + toggle EN/VN) |
| GET | `/vn/<site_key>/` | `/vn/` | `url` | 200 HTML bản VI (alias cho `/vi/...`) |
| GET | `/<site_key>/download/` | `/download/` | `url` (bắt buộc), `format_id` (tuỳ chọn) | **200** với body là file được stream (chunk 1 MB hoặc `ffmpeg -c copy` merge) và header `Content-Disposition`; xem bảng lỗi bên dưới |
| GET | `/<site_key>/sitemap.xml` | `/sitemap.xml` | — | `application/xml`, đúng 2 `<url>` (`/en/...` + `/vi/...`) |
| GET | `/pricing/` | — | — | 200 HTML trang bảng giá VIP (2 tab USD/VNĐ song ngữ EN/VI) |

Ví dụ subdomain: `GET https://snaptik.kaizan.io.vn/download/?url=...` được middleware rewrite thành `/snaptik/download/`.

`/<site_key>/` với một URL playlist/set (YouTube `/playlist` hoặc URL có `list=` — trừ `/watch`, vốn là video đơn trong playlist; SoundCloud `/sets/`) render **bảng track** thay cho bảng format: khách và user thường thấy 5 track đầu (kèm khối upsell VIP), VIP thấy toàn bộ. Link tải của track không mang `format_id` — endpoint `/download/` tự chọn bản cao nhất còn trong cap của tier.

### Bảng status của `/download/`

| Điều kiện | Status | Body |
|---|---|---|
| Thiếu `url` | **400** | plain text `Missing 'url' parameter.` |
| `site_key` không hợp lệ | **404** | plain text `Not Found` |
| URL sai format / sai nền tảng | **400** | plain text, message của `URLValidator` |
| Track bị xoá (yt-dlp ném 404) | **400** | plain text `Track/video not found (404). It may have been deleted or the link is incorrect...` |
| Private / geo-block (403) | **400** | plain text `Access denied. This content may be private or geo-restricted.` |
| Không có format nào | **400** | plain text `No downloadable stream found for this URL.` |
| `format_id` không còn tồn tại (không khớp format nào) | **400** | plain text `That format is no longer available. Please search the link again.` |
| Upstream lỗi (timeout, non-2xx, DNS/reset) | **400** | plain text `Could not fetch the media file...` — **không** ghi `DownloadRecord`, không 500 |
| Chất lượng bị khoá: `format_id` vượt cap, hoặc media chỉ có bản trên cap | **403** | **trang site** (`text/html`) + `quota_notice` (`Sign in to download up to 1080p.` cho khách / `This quality requires VIP.` cho user đã đăng nhập) |
| Hết lượt video trong ngày | **429** | **trang site** (`text/html`) + `quota_notice` `Daily limit reached. Your 5 downloads reset at 00:00 UTC.` |
| Thành công (Plain proxy) | **200** | stream file trực tiếp từ CDN; `Content-Disposition: attachment; filename="..."` (+ `filename*=UTF-8''...` khi tên có ký tự non-ASCII), `Content-Type` và `Content-Length` copy từ CDN |
| Thành công (`ffmpeg` merge) | **200** | khi format được chọn là video-only (`has_audio=False`, vd YouTube 1080p/2K/4K) và server có `ffmpeg`: tự ghép với stream audio tương thích qua `ffmpeg -c copy` (fragmented MP4 / WebM qua `pipe:1`); có `Content-Disposition` và `Content-Type` (`video/mp4` hoặc `video/webm`), không có `Content-Length` |

> Thứ tự kiểm tra: **429 trước 403**. Một user free đã hết lượt mà xin 4K sẽ nhận **429**, không phải 403 — quota cạn là lý do từ chối đầu tiên.

Quota **5 video/ngày** chỉ áp cho **user đã đăng nhập, không VIP**, chỉ tính **video**, reset lúc **00:00 UTC**, và chỉ ghi nhận khi upstream mở thành công. Khách (chưa đăng nhập) và VIP không giới hạn lượt; **audio không bao giờ bị tính hay bị cap** (kể cả khi đã hết lượt video).

> Lưu ý: "track deleted" là **400**, không phải 404. Chỉ `site_key` lạ mới trả 404. Chỉ 403/429 trả **trang HTML của site**; 400/404 trả body là chuỗi thuần (Django vẫn gắn `Content-Type: text/html` cho `HttpResponse`, nhưng body không có markup).

```bash
# Lấy danh sách format (HTML)
curl -s "http://127.0.0.1:8000/y2mate/?url=https://www.youtube.com/watch?v=dQw4w9WgXcQ" | head -c 500

# Tải: ghi body vào sample.mp4, header ra terminal (-D -)
# Bỏ format_id = "bản tốt nhất mà tier của bạn được phép" (server tự hạ chất lượng nếu cần)
curl -s -D - -o sample.mp4 \
  "http://127.0.0.1:8000/y2mate/download/?url=https://www.youtube.com/watch?v=dQw4w9WgXcQ"
# → HTTP/1.1 200 OK
#   Content-Disposition: attachment; filename="<title_đã_làm_sạch>.mp4"
#                          (+ filename*=UTF-8''... khi title có ký tự non-ASCII)

# Chỉ định 1 format cụ thể (lấy format_id từ trang HTML ở trên; 18 = 360p mp4, luôn có)
curl -s -D - -o clip.mp4 \
  "http://127.0.0.1:8000/y2mate/download/?url=https://www.youtube.com/watch?v=dQw4w9WgXcQ&format_id=18"

# Sitemap của 1 site
curl -s "http://127.0.0.1:8000/snapsound/sitemap.xml"

# Mô phỏng subdomain bằng Host header (curl)
curl -s -H "Host: snaptik.kaizan.io.vn" http://127.0.0.1:8000/ | head -c 300
```

Lỗi 400/404 vì vậy in thẳng message ra terminal; 403/429 thì trả cả trang HTML (dùng `curl -i` để thấy status, hoặc mở bằng browser để thấy notice và khối upsell).
`GET /<site_key>/` nhận mọi method (GET/POST đều render), nhưng form trong template là `method="get"`.

---

## 3. Tools API (DRF)

Prefix `/api/` (router `DefaultRouter`, basename `tool`). Auth **không bắt buộc** trừ khi ghi chú.

### 3.1 `GET /api/tools/`

Query:

| Param | Ý nghĩa |
|---|---|
| `page` | số trang |
| `page_size` | số item/trang (mặc định **8**, không có `max_page_size`) |
| `search` | icontains trên `title`, `short_description`, `detailed_content` |
| `ordering` | `order`, `created_at`, `price` (thêm `-` để giảm dần) |
| `tag` | `tag__iexact`; giá trị `ALL` bị bỏ qua |
| `is_paid` | `true`/`1` → chỉ trả phí; còn lại → miễn phí |

Mặc định sắp xếp `order`, `-created_at`. Response:

```json
{
  "count": 12,
  "next": "http://127.0.0.1:8000/api/tools/?page=2",
  "previous": null,
  "results": [
    {
      "id": 1,
      "title": "SePay Gateway Hub",
      "name": "SePay Gateway Hub",
      "slug": "sepay-gateway-hub",
      "tag": "TOOL",
      "status": "LIVE",
      "status_type": "success",
      "statusType": "success",
      "is_paid": true,
      "price": 299000,
      "short_description": "Cổng thanh toán tự động VietQR / SePay",
      "github_url": "",
      "linkText": "299,000 ₫ ↗",
      "order": 0,
      "created_at": "2026-11-01T10:00:00+07:00"
    }
  ]
}
```

`name` và `statusType` là alias cho client cũ; `linkText` = `"{price:,.0f} ₫ ↗"` nếu `is_paid`, ngược lại `"explore ↗"`. **Không có field `url`** — link ngoài lấy từ `github_url`.

```bash
curl -s "http://127.0.0.1:8000/api/tools/?tag=CORE&is_paid=false&page_size=5"
curl -s "http://127.0.0.1:8000/api/tools/?search=game&ordering=-price"
```

### 3.2 `GET /api/tools/<slug>/`

Bao gồm toàn bộ field list + `detailed_content`, `updated_at`, và 4 mảng lồng:

```json
{
  "id": 1, "title": "...", "slug": "...", "detailed_content": "...",
  "images":     [{"id": 1, "image_url": "https://...", "caption": "...", "order": 0}],
  "specs":      [{"id": 1, "spec_key": "Stack", "spec_value": "Django", "order": 0}],
  "changelogs": [{"id": 1, "version": "1.0", "notes": "...", "release_date": "2026-10-01"}],
  "comments":   [{"id": 3, "author": "reviewer", "content": "...", "created_at": "2026-11-02T09:00:00+07:00"}]
}
```

| Lỗi | Status | Body |
|---|---|---|
| Slug không tồn tại | 404 | `{"detail": "No Tool matches the given query."}` |

### 3.3 `GET /api/tools/tags/`

```json
["ALL", "CORE", "TOOL", "UTIL"]
```

`ALL` được prepend thủ công; phần còn lại là `tag` distinct đã sort.

### 3.4 `POST /api/tools/<slug>/comments/`

Auth: **bắt buộc** (`IsAuthenticated`, JWT hoặc session).

Body:

```json
{"content": "Tool rất hữu ích"}
```

`content` bắt buộc, tối đa 2000 ký tự.

| Case | Status | Body |
|---|---|---|
| Thành công | **201** | `{"id": 5, "author": "reviewer", "content": "...", "created_at": "..."}` |
| Chưa auth | 401 | `{"detail": "Authentication credentials were not provided."}` |
| `content` rỗng / > 2000 | 400 | `{"content": ["..."]}` |
| Bình luận trong **10 giây** kể từ comment trước (cooldown toàn cục theo user) | 400 | `{"error": "Vui lòng chờ 10 giây trước khi bình luận tiếp."}` |

Cooldown tính trên **mọi** tool, không phải per-tool (`COMMENT_COOLDOWN_SECONDS = 10` trong `apps/tools/services.py`).

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:8000/api/auth/token/ \
  -H "Content-Type: application/json" \
  -d '{"username":"reviewer","password":"password123"}' | python -c "import sys,json;print(json.load(sys.stdin)['access'])")

curl -s -X POST http://127.0.0.1:8000/api/tools/sepay-gateway-hub/comments/ \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"content":"Great tool"}'
```

### 3.5 `DELETE /api/tools/<slug>/comments/<comment_id>/`

Auth bắt buộc. Chỉ **chủ comment** hoặc **staff**.

| Case | Status |
|---|---|
| Xoá thành công | **204** (không body) |
| Chưa auth | 401 |
| Comment của user khác (không staff) | 403 `{"detail": "Bạn chỉ có thể xoá bình luận của mình."}` |
| Comment không thuộc tool / không tồn tại | 404 |

### 3.6 Redirect cũ

| Method | Path | Kết quả |
|---|---|---|
| GET | `/api/products/` | **301** → `/api/tools/` |
| GET | `/api/products/<path:rest>` | **301** → `/api/tools/<path:rest>` |

(`RedirectView(permanent=True)` — không giữ query string.)

---

## 4. Accounts API (JWT) + SSR auth

Prefix `/api/auth/`.

### 4.1 `POST /api/auth/register/` — AllowAny

Body đầy đủ (ModelSerializer + 3 field bổ sung **bắt buộc**):

| Field | Rule |
|---|---|
| `username` | bắt buộc, unique |
| `email` | tuỳ chọn (blank được), unique nếu có |
| `password` | write-only, min 6 |
| `password_confirm` | write-only, min 6, phải khớp `password` |
| `display_name` | 3–50 ký tự |
| `date_of_birth` | không ở tương lai, năm ≥ nay−120 (validation ở serializer) |
| `gender` | `female` \| `male` \| `nonbinary` \| `undisclosed` |

Response **201**:

```json
{
  "user": {
    "id": 7, "username": "newbie", "email": "a@b.c",
    "first_name": "", "last_name": "",
    "avatar_url": "", "bio": "", "display_name": "Người Mới",
    "date_of_birth": "2000-01-01", "gender": "male"
  },
  "tokens": {"refresh": "eyJ...", "access": "eyJ..."}
}
```

Lỗi 400 ví dụ: `{"password": ["Mật khẩu xác nhận không khớp."]}`, `{"date_of_birth": ["Ngày sinh không thể ở tương lai."]}`, `{"username": ["A user with that username already exists."]}`.

### 4.2 `GET|PATCH /api/auth/me/` — IsAuthenticated

`GET` → object user (shape như trên). `PATCH` → nhận `display_name` (≥3, ≤50), `avatar_url` (http/https, blank ok), `bio` (≤500), `date_of_birth` (≤ hôm nay, null ok), `gender`. Trả object user sau cập nhật. Chưa auth → **401**.

```bash
curl -s http://127.0.0.1:8000/api/auth/me/ -H "Authorization: Bearer $TOKEN"
curl -s -X PATCH http://127.0.0.1:8000/api/auth/me/ \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"display_name":"Hataro","bio":"builder"}'
```

### 4.3 `POST /api/auth/token/` và `POST /api/auth/token/refresh/`

SimpleJWT mặc định.

```bash
curl -s -X POST http://127.0.0.1:8000/api/auth/token/ \
  -H "Content-Type: application/json" -d '{"username":"u","password":"p"}'
# → {"refresh": "...", "access": "..."}   (access 1 ngày, refresh 7 ngày)

curl -s -X POST http://127.0.0.1:8000/api/auth/token/refresh/ \
  -H "Content-Type: application/json" -d '{"refresh":"..."}'
# → {"access": "..."}
```

Sai thông tin → **401** `{"detail": "No active account found with the given credentials"}`.

### 4.4 Social login

| Method | Path | Kết quả |
|---|---|---|
| GET | `/api/auth/social/login/<provider>/` | **302** sang trang authorize của provider (`provider ∈ google, github`); provider lạ → 400; chưa cấu hình `client_id` → **503** `{"error": "Chưa cấu hình <provider> OAuth."}` |
| POST | `/api/auth/social/google/` | Body `{"access_token": "..."}` hoặc `{"code": "..."}` (dj-rest-auth `SocialLoginView`) → JWT + `user` |
| POST | `/api/auth/social/github/` | như trên |

`GET .../social/login/google/` dựng URL authorize với `redirect_uri=settings.SOCIAL_REDIRECT_URI`, `state=provider`, Google thêm `access_type=online&prompt=select_account`.

Nếu OAuth2 exchange lỗi → **400** `{"detail": "Đăng nhập thất bại: ..."}`.

### 4.5 SSR auth

`/login/`, `/register/`, `/logout/` (mục 1) dùng **session**, không liên quan JWT. Session cookie cũng được chấp nhận ở `/api/` vì `SessionAuthentication` nằm trong `DEFAULT_AUTHENTICATION_CLASSES`.

---

## 5. Bảng trạng thái tổng hợp

| Status | Xuất hiện ở |
|---|---|
| 200 | mọi trang HTML; `/<site>/download/` (stream file đính kèm); `/api/tools/`, `/api/tools/<slug>/`, `/api/tools/tags/`, `/api/auth/me/`, token |
| 201 | `POST /api/tools/<slug>/comments/`, `POST /api/auth/register/` |
| 204 | `DELETE .../comments/<id>/` |
| 301 | `/api/products/...` |
| 302 | `/login/`, `/register/`, `/logout/`, `/theme/toggle/`, social login redirect |
| 400 | downloader: thiếu/sai `url`, validator, track bị xoá, private/geo, không có format, `format_id` không khớp, upstream lỗi (plain text); comment rỗng/cooldown; register/PATCH sai dữ liệu; social exchange lỗi |
| 401 | API thiếu/sai JWT |
| 403 | `/<site>/download/`: chất lượng bị khoá (trang site + `quota_notice`); xoá comment của người khác; DRF permission |
| 404 | slug tool không tồn tại; comment không thuộc tool; `<site_key>` lạ (plain text) |
| 429 | `/<site>/download/`: hết lượt video trong ngày (trang site + `quota_notice`) |
| 500 | handler JSON `{"detail": "Lỗi máy chủ."}` |
