# API Reference

Tài liệu tham chiếu cho Django REST API của `hataro-web`. Toàn bộ nội dung dưới đây lấy trực tiếp từ source: `backend/config/urls.py`, `backend/config/settings.py`, `backend/config/handlers.py`, `backend/apps/tools/*`, `backend/apps/accounts/*`.

---

## 1. Base URL

| Môi trường | Base URL | Ghi chú |
|---|---|---|
| Dev | `http://127.0.0.1:8000` | Vite (`:5173`) gọi trực tiếp Django, cross-origin |
| Production | same-origin (base URL rỗng) | Nginx phục vụ `frontend/dist` và proxy `/(api\|admin)/` sang Gunicorn |

CORS: `CORS_ALLOW_ALL_ORIGINS` mặc định `true` (override bằng env cùng tên). Tất cả endpoint nằm dưới prefix `/api/`.

### Redirect tương thích

`/api/products/...` được redirect **301** (permanent) sang `/api/tools/...` — cả `/api/products/` và `/api/products/<path:rest>` (giữ nguyên phần `rest`). Đây chỉ là shim tương thích; dùng path `/api/tools/` cho code mới.

---

## 2. Authentication

JWT qua **SimpleJWT**, gửi bằng header:

```
Authorization: Bearer <access_token>
```

| Cấu hình | Giá trị |
|---|---|
| `ACCESS_TOKEN_LIFETIME` | 1 ngày |
| `REFRESH_TOKEN_LIFETIME` | 7 ngày |
| `ROTATE_REFRESH_TOKENS` | `False` (refresh không trả refresh token mới) |
| `AUTH_HEADER_TYPES` | `("Bearer",)` |

`DEFAULT_AUTHENTICATION_CLASSES` = `JWTAuthentication` + `SessionAuthentication` (Session dùng cho Django admin/browsable API).

`REST_FRAMEWORK` **không** đặt `DEFAULT_PERMISSION_CLASSES`, nên DRF dùng mặc định `AllowAny`. Hệ quả: các endpoint đọc tools là **public** (anonymous), chỉ các action ghi bình luận mới yêu cầu đăng nhập.

| Endpoint | Auth |
|---|---|
| `GET /api/tools/`, `GET /api/tools/tags/`, `GET /api/tools/<slug>/` | Public |
| `POST /api/tools/<slug>/comments/` | `IsAuthenticated` |
| `DELETE /api/tools/<slug>/comments/<id>/` | `IsAuthenticated` |
| `POST /api/auth/token/`, `POST /api/auth/token/refresh/`, `POST /api/auth/register/` | Public |
| `GET/PATCH /api/auth/me/` | `IsAuthenticated` |
| `GET /api/auth/social/login/<provider>/` | Public |
| `POST /api/auth/social/<provider>/` | Public (đổi OAuth code lấy JWT) |

---

## 3. Pagination

Danh sách tools dùng `ToolPagination` (`PageNumberPagination`) với:

- `page_size = 8` (override `PAGE_SIZE = 10` toàn cục)
- `page_size_query_param = "page_size"` — client có thể tự đặt số item mỗi trang
- tham số trang: `page` (mặc định của DRF)

Response shape:

```json
{
  "count": 42,
  "next": "http://127.0.0.1:8000/api/tools/?page=2",
  "previous": null,
  "results": []
}
```

Trang không tồn tại trả **404** `{"detail": "Invalid page."}` (format mặc định của DRF).

---

## 4. Endpoints — Tools

`ToolViewSet` là `ReadOnlyModelViewSet` (chỉ có `list` + `retrieve`), `lookup_field = "slug"`.

### 4.1 `GET /api/tools/` — danh sách công cụ

Public. Query params:

| Param | Kiểu | Ý nghĩa |
|---|---|---|
| `tag` | string | Lọc `tag__iexact`; `ALL` (không phân biệt hoa thường) = bỏ lọc |
| `is_paid` | `true`/`1` → `True`, giá trị khác → `False` | Lọc theo `is_paid` |
| `search` | string | Tìm trong `title`, `short_description`, `detailed_content` |
| `ordering` | string | Cho phép: `order`, `created_at`, `price` (prefix `-` để giảm dần) |
| `page` | int | Trang hiện tại |
| `page_size` | int | Số item mỗi trang |

Mặc định sắp xếp `["order", "-created_at"]` (theo `Tool.Meta.ordering`).

```http
GET /api/tools/?tag=AI&search=agent&ordering=-price&page=1&page_size=8
```

```json
{
  "count": 3,
  "next": null,
  "previous": null,
  "results": [
    {
      "id": 7,
      "title": "Hataro Agent Kit",
      "name": "Hataro Agent Kit",
      "slug": "hataro-agent-kit",
      "tag": "AI",
      "status": "LIVE",
      "status_type": "success",
      "statusType": "success",
      "is_paid": true,
      "price": 990000,
      "short_description": "Bộ công cụ agent cho developer.",
      "github_url": "https://github.com/hataro/agent-kit",
      "linkText": "990,000 ₫ ↗",
      "order": 1,
      "created_at": "2026-10-02T09:15:00+07:00"
    }
  ]
}
```

> `price` là `DecimalField(decimal_places=0)` nhưng serializer khai báo `IntegerField(read_only=True)`, nên trả về số nguyên. `linkText` sinh động: `"{price:,.0f} ₫ ↗"` nếu `is_paid`, ngược lại `"explore ↗"`.

### 4.2 `GET /api/tools/tags/` — danh sách tag

Public, **không phân trang**. Trả mảng string, luôn bắt đầu bằng `"ALL"`, phần còn lại là `tag` distinct theo alphabet.

```http
GET /api/tools/tags/
```

```json
["ALL", "AI", "FINTECH", "TOOL"]
```

### 4.3 `GET /api/tools/<slug>/` — chi tiết công cụ

Public. `slug` là `SlugField` unique, sinh tự động từ `title` khi tạo (`tool`, `tool-1`, … nếu trùng).

```http
GET /api/tools/hataro-agent-kit/
```

```json
{
  "id": 7,
  "title": "Hataro Agent Kit",
  "name": "Hataro Agent Kit",
  "slug": "hataro-agent-kit",
  "tag": "AI",
  "status": "LIVE",
  "status_type": "success",
  "statusType": "success",
  "is_paid": true,
  "price": 990000,
  "short_description": "Bộ công cụ agent cho developer.",
  "detailed_content": "## Tính năng\n- ...",
  "github_url": "https://github.com/hataro/agent-kit",
  "order": 1,
  "created_at": "2026-10-02T09:15:00+07:00",
  "updated_at": "2026-11-10T14:22:31+07:00",
  "images": [
    { "id": 1, "image_url": "https://cdn.example.com/agent-kit.png", "caption": "Dashboard", "order": 0 }
  ],
  "specs": [
    { "id": 1, "spec_key": "Runtime", "spec_value": "Python 3.15", "order": 0 }
  ],
  "changelogs": [
    { "id": 1, "version": "1.2.0", "notes": "Thêm streaming output.", "release_date": "2026-11-01" }
  ],
  "comments": [
    { "id": 15, "author": "hataro", "content": "Rất đáng tiền.", "created_at": "2026-11-12T08:03:44+07:00" }
  ]
}
```

Thứ tự nested: `images`/`specs` theo `["order", "id"]`, `changelogs` theo `["-release_date", "-id"]`, `comments` theo `["-created_at"]` (mới nhất trước). Không có endpoint GET danh sách comment riêng — comment chỉ nằm trong detail serializer.

### 4.4 `POST /api/tools/<slug>/comments/` — thêm bình luận

`IsAuthenticated`. Body chỉ có một field: `content` (required, `max_length=2000`). Tác giả lấy từ token, không nhận từ body.

```http
POST /api/tools/hataro-agent-kit/comments/
Authorization: Bearer <access_token>
Content-Type: application/json

{ "content": "Rất đáng tiền." }
```

`201 Created`:

```json
{ "id": 16, "author": "hataro", "content": "Rất đáng tiền.", "created_at": "2026-11-18T10:41:09+07:00" }
```

Lỗi nghiệp vụ (từ `CommentService`) trả **400** với key `error`:

| Trường hợp | Response |
|---|---|
| `content` rỗng/toàn khoảng trắng | `{"error": "Nội dung bình luận không được để trống."}` |
| Bình luận trong vòng 10 giây kể từ comment trước | `{"error": "Vui lòng chờ 10 giây trước khi bình luận tiếp."}` |
| Thiếu `content` / quá 2000 ký tự | `{"content": ["This field is required."]}` (validation của DRF) |

### 4.5 `DELETE /api/tools/<slug>/comments/<id>/` — xoá bình luận

`IsAuthenticated`. Chỉ **chủ bình luận** hoặc **staff** được xoá.

- `204 No Content` khi thành công (body rỗng)
- `403` nếu không phải chủ sở hữu và không phải staff: `{"detail": "Bạn chỉ có thể xoá bình luận của mình."}`
- `404` nếu `comment_id` không thuộc `slug` đó

---

## 5. Endpoints — Auth

### 5.1 `POST /api/auth/token/` — lấy token

```http
POST /api/auth/token/
Content-Type: application/json

{ "username": "hataro", "password": "s3cret-pass" }
```

```json
{ "access": "<jwt-access>", "refresh": "<jwt-refresh>" }
```

### 5.2 `POST /api/auth/token/refresh/`

Body `{"refresh": "<jwt-refresh>"}` → `{"access": "<jwt-access>"}`. Do `ROTATE_REFRESH_TOKENS=False`, refresh cũ vẫn dùng được đến khi hết 7 ngày.

### 5.3 `POST /api/auth/register/` — đăng ký

Public. Tất cả field đều required:

| Field | Ràng buộc |
|---|---|
| `username` | theo model `User` (unique) |
| `email` | tuỳ chọn ở tầng serializer, lưu vào `User.email` |
| `password` | min 6 ký tự, write-only |
| `password_confirm` | phải khớp `password` |
| `display_name` | 3–50 ký tự (trim) |
| `date_of_birth` | `YYYY-MM-DD`, không ở tương lai, không cũ hơn 120 năm |
| `gender` | `female` \| `male` \| `nonbinary` \| `undisclosed` |

```http
POST /api/auth/register/
Content-Type: application/json

{
  "username": "hataro",
  "email": "hataro@example.com",
  "password": "s3cret-pass",
  "password_confirm": "s3cret-pass",
  "display_name": "Hataro",
  "date_of_birth": "1998-04-12",
  "gender": "male"
}
```

`201 Created` — trả user kèm cặp token (đăng ký xong dùng được ngay):

```json
{
  "user": {
    "id": 5, "username": "hataro", "email": "hataro@example.com",
    "first_name": "", "last_name": "", "avatar_url": "", "bio": "",
    "display_name": "Hataro", "date_of_birth": "1998-04-12", "gender": "male"
  },
  "tokens": { "refresh": "<jwt-refresh>", "access": "<jwt-access>" }
}
```

> Khác với `/token/`, token ở đây nằm trong object `tokens`.

### 5.4 `GET` / `PATCH /api/auth/me/` — hồ sơ hiện tại

`IsAuthenticated`. `GET` trả `UserSerializer` (cùng shape `user` ở trên).

`PATCH` nhận các field tuỳ chọn, lưu vào `UserProfile` (không đổi `username`/`email`):

| Field | Ràng buộc |
|---|---|
| `display_name` | 3–50 ký tự |
| `avatar_url` | URL `http`/`https`, cho phép rỗng |
| `bio` | ≤ 500 ký tự, cho phép rỗng |
| `date_of_birth` | `YYYY-MM-DD` hoặc `null`, không ở tương lai |
| `gender` | như trên, cho phép rỗng |

```http
PATCH /api/auth/me/
Authorization: Bearer <access_token>
Content-Type: application/json

{ "display_name": "Hataro Dev", "bio": "Build tools." }
```

Trả `200` với `UserSerializer` đã cập nhật.

### 5.5 Social login

| Endpoint | Mô tả |
|---|---|
| `GET /api/auth/social/login/<provider>/` | Redirect (302) sang trang authorize của provider với `client_id`, `redirect_uri=SOCIAL_REDIRECT_URI`, `scope`, `state=<provider>` |
| `POST /api/auth/social/<provider>/` | Nhận `{"code": "...", "callback_url": "..."}` (chuẩn dj-rest-auth `SocialLoginView`), trả JWT kèm `user` |

`provider` ∈ `google`, `github`. Provider lạ → `400 {"error": "Provider không được hỗ trợ."}`. Thiếu client_id → `503 {"error": "Chưa cấu hình <provider> OAuth."}`. Lỗi OAuth → `400 {"detail": "Đăng nhập thất bại: ..."}`.

---

## 6. Error format

DRF exception chuẩn trả `{"detail": "..."}` (401/403/404) hoặc map field → mảng message (400 validation), ví dụ:

```json
{ "content": ["Ensure this field has no more than 2000 characters."] }
```

Các handler toàn cục (`backend/config/handlers.py`) áp dụng khi request **không tới được view** (URL sai, exception không bắt, v.v.). Chúng trả JSON nếu `path` bắt đầu bằng `/api/` hoặc header `Accept` bắt đầu bằng `application/json`; ngược lại trả message tiếng Anh.

| Status | Handler | JSON khi gọi từ `/api/` |
|---|---|---|
| 400 | `bad_request` | `{"detail": "Yêu cầu không hợp lệ."}` |
| 403 | `permission_denied` | `{"detail": "Không có quyền truy cập."}` |
| 404 | `not_found` | `{"detail": "Không tìm thấy endpoint: <METHOD> <path>"}` |
| 500 | `server_error` | `{"detail": "Lỗi máy chủ."}` |

Lưu ý: `handler400` của Django chỉ kích hoạt khi `DEBUG = False`; với `DEBUG=true` (mặc định) Django trả trang traceback HTML cho lỗi 500.

---

## 7. Ví dụ: authenticate rồi post comment

PowerShell:

```powershell
$api = "http://127.0.0.1:8000"

# 1. Lấy access token
$tokens = Invoke-RestMethod -Method Post -Uri "$api/api/auth/token/" `
  -ContentType "application/json" `
  -Body (@{ username = "hataro"; password = "s3cret-pass" } | ConvertTo-Json)

# 2. Post comment kèm Bearer token
$headers = @{ Authorization = "Bearer $($tokens.access)" }
Invoke-RestMethod -Method Post -Uri "$api/api/tools/hataro-agent-kit/comments/" `
  -Headers $headers -ContentType "application/json" `
  -Body (@{ content = "Rất đáng tiền." } | ConvertTo-Json)
```

`curl`:

```bash
ACCESS=$(curl -s -X POST http://127.0.0.1:8000/api/auth/token/ \
  -H 'Content-Type: application/json' \
  -d '{"username":"hataro","password":"s3cret-pass"}' | jq -r .access)

curl -i -X POST http://127.0.0.1:8000/api/tools/hataro-agent-kit/comments/ \
  -H "Authorization: Bearer $ACCESS" \
  -H 'Content-Type: application/json' \
  -d '{"content":"Rất đáng tiền."}'
```

Xoá comment vừa tạo (dùng `id` trong response):

```bash
curl -i -X DELETE http://127.0.0.1:8000/api/tools/hataro-agent-kit/comments/16/ \
  -H "Authorization: Bearer $ACCESS"
```
