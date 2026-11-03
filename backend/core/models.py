from django.db import models

class Product(models.Model):
    """
    Model đại diện cho sản phẩm/project trong hệ thống.
    Django ORM sẽ tự động dịch class này thành bảng 'core_product' trong database SQLite.
    """
    STATUS_TYPE_CHOICES = [
        ('success', 'Xanh lá (Live)'),
        ('warning', 'Vàng (Active/Beta)'),
        ('neutral', 'Xám (Release)'),
    ]

    name = models.CharField(max_length=150, verbose_name="Tên sản phẩm")
    tag = models.CharField(max_length=50, default="TOOL", verbose_name="Nhãn (Tag)")
    status = models.CharField(max_length=50, default="LIVE", verbose_name="Trạng thái (LIVE/BETA...)")
    status_type = models.CharField(
        max_length=20,
        choices=STATUS_TYPE_CHOICES,
        default='success',
        verbose_name="Màu trạng thái"
    )
    description = models.TextField(verbose_name="Mô tả ngắn")
    tech = models.CharField(max_length=100, verbose_name="Công nghệ (Tech stack)")
    link_text = models.CharField(max_length=50, default="explore ↗", verbose_name="Chữ nút link")
    url = models.CharField(max_length=255, default="#", verbose_name="Đường dẫn (URL)")
    order = models.PositiveIntegerField(default=0, verbose_name="Thứ tự hiển thị")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày tạo")

    class Meta:
        ordering = ['order', '-created_at']
        verbose_name = "Sản phẩm"
        verbose_name_plural = "Danh sách Sản phẩm"

    def __str__(self):
        return f"{self.name} [{self.status}]"


class Log(models.Model):
    """
    Model đại diện cho bài viết/ghi chép ngắn (Logs).
    """
    tag = models.CharField(max_length=20, default="#01", verbose_name="Số hiệu (Tag)")
    title = models.CharField(max_length=255, verbose_name="Tiêu đề ghi chép")
    content = models.TextField(blank=True, verbose_name="Nội dung chi tiết (tùy chọn)")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày đăng")

    class Meta:
        ordering = ['-created_at']
        verbose_name = "Ghi chép"
        verbose_name_plural = "Ghi chép (Logs)"

    def __str__(self):
        return f"{self.tag} - {self.title}"
