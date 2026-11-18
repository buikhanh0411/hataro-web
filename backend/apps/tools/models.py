from django.db import models, IntegrityError, transaction
from django.contrib.auth.models import User
from django.utils.text import slugify


class Tool(models.Model):
    STATUS_TYPE_CHOICES = [
        ("success", "Xanh lá (Live)"),
        ("warning", "Vàng (Active/Beta)"),
        ("neutral", "Xám (Release)"),
    ]

    title = models.CharField(max_length=200, verbose_name="Tên dự án / sản phẩm")
    slug = models.SlugField(max_length=220, unique=True, blank=True, verbose_name="Đường dẫn (Slug)")
    tag = models.CharField(max_length=50, default="TOOL", verbose_name="Nhãn chính (Tag)")
    status = models.CharField(max_length=50, default="LIVE", verbose_name="Trạng thái (LIVE/BETA...)")
    status_type = models.CharField(
        max_length=20,
        choices=STATUS_TYPE_CHOICES,
        default="success",
        verbose_name="Màu trạng thái"
    )
    is_paid = models.BooleanField(default=False, verbose_name="Sản phẩm trả phí")
    price = models.DecimalField(max_digits=12, decimal_places=0, default=0, verbose_name="Giá bán (VND)")

    short_description = models.TextField(blank=True, default="", verbose_name="Mô tả ngắn")
    detailed_content = models.TextField(blank=True, default="", verbose_name="Nội dung chi tiết (Markdown/HTML)")

    github_url = models.CharField(max_length=255, blank=True, default="", verbose_name="Link Source Code (GitHub)")

    order = models.PositiveIntegerField(default=0, verbose_name="Thứ tự hiển thị")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày tạo")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Ngày cập nhật")

    class Meta:
        ordering = ["order", "-created_at"]
        verbose_name = "Dự án / Sản phẩm"
        verbose_name_plural = "Danh sách Dự án & Sản phẩm"

    def save(self, *args, **kwargs):
        if not self.slug:
            base_slug = slugify(self.title) or "tool"
            counter = 0
            slug = base_slug
            while True:
                self.slug = slug
                try:
                    with transaction.atomic():
                        return super().save(*args, **kwargs)
                except IntegrityError:
                    counter += 1
                    slug = f"{base_slug}-{counter}"
        return super().save(*args, **kwargs)

    def __str__(self):
        paid_label = f"[{self.price:,.0f} đ]" if self.is_paid else "[Free]"
        return f"{self.title} {paid_label}"


class ToolImage(models.Model):
    tool = models.ForeignKey(Tool, on_delete=models.CASCADE, related_name="images")
    image_url = models.CharField(max_length=500, verbose_name="Đường dẫn ảnh")
    caption = models.CharField(max_length=255, blank=True, default="", verbose_name="Chú thích ảnh")
    order = models.PositiveIntegerField(default=0, verbose_name="Thứ tự ảnh")

    class Meta:
        ordering = ["order", "id"]
        verbose_name = "Hình ảnh sản phẩm"
        verbose_name_plural = "Bộ sưu tập hình ảnh"

    def __str__(self):
        return f"Ảnh của {self.tool.title} - {self.caption or self.id}"


class ToolSpec(models.Model):
    tool = models.ForeignKey(Tool, on_delete=models.CASCADE, related_name="specs")
    spec_key = models.CharField(max_length=100, verbose_name="Tên thông số (Key)")
    spec_value = models.CharField(max_length=255, verbose_name="Giá trị (Value)")
    order = models.PositiveIntegerField(default=0, verbose_name="Thứ tự")

    class Meta:
        ordering = ["order", "id"]
        verbose_name = "Thông số kỹ thuật"
        verbose_name_plural = "Các thông số kỹ thuật"

    def __str__(self):
        return f"{self.spec_key}: {self.spec_value}"


class ToolChangelog(models.Model):
    tool = models.ForeignKey(Tool, on_delete=models.CASCADE, related_name="changelogs")
    version = models.CharField(max_length=50, verbose_name="Phiên bản (Version)")
    notes = models.TextField(verbose_name="Nội dung cập nhật")
    release_date = models.DateField(verbose_name="Ngày phát hành")

    class Meta:
        ordering = ["-release_date", "-id"]
        verbose_name = "Nhật ký cập nhật"
        verbose_name_plural = "Lịch sử cập nhật (Changelogs)"

    def __str__(self):
        return f"{self.tool.title} - {self.version}"


class ToolComment(models.Model):
    tool = models.ForeignKey(Tool, on_delete=models.CASCADE, related_name="comments")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="product_comments")
    content = models.TextField(verbose_name="Nội dung bình luận")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian bình luận")

    class Meta:
        ordering = ["-created_at"]
        verbose_name = "Bình luận"
        verbose_name_plural = "Danh sách bình luận"

    def __str__(self):
        return f"{self.user.username} bình luận tại {self.tool.title}"
