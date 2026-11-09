from django.shortcuts import get_object_or_404
from rest_framework import viewsets, permissions, status, filters
from rest_framework.decorators import action
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from .models import Tool, ToolComment
from .services import ToolService, CommentService
from .serializers import (
    ToolListSerializer,
    ToolDetailSerializer,
    ToolCommentSerializer,
    CreateCommentSerializer
)


class ToolPagination(PageNumberPagination):
    page_size = 8
    page_size_query_param = "page_size"


class ToolViewSet(viewsets.ReadOnlyModelViewSet):
    """
    API ViewSet quản lý danh sách và chi tiết Công cụ.
    Hỗ trợ tìm kiếm, lọc theo tag, và bình luận.
    """
    lookup_field = "slug"
    pagination_class = ToolPagination
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["title", "short_description", "detailed_content"]
    ordering_fields = ["order", "created_at", "price"]
    ordering = ["order", "-created_at"]

    def get_queryset(self):
        tag = self.request.query_params.get("tag")
        is_paid = self.request.query_params.get("is_paid")

        is_paid_bool = None
        if is_paid is not None:
            is_paid_bool = is_paid.lower() in ["true", "1"]

        return ToolService.list_tools(tag=tag, is_paid=is_paid_bool)

    @action(detail=False, methods=["GET"])
    def tags(self, request):
        tags = (
            Tool.objects.order_by("tag")
            .values_list("tag", flat=True)
            .distinct()
        )
        return Response(["ALL", *tags])

    def get_serializer_class(self):
        if self.action == "retrieve":
            return ToolDetailSerializer
        return ToolListSerializer

    @action(
        detail=True,
        methods=["POST"],
        permission_classes=[permissions.IsAuthenticated],
        url_path="comments"
    )
    def add_comment(self, request, slug=None):
        tool = self.get_object()
        serializer = CreateCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            comment = CommentService.add_comment(
                tool=tool,
                user=request.user,
                content=serializer.validated_data["content"]
            )
            return Response(
                ToolCommentSerializer(comment).data,
                status=status.HTTP_201_CREATED
            )
        except ValueError as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )

    @action(
        detail=True,
        methods=["DELETE"],
        permission_classes=[permissions.IsAuthenticated],
        url_path=r"comments/(?P<comment_id>[0-9]+)",
    )
    def delete_comment(self, request, slug=None, comment_id=None):
        tool = self.get_object()
        comment = get_object_or_404(ToolComment, pk=comment_id, tool=tool)
        CommentService.delete_comment(comment, request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
