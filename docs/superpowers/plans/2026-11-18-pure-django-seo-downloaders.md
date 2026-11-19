# Pure Django SSR & 3 SEO Downloader Sites Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans and superpowers:test-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chuyển toàn bộ `hataro-web` sang kiến trúc thuần Django Server-Side Rendering (SSR) không dùng React/JS/TS, tích hợp 3 site tải đa phương tiện (`y2mate`, `snaptik`, `snapsound`) dùng chung nhân `yt-dlp` tối ưu SEO Quốc Tế (English mặc định + Tiếng Việt `/vi/`).

**Architecture:**
1. **`apps.downloader`**: Bao gồm cấu hình SEO/nội dung đa ngôn ngữ (`seo_catalog.py`), dịch vụ trích xuất & stream qua `yt-dlp` (`services.py`), middleware nhận diện multi-site qua Subdomain/Host (`middleware.py`), và các view SSR xử lý form trích xuất/tải file + sitemap riêng cho từng site (`views.py`).
2. **`apps.pages` (hoặc mở rộng `apps.tools` + `config.urls`)**: Render trực tiếp bằng Django Templates cho Trang chủ Portfolio (`/`, kèm SVG Pixel Matrix 96x96 của Hataro), Kho công cụ (`/tools/`), Chi tiết công cụ (`/tools/<slug>/`), Giới thiệu (`/about/`), Đăng nhập/Đăng ký/Hồ sơ (`/login/`, `/register/`, `/user-profile/`), Đổi giao diện Sáng/Tối (`/theme/toggle/`), `sitemap.xml` và `robots.txt`.

**Tech Stack:** Python 3.15, Django 6.1.2, `yt-dlp`, Pure HTML5 + CSS (Nothing OS / Water.css aesthetic), WhiteNoise.

**Spec:** `docs/superpowers/specs/2026-11-18-pure-django-seo-downloaders-design.md`

---

### Task 1: Xây dựng `apps.downloader` — SEO Catalog & `YtDlpService` (TDD)

**Files:**
- Create: `backend/apps/downloader/__init__.py`
- Create: `backend/apps/downloader/apps.py`
- Create: `backend/apps/downloader/seo_catalog.py`
- Create: `backend/apps/downloader/services.py`
- Create: `backend/apps/downloader/tests.py`

- [ ] **Step 1: Viết failing tests trong `backend/apps/downloader/tests.py`** kiểm tra:
  - Cấu hình SEO catalog cho 3 site (`y2mate`, `snaptik`, `snapsound`) ở cả 2 ngôn ngữ `en` (mặc định) và `vi`, bao gồm `title`, `meta_description`, `keywords`, `h1`, `features`, `steps`, `faqs`, và sinh JSON-LD (`WebApplication`, `HowTo`, `FAQPage`).
  - `YtDlpService.validate_url(url, site_key)` từ chối URL rỗng, giao thức không hợp lệ hoặc sai nền tảng, và chấp nhận URL YouTube/TikTok/SoundCloud hợp lệ.
  - `YtDlpService.extract_media(url, site_key)` gọi `yt_dlp.YoutubeDL.extract_info(url, download=False)` và chuẩn hóa danh sách `video_formats` (MP4/WebM kèm độ phân giải, dung lượng, nhãn `No Watermark`) và `audio_formats` (MP3/M4A/Opus kèm bitrate).
- [ ] **Step 2: Chạy test xác nhận FAIL**
- [ ] **Step 3: Hiện thực `seo_catalog.py` và `services.py`**
- [ ] **Step 4: Chạy test xác nhận PASS**

### Task 2: Xây dựng Multi-Site Views, Download Stream, Sitemap & Host Middleware cho `apps.downloader` (TDD)

**Files:**
- Create: `backend/apps/downloader/middleware.py`
- Create: `backend/apps/downloader/views.py`
- Create: `backend/apps/downloader/urls.py`
- Modify: `backend/apps/downloader/tests.py`

- [ ] **Step 1: Viết failing tests trong `backend/apps/downloader/tests.py`** kiểm tra:
  - Truy cập `/y2mate/`, `/snaptik/`, `/snapsound/` trả về 200 kèm HTML tiếng Anh chuẩn SEO (có `<title>`, `<meta name="description">`, `rel="canonical"`, `hreflang="en"`, `hreflang="vi"`, `hreflang="x-default"`, `application/ld+json`).
  - Truy cập `/vi/y2mate/`, `/vi/snaptik/`, `/vi/snapsound/` trả về 200 kèm HTML tiếng Việt chuẩn SEO.
  - Truy cập qua Subdomain `HTTP_HOST="y2mate.kaizan.io.vn"`, `snaptik.kaizan.io.vn`, `snapsound.kaizan.io.vn` tại `/` và `/vi/` tự động render đúng site tương ứng và `/sitemap.xml` trả về sitemap riêng của site đó.
  - Submit form `?url=https://www.youtube.com/watch?v=dQw4w9WgXcQ` hiển thị thông tin video, ảnh bìa và bảng link tải từng format.
  - Endpoint `/<site_key>/download/?url=...&format_id=...` kiểm tra và redirect/stream file tải về.
- [ ] **Step 2: Chạy test xác nhận FAIL**
- [ ] **Step 3: Hiện thực `middleware.py`, `views.py`, `urls.py` và template `templates/downloader/site.html`**
- [ ] **Step 4: Chạy test xác nhận PASS**

### Task 3: Chuyển toàn bộ giao diện Portfolio, Kho Công Cụ, Auth & Sitemap sang thuần Django SSR (TDD)

**Files:**
- Create: `backend/apps/tools/web_views.py`
- Create: `backend/apps/tools/logo_svg.py`
- Create: `backend/templates/base.html`
- Create: `backend/templates/portfolio/home.html`
- Create: `backend/templates/portfolio/tools_list.html`
- Create: `backend/templates/portfolio/tool_detail.html`
- Create: `backend/templates/portfolio/about.html`
- Create: `backend/templates/portfolio/auth.html`
- Create: `backend/templates/portfolio/profile.html`
- Create: `backend/static/css/style.css`
- Modify: `backend/config/settings.py`
- Modify: `backend/config/urls.py`
- Modify: `backend/apps/tools/tests.py`

- [ ] **Step 1: Viết failing tests cho các trang SSR Portfolio (`/`, `/tools/`, `/tools/<slug>/`, `/about/`, `/login/`, `/theme/toggle/`, `/sitemap.xml`, `/robots.txt`)**
- [ ] **Step 2: Chạy test xác nhận FAIL**
- [ ] **Step 3: Hiện thực `web_views.py`, `logo_svg.py`, `templates/...`, và `static/css/style.css` (không chứa bất kỳ file JS/TS nào)**
- [ ] **Step 4: Cập nhật `seed_tools.py` bổ sung 3 công cụ Y2Mate, SnapTik, SnapSound vào DB**
- [ ] **Step 5: Chạy toàn bộ test suite (`manage.py test`) xác nhận 100% PASS**
