# Hataro Store & Products Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng hệ thống quản lý Dự án & Sản phẩm công nghệ hoàn chỉnh cho Hataro (Backend Django sạch tách 2 apps `products` và `accounts` kèm tầng `services.py`, Frontend React Router với trang danh sách và trang chi tiết `/products/:slug` chuẩn phong cách Nothing OS / Water.css).

**Architecture:** 
- Backend: Django 6 + DRF, kiến trúc tách biệt `apps/products` và `apps/accounts`. Tầng `services.py` đảm nhận toàn bộ nghiệp vụ và tối ưu N+1 query. Xác thực người dùng bằng JWT (`djangorestframework-simplejwt`).
- Frontend: React 19 + TypeScript + Tailwind v4 + `react-router-dom`. Tách route trang chủ (`/`) và trang chi tiết sản phẩm (`/products/:slug`), hỗ trợ tabs nội dung chi tiết, specs, changelog, gallery ảnh và bình luận có đăng nhập.

**Tech Stack:** Django 6.1.2, Django REST Framework 3.16+, SimpleJWT, SQLite, React 19, TypeScript, Tailwind v4, React Router 7.

**Spec:** [`docs/superpowers/specs/2026-11-06-hataro-store-products-design.md`](file:///home/kaizan/Projects/hataro-web/docs/superpowers/specs/2026-11-06-hataro-store-products-design.md)

## Global Constraints

- Backend code đặt trong `backend/apps/products` và `backend/apps/accounts`.
- Mọi quan hệ truy vấn N+1 phải được triệt tiêu bằng `select_related` hoặc `prefetch_related`.
- Không đưa cổng thanh toán SePay vào đợt này (giữ cấu trúc giá và status để user tự tích hợp sau).
- Frontend giữ vững 100% style Nothing OS / Water.css (CSS variables, dot-matrix, responsive dark/light).

## Review Focus

1. **N+1 Query Regression**: Khi fetch danh sách sản phẩm hoặc chi tiết, toàn bộ ảnh, specs, changelog không được sinh thêm N queries riêng lẻ.
2. **Slug Uniqueness & 404 Handling**: Truy cập slug không tồn tại (`/products/invalid-slug`) phải trả về đúng 404 thân thiện cả ở API lẫn UI.
3. **Comment Auth Enforcement**: Khách vãng lai gửi comment vào `/api/products/<slug>/comments/` phải bị chặn với mã 401 Unauthorized.
4. **Price Display Formatting**: Sản phẩm `is_paid=False` phải hiển thị nhãn "FREE", sản phẩm `is_paid=True` phải format tiền VND chuẩn (ví dụ: `299.000 ₫`).
5. **Client-side Routing Fallback**: Khi reload trực tiếp tại `/products/:slug`, ứng dụng không được lỗi màn hình trắng.

---

### Task 1: Dọn Dẹp Backend Cũ & Thiết Lập Cấu Trúc `apps/`

**Files:**
- Modify: `backend/config/settings.py`
- Modify: `backend/config/urls.py`
- Delete: `backend/core/` (sau khi chuyển giao cấu hình)
- Create: `backend/apps/__init__.py`

- [ ] **Step 1: Xóa app `core` cũ và database SQLite**
  - Xóa thư mục `backend/core/` và file `backend/db.sqlite3`.
  - Tạo thư mục `backend/apps/` và file `backend/apps/__init__.py`.
- [ ] **Step 2: Cập nhật `settings.py` và `sys.path`**
  - Trong `backend/config/settings.py`, bổ sung `sys.path.insert(0, os.path.join(BASE_DIR, 'apps'))`.
  - Cập nhật `INSTALLED_APPS`: gỡ `'core'`, thêm `'rest_framework'`, `'corsheaders'`, `'rest_framework_simplejwt'`.
  - Cấu hình DRF pagination mặc định và JWT authentication.
- [ ] **Step 3: Kiểm tra hệ thống**
  - Chạy: `cd backend && .venv/bin/python manage.py check`.
  - Đảm bảo Django framework khởi động sạch sẽ không lỗi.
- [ ] **Step 4: Commit**
  - `git add backend/config/ backend/apps/`
  - `git commit -m "refactor(backend): clean legacy core app and setup apps structure"`

---

### Task 2: Xây Dựng App `apps/accounts` (User & JWT Authentication)

**Files:**
- Create: `backend/apps/accounts/__init__.py`
- Create: `backend/apps/accounts/apps.py`
- Create: `backend/apps/accounts/models.py`
- Create: `backend/apps/accounts/serializers.py`
- Create: `backend/apps/accounts/views.py`
- Create: `backend/apps/accounts/urls.py`
- Create: `backend/apps/accounts/tests.py`

- [ ] **Step 1: Viết test cho Đăng ký & Lấy JWT Token**
  - Viết `test_register_user`, `test_login_jwt_token`, `test_login_invalid_credentials`.
- [ ] **Step 2: Tạo Serializers và Views cho Authentication**
  - `RegisterSerializer`: validate username, email, password.
  - `RegisterView`: tạo User mới và trả về thông tin user kèm JWT token.
  - Tích hợp `TokenObtainPairView` và `TokenRefreshView` của SimpleJWT.
- [ ] **Step 3: Khai báo URLs cho Accounts**
  - Tạo `backend/apps/accounts/urls.py` gồm `/register/`, `/token/`, `/token/refresh/`.
  - Đính vào `backend/config/urls.py` dưới prefix `api/auth/`.
- [ ] **Step 4: Chạy test và xác nhận**
  - Chạy: `cd backend && .venv/bin/python manage.py test apps.accounts`.
  - Kiểm tra các test cases đều PASS.
- [ ] **Step 5: Commit**
  - `git add backend/apps/accounts/ backend/config/`
  - `git commit -m "feat(accounts): implement jwt authentication and registration"`

---

### Task 3: Xây Dựng Models & Admin Cho App `apps/products`

**Files:**
- Create: `backend/apps/products/__init__.py`
- Create: `backend/apps/products/apps.py`
- Create: `backend/apps/products/models.py`
- Create: `backend/apps/products/admin.py`
- Create: `backend/apps/products/tests/test_models.py`

- [ ] **Step 1: Viết test cho Models của `products`**
  - Test tạo `Product`, `ProductImage`, `ProductSpec`, `ProductChangelog`, `ProductComment`.
  - Test slug auto-generation và quan hệ `related_name`.
- [ ] **Step 2: Định nghĩa Models**
  - `Product`: `title`, `slug`, `tag`, `status`, `status_type`, `is_paid`, `price`, `short_description`, `detailed_content`, `demo_url`, `github_url`, `order`, `created_at`, `updated_at`.
  - `ProductImage`: `product` (FK), `image_url`, `caption`, `order`.
  - `ProductSpec`: `product` (FK), `spec_key`, `spec_value`, `order`.
  - `ProductChangelog`: `product` (FK), `version`, `notes`, `release_date`.
  - `ProductComment`: `product` (FK), `user` (FK to User), `content`, `created_at`.
- [ ] **Step 3: Cấu hình Django Admin**
  - Dùng `TabularInline` cho `ProductImageInline`, `ProductSpecInline`, `ProductChangelogInline` ngay bên trong `ProductAdmin`.
  - Hiển thị danh sách đẹp mắt với search, filter, badge màu trạng thái.
- [ ] **Step 4: Chạy Migrations và Tests**
  - Chạy `makemigrations products && migrate`.
  - Chạy: `cd backend && .venv/bin/python manage.py test apps.products.tests.test_models`.
- [ ] **Step 5: Commit**
  - `git add backend/apps/products/`
  - `git commit -m "feat(products): create product models with images, specs, changelog and comments"`

---

### Task 4: Xây Dựng Tầng `services.py`, Serializers & ViewSets Cho `products`

**Files:**
- Create: `backend/apps/products/services.py`
- Create: `backend/apps/products/serializers.py`
- Create: `backend/apps/products/views.py`
- Create: `backend/apps/products/urls.py`
- Create: `backend/apps/products/tests/test_api.py`

- [ ] **Step 1: Viết test cho API endpoints**
  - Test `GET /api/products/` (lọc tag, search, không N+1).
  - Test `GET /api/products/<slug>/` (chi tiết sản phẩm kèm specs, changelog, images).
  - Test `POST /api/products/<slug>/comments/` (401 khi chưa login, 201 khi đã có JWT token).
- [ ] **Step 2: Viết `services.py`**
  - `ProductService.list_products(search=None, tag=None)`: Tối ưu với `prefetch_related`.
  - `ProductService.get_product_by_slug(slug)`: Trả về object hoặc raise Http404.
  - `CommentService.add_comment(product, user, content)`: Tạo comment, sanitize dữ liệu.
- [ ] **Step 3: Viết Serializers**
  - `ProductListSerializer`: Gọn nhẹ cho trang danh sách.
  - `ProductDetailSerializer`: Đầy đủ kèm nested serializers cho images, specs, changelogs, comments.
  - `CommentSerializer`: Xử lý input comment.
- [ ] **Step 4: Viết `ProductViewSet` & Comment View**
  - `ProductViewSet`: Kế thừa `ReadOnlyModelViewSet`, sử dụng `lookup_field = 'slug'`.
  - Action `@action(detail=True, methods=['POST'], permission_classes=[IsAuthenticated])` để post comment.
- [ ] **Step 5: Cấu hình URLs & Router**
  - Đăng ký `products` vào `DefaultRouter`.
  - Chạy test: `cd backend && .venv/bin/python manage.py test apps.products.tests.test_api`.
- [ ] **Step 6: Commit**
  - `git add backend/apps/products/`
  - `git commit -m "feat(products): implement services, serializers and viewsets with api tests"`

---

### Task 5: Seed Dữ Liệu Thực Tế Của Hataro

**Files:**
- Create: `backend/apps/products/management/commands/seed_products.py`

- [ ] **Step 1: Tạo lệnh `seed_products`**
  - Seed các dự án thực tế:
    1. SePay Gateway (Paid, 299.000 ₫, Live, Python/Django, đầy đủ specs, changelog v1.0 -> v1.2, mô tả chi tiết).
    2. Conway's Game of Life (Free, Live, Canvas/TS/React).
    3. Particle Swarm QR Engine (Free, Live, Math/Algorithm).
    4. Mars LED Display Showcase (Free, Live, Flatsome/WP/Architecture).
- [ ] **Step 2: Chạy seed và xác nhận**
  - Chạy: `cd backend && .venv/bin/python manage.py seed_products`.
  - Mở admin kiểm tra đầy đủ dữ liệu ảnh, specs, changelog.
- [ ] **Step 3: Commit**
  - `git add backend/apps/products/management/`
  - `git commit -m "feat(products): add seed data for real hataro showcase projects"`

---

### Task 6: Nâng Cấp Frontend Với React Router & Trang Chi Tiết Sản Phẩm

**Files:**
- Modify: `frontend/package.json`
- Modify: `frontend/src/App.tsx`
- Create: `frontend/src/views/HomeView.tsx`
- Create: `frontend/src/views/ProductDetailView.tsx`
- Create: `frontend/src/components/products/ImageGallery.tsx`
- Create: `frontend/src/components/products/SpecTable.tsx`
- Create: `frontend/src/components/products/ChangelogTimeline.tsx`
- Create: `frontend/src/components/products/CommentSection.tsx`

- [ ] **Step 1: Cài đặt `react-router-dom`**
  - Chạy: `cd frontend && npm install react-router-dom`.
- [ ] **Step 2: Tách `HomeView.tsx` và cấu hình Routing trong `App.tsx`**
  - Cấu hình `<BrowserRouter>` với route `/` (HomeView) và `/products/:slug` (ProductDetailView).
- [ ] **Step 3: Xây dựng `ProductDetailView.tsx` chuẩn Nothing OS / Water.css**
  - Back button `← Danh sách dự án`.
  - Hero Header: Tên, status badge, badge Free / Trả phí (kèm giá VND).
  - Tích hợp `ImageGallery`, `SpecTable`, `ChangelogTimeline`.
  - Tích hợp `CommentSection` kết nối JWT token.
- [ ] **Step 4: Kiểm thử Frontend**
  - Chạy: `cd frontend && npm test && npm run build`.
  - Đảm bảo không có lỗi type hay build fail.
- [ ] **Step 5: Commit**
  - `git add frontend/`
  - `git commit -m "feat(frontend): integrate react-router and implement product detail view with comments and specs"`

---

### Task 7: Kiểm Thử Tích Hợp Toàn Diện & Nghiệm Thu

- [ ] **Step 1: Chạy đồng thời dev server backend & frontend**
  - Backend: `0.0.0.0:8000`
  - Frontend: `0.0.0.0:5173`
- [ ] **Step 2: Test luồng người dùng thực tế**
  - Truy cập trang chủ, xem danh sách sản phẩm load động từ API `/api/products/`.
  - Bấm vào "SePay Gateway" ➔ URL chuyển sang `/products/sepay-gateway`.
  - Kiểm tra xem đầy đủ specs, changelog, giá tiền 299.000 ₫.
  - Đăng ký tài khoản test, đăng nhập lấy JWT, gửi bình luận ➔ comment hiện ngay lập tức trên trang chi tiết.
- [ ] **Step 3: Commit hoàn thiện**
  - `git commit --allow-empty -m "chore: complete hataro showcase platform integration"`
