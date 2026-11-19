# 🔧 Khuôn thêm Tool mới (Có subdomain)

Blueprint tái sử dụng. Sao chép, điền, xong.

## 0. Tổng quan luồng

```
Tool record (Django admin, Sẵn data)  →  /api/tools/<slug>/  →  ToolCard + ToolDetail
       │
       └─ Frontend static fallback (src/data/tools.ts) — dùng khi DB offline / dev
```

URL tool = **subdomain** (vd `https://totp.hataro.site`) đặt trong:
- `github_url` (Django admin) — hiển thị nút ngoài trong ToolDetailView.tsx:263
- `url` (static fallback) — override khi API 404, src/views/ToolDetailView.tsx:58-60

---

## 1. Backend — Django admin

Path: `/admin` → **Dự án / Sản phẩm** → Add.

| Field | Giá trị | Ghi chú |
|---|---|---|
| `title` | `My Tool` | Hiện trên card |
| `tag` | `TOTP` / `UTIL` ... | Dùng để filter, phải **giống hệt** tag trong DB, đồng bộ static |
| `status` | `LIVE` / `ACTIVE` / `RELEASE` / `BETA` | Nhãn trạng thái |
| `status_type` | `success` / `warning` / `neutral` | Màu |
| `is_paid` | uncheck | Free |
| `short_description` | 1 câu, ≤ 100 ký tự | Hiện trên card line-clamp-2 |
| `detailed_content` | Markdown/HTML chi tiết | Hiện trên detail |
| `github_url` | `https://totp.hataro.site` | **Nút "source/external" → subdomain** |
| `order` | số | Thứ tự hiển thị |

Inline thêm (nếu cần):
- **Hình ảnh** (ToolImage): `image_url`, `caption`
- **Thông số** (ToolSpec): `spec_key` / `spec_value`
- **Changelog** (ToolChangelog): `version` / `notes` / `release_date`

`slug` tự sinh từ `title` (models.py:40-53, tự thêm `-1` khi trùng).

> **Quan trọng**: API list serializer `ToolListSerializer` (serializers.py:37) **trả về `github_url` nhưng KHÔNG có field `url`**. Card mặc định click → `/tools/<slug>/` (detail), không nhảy subdomain trực tiếp. Subdomain mở từ nút external trong detail. Nếu muốn card nhảy thẳng subdomain — thêm field `url` hoặc đổi logic ToolCard.tsx:15-21.

---

## 2. Frontend — static fallback (bắt buộc nếu dev offline)

Thêm vào `frontend/src/data/tools.ts`:

```ts
{
  id: 'my-tool',              // dùng làm slug fallback
  name: 'My Tool',
  tag: 'TOTP',
  status: 'LIVE',
  statusType: 'success',
  description: 'Mô tả ngắn.',
  tech: 'Python / API',
  linkText: 'explore ↗',
  url: 'https://totp.hataro.site',   // ← subdomain
},
```

Cập nhật `TAG` trùng & `statusType` trùng → siêu filter và màu giữ đồng bộ.

---

## 3. Frontend — routing + label

- Route detail `/tools/:slug` đã generic → không cần sửa (AllToolsView / ToolDetailView tự đọc API).
- Kiểm tra `toTitleCase(tag)` hiển thị ổn.

---

## 4. Deploy — nginx subdomain

Chưa setup subdomain thì thêm route upstream trong `deploy/hataro-web/nginx/default.conf`.

---

## ✅ Checklist trước khi shippable

- [ ] Record trong Django admin (`/api/tools/<slug>/` trả 200)
- [ ] `github_url` = subdomain
- [ ] Static `tools.ts` fallback đẩy đủ (dev-offline)
- [ ] `tag` đồng bộ admin ↔ frontend (filter không tách lẻ)
- [ ] Subdomain DNS + nginx proxy hoạt động
- [ ] `bun run build` + `python manage.py test` pass

---

## 🧪 Ví dụ áp dụng — Tool: TOTP di

```
title: TOTP di
slug:  totp-di           (tự sinh, nếu trùng → totp-di-1)
tag:   TOTP
status: LIVE            status_type: success
short_description: Trình tạo & xác minh mã OTP hai lớp thời gian thực.
github_url: https://totp.hataro.site
order: 90
```

Static `tools.ts`:

```ts
{
  id: 'totp-di',
  name: 'TOTP di',
  tag: 'TOTP',
  status: 'LIVE',
  statusType: 'success',
  description: 'Trình tạo mật khẩu OTP hai lớp thời gian thực chuẩn RFC 6238.',
  tech: 'Python / Crypto',
  linkText: 'explore ↗',
  url: 'https://totp.hataro.site',
},
```

Nếu muốn OTP ngay lập tức cần field `url` qua API: sửa `ToolListSerializer` thêm `url = serializers.CharField(source="github_url", read_only=True)`.