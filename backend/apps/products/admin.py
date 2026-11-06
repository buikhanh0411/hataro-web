from django.contrib import admin
from .models import (
    Product,
    ProductImage,
    ProductSpec,
    ProductChangelog,
    ProductComment
)


class ProductImageInline(admin.TabularInline):
    model = ProductImage
    extra = 1


class ProductSpecInline(admin.TabularInline):
    model = ProductSpec
    extra = 1


class ProductChangelogInline(admin.StackedInline):
    model = ProductChangelog
    extra = 1


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "slug",
        "tag",
        "status",
        "is_paid",
        "price",
        "order",
        "created_at"
    )
    list_filter = ("status", "status_type", "is_paid", "tag")
    search_fields = ("title", "slug", "short_description", "detailed_content")
    prepopulated_fields = {"slug": ("title",)}
    inlines = [ProductImageInline, ProductSpecInline, ProductChangelogInline]


@admin.register(ProductComment)
class ProductCommentAdmin(admin.ModelAdmin):
    list_display = ("user", "product", "content_preview", "created_at")
    list_filter = ("created_at", "product")
    search_fields = ("user__username", "content", "product__title")

    @admin.display(description="Nội dung")
    def content_preview(self, obj):
        return obj.content[:60] + "..." if len(obj.content) > 60 else obj.content
