from django.urls import path
from rest_framework_simplejwt.views import (
    TokenObtainPairView,
    TokenRefreshView,
)
from .views import (
    RegisterView,
    CurrentUserView,
    GoogleLogin,
    GitHubLogin,
    SocialLoginRedirectView,
)

app_name = 'accounts'

urlpatterns = [
    path('register/', RegisterView.as_view(), name='register'),
    path('me/', CurrentUserView.as_view(), name='current_user'),
    path('token/', TokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('social/login/<str:provider>/', SocialLoginRedirectView.as_view(), name='social_redirect'),
    path('social/google/', GoogleLogin.as_view(), name='social_google'),
    path('social/github/', GitHubLogin.as_view(), name='social_github'),
]
