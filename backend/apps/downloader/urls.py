from django.urls import path

from apps.downloader import views

app_name = "downloader"

urlpatterns = [
    # Explicit language routes: /en/<site_key>/, /vi/<site_key>/, and /vn/<site_key>/ alias
    # Listed before <str:site_key>/ to prevent "en"/"vi"/"vn" being captured as site_key.
    path("en/<str:site_key>/", views.downloader_site_view, {"lang": "en"}, name="site-en"),
    path("vi/<str:site_key>/", views.downloader_site_view, {"lang": "vi"}, name="site-vi"),
    path("vn/<str:site_key>/", views.downloader_site_view, {"lang": "vi"}, name="site-vn"),

    # Default route-based access: /<site_key>/ (defaults to lang="en")
    path("<str:site_key>/", views.downloader_site_view, name="site"),
    path("<str:site_key>/download/", views.downloader_download_view, name="download"),
    path("<str:site_key>/sitemap.xml", views.downloader_sitemap_view, name="sitemap"),
]
