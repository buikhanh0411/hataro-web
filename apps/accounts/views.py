from urllib.parse import urlencode

import requests
from django.conf import settings
from django.contrib.auth.models import User
from django.shortcuts import redirect
from rest_framework import generics, permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from allauth.socialaccount.providers.google.views import GoogleOAuth2Adapter
from allauth.socialaccount.providers.github.views import GitHubOAuth2Adapter
from allauth.socialaccount.providers.oauth2.client import OAuth2Client, OAuth2Error
from dj_rest_auth.registration.views import SocialLoginView
from .social_profiles import sync_social_profile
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
            sync_social_profile(user)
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
