# Thiết Kế Hệ Thống: Hataro Products & Showcase Platform

## 1. Mục Đích & Bối Cảnh (Intent & Why)
- **Mục tiêu**: Xây dựng một nền tảng quản lý và giới thiệu các Dự án & Sản phẩm công nghệ cho Bùi Khanh (Hataro), bao gồm cả sản phẩm Miễn phí (Free) và Trả phí (Paid).
- **Yêu cầu mở rộng**:
  - Khách ghé thăm có thể xem danh mục, lọc tìm kiếm, và bấm vào xem trang chi tiết độc lập theo URL (`/products/:slug`).
  - Trang chi tiết bao gồm: Mô tả chi tiết, bộ sưu tập ảnh màn hình preview, thông số kỹ thuật (specs), lịch sử cập nhật (changelog), và khu vực bình luận.
  - Bình luận yêu cầu người dùng phải đăng nhập (hỗ trợ cả Email/Password và Đăng nhập xã hội Google/GitHub).
  - Kiến trúc backend được làm sạch hoàn toàn: loại bỏ app `core` thử nghiệm, chia tách thành các apps rõ ràng (`products`, `accounts`), áp dụng tầng `services.py` để tách biệt logic nghiệp vụ, sẵn sàng cho việc tác giả tự tích hợp cổng thanh toán SePay sau này.
  - Frontend duy trì 100% phong cách thiết kế tối giản đặc trưng (Water.css, Nothing OS dot-matrix, Dark/Light theme).

---

## 2. Mục Tiêu & Giới Hạn Phạm Vi

### Goals (Mục tiêu đạt được):
- **Backend Clean Architecture**:
  - Dọn sạch app `core` cũ và database tạm.
  - Tạo app `products`: Quản lý Product, ProductImage, ProductSpec, ProductChangelog, ProductComment.
  - Tạo app `accounts`: Quản lý tài khoản, JWT Authentication, cấu hình sẵn sàng cho Social Auth.
  - Sử dụng Django REST Framework (DRF) với ViewSets & Routers, kết hợp tầng `services.py`.
- **Frontend Router & Dynamic Views**:
  - Cài đặt `react-router-dom` v6/v7.
  - Trang chủ (`/`): Giữ nguyên Hero Game of Life, hạt phân tử logo QR, tab navigation mượt mà.
  - Trang chi tiết sản phẩm (`/products/:slug`): Hiển thị đầy đủ thông tin, gallery ảnh, tabs thông số / changelog, danh sách comment và form gửi bình luận khi đã đăng nhập.
  - Giữ vững responsive, dark/light theme tokens.

### Non-Goals (Không làm trong giai đoạn này):
- Tích hợp cổng thanh toán SePay (được giữ lại để tác giả tự trải nghiệm và tích hợp sau).
- Hệ thống phân quyền admin phức tạp đa cấp (chỉ dùng Django Admin chuẩn).

---

## 3. Các Hướng Kiến Trúc Đã Cân Nhắc (Approaches)

### Hướng 1: Tách 2 Apps độc lập (`products` và `accounts`) + Tầng `services.py` (ĐƯỢC CHỌN)
- **Cấu trúc**:
  - `backend/apps/products/`: models, serializers, views, services, urls.
  - `backend/apps/accounts/`: models, serializers, views, services, urls.
- **Ưu điểm**: Phân tách trách nhiệm (Separation of Concerns) triệt để. Tầng `services.py` giúp Views không bị phình to (Fat Models/Thin Views hoặc Fat Services). Dễ dàng thêm app `payments` sau này mà không làm ảnh hưởng app `products`.
- **Đánh giá**: Chuẩn mực công nghiệp, người dùng đã chọn.

### Hướng 2: Gom chung vào 1 App tổng (`store`)
- **Nhược điểm**: Trộn lẫn User auth, comments, thanh toán và quản lý sản phẩm trong cùng một app, dễ sinh coupling (phụ thuộc chéo) và khó bảo trì khi dự án phát triển. Bị loại bỏ.

---

## 4. Chi Tiết Kiến Trúc Kỹ Thuật

### 4.1. Backend Data Schema

```
┌────────────────────────────────────────────────────────┐
│                        Product                         │
├────────────────────────────────────────────────────────┤
│ - id: BigAutoField                                     │
│ - title: CharField(200)                                │
│ - slug: SlugField(220, unique=True)                    │
│ - tag: CharField(50)                                   │
│ - status: CharField(50, default='LIVE')                │
│ - status_type: CharField(20, choices)                  │
│ - is_paid: BooleanField(default=False)                 │
│ - price: DecimalField(10, 2, default=0)                │
│ - short_description: TextField()                       │
│ - detailed_content: TextField()                        │
│ - demo_url: URLField(blank=True)                       │
│ - github_url: URLField(blank=True)                     │
│ - order: PositiveIntegerField(default=0)               │
│ - created_at / updated_at: DateTimeField               │
└───────┬──────────────────┬─────────────────┬───────────┘
        │ 1-N              │ 1-N             │ 1-N
        ▼                  ▼                 ▼
┌──────────────┐   ┌───────────────┐  ┌──────────────┐
│ ProductImage │   │  ProductSpec  │  │ProductChange-│
├──────────────┤   ├───────────────┤  │     log      │
│ - id         │   │ - id          │  ├──────────────┤
│ - product_id │   │ - product_id  │  │ - id         │
│ - image_url  │   │ - spec_key    │  │ - product_id │
│ - caption    │   │ - spec_value  │  │ - version    │
│ - order      │   │ - order       │  │ - notes      │
└──────────────┘   └───────────────┘  │ - release_date│
                                      └──────────────┘
                                             │
                                             │ 1-N
                                             ▼
                                      ┌──────────────┐
                                      │ProductComment│
                                      ├──────────────┤
                                      │ - id         │
                                      │ - product_id │
                                      │ - user_id    │
                                      │ - content    │
                                      │ - created_at │
                                      └──────────────┘
```

### 4.2. Tầng Dịch Vụ (`services.py`)
- `ProductService`:
  - `get_active_products(search_keyword=None, tag=None)`: Xử lý query tối ưu N+1 (`prefetch_related('images', 'specs', 'changelogs')`).
  - `get_product_detail(slug)`: Trả về chi tiết kèm kiểm tra tính khả dụng.
- `CommentService`:
  - `add_comment_to_product(product, user, content)`: Xác thực logic comment, chặn spam, ghi log.

### 4.3. API Endpoints
- `GET /api/products/`: Danh sách sản phẩm (hỗ trợ lọc `?tag=...` và `?search=...`).
- `GET /api/products/<slug>/`: Chi tiết 1 sản phẩm kèm toàn bộ ảnh, specs, changelog, comments.
- `POST /api/products/<slug>/comments/`: Gửi bình luận (Yêu cầu Token JWT của user).
- `POST /api/auth/register/`: Đăng ký tài khoản email/mật khẩu.
- `POST /api/auth/token/`: Đăng nhập lấy cặp Access/Refresh Token (JWT).
- `POST /api/auth/social/`: Endpoint trao đổi token Google/GitHub.

### 4.4. Frontend Routing & Components (`frontend/src/`)
- Cấu hình Router:
  - `/`: Trang chủ (`HomeView`) chứa Hero Box (Game of Life, QR Particle), Showcase Grid, Logs, About.
  - `/products/:slug`: Trang chi tiết sản phẩm (`ProductDetailView`):
    - Header quay lại trang chủ.
    - Title, Badges (Status, Free/Paid, Price VND), Actions (Demo ↗, Github).
    - Image Gallery / Screenshot Carousel.
    - Content Tabs: Mô tả chi tiết (Markdown support), Bảng thông số kỹ thuật (Specs), Nhật ký cập nhật (Changelog).
    - Khung bình luận (Comment section): Form nhập comment cho user đã login hoặc nút "Đăng nhập để bình luận".

---

## 5. Kế Hoạch Triển Khai Tuần Tự (Implementation Phases)
1. **Dọn dẹp & Tái cấu trúc Backend**:
   - Xóa app `core` cũ và database SQLite.
   - Tạo app `products` và app `accounts`.
   - Viết models, migrations, serializers, services và viewsets.
   - Đăng ký Django Admin trực quan.
2. **Cấu hình Authentication & Seed Data**:
   - Cài đặt `djangorestframework-simplejwt`.
   - Seed dữ liệu các dự án thực tế của Hataro (SePay Gateway, Chat App, Conway Game of Life...) vào database.
3. **Nâng cấp Frontend với React Router**:
   - Cài đặt `react-router-dom`.
   - Bọc `App` trong `BrowserRouter`.
   - Tạo component `ProductDetailView` với style Nothing OS / Water.css.
   - Nối API động từ backend vào cả trang danh sách và trang chi tiết.
4. **Kiểm Thử & Nghiệm Thu**:
   - Kiểm tra chuyển trang URL, responsive mobile.
   - Kiểm tra API responses và tối ưu query N+1.
