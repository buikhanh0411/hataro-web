from django.conf import settings
from django.db import models


class DownloadRecord(models.Model):
    """One row per download — the source of truth for daily download quotas.

    ``user`` is nullable because guests are recorded too (for analytics); guests
    are not tracked by IP and have no daily limit. Only rows with ``height > 0``
    count against an authenticated user's allowance.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.CASCADE,
        related_name="downloads",
    )
    site_key = models.CharField(max_length=20)
    height = models.PositiveIntegerField(default=0)
    quality = models.CharField(max_length=50)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "created_at"])]

    def __str__(self) -> str:
        return f"{self.site_key} {self.quality} @ {self.created_at}"
