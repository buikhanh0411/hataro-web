from django.urls import path

from apps.downloader import views

app_name = "downloader"

urlpatterns = [
    # Vietnamese route-based: /vi/<site_key>/ (before <str:site_key>/ to avoid "vi" as site_key)
    path("vi/<str:site_key>/", views.downloader_site_view, {"lang": "vi"}, name="site-vi"),

    # Route-based access: /<site_key>/
    path("<str:site_key>/", views.downloader_site_view, name="site"),
    path("<str:site_key>/download/", views.downloader_download_view, name="download"),
    path("<str:site_key>/sitemap.xml", views.downloader_sitemap_view, name="sitemap"),
]
