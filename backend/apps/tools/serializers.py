from rest_framework import serializers
from .models import (
    Tool,
    ToolImage,
    ToolSpec,
    ToolChangelog,
    ToolComment
)


class ToolImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ToolImage
        fields = ["id", "image_url", "caption", "order"]


class ToolSpecSerializer(serializers.ModelSerializer):
    class Meta:
        model = ToolSpec
        fields = ["id", "spec_key", "spec_value", "order"]


class ToolChangelogSerializer(serializers.ModelSerializer):
    class Meta:
        model = ToolChangelog
        fields = ["id", "version", "notes", "release_date"]


class ToolCommentSerializer(serializers.ModelSerializer):
    author = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = ToolComment
        fields = ["id", "author", "content", "created_at"]


class ToolListSerializer(serializers.ModelSerializer):
    price = serializers.IntegerField(read_only=True)
    name = serializers.CharField(source="title", read_only=True)
    statusType = serializers.CharField(source="status_type", read_only=True)
    linkText = serializers.SerializerMethodField()

    class Meta:
        model = Tool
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
            "github_url",
            "linkText",
            "order",
            "created_at"
        ]

    def get_linkText(self, obj):
        return f"{obj.price:,.0f} ₫ ↗" if obj.is_paid else "explore ↗"


class ToolDetailSerializer(serializers.ModelSerializer):
    price = serializers.IntegerField(read_only=True)
    name = serializers.CharField(source="title", read_only=True)
    statusType = serializers.CharField(source="status_type", read_only=True)
    images = ToolImageSerializer(many=True, read_only=True)
    specs = ToolSpecSerializer(many=True, read_only=True)
    changelogs = ToolChangelogSerializer(many=True, read_only=True)
    comments = ToolCommentSerializer(many=True, read_only=True)

    class Meta:
        model = Tool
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
