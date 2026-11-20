"""Downloader views — SSR pages for Y2Mate, SnapTik, SnapSound.

Responsibilities are split cleanly:
  - URL building        → _SiteUrlBuilder (single place for scheme/host/path logic)
  - Subdomain resolving → _resolve_site_key() (DRY — called once per view)
  - Tier decisions      → QuotaService.for_request() (single source of truth)
  - Streaming transport → apps.downloader.streaming (no HTTP here)
  - Each view function  → one clear flow: resolve → validate → act → respond
"""
import json
from urllib.parse import urlencode

from django.contrib.auth import get_user_model
from django.db import transaction
from django.http import (
    HttpRequest,
    HttpResponse,
    HttpResponseBadRequest,
)
from django.template.loader import render_to_string

from apps.downloader import streaming
from apps.downloader.seo_catalog import SITE_KEYS, get_site_seo, build_site_json_ld
from apps.downloader.services import (
    DownloaderError,
    QualityGate,
    QualityLockedError,
    QuotaService,
    YtDlpService,
)

#: Tracks a visitor without VIP may preview from a playlist.
FREE_PLAYLIST_LIMIT = 5

#: Messages for the download gate, one per tier.
LOGIN_REQUIRED_MESSAGE = "Sign in to download up to 1080p."
VIP_REQUIRED_MESSAGE = "This quality requires VIP."


def _daily_limit_message() -> str:
    """The 429 body, derived from the quota constant so the copy cannot drift."""
    return (
        f"Daily limit reached. Your {QuotaService.DAILY_FREE_VIDEO_LIMIT} downloads "
        "reset at 00:00 UTC."
    )


# ---------------------------------------------------------------------------
# Helpers (DRY: single place for repeated logic)
# ---------------------------------------------------------------------------

def _resolve_site_key(request: HttpRequest, site_key: str) -> str:
    """Return the effective site_key, preferring subdomain override."""
    sub = getattr(request, "downloader_site_key", None)
    return sub if sub else site_key


def _is_subdomain(request: HttpRequest) -> bool:
    return bool(getattr(request, "downloader_site_key", None))


def _detect_lang(request: HttpRequest) -> str:
    """Detect the language from the request path or localStorage hint.

    Download endpoints (/<site_key>/download/) don't carry a lang kwarg, so
    we infer it from the Referer header path or fall back to 'en'.
    """
    # Direct path check (covers /vi/<site_key>/, /vn/<site_key>/, and /en/<site_key>/)
    path = request.path_info
    if path.startswith("/vi/") or path.startswith("/vn/"):
        return "vi"
    if path.startswith("/en/"):
        return "en"
    # Check Referer for download endpoint (the page that linked here)
    referer = request.META.get("HTTP_REFERER", "")
    if "/vi/" in referer or "/vn/" in referer:
        return "vi"
    return "en"


def _quality_message(request: HttpRequest) -> str:
    """The tier-specific refusal sent with a 403 for a locked quality."""
    return VIP_REQUIRED_MESSAGE if request.user.is_authenticated else LOGIN_REQUIRED_MESSAGE


def _try_record_download(
    request: HttpRequest,
    quota,
    result: dict,
    site_key: str,
    raw_url: str,
    *,
    upstream=None,
) -> HttpResponse | None:
    """Record a download atomically, returning a 429/403 response on race loss.

    When ``upstream`` is not ``None`` it is closed if an error, quota
    exhaustion, or one-time VIP pass race loss occurs (plain-proxy path).
    Returns ``None`` on success so the caller can proceed with streaming.
    """
    user_model = get_user_model()
    exhausted = False
    pass_lost = False
    try:
        with transaction.atomic():
            if result["is_video"] and not quota.is_vip and request.user.is_authenticated:
                list(
                    user_model.objects.select_for_update()
                    .filter(pk=request.user.pk)
                    .values_list("pk", flat=True)
                )
                if QuotaService.used_today(request.user) >= QuotaService.DAILY_FREE_VIDEO_LIMIT:
                    exhausted = True

            if not exhausted:
                pass_lost = not QuotaService.record_download(
                    request.user,
                    site_key,
                    result["height"],
                    result["quality"],
                    is_video=result["is_video"],
                    is_vip=quota.is_vip,
                )
    except Exception:
        if upstream is not None:
            upstream.close()
        raise

    if exhausted:
        if upstream is not None:
            upstream.close()
        return _render_site(
            request, site_key, _detect_lang(request), status=429, quota=quota,
            submitted_url=raw_url, quota_notice=_daily_limit_message(),
        )

    if pass_lost:
        if upstream is not None:
            upstream.close()
        return _render_site(
            request, site_key, _detect_lang(request), status=403, quota=quota,
            submitted_url=raw_url, quota_notice=VIP_REQUIRED_MESSAGE,
        )
    return None


def _is_over_cap(result: dict, max_height: int) -> bool:
    """Whether a resolved video exceeds ``max_height``.

    A known height is a plain comparison. An unknown height (0/missing) can only
    be "over" a *finite* cap — R9 fails closed at the capped tiers, but an
    unlimited tier accepts it, because nothing unknown can exceed infinity.
    Treating it as over-cap for VIP would refuse a stream the tier allows and
    upsell a pass the user already has.

    Audio never reaches this check — callers gate it on ``result["is_video"]``.
    """
    height = result["height"]
    if height > max_height:
        return True
    if height <= 0:
        return max_height < QuotaService.VIP_MAX_HEIGHT
    return False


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

    def site_path(self, lang: str) -> str:
        """Return the path portion for EN or VI."""
        if self._is_subdomain:
            if lang == "vi":
                return "/vi/"
            if lang == "en":
                return "/en/"
            return "/"
        if lang == "vi":
            return f"/vi/{self._site_key}/"
        if lang == "en":
            return f"/en/{self._site_key}/"
        return f"/{self._site_key}/"

    def canonical(self, lang: str) -> str:
        return self._base() + self.site_path(lang)

    def hreflangs(self) -> list[dict[str, str]]:
        base = self._base()
        en = base + self.site_path("en")
        vi = base + self.site_path("vi")
        return [
            {"lang": "en", "url": en},
            {"lang": "vi", "url": vi},
            {"lang": "x-default", "url": en},
        ]

    def sitemap_pair(self) -> tuple[str, str]:
        """Return (en_url, vi_url) for sitemap XML."""
        base = self._base()
        return base + self.site_path("en"), base + self.site_path("vi")


def _site_context(
    request: HttpRequest,
    site_key: str,
    lang: str,
    *,
    quota=None,
    media=None,
    playlist=None,
    error_message=None,
    submitted_url="",
    quota_notice=None,
) -> dict:
    """Build the template context. Single owner of the page's variables.

    ``quota`` is accepted so a caller that already decided the tier does not
    read it twice; when omitted it is decided here.
    """
    if quota is None:
        quota = QuotaService.for_request(request)
    seo = get_site_seo(site_key, lang)
    seo_en = get_site_seo(site_key, "en")
    seo_vi = get_site_seo(site_key, "vi")
    urls = _SiteUrlBuilder(request, site_key)
    canonical = urls.canonical(lang)

    # The form must post back to the *site page*, not to whatever route rendered
    # it — the refusal page lives at /<site_key>/download/, where an empty action
    # would submit straight into the download endpoint again.
    site_page = urls.site_path(lang)
    search_action = site_page
    auth_next = (
        f"{site_page}?{urlencode({'url': submitted_url})}"
        if submitted_url
        else site_page
    )

    # The VIP upsell serves two audiences: a truncated playlist preview, and a
    # video page where a signed-in free user can see a locked format. A guest is
    # excluded — their locked rows already point at /login/.
    vip_upsell = bool(
        (playlist and playlist["is_truncated"])
        or (
            media
            and not quota.is_vip
            and request.user.is_authenticated
            and any(fmt.get("locked") for fmt in media["video_formats"])
        )
    )
    return {
        "seo": seo,
        "seo_en": seo_en,
        "seo_vi": seo_vi,
        "lang": lang,
        "site_key": site_key,
        "canonical": canonical,
        "search_action": search_action,
        "auth_next": auth_next,
        "hreflangs": urls.hreflangs(),
        "json_ld_json": json.dumps(
            build_site_json_ld(site_key, lang, canonical), ensure_ascii=False
        ),
        "media": media,
        "playlist": playlist,
        "free_playlist_limit": FREE_PLAYLIST_LIMIT,
        "daily_limit": QuotaService.DAILY_FREE_VIDEO_LIMIT,
        "vip_upsell": vip_upsell,
        "remaining_tracks": (
            playlist["total_count"] - playlist["fetched_count"] if playlist else 0
        ),
        "error_message": error_message,
        "submitted_url": submitted_url,
        "quota_notice": quota_notice,
        "is_vip": quota.is_vip,
        "max_height": quota.max_height,
        "remaining": quota.remaining,
        "unlimited_playlist": quota.unlimited_playlist,
    }


def _render_site(request: HttpRequest, site_key: str, lang: str, status=200, **overrides) -> HttpResponse:
    """Render the site page from a context — shared by the page and its refusals."""
    context = _site_context(request, site_key, lang, **overrides)
    html = render_to_string("downloader/site.html", context, request=request)
    return HttpResponse(html, status=status)


# ---------------------------------------------------------------------------
# Views — each has one clear flow
# ---------------------------------------------------------------------------

def downloader_site_view(request: HttpRequest, site_key: str = "", lang: str = "en") -> HttpResponse:
    """Main downloader page: show search form + results (if URL submitted)."""

    # 1. Resolve site
    site_key = _resolve_site_key(request, site_key)
    if site_key not in SITE_KEYS:
        return HttpResponse("Not Found", status=404)

    # 2. Decide the tier once — every branch below reads the same quota
    quota = QuotaService.for_request(request)

    # 3. Extract media (if URL submitted)
    media = None
    playlist = None
    error_message = None
    submitted_url = request.GET.get("url", "").strip()
    if submitted_url:
        try:
            if YtDlpService.is_playlist_url(submitted_url, site_key):
                playlist = YtDlpService.extract_playlist(
                    submitted_url,
                    site_key,
                    max_items=None if quota.unlimited_playlist else FREE_PLAYLIST_LIMIT,
                )
            else:
                media = YtDlpService.extract_media(submitted_url, site_key)
                media["video_formats"] = QualityGate.mark(media["video_formats"], quota)
        except DownloaderError as exc:
            error_message = str(exc)

    # 4. Render
    return _render_site(
        request,
        site_key,
        lang,
        quota=quota,
        media=media,
        playlist=playlist,
        error_message=error_message,
        submitted_url=submitted_url,
    )


def downloader_download_view(request: HttpRequest, site_key: str = ""):
    """Proxy one resolved media stream to the client, gated by the tier quota.

    The upstream URL never reaches the browser, so the quality gate is enforced
    here rather than by hiding rows in the page.
    """

    # 1. Resolve site
    site_key = _resolve_site_key(request, site_key)
    if site_key not in SITE_KEYS:
        return HttpResponse("Not Found", status=404)

    # Detect language from referer/path so error pages render in the right lang
    lang = _detect_lang(request)

    # 2. Validate params
    raw_url = request.GET.get("url", "").strip()
    format_id = request.GET.get("format_id", "").strip()
    if not raw_url:
        return HttpResponseBadRequest("Missing 'url' parameter.")

    # 3. Decide the tier before extraction (extraction is the expensive step)
    quota = QuotaService.for_request(request)
    cap = None if quota.max_height >= QuotaService.VIP_MAX_HEIGHT else quota.max_height

    # 4. Resolve the stream in a single yt-dlp extraction. Playlist track links
    #    carry no format_id, so pass the tier cap directly to pick the best
    #    allowed format (or fail closed with QualityLockedError).
    try:
        result = YtDlpService.resolve_download_stream(
            raw_url,
            site_key,
            format_id,
            max_height=cap if not format_id else None,
        )
    except QualityLockedError:
        # Daily quota exhaustion takes precedence over quality lock (429 before
        # 403); QualityLockedError only fires when video formats exist.
        if quota.remaining is not None and quota.remaining <= 0:
            return _render_site(
                request, site_key, lang, status=429, quota=quota,
                submitted_url=raw_url, quota_notice=_daily_limit_message(),
            )
        return _render_site(
            request, site_key, lang, status=403, quota=quota,
            submitted_url=raw_url, quota_notice=_quality_message(request),
        )
    except DownloaderError as exc:
        return HttpResponseBadRequest(str(exc))

    # 5. Exhausted daily video allowance. Keyed off is_video, not height, so a
    #    video with an unknown height still consumes quota; genuine audio (which
    #    records height 0) is never blocked.
    if result["is_video"] and quota.remaining is not None and quota.remaining <= 0:
        return _render_site(
            request, site_key, lang, status=429, quota=quota,
            submitted_url=raw_url, quota_notice=_daily_limit_message(),
        )

    # 6. The cap is a hard gate, checked on the *final* result. An explicit
    #    format above the cap is a refusal rather than a degradation. A video
    #    with an unknown height counts as over-cap (fail closed).
    if result["is_video"] and _is_over_cap(result, quota.max_height):
        return _render_site(
            request, site_key, lang, status=403, quota=quota,
            submitted_url=raw_url, quota_notice=_quality_message(request),
        )

    # Re-verify quota right before opening upstream (extraction takes seconds).
    if (
        result["is_video"]
        and not quota.is_vip
        and request.user.is_authenticated
        and QuotaService.used_today(request.user) >= QuotaService.DAILY_FREE_VIDEO_LIMIT
    ):
        return _render_site(
            request, site_key, lang, status=429, quota=quota,
            submitted_url=raw_url, quota_notice=_daily_limit_message(),
        )

    # 7–9. Two paths: ffmpeg merge (video-only + audio) or plain proxy.
    uses_merge = bool(result.get("audio_url")) and streaming.can_merge()

    if uses_merge:
        # ffmpeg handles upstream fetching itself; record the download, then
        # hand off to the merge streamer.
        _record_or_429 = _try_record_download(
            request, quota, result, site_key, raw_url, upstream=None,
        )
        if _record_or_429 is not None:
            return _record_or_429

        try:
            return streaming.merge_response(
                result["stream_url"],
                result["audio_url"],
                result["filename"],
                result["ext"],
            )
        except DownloaderError as exc:
            return HttpResponseBadRequest(str(exc))

    # 7. Plain proxy — open upstream first (a failure must not count as a download)
    try:
        upstream = streaming.upstream_body(result["stream_url"])
    except DownloaderError as exc:
        return HttpResponseBadRequest(str(exc))

    # 8. Record download; close upstream on DB error or quota race
    _record_or_429 = _try_record_download(
        request, quota, result, site_key, raw_url, upstream=upstream,
    )
    if _record_or_429 is not None:
        return _record_or_429

    # 9. Relay it
    try:
        return streaming.attachment_response(upstream, result["filename"])
    except Exception:
        upstream.close()
        raise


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


def pricing_view(request: HttpRequest) -> HttpResponse:
    """Static pricing page for VIP plans."""
    html = render_to_string("downloader/pricing.html", {}, request=request)
    return HttpResponse(html)
