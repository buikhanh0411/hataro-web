# Triển khai & vận hành `hataro-web`

Bám theo những gì repo đang có: một Pod, hai container (Nginx + Django/Gunicorn), cấu hình qua `django.env`, phía trước là Cloudflare Tunnel. Nguồn sự thật là `deploy/hataro-web/run.sh`.

| Đường dẫn | Vai trò |
|---|---|
| `deploy/hataro-web/run.sh` | Build/start/stop/logs/ps |
| `deploy/hataro-web/django/Dockerfile` | Image Django + Gunicorn |
| `deploy/hataro-web/nginx/Dockerfile` | Multi-stage build SPA, phục vụ bằng Nginx |
| `deploy/hataro-web/nginx/default.conf` | Routing Nginx |
| `deploy/hataro-web/django.env.example` | Mẫu biến môi trường |
| `.github/workflows/build.yml` | CI build & push image lên GHCR |

---

## 1. Yêu cầu hạ tầng

Script là **bash + Podman**, nhắm tới **Linux server** (comment trong `run.sh`: *"Podman rootless, Fedora Server"*). Không chạy trên Windows; dev local Windows dùng `dev.ps1` (`runserver 127.0.0.1:8000` + Vite `5173`).

Máy chủ cần: **Podman rootless**, **Cloudflare Tunnel** (`cloudflared`) trỏ `kaizan.io.vn` → `http://localhost:8081` (`deploy/README.md`), **domain** đã trỏ về Cloudflare, volume `hataro-web-data` (mount `/app/data`), và source repo trên server (build context là gốc repo).

CI push image lên `ghcr.io/buikhanh0411/hataro-web-django` / `hataro-web-nginx` (tag `latest` + `${{ github.sha }}`), nhưng `run.sh` **không** pull từ GHCR — luôn `podman build` tại chỗ. Khoảng trống hiện tại: chưa có bước deploy tự động.

---

## 2. Chuẩn bị cấu hình

```bash
cd deploy/hataro-web
cp django.env.example django.env
```

`run.sh` truyền **đường dẫn tương đối** `--env-file django.env` (không default, không biến override), nên phải `cd` vào `deploy/hataro-web`; file là **bắt buộc** — thiếu thì `podman run` fail ngay ở bước migrate. File bị `.gitignore` chặn bởi `*.env`.

| Biến | Giá trị mẫu | Ý nghĩa |
|---|---|---|
| `DJANGO_SECRET_KEY` | `thay-bang-chuoi-ngau-nhien-dai-50-ky-tu` | `SECRET_KEY`; thiếu thì settings rơi về key `django-insecure-…` hard-code |
| `DJANGO_DEBUG` | `false` | `DEBUG`; chỉ `true/1/yes` mới bật. Production phải `false` |
| `DJANGO_ALLOWED_HOSTS` | `kaizan.io.vn,localhost,127.0.0.1,192.168.1.15` | Cách nhau bởi dấu phẩy; vắng mặt thì mặc định `*` |
| `CORS_ALLOW_ALL_ORIGINS` | `true` | Cho mọi origin gọi API; nên `false` + khai báo `CORS_ALLOWED_ORIGINS` |
| `GOOGLE_CLIENT_ID` / `_SECRET` | rỗng | OAuth Google (`openid email profile`) |
| `GITHUB_CLIENT_ID` / `_SECRET` | rỗng | OAuth GitHub (`read:user user:email`) |
| `SOCIAL_REDIRECT_URI` | `https://kaizan.io.vn/login/callback` | `callback_url` của view social + `redirect_uri` gửi provider |

Settings còn đọc `CORS_ALLOWED_ORIGINS` (mặc định rỗng, chỉ dùng khi `CORS_ALLOW_ALL_ORIGINS=false`) và `DATABASE_URL` — cả hai **không có** trong mẫu.

**Database:** không khai báo `DATABASE_URL` thì Django dùng SQLite tại `/app/db.sqlite3` **trong container**, mà container `hataro-web-django` không có volume (`/app/data` mới được mount) → dữ liệu mất khi container bị tạo lại. Cho production, thêm vào `django.env` (driver `psycopg[binary]` đã có trong `requirements.txt`):

```bash
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DBNAME
```

Supabase dùng cùng định dạng Postgres (user dạng `postgres.<project-ref>`, cần URL-encode ký tự đặc biệt). Settings parse bằng `dj_database_url.parse(..., conn_max_age=600, conn_health_checks=True)` → cân nhắc giới hạn connection/pooler.

---

## 3. Build & chạy

`run.sh` nhận đúng một tham số, không có flag: `build`, `start`, `stop`, `logs`, `ps`; thiếu/sai → in usage và `exit 1`.

| Biến cố định | Giá trị |
|---|---|
| `POD` | `hataro-web` |
| `NGINX_IMG` / `DJANGO_IMG` | `hataro-web-nginx` / `hataro-web-django` |
| `VOL` | `hataro-web-data` |
| `HOST_PORT` | `${HOST_PORT:-8081}` |

```bash
./run.sh build   # podman build -f django/Dockerfile, rồi -f nginx/Dockerfile, context là gốc repo
./run.sh start   # tạo volume + pod, migrate, seed, chạy Django rồi Nginx
./run.sh stop    # podman pod stop + rm
./run.sh logs    # podman logs --tail 100 -f hataro-web-django
./run.sh ps      # podman pod ps --filter name=hataro-web
```

**Image Django** (`python:3.14-slim`): cài `requirements.txt` + `gunicorn`, copy `backend/` vào `/app`, tạo `/app/staticfiles` và `/app/media`, `EXPOSE 8000`.

**Image Nginx** (multi-stage): stage `node:22-alpine` chạy `npm ci` rồi `npm run build` (`tsc -b && vite build`) trong `frontend/`; stage `nginx:alpine` copy `default.conf` và `dist/` vào `/usr/share/nginx/html/`, `EXPOSE 80`. Có `ARG VITE_API_BASE_URL` (mặc định rỗng) nhưng `run.sh` không truyền `--build-arg` → SPA gọi `/api/...` same-origin nhờ fallback `import.meta.env.PROD` trong `shared/api/client.ts`. Rebuild image Nginx mỗi khi sửa frontend.

```
host :8081 ──► Pod hataro-web
                 ├── hataro-web-nginx  :80    (pod publish ${HOST_PORT}:80)
                 └── hataro-web-django :8000  (không publish; Nginx gọi 127.0.0.1:8000)
```

Chỉ cổng 80 của Nginx publish ra host tại **8081**; Gunicorn `8000` không lộ ra ngoài. Volume `hataro-web-data` mount `/app/data` cho cả ba lệnh `podman run` nhưng không code nào đọc — hiện chỉ là chỗ dành sẵn.

```bash
cd deploy/hataro-web
cp django.env.example django.env   # sửa SECRET_KEY, ALLOWED_HOSTS, SOCIAL_REDIRECT_URI, thêm DATABASE_URL
./run.sh build && ./run.sh start
curl -I http://localhost:8081/
```

---

## 4. Nginx routing

`default.conf`: một `server`, `listen 80`, `server_name _`, `client_max_body_size 20M`.

| Location | Hành vi |
|---|---|
| `/static/` | `alias /app/staticfiles/`, `expires 30d`, `Cache-Control: public, immutable` |
| `/media/` | `alias /app/media/` |
| `~ ^/(api\|admin\|__debug__)/` | `proxy_pass http://127.0.0.1:8000;` + `Host`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host`, `proxy_redirect off` |
| `/` | `root /usr/share/nginx/html; index index.html; try_files $uri $uri/ /index.html;` |

`/api/...` và `/admin/...` luôn qua Django (`/api/products/...` vẫn redirect 301 sang `/api/tools/...`); path khác trả `index.html` cho React Router. Container Nginx **không** mount/copy `/app/staticfiles` hay `/app/media`, nên hai alias kia trỏ vào thư mục không tồn tại trong image → `/static/` và `/media/` trả 404 của Nginx; admin static vì thế chưa có style.

---

## 5. Migration & seed

`start` chạy hai lệnh one-shot (`--rm`, cùng pod/env/volume) **trước** khi dựng container Django:

```bash
podman run --rm --pod hataro-web --name hataro-web-django-migrate \
    --env-file django.env -v hataro-web-data:/app/data \
    hataro-web-django sh -c "cd /app && python manage.py migrate --noinput"

podman run --rm --pod hataro-web --name hataro-web-django-seed \
    --env-file django.env -v hataro-web-data:/app/data \
    hataro-web-django sh -c "cd /app && python manage.py seed_tools --no-flush 2>/dev/null || true"
```

`seed_tools` chỉ định nghĩa `--no-flush`: nếu `Tool` đã có dữ liệu thì in thông báo và bỏ qua; nếu chưa có thì tạo superuser `hataro` (mật khẩu `admin123` khi user chưa có mật khẩu dùng được) rồi seed.

> ⚠️ Lệnh seed kết thúc bằng `2>/dev/null || true` nên **mọi lỗi bị nuốt im lặng**. Trước đây script truyền `--no-signal` — flag không tồn tại — Django thoát "unrecognized arguments", stderr bị chặn, `|| true` che mất, seed không bao giờ chạy mà không có dấu hiệu. Đã sửa thành `--no-flush`. Sửa flag về sau thì phải chạy seed tay để thấy output thật (mục 7).

Sau đó mới start:

```bash
podman run -d --pod hataro-web --name hataro-web-django \
    --env-file django.env -v hataro-web-data:/app/data hataro-web-django \
    sh -c "cd /app && gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 2 --timeout 120"
podman run -d --pod hataro-web --name hataro-web-nginx hataro-web-nginx
```

---

## 6. HTTPS / domain

TLS do Cloudflare lo, trong Pod chỉ có HTTP. Khi đổi domain:

1. **`DJANGO_ALLOWED_HOSTS`** chứa domain thật, không scheme, không port; sai → 400.
2. **`SOCIAL_REDIRECT_URI`** phải khớp **chính xác** URL provider chấp nhận, vd `https://kaizan.io.vn/login/callback`. Giá trị này dùng ở `callback_url` của `GoogleLogin`/`GitHubLogin` và tham số `redirect_uri` của `SocialLoginRedirectView`. Route `/login/callback` có trong `App.tsx` nên Nginx trả `index.html`. Mặc định `http://localhost:5173/login/callback` là sai cho production.
3. Đăng ký cùng URI đó ở Google Cloud Console / GitHub OAuth App.
4. **CORS**: production same-origin nên không cần; để `CORS_ALLOW_ALL_ORIGINS=false` + `CORS_ALLOWED_ORIGINS=https://kaizan.io.vn` (có scheme, không `/` cuối).
5. `settings.py` **không** có `CSRF_TRUSTED_ORIGINS`/`SECURE_PROXY_SSL_HEADER`, nên `X-Forwarded-Proto` do Nginx gửi bị bỏ qua và Django luôn thấy HTTP. Với JWT header thì chưa ảnh hưởng, nhưng form/session cho `/admin/` trên HTTPS cần thêm `CSRF_TRUSTED_ORIGINS`.

Env chỉ đọc lúc tạo container → sửa xong phải `./run.sh stop && ./run.sh start`.

---

## 7. Vận hành

```bash
cd deploy/hataro-web
./run.sh logs                    # tail 100 + follow log Django
./run.sh ps                      # trạng thái pod
podman logs hataro-web-nginx     # log Nginx (404/502)
```

Rebuild sau khi sửa code — không có `restart`, và `start` không thay container đang chạy nên **luôn stop trước**:

```bash
./run.sh build && ./run.sh stop && ./run.sh start
```

Rebuild chỉ cần khi đổi frontend, `backend/`, `requirements.txt` hoặc `default.conf`; đổi `django.env` chỉ cần stop/start. `stop` xoá pod nhưng giữ volume.

Lệnh one-shot trong container đang chạy (`podman exec`, env đã có sẵn):

```bash
podman exec -it hataro-web-django sh -c "cd /app && python manage.py createsuperuser"
podman exec -it hataro-web-django sh -c "cd /app && python manage.py collectstatic --noinput"
podman exec -it hataro-web-django sh -c "cd /app && python manage.py seed_tools --no-flush"   # xem output thật
podman exec -it hataro-web-django sh -c "cd /app && python manage.py shell -c 'from apps.tools.models import Tool; print(Tool.objects.count())'"
```

---

## 8. Sự cố thường gặp

| Triệu chứng | Nguyên nhân theo cấu hình hiện tại | Xử lý |
|---|---|---|
| `/static/...` 404, admin mất CSS | Nginx `alias /app/staticfiles/` nhưng không mount/copy thư mục này; `run.sh` không chạy `collectstatic` | `collectstatic` trong container rồi `podman cp`/mount sang Nginx, hoặc bỏ location `/static/` để WhiteNoise phục vụ |
| 400 / `DisallowedHost` | `DJANGO_ALLOWED_HOSTS` thiếu domain, hoặc có `https://` / port | Sửa `django.env`, `./run.sh stop && ./run.sh start` |
| SPA bị CORS blocked | `CORS_ALLOW_ALL_ORIGINS=false` mà `CORS_ALLOWED_ORIGINS` rỗng/sai (thiếu scheme) | Khai báo origin đầy đủ, restart |
| `redirect_uri_mismatch` | `SOCIAL_REDIRECT_URI` khác console, hoặc vẫn là `localhost:5173` | Đặt đúng `https://<domain>/login/callback` ở env và console |
| Migrate lỗi, hoặc 502 từ Nginx | `DATABASE_URL` sai/hết hạn/không cho kết nối; bỏ trống thì DB nằm trong container và mất khi tạo lại | Kiểm tra `DATABASE_URL`, xem `./run.sh logs`, đếm `Tool` để xác nhận |
| `start` báo pod/container name đã dùng | Chạy `start` khi pod cũ còn | `./run.sh stop` rồi `./run.sh start` |
| Seed "xong" nhưng DB trống | Lỗi bị nuốt bởi `2>/dev/null \|\| true` | Chạy `seed_tools --no-flush` tay để xem lỗi thật |
| Deploy xong vẫn là bản cũ | Chưa rebuild image Nginx (SPA nằm trong image, không mount) | `./run.sh build && ./run.sh stop && ./run.sh start` |

---

## Khoảng trống hiện tại

Không có deploy/rollback tự động (CI chỉ push image), không backup cho DB/media/`/app/data`, không healthcheck hay `--restart` policy, không giám sát, không luân chuyển log. Admin static chưa phục vụ được qua Nginx. Chưa có `SECURE_*`/`CSRF_TRUSTED_ORIGINS`.
