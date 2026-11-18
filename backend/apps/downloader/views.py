"""Downloader views — SSR pages for Y2Mate, SnapTik, SnapSound.

Responsibilities are split cleanly:
  - URL building        → _SiteUrlBuilder (single place for scheme/host/path logic)
  - Subdomain resolving → _resolve_site_key() (DRY — called once per view)
  - VIP check           → _check_vip() (extracted helper)
  - Each view function  → one clear flow: resolve → validate → act → respond
"""
import json

from django.http import (
    HttpRequest,
    HttpResponse,
    HttpResponseBadRequest,
    HttpResponseRedirect,
)
from django.template.loader import render_to_string

from apps.accounts.models import VipPlan
from apps.downloader.seo_catalog import SITE_KEYS, get_site_seo, build_site_json_ld
from apps.downloader.services import YtDlpService, DownloaderError

#: Tracks a visitor without VIP may preview from a playlist.
FREE_PLAYLIST_LIMIT = 5


# ---------------------------------------------------------------------------
# Helpers (DRY: single place for repeated logic)
# ---------------------------------------------------------------------------

def _resolve_site_key(request: HttpRequest, site_key: str) -> str:
    """Return the effective site_key, preferring subdomain override."""
    sub = getattr(request, "downloader_site_key", None)
    return sub if sub else site_key


def _is_subdomain(request: HttpRequest) -> bool:
    return bool(getattr(request, "downloader_site_key", None))


def _check_vip(request: HttpRequest) -> bool:
    """Check if the current user has an active VIP subscription."""
    if not request.user.is_authenticated:
        return False
    vip = getattr(request.user, "vip", None)
    return bool(vip and vip.is_vip_active)


def _activate_playlist_access(request: HttpRequest) -> tuple[bool, int | None]:
    """Decide how many playlist tracks this request may fetch.

    Returns ``(is_vip, max_items)``. Free visitors get ``FREE_PLAYLIST_LIMIT``
    tracks; VIP gets ``None`` (unlimited). A one-time VIP pass is consumed here —
    a monthly plan is not.
    """
    if not _check_vip(request):
        return False, FREE_PLAYLIST_LIMIT

    vip = request.user.vip
    if vip.plan == VipPlan.ONE_TIME:
        vip.consume_one_time()

    return True, None


class _SiteUrlBuilder:
    """Builds canonical, hreflang, and sitemap URLs for a downloader site.

    Single Responsibility: all URL construction logic lives here.
    Open/Closed: new URL types can be added as methods without modifying existing ones.
    """

    def __init__(self, request: HttpRequest, site_key: str):
        host = request.get_host().split(":")[0]
        is_local = host.startswith("localhost") or host.startswith("127.")
        self._scheme = "http" if is_local else "https"
        self._host = host
        self._is_subdomain = _is_subdomain(request)
        self._site_key = site_key

    def _base(self) -> str:
        return f"{self._scheme}://{self._host}"

    def _site_path(self, lang: str) -> str:
        """Return the path portion for EN or VI."""
        if self._is_subdomain:
            return "/vi/" if lang == "vi" else "/"
        if lang == "vi":
            return f"/vi/{self._site_key}/"
        return f"/{self._site_key}/"

    def canonical(self, lang: str) -> str:
        return self._base() + self._site_path(lang)

    def hreflangs(self) -> list[dict[str, str]]:
        base = self._base()
        en = base + self._site_path("en")
        vi = base + self._site_path("vi")
        return [
            {"lang": "en", "url": en},
            {"lang": "vi", "url": vi},
            {"lang": "x-default", "url": en},
        ]

    def sitemap_pair(self) -> tuple[str, str]:
        """Return (en_url, vi_url) for sitemap XML."""
        base = self._base()
        return base + self._site_path("en"), base + self._site_path("vi")


# ---------------------------------------------------------------------------
# Views — each has one clear flow
# ---------------------------------------------------------------------------

def downloader_site_view(request: HttpRequest, site_key: str = "", lang: str = "en") -> HttpResponse:
    """Main downloader page: show search form + results (if URL submitted)."""

    # 1. Resolve site
    site_key = _resolve_site_key(request, site_key)
    if site_key not in SITE_KEYS:
        return HttpResponse("Not Found", status=404)

    # 2. Build SEO data
    seo = get_site_seo(site_key, lang)
    urls = _SiteUrlBuilder(request, site_key)
    canonical = urls.canonical(lang)
    hreflangs = urls.hreflangs()
    json_ld_list = build_site_json_ld(site_key, lang, canonical)

    # 3. Extract media (if URL submitted)
    media = None
    playlist = None
    error_message = None
    is_vip = False
    submitted_url = request.GET.get("url", "").strip()
    if submitted_url:
        try:
            if YtDlpService.is_playlist_url(submitted_url, site_key):
                is_vip, max_items = _activate_playlist_access(request)
                playlist = YtDlpService.extract_playlist(
                    submitted_url, site_key, max_items=max_items
                )
            else:
                is_vip = _check_vip(request)
                media = YtDlpService.extract_media(submitted_url, site_key)
        except DownloaderError as exc:
            error_message = str(exc)
            is_vip = is_vip or _check_vip(request)

    # 4. Render
    context = {
        "seo": seo,
        "lang": lang,
        "site_key": site_key,
        "canonical": canonical,
        "hreflangs": hreflangs,
        "json_ld_json": json.dumps(json_ld_list, ensure_ascii=False),
        "media": media,
        "playlist": playlist,
        "free_playlist_limit": FREE_PLAYLIST_LIMIT,
        "vip_upsell": bool(playlist and playlist["is_truncated"]),
        "remaining_tracks": (
            playlist["total_count"] - playlist["fetched_count"] if playlist else 0
        ),
        "error_message": error_message,
        "submitted_url": submitted_url,
        "is_vip": is_vip,
    }
    html = render_to_string("downloader/site.html", context, request=request)
    return HttpResponse(html)


def downloader_download_view(request: HttpRequest, site_key: str = "") -> HttpResponse:
    """Direct download redirect — resolves a stream URL and sends user there."""

    # 1. Resolve site
    site_key = _resolve_site_key(request, site_key)
    if site_key not in SITE_KEYS:
        return HttpResponse("Not Found", status=404)

    # 2. Validate params
    raw_url = request.GET.get("url", "").strip()
    format_id = request.GET.get("format_id", "").strip()
    if not raw_url:
        return HttpResponseBadRequest("Missing 'url' parameter.")

    # 3. A playlist track link has no format id — it downloads with the default
    #    best stream, so no format lookup is needed.
    # 4. Resolve stream and redirect
    try:
        result = YtDlpService.resolve_download_stream(raw_url, site_key, format_id)
    except DownloaderError as exc:
        return HttpResponseBadRequest(str(exc))

    return HttpResponseRedirect(result["stream_url"])


def downloader_sitemap_view(request: HttpRequest, site_key: str = "") -> HttpResponse:
    """Generate sitemap XML for a single downloader site."""

    # 1. Resolve site
    site_key = _resolve_site_key(request, site_key)
    if site_key not in SITE_KEYS:
        return HttpResponse("Not Found", status=404)

    # 2. Build URLs (reuse builder — DRY)
    urls = _SiteUrlBuilder(request, site_key)
    en_url, vi_url = urls.sitemap_pair()

    # 3. Render XML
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
