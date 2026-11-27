from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied

from .models import Tool, ToolComment

COMMENT_COOLDOWN_SECONDS = 10


class ToolService:
    @staticmethod
    def get_optimized_queryset():
        """
        Truy vấn tối ưu triệt tiêu N+1 Query:
        Nạp sẵn toàn bộ images, specs, changelogs và comments kèm user.
        """
        return Tool.objects.prefetch_related(
            "images",
            "specs",
            "changelogs",
            "comments__user"
        )

    @classmethod
    def list_tools(cls, tag: str = None, is_paid: bool = None):
        qs = cls.get_optimized_queryset()

        if tag and tag.upper() != "ALL":
            qs = qs.filter(tag__iexact=tag)

        if is_paid is not None:
            qs = qs.filter(is_paid=is_paid)

        return qs


class CommentService:
    @staticmethod
    @transaction.atomic
    def add_comment(tool: Tool, user, content: str) -> ToolComment:
        content = (content or "").strip()
        if not content:
            raise ValueError("Nội dung bình luận không được để trống.")

        # Serialize submissions by the same user across the API and web form.
        get_user_model().objects.select_for_update().only("pk").get(pk=user.pk)
        cooldown_start = timezone.now() - timedelta(seconds=COMMENT_COOLDOWN_SECONDS)
        if ToolComment.objects.filter(
            user=user,
            created_at__gte=cooldown_start,
        ).exists():
            raise ValueError(
                f"Vui lòng chờ {COMMENT_COOLDOWN_SECONDS} giây trước khi bình luận tiếp."
            )

        comment = ToolComment.objects.create(
            tool=tool,
            user=user,
            content=content
        )
        return comment

    @staticmethod
    def delete_comment(comment: ToolComment, user) -> None:
        """Chỉ chủ bình luận (hoặc staff) được xoá."""
        if comment.user_id != user.id and not user.is_staff:
            raise PermissionDenied("Bạn chỉ có thể xoá bình luận của mình.")
        comment.delete()
