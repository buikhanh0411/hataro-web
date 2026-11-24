from django.contrib import admin
from django.urls import path, include
from django.views.generic import RedirectView

from apps.accounts.web_views import (
    google_callback_view,
    google_login_view,
    login_view,
    logout_view,
    register_view,
)
from apps.downloader.views import pricing_view
from apps.tools.web_views import (
    home_view,
    tools_list_view,
    tool_detail_view,
    about_view,
    theme_toggle_view,
    robots_txt_view,
    portfolio_sitemap_view,
)
from . import handlers

handler400 = handlers.bad_request
handler403 = handlers.permission_denied
handler404 = handlers.not_found
handler500 = handlers.server_error

urlpatterns = [
    path('admin/', admin.site.urls),

    # SSR Auth pages
    path('login/', login_view, name='login'),
    path('login/google/', google_login_view, name='google-login'),
    path('login/google/callback/', google_callback_view, name='google-callback'),
    path('login/callback', google_callback_view, name='google-callback-legacy'),
    path('login/callback/', google_callback_view, name='google-callback-legacy-slash'),
    path('register/', register_view, name='register'),
    path('logout/', logout_view, name='logout'),

    # API routes (keep existing)
    path('api/auth/', include('apps.accounts.urls', namespace='accounts')),
    path('api/', include('apps.tools.urls', namespace='tools')),
    path(
        'api/products/<path:rest>',
        RedirectView.as_view(url='/api/tools/%(rest)s', permanent=True),
    ),
    path(
        'api/products/',
        RedirectView.as_view(url='/api/tools/', permanent=True),
    ),

    # SEO files
    path('robots.txt', robots_txt_view, name='robots-txt'),
    path('sitemap.xml', portfolio_sitemap_view, name='portfolio-sitemap'),

    # Theme toggle
    path('theme/toggle/', theme_toggle_view, name='theme-toggle'),

    # Portfolio pages (before downloader to prevent <str:site_key>/ matching "tools", "about", etc.)
    path('pricing/', pricing_view, name='pricing'),
    path('tools/<slug:slug>/', tool_detail_view, name='tool-detail'),
    path('tools/', tools_list_view, name='tools-list'),
    path('about/', about_view, name='about'),

    # Downloader routes (route-based: /y2mate/, /snaptik/, /snapsound/ + subdomain rewrites)
    path('', include('apps.downloader.urls')),

    # Homepage (catch-all for empty path /)
    path('', home_view, name='home'),
]
