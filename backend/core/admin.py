from django.contrib import admin
from .models import Product, Log

@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    """
    Cấu hình hiển thị Model Product trên trang Django Admin.
    """
    list_display = ('name', 'tag', 'status', 'status_type', 'tech', 'order', 'created_at')
    list_editable = ('status', 'status_type', 'order')
    list_filter = ('status', 'tag')
    search_fields = ('name', 'description', 'tech')


@admin.register(Log)
class LogAdmin(admin.ModelAdmin):
    """
    Cấu hình hiển thị Model Log trên trang Django Admin.
    """
    list_display = ('tag', 'title', 'created_at')
    search_fields = ('tag', 'title', 'content')
