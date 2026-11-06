from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import Product
from .services import ProductService, CommentService
from .serializers import (
    ProductListSerializer,
    ProductDetailSerializer,
    ProductCommentSerializer,
    CreateCommentSerializer
)


class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    """
    API ViewSet quản lý danh sách và chi tiết Dự án / Sản phẩm.
    Hỗ trợ tìm kiếm, lọc theo tag, và bình luận.
    """
    lookup_field = "slug"

    def get_queryset(self):
        search = self.request.query_params.get("search")
        tag = self.request.query_params.get("tag")
        is_paid = self.request.query_params.get("is_paid")

        is_paid_bool = None
        if is_paid is not None:
            is_paid_bool = is_paid.lower() in ["true", "1"]

        return ProductService.list_products(
            search=search,
            tag=tag,
            is_paid=is_paid_bool
        )

    def get_serializer_class(self):
        if self.action == "retrieve":
            return ProductDetailSerializer
        return ProductListSerializer

    @action(
        detail=True,
        methods=["POST"],
        permission_classes=[permissions.IsAuthenticated],
        url_path="comments"
    )
    def add_comment(self, request, slug=None):
        product = self.get_object()
        serializer = CreateCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            comment = CommentService.add_comment(
                product=product,
                user=request.user,
                content=serializer.validated_data["content"]
            )
            return Response(
                ProductCommentSerializer(comment).data,
                status=status.HTTP_201_CREATED
            )
        except ValueError as e:
            return Response(
                {"error": str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )
