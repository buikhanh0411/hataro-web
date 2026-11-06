from rest_framework import serializers
from .models import (
    Product,
    ProductImage,
    ProductSpec,
    ProductChangelog,
    ProductComment
)


class ProductImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductImage
        fields = ["id", "image_url", "caption", "order"]


class ProductSpecSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductSpec
        fields = ["id", "spec_key", "spec_value", "order"]


class ProductChangelogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProductChangelog
        fields = ["id", "version", "notes", "release_date"]


class ProductCommentSerializer(serializers.ModelSerializer):
    author = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = ProductComment
        fields = ["id", "author", "content", "created_at"]


class ProductListSerializer(serializers.ModelSerializer):
    price = serializers.IntegerField(read_only=True)
    name = serializers.CharField(source="title", read_only=True)
    statusType = serializers.CharField(source="status_type", read_only=True)
    linkText = serializers.SerializerMethodField()
    url = serializers.CharField(source="demo_url", read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "title",
            "name",
            "slug",
            "tag",
            "status",
            "status_type",
            "statusType",
            "is_paid",
            "price",
            "short_description",
            "demo_url",
            "github_url",
            "linkText",
            "url",
            "order",
            "created_at"
        ]

    def get_linkText(self, obj):
        return f"{obj.price:,.0f} ₫ ↗" if obj.is_paid else "explore ↗"


class ProductDetailSerializer(serializers.ModelSerializer):
    price = serializers.IntegerField(read_only=True)
    name = serializers.CharField(source="title", read_only=True)
    statusType = serializers.CharField(source="status_type", read_only=True)
    images = ProductImageSerializer(many=True, read_only=True)
    specs = ProductSpecSerializer(many=True, read_only=True)
    changelogs = ProductChangelogSerializer(many=True, read_only=True)
    comments = ProductCommentSerializer(many=True, read_only=True)

    class Meta:
        model = Product
        fields = [
            "id",
            "title",
            "name",
            "slug",
            "tag",
            "status",
            "status_type",
            "statusType",
            "is_paid",
            "price",
            "short_description",
            "detailed_content",
            "demo_url",
            "github_url",
            "order",
            "created_at",
            "updated_at",
            "images",
            "specs",
            "changelogs",
            "comments"
        ]


class CreateCommentSerializer(serializers.Serializer):
    content = serializers.CharField(max_length=2000, required=True)
