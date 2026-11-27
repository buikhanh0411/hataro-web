"""SSR views for login, register, logout, and Google OAuth2 (pure Django — no JavaScript)."""
import os
import secrets
from urllib.parse import urlencode

import requests
from allauth.socialaccount.models import SocialAccount
from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.http import HttpRequest, HttpResponse, HttpResponseRedirect
from django.template.loader import render_to_string
from django.urls import reverse

from apps.accounts.social_profiles import sync_social_profile

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo"


def _google_credentials() -> tuple[str, str]:
    app_cfg = settings.SOCIALACCOUNT_PROVIDERS.get("google", {}).get("APP", {})
    client_id = (app_cfg.get("client_id") or os.environ.get("GOOGLE_CLIENT_ID") or "").strip()
    secret = (app_cfg.get("secret") or os.environ.get("GOOGLE_CLIENT_SECRET") or "").strip()
    return client_id, secret


def _build_google_redirect_uri(request: HttpRequest, callback_path: str | None = None) -> str:
    explicit = os.environ.get("GOOGLE_REDIRECT_URI", "").strip()
    if explicit:
        return explicit
    host = request.get_host()
    hostname = host.split(":")[0].lower()
    is_local = hostname in ("localhost", "127.0.0.1", "testserver")
    scheme = "http" if is_local else "https"
    path = callback_path or reverse("google-callback")
    return f"{scheme}://{host}{path}"


def login_view(request: HttpRequest) -> HttpResponse:
    error = request.GET.get("error", "").strip()
    next_url = request.GET.get("next", request.POST.get("next", "/"))

    if request.user.is_authenticated:
        return HttpResponseRedirect(next_url)

    if request.method == "POST":
        username = request.POST.get("username", "").strip()
        password = request.POST.get("password", "")
        user = authenticate(request, username=username, password=password)
        if user is not None:
            login(request, user)
            return HttpResponseRedirect(next_url)
        else:
            error = "Invalid username or password."

    client_id, _ = _google_credentials()
    html = render_to_string(
        "accounts/login.html",
        {
            "error": error,
            "next": next_url,
            "google_enabled": bool(client_id),
        },
        request=request,
    )
    return HttpResponse(html)


def register_view(request: HttpRequest) -> HttpResponse:
    error = request.GET.get("error", "").strip()
    next_url = request.GET.get("next", request.POST.get("next", "/"))

    if request.user.is_authenticated:
        return HttpResponseRedirect(next_url)

    if request.method == "POST":
        username = request.POST.get("username", "").strip()
        email = request.POST.get("email", "").strip()
        password = request.POST.get("password", "")
        password2 = request.POST.get("password2", "")

        if not username or not password:
            error = "Username and password are required."
        elif len(password) < 6:
            error = "Password must be at least 6 characters."
        elif password != password2:
            error = "Passwords do not match."
        elif User.objects.filter(username=username).exists():
            error = "Username already taken."
        elif email and User.objects.filter(email=email).exists():
            error = "Email already registered."
        else:
            user = User.objects.create_user(username=username, email=email, password=password)
            login(request, user, backend="django.contrib.auth.backends.ModelBackend")
            return HttpResponseRedirect(next_url)

    client_id, _ = _google_credentials()
    html = render_to_string(
        "accounts/register.html",
        {
            "error": error,
            "next": next_url,
            "google_enabled": bool(client_id),
        },
        request=request,
    )
    return HttpResponse(html)


def google_login_view(request: HttpRequest) -> HttpResponse:
    """Start SSR Google OAuth2 authorization code flow."""
    next_url = request.GET.get("next", "/")
    client_id, client_secret = _google_credentials()
    if not client_id or not client_secret:
        return HttpResponseRedirect(
            f"{reverse('login')}?{urlencode({'next': next_url, 'error': 'Google login is not configured yet.'})}"
        )

    state = secrets.token_urlsafe(24)
    request.session["google_oauth_state"] = state
    request.session["google_oauth_next"] = next_url

    params = {
        "client_id": client_id,
        "redirect_uri": _build_google_redirect_uri(request),
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "access_type": "online",
        "prompt": "select_account",
    }
    return HttpResponseRedirect(f"{GOOGLE_AUTH_URL}?{urlencode(params)}")


def _unique_username_from_email(email: str, sub: str) -> str:
    base = (email.split("@")[0] if email and "@" in email else f"google_{sub[:8]}").strip()
    clean = "".join(ch for ch in base if ch.isalnum() or ch in ("_", ".", "-"))[:140] or "user"
    candidate = clean
    suffix = 1
    while User.objects.filter(username__iexact=candidate).exists():
        candidate = f"{clean}_{suffix}"
        suffix += 1
    return candidate


def google_callback_view(request: HttpRequest) -> HttpResponse:
    """Handle Google OAuth2 callback, create/sync user, and log into Django session."""
    next_url = request.session.pop("google_oauth_next", "/")
    expected_state = request.session.pop("google_oauth_state", None)

    if request.GET.get("error"):
        return HttpResponseRedirect(
            f"{reverse('login')}?{urlencode({'next': next_url, 'error': 'Google sign-in was cancelled.'})}"
        )

    code = request.GET.get("code", "").strip()
    state = request.GET.get("state", "").strip()
    if not code or (expected_state and state != expected_state):
        return HttpResponseRedirect(
            f"{reverse('login')}?{urlencode({'next': next_url, 'error': 'Invalid Google login state. Please try again.'})}"
        )

    client_id, client_secret = _google_credentials()
    if not client_id or not client_secret:
        return HttpResponseRedirect(
            f"{reverse('login')}?{urlencode({'next': next_url, 'error': 'Google login is not configured.'})}"
        )

    redirect_uri = _build_google_redirect_uri(request, callback_path=request.path)
    try:
        token_resp = requests.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            },
            timeout=10,
        )
        token_data = token_resp.json() if token_resp.ok else {}
        access_token = token_data.get("access_token")
        if not access_token:
            raise ValueError("Missing access_token")

        userinfo_resp = requests.get(
            GOOGLE_USERINFO_URL,
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10,
        )
        userinfo = userinfo_resp.json() if userinfo_resp.ok else {}
        sub = str(userinfo.get("sub") or "").strip()
        if not sub:
            raise ValueError("Missing Google user ID")
    except Exception:
        return HttpResponseRedirect(
            f"{reverse('login')}?{urlencode({'next': next_url, 'error': 'Could not verify Google account. Please try again.'})}"
        )

    email = (userinfo.get("email") or "").strip().lower()
    social = SocialAccount.objects.filter(provider="google", uid=sub).select_related("user").first()
    if social:
        user = social.user
        social.extra_data = userinfo
        social.save(update_fields=["extra_data"])
    else:
        user = User.objects.filter(email__iexact=email).first() if email else None
        if user is None:
            username = _unique_username_from_email(email, sub)
            user = User.objects.create_user(username=username, email=email)
            user.set_unusable_password()
            user.save(update_fields=["password"])
        SocialAccount.objects.create(
            user=user,
            provider="google",
            uid=sub,
            extra_data=userinfo,
        )

    sync_social_profile(user)
    login(request, user, backend="django.contrib.auth.backends.ModelBackend")
    return HttpResponseRedirect(next_url)


def logout_view(request: HttpRequest) -> HttpResponse:
    next_url = request.GET.get("next", request.POST.get("next", "/"))
    logout(request)
    return HttpResponseRedirect(next_url)
