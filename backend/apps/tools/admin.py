from django.contrib import admin
from .models import (
    Tool,
    ToolImage,
    ToolSpec,
    ToolChangelog,
    ToolComment
)


class ToolImageInline(admin.TabularInline):
    model = ToolImage
    extra = 1


class ToolSpecInline(admin.TabularInline):
    model = ToolSpec
    extra = 1


class ToolChangelogInline(admin.StackedInline):
    model = ToolChangelog
    extra = 1


@admin.register(Tool)
class ToolAdmin(admin.ModelAdmin):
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
    inlines = [ToolImageInline, ToolSpecInline, ToolChangelogInline]


@admin.register(ToolComment)
class ToolCommentAdmin(admin.ModelAdmin):
    list_display = ("user", "tool", "content_preview", "created_at")
    list_filter = ("created_at", "tool")
    search_fields = ("user__username", "content", "tool__title")

    @admin.display(description="Nội dung")
    def content_preview(self, obj):
        return obj.content[:60] + "..." if len(obj.content) > 60 else obj.content
