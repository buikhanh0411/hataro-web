from urllib.parse import urlencode

import requests
from django.conf import settings
from django.contrib.auth.models import User
from django.shortcuts import redirect
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from allauth.socialaccount.models import SocialAccount
from allauth.socialaccount.providers.google.views import GoogleOAuth2Adapter
from allauth.socialaccount.providers.github.views import GitHubOAuth2Adapter
from allauth.socialaccount.providers.oauth2.client import OAuth2Client, OAuth2Error
from dj_rest_auth.registration.views import SocialLoginView
from .models import UserProfile
from .serializers import ProfileUpdateSerializer, RegisterSerializer, UserSerializer


class RegisterView(generics.CreateAPIView):
    queryset = User.objects.all()
    permission_classes = [permissions.AllowAny]
    serializer_class = RegisterSerializer

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()

        # Tạo sẵn cặp JWT Token cho người dùng vừa đăng ký
        refresh = RefreshToken.for_user(user)

        return Response({
            "user": UserSerializer(user).data,
            "tokens": {
                "refresh": str(refresh),
                "access": str(refresh.access_token),
            }
        }, status=status.HTTP_201_CREATED)


class CurrentUserView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UserSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.update(request.user, serializer.validated_data)
        return Response(UserSerializer(request.user).data)


def _split_name(data):
    full = (data.get("name") or "").strip()
    given = data.get("given_name") or ""
    family = data.get("family_name") or ""
    if not given and full:
        parts = full.split(" ", 1)
        given = parts[0]
        family = family or (parts[1] if len(parts) > 1 else "")
    return given[:150], family[:150]


def _sync_social_profile(user):
    """Đồng bộ tên/email/avatar/bio từ dữ liệu nhà cung cấp OAuth."""
    account = SocialAccount.objects.filter(user=user).order_by("-id").first()
    if not account:
        return

    data = account.extra_data or {}
    given, family = _split_name(data)

    user_changes = []
    if given and not user.first_name:
        user.first_name = given
        user_changes.append("first_name")
    if family and not user.last_name:
        user.last_name = family
        user_changes.append("last_name")
    if data.get("email") and not user.email:
        user.email = data["email"]
        user_changes.append("email")
    if user_changes:
        user.save(update_fields=user_changes)

    profile, _ = UserProfile.objects.get_or_create(user=user)
    profile_changes = []
    avatar = data.get("picture") or data.get("avatar_url") or ""
    if avatar and not profile.avatar_url:
        profile.avatar_url = avatar
        profile_changes.append("avatar_url")
    if data.get("bio") and not profile.bio:
        profile.bio = data["bio"]
        profile_changes.append("bio")
    if profile_changes:
        profile.save(update_fields=profile_changes)


class _SafeSocialLoginView(SocialLoginView):
    def post(self, request, *args, **kwargs):
        try:
            response = super().post(request, *args, **kwargs)
        except (OAuth2Error, requests.RequestException) as exc:
            return Response(
                {"detail": f"Đăng nhập thất bại: {exc}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = getattr(self, "user", None)
        if response.status_code < 400 and user:
            _sync_social_profile(user)
            response.data["user"] = UserSerializer(user).data
        return response


class GoogleLogin(_SafeSocialLoginView):
    adapter_class = GoogleOAuth2Adapter
    client_class = OAuth2Client
    callback_url = settings.SOCIAL_REDIRECT_URI


class GitHubLogin(_SafeSocialLoginView):
    adapter_class = GitHubOAuth2Adapter
    client_class = OAuth2Client
    callback_url = settings.SOCIAL_REDIRECT_URI


SOCIAL_LOGIN_VIEWS = {
    "google": GoogleLogin,
    "github": GitHubLogin,
}


class SocialLoginRedirectView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request, provider: str):
        view_cls = SOCIAL_LOGIN_VIEWS.get(provider)
        if not view_cls:
            return Response(
                {"error": "Provider không được hỗ trợ."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        conf = settings.SOCIALACCOUNT_PROVIDERS.get(provider, {})
        client_id = conf.get("APP", {}).get("client_id", "")
        if not client_id:
            return Response(
                {"error": f"Chưa cấu hình {provider} OAuth."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        params = {
            "client_id": client_id,
            "redirect_uri": settings.SOCIAL_REDIRECT_URI,
            "response_type": "code",
            "scope": " ".join(conf.get("SCOPE", [])),
            "state": provider,
        }
        if provider == "google":
            params["access_type"] = "online"
            params["prompt"] = "select_account"

        return redirect(f"{view_cls.adapter_class.authorize_url}?{urlencode(params)}")
