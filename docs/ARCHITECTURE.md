# Kiến trúc `hataro-web`

Mô tả cách repo được lắp ráp thực tế, bám theo source. Tham chiếu endpoint chi tiết: `docs/API.md`.

---

## 1. Tổng quan

**Decoupled fullstack**: Django REST API + SPA React (Vite), hai tiến trình độc lập, không template Django nào phục vụ HTML cho SPA.

```mermaid
flowchart LR
    B[Browser / SPA] -->|dev 5173| V[Vite]
    B -->|prod 8081| N[Nginx]
    V -->|fetch cross-origin, CORS| D[Django /api]
    N -->|proxy_pass :8000| D
    N -->|frontend/dist| B
    D --> DB[(SQLite / Postgres)]
```

Dev: SPA fetch thẳng `http://127.0.0.1:8000` qua `API_BASE_URL` (`shared/api/client.ts`), không có Vite proxy. Prod: `API_BASE_URL` rỗng → same-origin `/api/...`.

---

## 2. Backend layering

`settings.py` chèn `backend/apps` vào `sys.path` (`BASE_DIR = Path(__file__).resolve().parent.parent`, `sys.path.insert(0, os.path.join(BASE_DIR, 'apps'))`), nên `apps/` là package top-level và app được import với tiền tố `apps.`:

| Nơi khai báo | Giá trị |
|---|---|
| `INSTALLED_APPS` | `"apps.accounts"`, `"apps.tools"` |
| `config/urls.py` | `include('apps.accounts.urls')`, `include('apps.tools.urls')` |
| `apps/tools/apps.py` / `seed_tools.py` | `name = 'apps.tools'` / `from apps.tools.models import ...` |
| import nội bộ | `from .models import Tool, ToolComment` |

`config/urls.py` gắn `handler400/403/404/500` từ `config/handlers.py` (JSON khi path bắt đầu `/api/`) và giữ shim `/api/products/...` → redirect `permanent` sang `/api/tools/...`.

Phân chia tầng trong `apps.tools`:

| Tầng | File | Trách nhiệm |
|---|---|---|
| HTTP / permission | `views.py`, `urls.py` | `ToolViewSet` (`ReadOnlyModelViewSet`, `lookup_field="slug"`), `@action`, `permission_classes` |
| Shape / validation | `serializers.py` | alias `name`←`title`, `statusType`←`status_type`, `linkText` theo `is_paid` |
| Business rules | `services.py` | cooldown, ownership, queryset tối ưu |
| Persistence | `models.py` | schema, `Meta.ordering`, sinh slug |

Ví dụ thật trong `services.py`:

- `ToolService.get_optimized_queryset()` dùng `prefetch_related("images", "specs", "changelogs", "comments__user")`; `list_tools(tag, is_paid)` thêm filter `tag__iexact` / `is_paid`.
- `CommentService.add_comment()` strip nội dung, từ chối rỗng, chặn nếu đã comment trong `COMMENT_COOLDOWN_SECONDS = 10` (ném `ValueError` → view trả `400 {"error": ...}`); `delete_comment()` chỉ cho chủ comment hoặc `user.is_staff` (sai thì `PermissionDenied` → 403).

`apps.accounts` lo đăng ký, JWT, hồ sơ, OAuth.

---

## 3. Data model

`apps.tools` dùng `django.contrib.auth.models.User` mặc định (không custom `AUTH_USER_MODEL`); `apps/accounts` mở rộng bằng `UserProfile` one-to-one.

```mermaid
erDiagram
    User ||--o| UserProfile : profile
    User ||--o{ ToolComment : product_comments
    Tool ||--o{ ToolImage : images
    Tool ||--o{ ToolSpec : specs
    Tool ||--o{ ToolChangelog : changelogs
    Tool ||--o{ ToolComment : comments
```

| Model | Field |
|---|---|
| `Tool` | `title`, `slug` (unique), `tag`, `status`, `status_type`, `is_paid`, `price`, `short_description`, `detailed_content`, `github_url`, `order`, `created_at`, `updated_at` |
| `ToolImage` / `ToolSpec` | `tool` FK, `order` và (`image_url`, `caption`) / (`spec_key`, `spec_value`) |
| `ToolChangelog` | `tool` FK, `version`, `notes`, `release_date` |
| `ToolComment` | `tool` FK, `user` FK, `content`, `created_at` |
| `UserProfile` | `user` O2O, `avatar_url`, `bio`, `display_name`, `date_of_birth`, `gender` |

- `Tool.slug` `blank=True`; `save()` `slugify(title)` rồi thử `slug`, `slug-1`, ... cho tới khi hết `IntegrityError` (mỗi lần thử bọc `transaction.atomic()`).
- `price` là `DecimalField(decimal_places=0)` nhưng serializer trả `IntegerField`. `status_type` ∈ `success`/`warning`/`neutral`; `status` là chuỗi tự do (`LIVE`, `BETA`, ...).
- Model con `ForeignKey(..., on_delete=CASCADE)`. Ordering: `Tool` `["order","-created_at"]`, images/specs `["order","id"]`, changelogs `["-release_date","-id"]`, comments `["-created_at"]`. `gender` là TextChoices `Gender`.
- Dữ liệu mẫu: `seed_tools` tạo user `hataro`, xoá `Tool` cũ (trừ `--no-flush`) rồi seed 8 dự án kèm spec/changelog/comment; `admin.py` đăng ký `Tool` với inline images/specs/changelogs.

---

## 4. Auth flow

`dj-rest-auth` (`TOKEN_MODEL=None`, `USE_JWT=True`, không cookie) + `simplejwt` + `allauth` (Google, GitHub). `SIMPLE_JWT`: access 1 ngày, refresh 7 ngày, `ROTATE_REFRESH_TOKENS=False`, header `Bearer`.

| Endpoint (`/api/auth/`) | View / Auth |
|---|---|
| `token/`, `token/refresh/` | `TokenObtainPairView`, `TokenRefreshView` (Public) |
| `register/` | `RegisterView` → `{user, tokens:{access, refresh}}` (Public) |
| `me/` | `CurrentUserView` GET/PATCH (`IsAuthenticated`) |
| `social/login/<provider>/` | `SocialLoginRedirectView` → 302 sang provider (Public) |
| `social/google/`, `social/github/` | `GoogleLogin`, `GitHubLogin` đổi `code` → JWT (Public) |

OAuth hai chặng: `SocialAuthButtons` mở `socialLoginUrl(provider)` = `GET /api/auth/social/login/<provider>/`; backend dựng URL authorize với `redirect_uri=SOCIAL_REDIRECT_URI`, `state=provider`. Provider quay về frontend route `/login/callback` (route của `SocialCallbackView`, khớp `SOCIAL_REDIRECT_URI`: mặc định `http://localhost:5173/login/callback`, production `https://kaizan.io.vn/login/callback`). View đọc `code` + `state` rồi `POST /api/auth/social/<provider>/`; `_SafeSocialLoginView` đồng bộ tên/email/avatar từ `SocialAccount.extra_data` vào `User`/`UserProfile` và trả JWT.

SPA lưu token trong `localStorage` (`features/auth/utils/authStorage.ts`: `saveSession` ghi `hataro_token`, `hataro_provider`, `hataro_profile`) và gửi qua `authHeaders` (`shared/api/client.ts`: `token ? { Authorization: \`Bearer ${token}\` } : {}`). `AuthProvider` đọc `localStorage` lúc mount, nghe event `hataro-auth` + `storage`. SPA chỉ giữ `access`, không dùng refresh token; gặp 401 thì `logout()` xoá session.

---

## 5. Frontend architecture

| Thư mục | Nội dung |
|---|---|
| `features/tools/` | `api/toolsApi.ts`, `views/{HomeView,AllToolsView,ToolDetailView}`, `components/*`, `utils/staticToolFallback.ts` |
| `features/hero/` | `components/{ConwayBox,RedirectBanner}`, `hooks/{useConwaySimulation,useQrRedirect}`, `constants/conwayConstants.ts` |
| `features/` khác | `auth/` (API, `AuthContext`, storage, view), `profile/`, `layout/` (Header/Nav/Menu/Footer), `about/` |
| `shared/` | chỉ thứ không biết domain: `api/client.ts`, `components/{Pagination,SocialIcon}`, `utils/text.ts` |
| `data/` | snapshot `tools.ts`/`social.ts`/`logoMatrix.ts`; `types/` là interface `ToolItem`, `ToolDetailItem`, `ToolCommentItem` |

`i18n/` là `i18next` với resource `vi`/`en` nhúng bundle, lựa chọn lưu ở `sessionStorage`. Mỗi feature export qua `index.ts`; logic gắn domain (tools API, auth storage, canvas engine) nằm trong `features/`.

**Routing + lazy chunking** — `App.tsx` dùng `BrowserRouter`; mọi view cấp trang đều `lazy()` và bọc trong một `<Suspense>` (`const HomeView = lazy(() => import('./features/tools/views/HomeView').then((m) => ({ default: m.HomeView })))`). Route: `/`, `/about`, `/tools`, `/projects`→`/tools`, `/login`, `/login/callback`, `/user-profile`, `/tools/:slug`, `/products/:slug`→`/tools`, `*`→`/`. Chỉ `Header`, `Footer`, `AuthProvider` ở bundle chính. Theme là state `App.tsx`, lưu `hataro_theme`, ghi vào `data-theme`.

**Canvas effects** — `ConwayBox` giữ `Uint8Array(96*96)` trong `gridRef` và `<canvas>` 384×384 (`GRID_SIZE = LOGO_GRID_SIZE = 96`, `CELL_SIZE = 4`):

- `useConwaySimulation`: engine Game of Life, tick khi đủ `TICK_INTERVAL = 85ms`; duyệt 8 ô lân cận với wrap-around `(x + dx + GRID_SIZE) % GRID_SIZE`, luật sống 2–3 / sinh 3. Hash trạng thái để phát hiện dao động; lặp lâu, dân số < 90 hoặc đủ 130 tick thì gieo lại `R_PENTOMINO`/`ACORN`/`GLIDER`/`LWSS`. `handleToggleMode()` chuyển Conway ↔ logo qua `animateSwarm`: particle trỏ tới ô `getLogoMatrix() > 90`, nội suy `ease = 1-(1-progress)^3` trong 550ms.
- `useQrRedirect`: khi có `redirectTarget`, tạo QR bằng `qrcode` (mức sửa lỗi cao nhất còn giữ `size <= 29`), scale module cho vừa `GRID_SIZE - 6`, `animateSwarm` 700ms sang QR, `setInterval` đếm ngược 10 → `window.open(url)` rồi tan về Conway. `redirectTarget` do `App.tsx` đặt trong `handleSelectTool` (click card ở `ShowcaseGrid`).

`paintAtPointer` cho phép vẽ tay (pointer down/drag); `getLogoMatrix()` giải Base64 một lần và cache.

**Dữ liệu tĩnh / fallback** — `App.tsx` hard-code `DEFAULT_TOOLS` (`data/tools.ts`) cho trang chủ `ShowcaseGrid`, không gọi API; chỉ `/tools` và `/tools/:slug` fetch. `ToolDetailView` lỗi thì gọi `buildStaticToolFallback(slug)`, dựng `ToolDetailItem` từ `DEFAULT_TOOLS` (specs từ `tech`/`tag`/`status`, một changelog giả, ảnh/comment rỗng); có fallback thì hiển thị, không có mới báo 404. `AllToolsView` không có fallback: lỗi → danh sách rỗng.

---

## 6. Config & môi trường

`settings.py` tự parse `backend/.env` (`_load_env_file`, bỏ qua dòng trống và dòng `#`) rồi `os.environ.setdefault(key, value.strip('"\''))`, nên env thật của container thắng file `.env`:

| Key | Default |
|---|---|
| `DJANGO_SECRET_KEY` / `DJANGO_DEBUG` | secret hard-code "insecure"; `"true"` → `DEBUG = True` |
| `DJANGO_ALLOWED_HOSTS` | `"*"` |
| `DATABASE_URL` | `sqlite:///<BASE_DIR>/db.sqlite3` |
| `CORS_ALLOW_ALL_ORIGINS` / `CORS_ALLOWED_ORIGINS` | `"true"` / `""` |
| `SOCIAL_REDIRECT_URI` / `GOOGLE_*` / `GITHUB_*` | `http://localhost:5173/login/callback` / `""` |

DB: `dj_database_url.parse(url, conn_max_age=600, conn_health_checks=True)` — chung đường cho SQLite và Postgres (`psycopg[binary]`). Static: `STATIC_ROOT = BASE_DIR/"staticfiles"`, storage `whitenoise.storage.CompressedStaticFilesStorage`, `WhiteNoiseMiddleware` ngay sau `SecurityMiddleware`. CORS: `CorsMiddleware` đứng đầu `MIDDLEWARE`.

Production (`deploy/hataro-web/run.sh`, Podman rootless): pod `hataro-web`, host port `8081` → container `80`. Build hai image từ repo root, chạy `migrate`, `seed_tools --no-signal`, rồi Django dưới gunicorn (`config.wsgi:application --bind 0.0.0.0:8000 --workers 2 --timeout 120`) và Nginx. Hai container chung network namespace pod nên Nginx tới được `127.0.0.1:8000`; volume `hataro-web-data` mount `/app/data`. Nginx: `location ~ ^/(api|admin|__debug__)/ { proxy_pass http://127.0.0.1:8000; }` và `location / { root /usr/share/nginx/html; try_files $uri $uri/ /index.html; }` (SPA fallback). `nginx/Dockerfile` multi-stage: `node:22-alpine` (`npm ci` + `npm run build`, `ARG VITE_API_BASE_URL=""`) rồi `nginx:alpine` copy `dist/` sang `/usr/share/nginx/html`. Cloudflare Tunnel trỏ `kaizan.io.vn` → `localhost:8081`.

---

## 7. Dev topology

Một `.venv` ở gốc repo do `uv` quản lý; `backend/requirements.txt` là nguồn dependency duy nhất (Docker cũng cài từ file này). `.\dev.ps1` (tuỳ chọn `-Backend`, `-Frontend`, `-Install`, `-Migrate`, `-NoCollect`):

1. `uv venv` + `uv pip install --python .venv\Scripts\python.exe -r backend\requirements.txt` nếu thiếu `.venv` hoặc có `-Install` (không gọi `pip` trực tiếp).
2. Chỉ cảnh báo nếu thiếu `backend/.env`; thiếu thì Django dùng SQLite `backend/db.sqlite3`.
3. `-Migrate` → `manage.py migrate --noinput`.
4. **Luôn** chạy `manage.py collectstatic --noinput` mỗi lần start, trừ `-NoCollect` (comment trong script: tránh lỗi CSS 404 quen thuộc).
5. `npm install` nếu thiếu `node_modules`.
6. `Start-Process` `runserver 127.0.0.1:8000` và `npm run dev` (Vite 5173); khối `finally` kill cả hai khi `Ctrl+C`.

---

## 8. Sai lệch và rủi ro đã kiểm chứng

| # | Quan sát | Nguồn |
|---|---|---|
| 1 | Prod chạy `python:3.14-slim`, dev dùng Python 3.15 | `django/Dockerfile:1` vs `__pycache__/*.cpython-315.pyc`, `README.md` |
| 2 | `django.env.example` thiếu `DATABASE_URL` dù settings hỗ trợ → chạy theo file mẫu thì dùng SQLite trong volume `/app/data` | `django.env.example`, `settings.py:131-140` |
| 3 | Không có Vite proxy; dev phụ thuộc `CORS_ALLOW_ALL_ORIGINS=true` | `vite.config.ts`, `settings.py:100-105` |
| 4 | `run.sh` gọi `seed_tools --no-signal` nhưng command không khai báo argument này; lỗi bị `\|\| true` nuốt → seed im lặng không chạy | `run.sh:39`, `seed_tools.py:230-235` |
| 5 | Nginx `alias /app/staticfiles/` và `/app/media/` trỏ path của container Django, không volume nào mount vào Nginx; Django image không chạy `collectstatic` | `nginx/default.conf:8-16`, `nginx/Dockerfile`, `django/Dockerfile` |
| 6 | SPA chỉ giữ `access` trong `localStorage`, không refresh → hết hạn sau 1 ngày phải đăng nhập lại | `authStorage.ts:27`, `CommentSection.tsx` (401 → logout) |
