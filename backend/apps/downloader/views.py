import json

from django.http import (
    HttpRequest,
    HttpResponse,
    HttpResponseBadRequest,
    HttpResponseRedirect,
)
from django.template.loader import render_to_string

from apps.downloader.seo_catalog import SITE_KEYS, get_site_seo, build_site_json_ld
from apps.downloader.services import YtDlpService, DownloaderError


def _canonical_url(request: HttpRequest, site_key: str, lang: str) -> str:
    scheme = "https" if not request.META.get("HTTP_HOST", "").startswith("localhost") else "http"
    host = request.get_host().split(":")[0]
    # If accessed via subdomain, canonical is subdomain root
    if hasattr(request, "downloader_site_key") and request.downloader_site_key:
        base = f"{scheme}://{host}"
        return f"{base}/vi/" if lang == "vi" else f"{base}/"
    # Route-based access
    base = f"{scheme}://{host}"
    return f"{base}/vi/{site_key}/" if lang == "vi" else f"{base}/{site_key}/"


def _hreflang_links(request: HttpRequest, site_key: str) -> list[dict[str, str]]:
    scheme = "https" if not request.META.get("HTTP_HOST", "").startswith("localhost") else "http"
    host = request.get_host().split(":")[0]
    if hasattr(request, "downloader_site_key") and request.downloader_site_key:
        base = f"{scheme}://{host}"
        en_url = f"{base}/"
        vi_url = f"{base}/vi/"
    else:
        base = f"{scheme}://{host}"
        en_url = f"{base}/{site_key}/"
        vi_url = f"{base}/vi/{site_key}/"
    return [
        {"lang": "en", "url": en_url},
        {"lang": "vi", "url": vi_url},
        {"lang": "x-default", "url": en_url},
    ]


def downloader_site_view(request: HttpRequest, site_key: str = "", lang: str = "en") -> HttpResponse:
    # Subdomain override
    if hasattr(request, "downloader_site_key") and request.downloader_site_key:
        site_key = request.downloader_site_key

    if site_key not in SITE_KEYS:
        return HttpResponse("Not Found", status=404)

    seo = get_site_seo(site_key, lang)
    canonical = _canonical_url(request, site_key, lang)
    hreflangs = _hreflang_links(request, site_key)
    json_ld_list = build_site_json_ld(site_key, lang, canonical)

    # Media extraction if URL submitted
    media = None
    error_message = None
    submitted_url = request.GET.get("url", "").strip()
    if submitted_url:
        try:
            media = YtDlpService.extract_media(submitted_url, site_key)
        except DownloaderError as exc:
            error_message = str(exc)

    # Check VIP status
    is_vip = False
    if request.user.is_authenticated:
        vip = getattr(request.user, 'vip', None)
        if vip and vip.is_vip_active:
            is_vip = True

    context = {
        "seo": seo,
        "lang": lang,
        "site_key": site_key,
        "canonical": canonical,
        "hreflangs": hreflangs,
        "json_ld_json": json.dumps(json_ld_list, ensure_ascii=False),
        "media": media,
        "error_message": error_message,
        "submitted_url": submitted_url,
        "is_vip": is_vip,
    }

    html = render_to_string("downloader/site.html", context, request=request)
    return HttpResponse(html)


def downloader_download_view(request: HttpRequest, site_key: str = "") -> HttpResponse:
    # Subdomain override
    if hasattr(request, "downloader_site_key") and request.downloader_site_key:
        site_key = request.downloader_site_key

    if site_key not in SITE_KEYS:
        return HttpResponse("Not Found", status=404)

    raw_url = request.GET.get("url", "").strip()
    format_id = request.GET.get("format_id", "").strip()
    direct = request.GET.get("direct", "0") == "1"

    if not raw_url:
        return HttpResponseBadRequest("Missing 'url' parameter.")

    try:
        result = YtDlpService.resolve_download_stream(raw_url, site_key, format_id)
    except DownloaderError as exc:
        return HttpResponseBadRequest(str(exc))

    if direct:
        return HttpResponseRedirect(result["stream_url"])

    # Non-direct: show a page with the stream info (or could stream through)
    return HttpResponseRedirect(result["stream_url"])


def downloader_sitemap_view(request: HttpRequest, site_key: str = "") -> HttpResponse:
    # Subdomain override
    if hasattr(request, "downloader_site_key") and request.downloader_site_key:
        site_key = request.downloader_site_key

    if site_key not in SITE_KEYS:
        return HttpResponse("Not Found", status=404)

    scheme = "https"
    host = request.get_host().split(":")[0]

    if hasattr(request, "downloader_site_key") and request.downloader_site_key:
        base = f"{scheme}://{host}"
        en_url = f"{base}/"
        vi_url = f"{base}/vi/"
    else:
        base = f"{scheme}://{host}"
        en_url = f"{base}/{site_key}/"
        vi_url = f"{base}/vi/{site_key}/"

    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>{en_url}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="{en_url}" />
    <xhtml:link rel="alternate" hreflang="vi" href="{vi_url}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="{en_url}" />
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>{vi_url}</loc>
    <xhtml:link rel="alternate" hreflang="en" href="{en_url}" />
    <xhtml:link rel="alternate" hreflang="vi" href="{vi_url}" />
    <xhtml:link rel="alternate" hreflang="x-default" href="{en_url}" />
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
</urlset>"""
    return HttpResponse(xml.strip(), content_type="application/xml")
