# ⚡ Hataro Web — Minimal Personal Portfolio & Showcase

Trang portfolio cá nhân của **Hataro** được xây dựng theo phong cách tối giản **Nothing OS / Water.css**, tích hợp mô phỏng tế bào sống Conway Game of Life 96x96, hiệu ứng tụ hạt thành mã QR chuyển hướng và hỗ trợ kết nối mạng LAN đầy đủ.

---

## 🏗️ Cấu Trúc Dự Án

Dự án được phân tách rõ ràng (Decoupled Fullstack):

- **[`frontend/`](frontend/README.md)**: Giao diện người dùng xây dựng bằng **Vite 6 + React 19 + TypeScript + Tailwind CSS v4**.
  - Xem chi tiết tại: [Tài liệu kỹ thuật Frontend](frontend/README.md).
- **`backend/`**: Máy chủ API và hệ thống quản trị nội dung xây dựng bằng **Python 3.14 + Django 6.1.2 + SQLite**.

---

## 🚀 Hướng Dẫn Khởi Động Toàn Bộ Dự Án

### 1. Khởi động Backend (Django API)
```bash
cd backend
../.venv/bin/python manage.py runserver 0.0.0.0:8000
```
- Trang quản trị Admin: `http://192.168.1.14:8000/admin` (tạo superuser bằng `../.venv/bin/python manage.py createsuperuser`)
- API Endpoints:
  - `GET /api/tools/`
  - `GET /api/tools/<slug>/`
  - `POST /api/tools/<slug>/comments/` (JWT)

### 2. Khởi động Frontend (React)
```bash
cd frontend
bun run dev -- --host 0.0.0.0
```
- Mở trên trình duyệt (máy tính hoặc điện thoại cùng mạng LAN):
  👉 **`http://192.168.1.14:5173`**

---

## 🧪 Kiểm Tra & Build

```bash
# Kiểm tra dữ liệu frontend
cd frontend && bun run test

# Build production frontend
cd frontend && bun run build

# Kiểm tra unit test backend
cd backend && ../.venv/bin/python manage.py test
```
