# Deployment — hataro-web

Pure Django SSR. Một pod Podman gồm 2 container: **Nginx** (port host 8081) và **Django/Gunicorn** (port 8000 trong pod). Cloudflare Tunnel trỏ `kaizan.io.vn` và các subdomain downloader về `localhost:8081`.

```
Cloudflare Tunnel
      │
      ▼
localhost:8081 → Nginx :80 ──┬── /static/ → /app/staticfiles/
                             └── /        → Django :8000 (Gunicorn)
                                                 │
                                                 └── yt-dlp → CDN nguồn
```

---

## 1. Yêu cầu môi trường

| Thành phần | Phiên bản | Ghi chú |
|---|---|---|
| Python | 3.14 | Dockerfile dùng `python:3.14-slim` |
| yt-dlp | `2026.10.26` | pin trong `requirements.txt` |
| **ffmpeg** | bất kỳ | **Bắt buộc** để merge video+audio 1080p+ và convert MP3 (đã được cài sẵn trong `deploy/hataro-web/django/Dockerfile`) |
| Podman | rootless | trên Fedora Server |

### ffmpeg — điểm dễ bỏ sót nhất

Trên YouTube, hầu hết các stream 1080p, 2K, 4K đều là **video-only** (`acodec == "none"`). `apps/downloader/streaming.py` dùng `ffmpeg -c copy` (`merge_response()`) để ghép trực tiếp URL video và URL audio thành fragmented MP4 / WebM ngay trên luồng stdout (`pipe:1`) mà không cần tạo file tạm trên đĩa. Nếu thiếu `ffmpeg` (`shutil.which("ffmpeg")` trả `None`), server sẽ fallback về plain proxy và file tải về ở 1080p+ sẽ không có tiếng.

`deploy/hataro-web/django/Dockerfile` đã cài sẵn `ffmpeg`:

```dockerfile
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
```

Kiểm tra trong container:

```bash
podman exec hataro-web-django ffmpeg -version
```

---

## 2. Biến môi trường

Copy `deploy/hataro-web/django.env.example` → `deploy/hataro-web/django.env` rồi điền giá trị thật. File này được truyền vào container bằng `--env-file`.

| Biến | Bắt buộc | Mặc định | Ý nghĩa |
|---|---|---|---|
| `DJANGO_SECRET_KEY` | ✅ production | insecure key hardcode trong settings | Đổi thành chuỗi ngẫu nhiên ≥50 ký tự. Key mặc định chỉ dùng cho dev. |
| `DJANGO_DEBUG` | ✅ production phải `false` | `true` | `false` sẽ tắt traceback chi tiết và bật các security header. |
| `DJANGO_ALLOWED_HOSTS` | ✅ | `*` | Danh sách host, phân tách bởi dấu phẩy. Xem mục 5. |
| `DATABASE_URL` | không | SQLite `db.sqlite3` | `postgresql://user:pass@host:5432/db` (psycopg). Bỏ trống → fallback SQLite. |
| `CORS_ALLOW_ALL_ORIGINS` | không | `true` | Đặt `false` khi chỉ phục vụ 1 domain và khai báo `CORS_ALLOWED_ORIGINS`. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | không | trống | OAuth Google qua django-allauth. Để trống nếu chưa dùng social login. |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | không | trống | OAuth GitHub. |
| `SOCIAL_REDIRECT_URI` | không | `http://localhost:5173/login/callback` (trong `settings.py`; `django.env.example` đặt `https://kaizan.io.vn/login/callback`) | Phải khớp **chính xác** với redirect URI khai báo ở Google/GitHub console, nếu không OAuth trả `redirect_uri_mismatch`. |

Sinh secret key:

```bash
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

---

## 3. Bẫy WhiteNoise: CSS trả 404

**Đây là lỗi đã gặp thật khi dev.** `STATICFILES_STORAGE` là `whitenoise.storage.CompressedStaticFilesStorage`, nên WhiteNoise phục vụ file từ `STATIC_ROOT` (`staticfiles/`), **không** phải `static/`.

Thêm file CSS vào `static/` mà không collectstatic → trình duyệt nhận 404, trang hiện không style.

Luôn chạy trước khi chạy server (hoặc dùng `.\dev.ps1` ở thư mục gốc):

```powershell
.\.venv\Scripts\python.exe manage.py collectstatic --noinput
```

Dockerfile đã làm bước này lúc build (`python manage.py collectstatic --noinput`), nhưng khi chạy `runserver` trên máy dev thì phải tự chạy.

Nếu CSS vẫn 404 sau khi collectstatic: hard refresh (`Ctrl+Shift+R`) — trình duyệt cache response 404 cũ.

---

## 4. Build & chạy (Ubuntu — Docker Compose + Cloudflare Tunnel)

Dành cho server Ubuntu 22.04 / 24.04 dùng Docker Engine + Docker Compose plugin (`deploy/docker/`):

```bash
# 1. Cài đặt lần đầu trên Ubuntu (cài Docker, tạo deploy/docker/.env kèm SECRET_KEY)
chmod +x deploy/docker/setup-ubuntu.sh deploy/docker/update.sh
./deploy/docker/setup-ubuntu.sh

# 2. Chỉnh cấu hình thật trong deploy/docker/.env
#    - Nếu chạy cloudflared ngay trong Docker: điền CLOUDFLARE_TUNNEL_TOKEN
#      và trong Cloudflare Zero Trust Dashboard trỏ Public Hostname về http://nginx:80
#    - Nếu chạy cloudflared trên host: để trống CLOUDFLARE_TUNNEL_TOKEN
#      và trỏ về http://127.0.0.1:8081

# 3. Deploy / cập nhật production mỗi lần có code mới
./deploy/docker/update.sh
```

Các tuỳ chọn của `deploy/docker/update.sh`:
- `--branch <name>`: đổi nhánh git (mặc định `master`)
- `--no-pull`: bỏ qua `git pull`, deploy trực tiếp từ working tree hiện tại
- `--build`: build image cục bộ thay vì pull từ GHCR
- `--no-cache`: rebuild sạch không dùng cache (tự bật `--build`, nên dùng khi nâng cấp `yt-dlp`)
- `--with-tunnel` / `--no-tunnel`: bật/tắt container `cloudflared` (mặc định tự bật nếu `CLOUDFLARE_TUNNEL_TOKEN` có giá trị)

`update.sh` tự động: kiểm tra `.env` → `git pull --ff-only` → backup SQLite vào `deploy/docker/backups/` (giữ 7 bản gần nhất) → pull image mới nhất từ GHCR (hoặc build local) → `migrate` → `seed_tools` → `docker compose up -d --remove-orphans` → kiểm tra HTTP 200 `/robots.txt` và `ffmpeg` → dọn image cũ.

### CI/CD tự động (GitHub Actions)

Workflow `.github/workflows/build.yml` tự động chạy:
1. **CI (`test`)** (mỗi `push` / `pull_request` vào `master`): cài Python 3.14, chạy `manage.py check`, `makemigrations --check --dry-run`, `manage.py test`.
2. **Build & Push GHCR (`build`)**: đẩy image mới lên `ghcr.io/buikhanh0411/hataro-web-django:latest` và `hataro-web-nginx:latest`.
3. **CD (`deploy`)** (sau khi build xong): SSH vào server Ubuntu và gọi `./deploy/docker/update.sh --branch master` để pull image mới từ GHCR, migrate và restart.

Cấu hình GitHub Repository Secrets (**Settings → Secrets and variables → Actions**):

| Secret | Bắt buộc | Ghi chú |
|---|---|---|
| `SSH_HOST` | ✅ | IP hoặc domain SSH tới server Ubuntu |
| `SSH_USER` | ✅ | User Ubuntu (đã nằm trong group `docker`) |
| `SSH_KEY` | ✅ | Private SSH key (khớp với `~/.ssh/authorized_keys` trên server) |
| `SSH_PORT` | không | Mặc định `22` |
| `DEPLOY_DIR` | không | Đường dẫn repo trên server, mặc định `~/hataro-web` |

---

## 4b. Build & chạy (Podman — Fedora Server)

```bash
cd deploy/hataro-web

# Build cả 2 image
./run.sh build

# Start pod (migrate → seed → gunicorn → nginx)
./run.sh start

# Xem log Django
./run.sh logs

# Trạng thái pod
./run.sh ps

# Dừng và xoá pod
./run.sh stop
```

`run.sh start` thực hiện tuần tự:

1. `podman volume create hataro-web-data`
2. `podman pod create --name hataro-web --publish 8081:80`
3. Container one-shot: `python manage.py migrate --noinput`
4. Container one-shot: `python manage.py seed_tools --no-signal` (lỗi bị bỏ qua)
5. Container nền: `gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 2 --timeout 120`
6. Container nền: Nginx

`--timeout 120` là cần thiết: một request extract playlist dài có thể mất 60–90 giây.

### Nginx

`deploy/hataro-web/nginx/default.conf` có 3 location:

| Location | Trỏ tới | Ghi chú |
|---|---|---|
| `/static/` | `alias /app/staticfiles/` | cache `30d`, `immutable` |
| `/media/` | `alias /app/media/` | upload người dùng |
| `/` | `proxy_pass http://127.0.0.1:8000` | toàn bộ SSR |

`proxy_set_header Host $host` **bắt buộc** — middleware `MultiSiteHostMiddleware` đọc `Host` để biết đang phục vụ subdomain nào. Thiếu header này, mọi subdomain sẽ trả về site mặc định.

---

## 5. ALLOWED_HOSTS & subdomain

Settings luôn append sẵn những host sau (bất kể env):

```
.kaizan.io.vn, .hataro.site, kaizan.io.vn, hataro.site, localhost, 127.0.0.1, testserver
```

`.kaizan.io.vn` (có dấu chấm đầu) là wildcard Django — khớp mọi subdomain. Nhờ vậy `y2mate.kaizan.io.vn`, `snaptik.kaizan.io.vn`, `snapsound.kaizan.io.vn` hoạt động mà không cần khai báo từng cái.

Nếu dùng domain khác, thêm vào `DJANGO_ALLOWED_HOSTS`:

```env
DJANGO_ALLOWED_HOSTS=example.com,.example.com,www.example.com
```

---

## 6. Cloudflare Tunnel

Tunnel hiện chỉ cần **một** ingress rule trỏ về `localhost:8081`, rồi thêm DNS record cho từng subdomain.

`~/.cloudflared/config.yml`:

```yaml
tunnel: <tunnel-id>
credentials-file: /home/<user>/.cloudflared/<tunnel-id>.json

ingress:
  - hostname: kaizan.io.vn
    service: http://localhost:8081
  - hostname: www.kaizan.io.vn
    service: http://localhost:8081
  - hostname: y2mate.kaizan.io.vn
    service: http://localhost:8081
  - hostname: snaptik.kaizan.io.vn
    service: http://localhost:8081
  - hostname: snapsound.kaizan.io.vn
    service: http://localhost:8081
  - service: http_status:404
```

Tạo DNS record:

```bash
cloudflared tunnel route dns <tunnel-id> y2mate.kaizan.io.vn
cloudflared tunnel route dns <tunnel-id> snaptik.kaizan.io.vn
cloudflared tunnel route dns <tunnel-id> snapsound.kaizan.io.vn
```

Cloudflare đã tự lo HTTPS. Nginx chỉ listen port 80 — **không** cần cert trên máy chủ.

Sau khi thêm subdomain, kiểm tra middleware nhận đúng host:

```bash
curl -s https://snaptik.kaizan.io.vn/ | grep -o '<title>[^<]*</title>'
# → <title>SnapTik — TikTok Downloader | ...</title>
```

---

## 7. Checklist go-live

- [ ] `DJANGO_DEBUG=false`
- [ ] `DJANGO_SECRET_KEY` là chuỗi ngẫu nhiên mới, không phải key trong repo
- [ ] `DJANGO_ALLOWED_HOSTS` có domain thật + wildcard subdomain
- [ ] `DATABASE_URL` trỏ Postgres production (hoặc chấp nhận SQLite trong volume)
- [ ] `./run.sh start` đã chạy → `migrate` không lỗi
- [ ] `collectstatic` đã chạy (nằm trong Dockerfile build)
- [ ] ffmpeg có trong image: `podman exec hataro-web-django ffmpeg -version`
- [ ] `curl -I https://kaizan.io.vn/static/css/style.css` → `200`
- [ ] `curl https://kaizan.io.vn/robots.txt` → có 4 dòng `Sitemap:`
- [ ] `curl https://y2mate.kaizan.io.vn/sitemap.xml` → XML hợp lệ
- [ ] Submit sitemap vào Google Search Console cho **từng** domain (4 property riêng: kaizan, y2mate, snaptik, snapsound)
- [ ] Kiểm tra Rich Results: https://search.google.com/test/rich-results với URL từng site (mong đợi `WebApplication` + `HowTo` + `FAQPage`)
- [ ] `python manage.py createsuperuser` để vào `/admin/`

---

## 8. Troubleshooting

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| CSS 404, trang trắng không style | Chưa `collectstatic` (WhiteNoise đọc `staticfiles/`) | `manage.py collectstatic --noinput` rồi hard refresh |
| Subdomain trả về site mặc định | Nginx thiếu `proxy_set_header Host $host`; hoặc DNS record chưa tạo | Kiểm tra `default.conf` + `cloudflared tunnel route dns` |
| SoundCloud báo `404 Track not found` với link còn sống | `client_id` trong cache yt-dlp đã hết hạn / bị thu hồi | Xoá cache: `%LOCALAPPDATA%\yt-dlp\cache\` (Windows) hoặc `~/.cache/yt-dlp/` (Linux), rồi request lại |
| YouTube báo `Sign in to confirm you're not a bot` | IP server bị YouTube gắn cờ | Dùng cookies: thêm `"cookiefile": "/app/cookies.txt"` vào opts trong `YtDlpService._run_ytdlp`; hoặc đổi IP egress |
| Chỉ tải được 360p/720p, không có 1080p | Thiếu ffmpeg nên không merge được video+audio | Cài ffmpeg vào image (mục 1) |
| `You have requested merging... ffmpeg is not installed` | Như trên | Như trên |
| Gunicorn timeout khi dán playlist dài | Playlist lớn, `--timeout` thấp | Giữ `--timeout 120`; với playlist rất lớn, VIP sẽ chậm hơn |
| `Invalid HTTP_HOST header` | Host không có trong `ALLOWED_HOSTS` | Thêm domain vào `DJANGO_ALLOWED_HOSTS` |
| OAuth `redirect_uri_mismatch` | `SOCIAL_REDIRECT_URI` lệch với console | Sửa cho khớp tuyệt đối, kể cả dấu `/` cuối |
