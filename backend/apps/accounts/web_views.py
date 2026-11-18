"""SSR views for login, register, and logout (pure Django — no JavaScript)."""
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.http import HttpRequest, HttpResponse, HttpResponseRedirect
from django.template.loader import render_to_string


def login_view(request: HttpRequest) -> HttpResponse:
    error = ""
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

    html = render_to_string("accounts/login.html", {
        "error": error,
        "next": next_url,
    }, request=request)
    return HttpResponse(html)


def register_view(request: HttpRequest) -> HttpResponse:
    error = ""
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

    html = render_to_string("accounts/register.html", {
        "error": error,
        "next": next_url,
    }, request=request)
    return HttpResponse(html)


def logout_view(request: HttpRequest) -> HttpResponse:
    next_url = request.GET.get("next", request.POST.get("next", "/"))
    logout(request)
    return HttpResponseRedirect(next_url)
