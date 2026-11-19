# 🔧 Khuôn thêm Tool mới (Pure Django SSR)

Tài liệu hướng dẫn thêm công cụ mới vào `hataro-web` theo kiến trúc **Pure Django SSR** hiện tại (không còn React SPA / `frontend/`).

Có **2 loại tool** trong hệ thống:

1. **Portfolio Tool** — hiển thị trong danh mục `/`, `/tools/`, `/tools/<slug>/` và `/api/tools/` (quản lý qua Django Admin hoặc `seed_tools.py`).
2. **Downloader Site** — một công cụ tải media có SEO landing page riêng, hỗ trợ cả route-based (`/<site_key>/`, `/en/<site_key>/`, `/vi/<site_key>/`, `/vn/<site_key>/`) và subdomain (`<site_key>.kaizan.io.vn`).

---

## Phần A — Thêm Portfolio Tool (qua Django Admin)

### 1. Luồng dữ liệu

```
Record Tool (Django Admin hoặc seed_tools.py)
  ├─ SSR: / (top 4), /tools/ (12/trang + lọc tag/search), /tools/<slug>/ (tabs)
  ├─ SEO: /sitemap.xml tự động liệt kê /tools/<slug>/
  └─ API: /api/tools/, /api/tools/<slug>/, /api/tools/tags/
```

### 2. Tạo trong Django Admin

Truy cập `/admin/tools/tool/add/` (mục **Dự án / Sản phẩm**):

| Field | Giá trị mẫu | Ghi chú |
|---|---|---|
| `title` | `TOTP Generator` | Tên hiển thị trên card và trang chi tiết |
| `slug` | *(để trống)* | Tự sinh từ `title` trong `Tool.save()` (tự thêm `-1`, `-2` nếu trùng) |
| `tag` | `TOTP` / `CORE` / `TOOL` / `UTIL` | Dùng cho bộ lọc `/tools/?tag=...` và `/api/tools/tags/` |
| `status` | `LIVE` / `ACTIVE` / `RELEASE` / `BETA` | Nhãn trạng thái trên badge |
| `status_type` | `success` / `warning` / `neutral` | Màu sắc của badge trạng thái |
| `is_paid` | `False` (hoặc `True`) | Miễn phí hay trả phí |
| `price` | `0` (hoặc số tiền VNĐ) | Khi `is_paid=True`, hiển thị `{price:,.0f} ₫` |
| `short_description` | 1 câu mô tả ngắn | Hiển thị trên card ở `/` và `/tools/` |
| `detailed_content` | Nội dung chi tiết | Hiển thị ở tab **Content** trong `/tools/<slug>/` |
| `github_url` | `https://totp.kaizan.io.vn` | Link mở công cụ / mã nguồn bên ngoài trên trang chi tiết |
| `order` | `10` | Thứ tự ưu tiên (số nhỏ xếp trước, sau đó tới `-created_at`) |

Các bảng inline tùy chọn ngay trong trang Admin của Tool:
- **Hình ảnh (`ToolImage`)**: `image_url`, `caption`, `order` (hiển thị ở tab `gallery`)
- **Thông số (`ToolSpec`)**: `spec_key`, `spec_value`, `order` (hiển thị ở tab `specs`)
- **Changelog (`ToolChangelog`)**: `version`, `notes`, `release_date` (hiển thị ở tab `changelog`)

---

## Phần B — Thêm một Downloader Site mới (kiểu `y2mate`, `snaptik`, `snapsound`)

Nhờ kiến trúc SOLID / Open-Closed trong `apps/downloader/`, các tầng `MultiSiteHostMiddleware`, `urls.py`, `views.py` và `templates/downloader/site.html` đều đọc động từ `SITE_KEYS`. Bạn **không cần sửa** `middleware.py`, `urls.py`, hay `site.html`.

### 1. Khai báo SEO & Copy song ngữ (`backend/apps/downloader/seo_catalog.py`)

1. Thêm key mới (ví dụ `"insta"`) vào tuple `SITE_KEYS`:
   ```python
   SITE_KEYS = ("y2mate", "snaptik", "snapsound", "insta")
   ```
2. Thêm entry `"insta": {"en": {...}, "vi": {...}}` vào `SEO_CATALOG` với đủ 24 key chuẩn (`key`, `brand`, `badge`, `platform_name`, `accent_color`, `subdomain`, `title`, `meta_description`, `keywords`, `h1`, `subtitle`, `placeholder`, `cta_button`, `supported_hint`, `features_title`, `features`, `steps_title`, `steps`, `faq_title`, `faqs`, `seo_article_title`, `seo_article_body`, và tùy chọn `playlist`).

### 2. Khai báo Domain Allowlist (`backend/apps/downloader/services.py`)

Thêm domain vào `PLATFORM_DOMAINS` và nhãn hiển thị vào `PLATFORM_LABELS`:

```python
PLATFORM_DOMAINS: dict[str, tuple[str, ...]] = {
    ...,
    "insta": (
        "instagram.com",
        "www.instagram.com",
    ),
}

PLATFORM_LABELS: dict[str, str] = {
    ...,
    "insta": "Instagram (instagram.com)",
}
```

*(Tùy chọn)* Nếu nền tảng có quy tắc nhận diện playlist hoặc watermark riêng, bổ sung nhánh tương ứng vào `URLValidator.is_playlist_url()` và `FormatClassifier._classify_one()`.

### 3. Thêm link vào menu điều hướng & `robots.txt`

- Mở `backend/templates/downloader/site.html` và `backend/templates/base.html` để thêm link `/<site_key>/` vào dropdown **Tools** nếu muốn hiển thị trên thanh điều hướng.
- Mở `backend/apps/tools/web_views.py` (`robots_txt_view`) để thêm dòng `Sitemap: https://<site_key>.kaizan.io.vn/sitemap.xml`.

### 4. Cấu hình DNS & Cloudflare Tunnel (khi lên production)

1. Thêm ingress rule trong `~/.cloudflared/config.yml`:
   ```yaml
   - hostname: <site_key>.kaizan.io.vn
     service: http://localhost:8081
   ```
2. Tạo DNS record:
   ```bash
   cloudflared tunnel route dns <tunnel-id> <site_key>.kaizan.io.vn
   ```

---

## ✅ Checklist kiểm tra

- [ ] `python manage.py test` chạy xanh 100% (thêm test cho `site_key` mới trong `backend/apps/downloader/tests.py`, hoặc cập nhật test đếm `SITE_KEYS`)
- [ ] Truy cập `/<site_key>/`, `/en/<site_key>/`, `/vi/<site_key>/`, `/vn/<site_key>/` đều trả 200 và chuyển đổi ngôn ngữ EN/VN mượt mà
- [ ] Truy cập `/<site_key>/sitemap.xml` trả XML gồm cặp URL `/en/` và `/vi/`
