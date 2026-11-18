# 🌐 Hataro Web — Frontend Documentation

Tài liệu kỹ thuật chi tiết về kiến trúc mã nguồn, tính năng và hướng dẫn vận hành giao diện trang web cá nhân của **Bùi Khanh (Hataro)**.

---

## 📑 Mục Lục
1. [Triết Lý & Phong Cách Thiết Kế](#1-triết-lý--phong-cách-thiết-kế)
2. [Cấu Trúc Thư Mục](#2-cấu-trúc-thư-mục)
3. [Các Tính Năng Kỹ Thuật Trọng Tâm](#3-các-tính-năng-kỹ-thuật-trọng-tâm)
   - [Hộp Vuông Pixel Canvas (Conway, Avatar & QR)](#31-hộp-vuông-pixel-canvas-conway-avatar--qr)
   - [Cơ Chế Tụ & Phân Tán Hạt (Particle Swarm Interpolation)](#32-cơ-chế-tụ--phân-tán-hạt-particle-swarm-interpolation)
   - [Hệ Thống Light / Dark Mode](#33-hệ-thống-light--dark-mode)
   - [Điều Hướng SPA & Hiệu Ứng Trượt Ngang](#34-điều-hướng-spa--hiệu-ứng-trượt-ngang)
   - [Kết Nối Backend Django & Mạng LAN](#35-kết-nối-backend-django--mạng-lan)
4. [Mô Tả Chi Tiết Các Component](#4-mô-tả-chi-tiết-các-component)
5. [Quy Chuẩn Dữ Liệu & Test](#5-quy-chuẩn-dữ-liệu--test)
6. [Hướng Dẫn Chạy & Build](#6-hướng-dẫn-chạy--build)

---

## 1. Triết Lý & Phong Cách Thiết Kế
- **Nothing OS Aesthetics**: Tối giản, dạng ma trận điểm ảnh (dot-matrix), font chữ monospace (`JetBrains Mono`), bảng điều khiển vi mô không rườm rà.
- **Bảng màu Water.css Dark & Light**:
  - **Dark Mode**: Nền chính `#202b38`, thẻ card `#161f27`, viền `#3a4a5b`, màu điểm nhấn xanh cyan `#39a0ed`, avatar trắng `#ffffff`.
  - **Light Mode**: Nền chính `#f0f4f8`, thẻ card `#ffffff`, viền `#cbd5e1`, màu điểm nhấn xanh Water `#0969da`, avatar than đậm `#0f172a`.
- **Single Page Application (SPA)**: Toàn bộ điều hướng diễn ra trong cùng 1 trang, chuyển đổi qua lại giữa các mục bằng hiệu ứng trượt ngang (Horizontal Slide), không có hiện tượng giật cục hay tải lại trang.

---

## 2. Cấu Trúc Thư Mục

```text
frontend/
├── index.html                     # File HTML gốc (font JetBrains Mono, title Bùi Khanh // 01)
├── package.json                   # Dependencies: React 19, Tailwind v4, Vite 6, qrcode, lucide-react
├── vite.config.ts                 # Cấu hình Vite plugin React & Tailwind
├── tsconfig.json                  # Cấu hình TypeScript nghiêm ngặt
├── public/
│   └── logo.jpg                   # File ảnh logo gốc
└── src/
    ├── main.tsx                   # Điểm khởi động ứng dụng React
    ├── App.tsx                    # Component gốc quản lý State toàn cục (Theme, Page, Tab, Backend API)
    ├── index.css                  # Biến CSS `:root` và `[data-theme="light"]`, animation keyframes
    ├── types/
    │   └── index.ts               # Định nghĩa kiểu dữ liệu TypeScript (ProjectItem, LogItem, TabKey)
    ├── data/
    │   ├── projects.ts            # Dữ liệu danh sách dự án mặc định (Fallback)
    │   ├── logs.ts                # Dữ liệu nhật ký phát triển mặc định
    │   ├── social.ts              # Thông tin liên kết mạng xã hội của Bùi Khanh
    │   └── logoMatrix.ts          # Ma trận byte 96x96 giải mã ảnh avatar của Bùi Khanh
    ├── components/
    │   ├── header/
    │   │   └── Header.tsx         # Header trên cùng, tên Bùi Khanh, năm, nút bật/tắt Light/Dark
    │   ├── hero/
    │   │   └── ConwayBox.tsx      # Trái tim giao diện: Canvas 96x96 (Conway, Avatar & QR redirect)
    │   ├── navigation/
    │   │   └── PillTabs.tsx       # Thanh điều hướng Tab dạng viên thuốc (Showcase, Logs, About)
    │   ├── showcase/
    │   │   ├── ShowcaseGrid.tsx   # Lưới hiển thị 4 dự án nổi bật + nút "Xem thêm dự án"
    │   │   ├── ProjectCard.tsx    # Thẻ hiển thị thông tin từng dự án
    │   │   └── AllProjectsView.tsx# Trang kho toàn bộ dự án (tìm kiếm, lọc tag, nút quay lại)
    │   ├── logs/
    │   │   ├── LogsList.tsx       # Danh sách hiển thị bài viết nhật ký
    │   │   └── LogItem.tsx        # Từng dòng nhật ký phát triển
    │   ├── about/
    │   │   └── AboutView.tsx      # Giới thiệu Bùi Khanh và liên kết mạng xã hội
    │   └── footer/
    │       └── Footer.tsx         # Chân trang bản quyền © 2026 Bùi Khanh và social links
    └── data.verify.ts             # Script test kiểm tra tính toàn vẹn dữ liệu
```

---

## 3. Các Tính Năng Kỹ Thuật Trọng Tâm

### 3.1. Hộp Vuông Pixel Canvas (Conway, Avatar & QR)
Component: [`src/components/hero/ConwayBox.tsx`](src/components/hero/ConwayBox.tsx)
- Sử dụng **duy nhất 1 thẻ HTML5 `<canvas>`** với độ phân giải nội bộ `384px x 384px`.
- Lưới ma trận chia làm `96 x 96` ô (tổng cộng **9.216 ô pixel**). Mỗi ô có kích thước `4px` (`3px` thân ô vuông + `1px` rãnh ngăn cách giữa các ô).
- **3 chế độ hiển thị trên cùng 1 Canvas**:
  1. **Conway Game of Life**: Mô phỏng sự sống tế bào vi mô hữu cơ theo quy tắc 23/3, tick interval `90ms` (~11 FPS), tự động gieo thêm mầm sống nếu bị thoái hoá.
  2. **Avatar Pixel**: Hiển thị avatar của Bùi Khanh được dựng từ chính các ô pixel của Conway.
  3. **QR Code Redirect**: Mã QR chuẩn URL dự án hiển thị với kích thước lớn chiếm **91% khung hình** (`87 x 87` ô pixel).

### 3.2. Cơ Chế Tụ & Phân Tán Hạt (Particle Swarm Interpolation)
- Khi chuyển đổi giữa các chế độ (ví dụ click vào chữ `notthing :))` hoặc click vào thẻ sản phẩm):
  - Thu thập vị trí ô đang sống làm điểm xuất phát `(startX, startY)`.
  - Xác định vị trí đích cần đến `(targetX, targetY)`.
  - Dùng hàm Easing Cubic Out: $E(t) = 1 - (1 - t)^3$ trong khoảng thời gian `550ms - 700ms` với `requestAnimationFrame`.
  - **Chuyển màu mượt mà**: Màu các hạt được nội suy song song với toạ độ:
    - *Conway -> Avatar / QR*: Xanh Conway `rgb(57, 160, 237)` $\rightarrow$ Trắng `rgb(255, 255, 255)`.
    - *Avatar / QR -> Conway*: Trắng `rgb(255, 255, 255)` $\rightarrow$ Xanh Conway `rgb(57, 160, 237)`.
  - Khi hạt đáp xuống đích, Conway tiếp tục sống từ chính các hạt đó, **không có bất kỳ mili-giây nào bị khựng giật hay chớp nháy**.

### 3.3. Hệ Thống Light / Dark Mode
- Khai báo biến CSS tại [`src/index.css`](src/index.css):
  - `:root`: Chế độ tối mặc định.
  - `[data-theme="light"]`: Chế độ sáng.
- Trạng thái được lưu trong `localStorage('hataro_theme')` và tự động đọc `window.matchMedia('(prefers-color-scheme: light)')`.
- Khi người dùng bấm nút trên Header, thuộc tính `data-theme` được gắn vào thẻ `<html>`, toàn bộ các thành phần CSS và Canvas ngay lập tức cập nhật bảng màu tương thích.

### 3.4. Điều Hướng SPA & Hiệu Ứng Trượt Ngang
- **Chuyển tab nội bộ**: Chuyển giữa `SHOWCASE`, `LOGS`, `ABOUT` áp dụng animation `animate-slide-from-right` hoặc `animate-slide-from-left`.
- **Chuyển trang Kho dự án**:
  - Khi click **Xem thêm dự án (8)**: Trang chủ trượt êm sang phải (`animate-page-slide-in-right`) mở component `AllProjectsView`.
  - Cập nhật URL thành `#all-projects` qua `window.history.pushState`.
  - Khi click **Quay lại trang chủ** hoặc ấn nút Back của trình duyệt: Trang lướt ngược sang trái (`animate-page-slide-in-left`) về Trang chủ mà không hề reload lại trang.

### 3.5. Kết Nối Backend Django & Mạng LAN
- Nhận diện Host động trong `App.tsx`:
  ```ts
  const getApiBaseUrl = () => {
    if (typeof window !== 'undefined' && window.location.hostname) {
      return `http://${window.location.hostname}:8000`;
    }
    return 'http://127.0.0.1:8000';
  };
  ```
- Cho phép điện thoại, máy tính bảng hoặc máy khác trong mạng LAN truy cập qua IP máy chủ (ví dụ `http://192.168.1.14:5173`) gọi API backend trơn tru mà không bị lỗi hardcode `127.0.0.1`.
- Nếu backend offline, frontend tự động fallback sử dụng dữ liệu tĩnh tại `src/data/projects.ts` và `src/data/logs.ts`.

---

## 4. Mô Tả Chi Tiết Các Component

| Component | Đường dẫn | Chức năng chính |
|---|---|---|
| **Header** | `src/components/header/Header.tsx` | Hiển thị tên Bùi Khanh, năm 2026, text chú thích, nút chuyển đổi Light/Dark |
| **ConwayBox** | `src/components/hero/ConwayBox.tsx` | Canvas 96x96 mô phỏng Conway, chuyển đổi avatar pixel, tụ hạt QR code 10s |
| **PillTabs** | `src/components/navigation/PillTabs.tsx` | Thanh chọn tab bo tròn dạng viên thuốc |
| **ShowcaseGrid** | `src/components/showcase/ShowcaseGrid.tsx` | Hiển thị 4 dự án tiêu biểu và nút "Xem thêm dự án" mở kho lưu trữ |
| **ProjectCard** | `src/components/showcase/ProjectCard.tsx` | Card sản phẩm với tag, trạng thái, mô tả công nghệ, tương tác click |
| **AllProjectsView** | `src/components/showcase/AllProjectsView.tsx` | Trang kho toàn bộ dự án với tìm kiếm từ khóa và lọc tag danh mục |
| **LogsList** & **LogItem** | `src/components/logs/` | Danh sách bài viết ngắn và cập nhật tiến độ |
| **AboutView** | `src/components/about/AboutView.tsx` | Giới thiệu cá nhân Bùi Khanh và liên kết mạng xã hội |
| **Footer** | `src/components/footer/Footer.tsx` | Bản quyền `© 2026 Bùi Khanh` và social links |

---

## 5. Quy Chuẩn Dữ Liệu & Test

Script kiểm tra toàn vẹn dữ liệu đặt tại [`src/data.verify.ts`](src/data.verify.ts):
- Kiểm tra danh sách dự án `PROJECTS` (tối thiểu 4 dự án, đầy đủ trường `id`, `name`, `description`, `tech`, status hợp lệ).
- Kiểm tra `LOGS` (tối thiểu 3 bài viết).
- Kiểm tra thông tin liên hệ chuẩn xác:
  - GitHub: `https://github.com/buikhanh0411`
  - Facebook: `https://web.facebook.com/buikhanh0411?locale=vi_VN`
  - Email: `khanhdacodau2007@gmail.com`

---

## 6. Hướng Dẫn Chạy & Build

Di chuyển vào thư mục `frontend`:
```bash
cd /home/kaizan/Projects/hataro-web/frontend
```

### 1. Chạy trên máy nội bộ (Localhost)
```bash
bun run dev
```
Truy cập: `http://localhost:5173`

### 2. Chạy mở cho cả mạng LAN (Điện thoại / Máy khác truy cập)
```bash
bun run dev -- --host 0.0.0.0
```
Truy cập: `http://192.168.1.14:5173` *(thay bằng IP LAN máy bạn nếu thay đổi)*

### 3. Chạy kiểm tra dữ liệu (Unit Test)
```bash
bun run test
```

### 4. Build bản Production
```bash
bun run build
```
Kết quả build được tạo tại thư mục `dist/` (HTML, CSS và JS đã được nén và tối ưu hoá bundle).
