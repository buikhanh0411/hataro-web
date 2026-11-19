from django.contrib import admin

from apps.downloader.models import DownloadRecord


@admin.register(DownloadRecord)
class DownloadRecordAdmin(admin.ModelAdmin):
    list_display = ("created_at", "user", "site_key", "quality", "height")
    list_filter = ("site_key",)
    search_fields = ("user__username",)
