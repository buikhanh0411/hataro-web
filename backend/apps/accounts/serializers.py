from datetime import date

from django.contrib.auth.models import User
from rest_framework import serializers

from .models import Gender, UserProfile


class UserSerializer(serializers.ModelSerializer):
    avatar_url = serializers.SerializerMethodField()
    bio = serializers.SerializerMethodField()
    display_name = serializers.SerializerMethodField()
    date_of_birth = serializers.SerializerMethodField()
    gender = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name',
            'avatar_url', 'bio', 'display_name', 'date_of_birth', 'gender',
        ]

    def get_avatar_url(self, obj):
        profile = getattr(obj, 'profile', None)
        return profile.avatar_url if profile else ''

    def get_bio(self, obj):
        profile = getattr(obj, 'profile', None)
        return profile.bio if profile else ''

    def get_display_name(self, obj):
        profile = getattr(obj, 'profile', None)
        return profile.display_name if profile else ''

    def get_date_of_birth(self, obj):
        profile = getattr(obj, 'profile', None)
        dob = profile.date_of_birth if profile else None
        return dob.isoformat() if dob else None

    def get_gender(self, obj):
        profile = getattr(obj, 'profile', None)
        return profile.gender if profile else ''


class ProfileUpdateSerializer(serializers.Serializer):
    """Cập nhật thông tin cá nhân (lưu vào DB)."""
    display_name = serializers.CharField(min_length=3, max_length=50, required=False)
    avatar_url = serializers.URLField(required=False, allow_blank=True)
    bio = serializers.CharField(max_length=500, required=False, allow_blank=True)
    date_of_birth = serializers.DateField(required=False, allow_null=True)
    gender = serializers.ChoiceField(choices=Gender.choices, required=False, allow_blank=True)

    def validate_display_name(self, value):
        value = value.strip()
        if len(value) < 3:
            raise serializers.ValidationError("Tên hiển thị cần ít nhất 3 ký tự.")
        return value

    def validate_avatar_url(self, value):
        if value and not value.startswith(("http://", "https://")):
            raise serializers.ValidationError("Avatar phải là URL http/https.")
        return value

    def validate_date_of_birth(self, value):
        if value and value > date.today():
            raise serializers.ValidationError("Ngày sinh không thể ở tương lai.")
        return value

    def update(self, instance, validated_data):
        profile, _ = UserProfile.objects.get_or_create(user=instance)
        for field, value in validated_data.items():
            setattr(profile, field, value)
        profile.save()
        return profile


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    password_confirm = serializers.CharField(write_only=True, min_length=6)
    display_name = serializers.CharField(min_length=3, max_length=50)
    date_of_birth = serializers.DateField()
    gender = serializers.ChoiceField(choices=Gender.choices)

    class Meta:
        model = User
        fields = [
            'username', 'email', 'password', 'password_confirm',
            'display_name', 'date_of_birth', 'gender',
        ]

    def validate_date_of_birth(self, value):
        today = date.today()
        if value > today:
            raise serializers.ValidationError("Ngày sinh không thể ở tương lai.")
        if value.year < today.year - 120:
            raise serializers.ValidationError("Ngày sinh không hợp lệ.")
        return value

    def validate_display_name(self, value):
        value = value.strip()
        if len(value) < 3:
            raise serializers.ValidationError("Tên hiển thị cần ít nhất 3 ký tự.")
        return value

    def validate(self, attrs):
        if attrs['password'] != attrs['password_confirm']:
            raise serializers.ValidationError({"password": "Mật khẩu xác nhận không khớp."})
        return attrs

    def create(self, validated_data):
        validated_data.pop('password_confirm')
        user = User.objects.create_user(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            password=validated_data['password']
        )
        UserProfile.objects.create(
            user=user,
            display_name=validated_data['display_name'],
            date_of_birth=validated_data['date_of_birth'],
            gender=validated_data['gender'],
        )
        return user
