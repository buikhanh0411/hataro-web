from django.db.models import Q
from .models import Product, ProductComment


class ProductService:
    @staticmethod
    def get_optimized_queryset():
        """
        Truy vấn tối ưu triệt tiêu N+1 Query:
        Nạp sẵn toàn bộ images, specs, changelogs và comments kèm user.
        """
        return Product.objects.prefetch_related(
            "images",
            "specs",
            "changelogs",
            "comments__user"
        )

    @classmethod
    def list_products(cls, search: str = None, tag: str = None, is_paid: bool = None):
        qs = cls.get_optimized_queryset()

        if tag and tag.upper() != "ALL":
            qs = qs.filter(tag__iexact=tag)

        if is_paid is not None:
            qs = qs.filter(is_paid=is_paid)

        if search:
            search = search.strip()
            qs = qs.filter(
                Q(title__icontains=search) |
                Q(short_description__icontains=search) |
                Q(detailed_content__icontains=search)
            )

        return qs

    @classmethod
    def get_by_slug(cls, slug: str) -> Product:
        try:
            return cls.get_optimized_queryset().get(slug=slug)
        except Product.DoesNotExist:
            return None


class CommentService:
    @staticmethod
    def add_comment(product: Product, user, content: str) -> ProductComment:
        content = (content or "").strip()
        if not content:
            raise ValueError("Nội dung bình luận không được để trống.")

        comment = ProductComment.objects.create(
            product=product,
            user=user,
            content=content
        )
        return comment
