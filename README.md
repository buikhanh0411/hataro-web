# Hataro Web

Portfolio cá nhân + catalog công cụ (showcase, chi tiết, bình luận, thanh toán demo) theo kiến trúc **decoupled fullstack**: Django REST API ở backend và SPA React ở frontend.

---

## Kiến trúc

| Thành phần | Stack | Cổng dev |
|---|---|---|
| `backend/` | Django **6.1.2** + Django REST Framework **3.18.3** (Python **3.15**, venv ở `.venv`) | `http://127.0.0.1:8000` |
| `frontend/` | Vite **6** + React **19** + TypeScript + Tailwind CSS **v4** | `http://localhost:5173` |

Hai tiến trình độc lập. **Vite không cấu hình proxy**: frontend gọi API cross-origin qua biến `VITE_API_BASE_URL`, mặc định `http://127.0.0.1:8000` khi dev (`frontend/src/shared/api/client.ts`). Ở production, bản build được phục vụ same-origin qua Nginx nên base URL là rỗng và `/api` được proxy sang Django. Phía Django, `CORS_ALLOW_ALL_ORIGINS` mặc định `true`.

---

## Chạy môi trường dev

Yêu cầu: **`uv`** (quản lý Python) và **Node.js 20+** kèm npm.

```powershell
# Từ thư mục gốc repo
.\dev.ps1
```

Script khởi động **cả hai** tiến trình; `Ctrl+C` dừng cả hai.

| Option | Tác dụng |
|---|---|
| `-Backend` | Chỉ chạy Django |
| `-Frontend` | Chỉ chạy Vite |
| `-Install` | Cài/refresh dependencies (`uv pip install`, `npm install`) |
| `-Migrate` | Chạy `migrate` trước khi serve |
| `-NoCollect` | Bỏ qua `collectstatic` |

Script tự: tạo/kiểm tra `.venv` ở gốc repo, cài `backend/requirements.txt` khi cần, chạy `collectstatic --noinput` mỗi lần start (tránh lỗi CSS 404 quen thuộc), rồi chạy `runserver 127.0.0.1:8000` và `npm run dev` (tự `npm install` nếu thiếu `node_modules`).

Script **không** copy `backend/.env.example` sang `backend/.env`, vì file mẫu trỏ `DATABASE_URL` vào Postgres/Supabase. Không có `.env` thì Django dùng SQLite local tại `backend/db.sqlite3`.

### Chạy thủ công

```powershell
# Terminal 1 — backend
uv pip install --python .\.venv\Scripts\python.exe -r backend\requirements.txt
.\.venv\Scripts\python.exe backend\manage.py migrate
.\.venv\Scripts\python.exe backend\manage.py collectstatic --noinput
.\.venv\Scripts\python.exe backend\manage.py runserver 127.0.0.1:8000

# Terminal 2 — frontend
cd frontend
npm install
npm run dev
```

> **Đừng chạy `uv sync`.** Repo không khai báo dependency của app trong `pyproject`, nên `uv sync` có thể gỡ mất môi trường. Nguồn sự thật là `backend/requirements.txt`; luôn dùng `uv pip install -r`.

Tạo tài khoản admin: `.\.venv\Scripts\python.exe backend\manage.py createsuperuser` → `http://127.0.0.1:8000/admin/`.

---

## Tính năng

- **Trang chủ**: mô phỏng Conway Game of Life lưới **96x96** (`features/hero`) và hiệu ứng hạt tụ thành QrCode để chuyển hướng.
- **Catalog công cụ**: danh sách + trang chi tiết, gallery ảnh, bảng spec, tabs (nội dung / changelog), bình luận (yêu cầu JWT), modal thanh toán, lọc theo tag và tìm kiếm, phân trang.
- **Auth**: `django-allauth` + `dj-rest-auth` + SimpleJWT, kèm đăng nhập mạng xã hội Google / GitHub (redirect qua `SOCIAL_REDIRECT_URI`).

### Cấu trúc frontend

Frontend theo hướng **feature-sliced**:

```
frontend/src/
├── features/
│   ├── auth/       # form, context, social callback, api
│   ├── tools/      # list, detail, gallery, comments, checkout
│   ├── hero/       # Conway canvas, QR redirect
│   ├── profile/    # trang hồ sơ người dùng
│   ├── layout/     # header, footer, nav
│   └── about/
├── shared/         # api client, components, utils
├── data/           # dữ liệu tĩnh dự phòng
└── i18n/
```

---

## API

| Method | Endpoint | Ghi chú |
|---|---|---|
| `GET` | `/api/tools/` | Danh sách (phân trang, `?tag=`, `?is_paid=`, `?search=`, `?ordering=`) |
| `GET` | `/api/tools/tags/` | Danh sách tag |
| `GET` | `/api/tools/<slug>/` | Chi tiết công cụ (kèm `images`, `specs`, `changelogs`, `comments`) |
| `POST` | `/api/tools/<slug>/comments/` | Thêm bình luận (**JWT**) |
| `DELETE` | `/api/tools/<slug>/comments/<id>/` | Xoá bình luận (**JWT**) |
| `POST` | `/api/auth/token/` | Lấy access/refresh token |
| `POST` | `/api/auth/token/refresh/` | Refresh token |
| `POST` | `/api/auth/register/` | Đăng ký |
| `GET`/`PATCH` | `/api/auth/me/` | Hồ sơ người dùng hiện tại |
| `GET` | `/api/auth/social/login/<provider>/` | Redirect sang OAuth provider |
| `POST` | `/api/auth/social/<provider>/` | Đổi OAuth code lấy JWT |
| — | `/admin/` | Django admin |

`provider` hiện hỗ trợ `google` và `github`. `/api/products/...` được redirect 301 sang `/api/tools/...` để giữ tương thích.

---

## Test & build

```powershell
# Backend — phải truyền app label, `manage.py test` trơn sẽ tìm ra 0 test
.\.venv\Scripts\python.exe backend\manage.py test apps

# Frontend
cd frontend
npx tsc -b        # typecheck
npm test          # kiểm tra toàn vẹn dữ liệu (tsx src/data.verify.ts)
npm run build     # build ra frontend/dist
```

---

## Deploy

Podman rootless, mỗi site là một pod (`deploy/hataro-web/run.sh`):

- **Nginx** phục vụ `frontend/dist` và proxy `/(api|admin)/` sang Django (Gunicorn); `run.sh` chạy `migrate` trước khi start. Port host mặc định `8081`.
- **Cấu hình** đọc từ `django.env` (mẫu: `deploy/hataro-web/django.env.example`): `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `CORS_*`, OAuth keys, `SOCIAL_REDIRECT_URI`. `DATABASE_URL` được thêm khi cần trỏ ra Postgres.
- **Cloudflare Tunnel** trỏ domain vào `localhost:8081`.

---

## Tài liệu

- [`frontend/README.md`](frontend/README.md) — chi tiết kiến trúc frontend, canvas Conway, theming.
- [`docs/superpowers/specs/`](docs/superpowers/specs/) — bản thiết kế (showcase, store/products, feature-sliced).
- [`docs/superpowers/plans/`](docs/superpowers/plans/) — kế hoạch triển khai tương ứng.
- [`deploy/README.md`](deploy/README.md) — ghi chú hạ tầng / tunnel.
