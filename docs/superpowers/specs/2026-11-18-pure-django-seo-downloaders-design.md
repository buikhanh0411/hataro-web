# Thiết Kế: Pure Django SSR & Hệ Sinh Thái 3 Site Downloader (`yt-dlp`) Chuẩn SEO Quốc Tế

## 1. Mục tiêu (Intent & Why)
- **Xoá bỏ hoàn toàn React / JS / TS (`frontend/`)**: Chuyển toàn bộ dự án `hataro-web` sang kiến trúc thuần **Django Server-Side Rendering (SSR)** kiểu WordPress — mọi trang đều trả về HTML/CSS hoàn chỉnh ngay từ server, không phụ thuộc JavaScript.
- **Tạo 3 Site Downloader độc lập dùng chung nhân `yt-dlp`**:
  1. **Y2Mate (`y2mate`)** — YouTube Video, Shorts & MP3 Downloader
  2. **SnapTik (`snaptik`)** — TikTok No-Watermark Video, Slide & MP3 Downloader
  3. **SnapSound (`snapsound`)** — SoundCloud MP3 320kbps & Track Downloader
- **Tối ưu SEO Quốc Tế (Global First, Vietnam Secondary)**:
  - Ngôn ngữ mặc định là **Tiếng Anh (`en`)** đánh vào các từ khóa tìm kiếm toàn cầu (`y2mate`, `youtube to mp3`, `snaptik`, `tiktok downloader without watermark`, `snapsound`, `soundcloud to mp3 320kbps`).
  - Hỗ trợ **Tiếng Việt (`vi`)** làm ngôn ngữ phụ qua đường dẫn `/vi/...` hoặc tham số ngôn ngữ, kèm đầy đủ thẻ `<link rel="alternate" hreflang="en|vi|x-default">`.
  - Mỗi site có bộ `<title>`, `<meta name="description">`, OpenGraph, Twitter Card, Canonical URL, `sitemap.xml`, `robots.txt` và 3 khối Schema JSON-LD (`WebApplication`, `HowTo`, `FAQPage`) riêng biệt.

## 2. Kiến trúc Đa Site (Multi-Site Routing)
Hệ thống nhận diện từng site theo 2 cách song song trên cùng 1 Django instance:
1. **Theo Subdomain / Hostname** (qua `MultiSiteHostMiddleware`):
   - `y2mate.*` (ví dụ `y2mate.kaizan.io.vn` hoặc `y2mate.hataro.site`) → mở trực tiếp giao diện **Y2Mate** tại `/` (EN) và `/vi/` (VI), kèm `/sitemap.xml` riêng của Y2Mate.
   - `snaptik.*` → mở trực tiếp giao diện **SnapTik** tại `/` (EN) và `/vi/` (VI), kèm `/sitemap.xml` riêng của SnapTik.
   - `snapsound.*` → mở trực tiếp giao diện **SnapSound** tại `/` (EN) và `/vi/` (VI), kèm `/sitemap.xml` riêng của SnapSound.
2. **Theo Đường dẫn (Route) trên Domain chính (`kaizan.io.vn`)**:
   - `/y2mate/` (EN) & `/vi/y2mate/` (VI)
   - `/snaptik/` (EN) & `/vi/snaptik/` (VI)
   - `/snapsound/` (EN) & `/vi/snapsound/` (VI)

## 3. Nhân tải `yt-dlp` (`apps.downloader`)
- **`YtDlpService.extract_media(url, site_key)`**:
  - Sử dụng `yt_dlp.YoutubeDL({'quiet': True, 'no_warnings': True, 'noplaylist': True, 'extract_flat': False})` kết hợp `extract_info(url, download=False)` và `sanitize_info()`.
  - Kiểm tra URL hợp lệ và lọc/nhóm các định dạng tải về:
    - **Video (MP4/WebM)**: Ưu tiên các bản có sẵn cả hình + tiếng (progressive) hoặc bản không logo (TikTok no-watermark), sắp xếp theo độ phân giải (4K, 1080p, 720p, 480p, 360p).
    - **Audio (MP3/M4A/Opus)**: Lọc các luồng âm thanh chất lượng cao (320kbps, 160kbps, 128kbps).
- **`YtDlpService.stream_download(url, format_id)`**:
  - Trả về `StreamingHttpResponse` (proxy tải luồng trực tiếp hoặc tải qua file tạm `yt-dlp` và gắn header `Content-Disposition: attachment; filename="..."`) giúp người dùng bấm nút **Download** là tải thẳng file về máy mà không bị lỗi chặn 403/CORS.
- **Thuần HTML Form (Không dùng JS)**:
  - Người dùng dán link vào `<form method="get">` (hoặc `method="post"`) → Django SSR render ngay ảnh thumbnail, tiêu đề, thời lượng và bảng các nút `<a href="/.../download/?url=...&format_id=...">Download MP4 / MP3</a>`.

## 4. Giao diện Portfolio & Kho Công Cụ Thuần Django (`apps.pages` / `apps.tools`)
- Giữ nguyên ngôn ngữ thiết kế **Nothing OS / Water.css** (khung vuông góc `border-radius: 0`, lưới chấm bi `bg-dot-grid`, bảng màu Dark/Light lưu qua cookie với route `/theme/toggle/`).
- Hiển thị Logo Hataro 96x96 dưới dạng **SVG Pixel Matrix** được sinh trực tiếp từ dữ liệu ma trận ở phía server (không dùng `<canvas>` hay JS).
- Tất cả trang:
  - `/` — Trang chủ Portfolio (Hero Pixel Matrix + Top Tools + lối tắt đến 3 Site Downloader)
  - `/tools/` — Kho công cụ (Lọc theo Tag `?tag=...`, tìm kiếm `?q=...`, phân trang `?page=...` bằng thuần HTML `<form>` & `<a>`)
  - `/tools/<slug>/` — Chi tiết công cụ (Chuyển tab `?tab=content|specs|changelogs|comments`, gửi bình luận qua `<form method="post">`)
  - `/about/` — Giới thiệu & Liên hệ
  - `/login/`, `/register/`, `/logout/`, `/user-profile/` — Quản lý tài khoản bằng Django Session Auth thuần form.
  - `/sitemap.xml` & `/robots.txt` — Tự động sinh theo đúng domain/subdomain đang truy cập.
