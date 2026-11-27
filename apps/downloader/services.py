"""Downloader services — URL validation, media extraction, format processing.

Architecture (SOLID):
  - URLValidator           → validates & normalizes URLs per platform (S, O)
  - MediaFormatter         → formats duration, filesize, filenames (S)
  - FormatClassifier       → classifies raw yt-dlp formats into video/audio (S, O)
  - YtDlpService           → orchestrates extraction using above components (S, D)
  - DownloaderError        → single exception type for all downloader errors (I)
  - QuotaService           → decides tier limits and UTC-day usage (S)
  - QualityGate            → annotates formats as locked per tier (S)

Open/Closed: adding a new platform = add entry to PLATFORM_DOMAINS +
  FormatClassifier — no changes to existing logic.
Dependency Inversion: YtDlpService delegates to URLValidator, FormatClassifier,
  MediaFormatter instead of doing everything inline.
"""
import hashlib
import re
from datetime import datetime, time
from datetime import timezone as dt_timezone
from typing import Any, NamedTuple
from urllib.parse import parse_qs, urlparse

import yt_dlp
from django.core.cache import cache
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import VipPlan
from apps.downloader.models import DownloadRecord


# ---------------------------------------------------------------------------
# Exception
# ---------------------------------------------------------------------------

class DownloaderError(Exception):
    """Raised when URL validation or media extraction fails."""


class QualityLockedError(DownloaderError):
    """The only streams a URL offers are above the requester's quality cap.

    A subclass so existing ``except DownloaderError`` handlers stay correct, but
    specific enough for the download view to answer 403 instead of 400.
    """


# ---------------------------------------------------------------------------
# Single Responsibility: QuotaService — decides tier and daily usage
# ---------------------------------------------------------------------------

class DownloadQuota(NamedTuple):
    """What a requester is allowed: a max video height and optional daily count."""

    max_height: int
    remaining: int | None
    is_vip: bool
    unlimited_playlist: bool


class QuotaService:
    """Single source of truth for tier limits and the UTC-day video count.

    Guests are unlimited (``remaining is None``); authenticated non-VIP users
    get a daily video allowance; VIP users are unlimited. Only video rows
    (``height > 0``) count against the allowance — audio never consumes quota.
    """

    GUEST_MAX_HEIGHT = 720
    FREE_MAX_HEIGHT = 1080
    VIP_MAX_HEIGHT = 1_000_000
    DAILY_FREE_VIDEO_LIMIT = 5

    @classmethod
    def for_request(cls, request) -> DownloadQuota:
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated:
            vip = getattr(user, "vip", None)
            if vip is not None and vip.is_vip_active:
                return DownloadQuota(cls.VIP_MAX_HEIGHT, None, True, True)
            used = cls.used_today(user)
            remaining = max(cls.DAILY_FREE_VIDEO_LIMIT - used, 0)
            return DownloadQuota(cls.FREE_MAX_HEIGHT, remaining, False, False)
        return DownloadQuota(cls.GUEST_MAX_HEIGHT, None, False, False)

    @classmethod
    def record_download(
        cls,
        user,
        site_key: str,
        height: int,
        quality: str,
        *,
        is_video: bool | None = None,
        is_vip: bool | None = None,
    ) -> bool:
        """Write the analytics row, then spend a one-time VIP pass for a video.

        A one-time pass unlocks *one video download*, not a viewing session, so
        consumption belongs here rather than in the page view. Audio never
        spends it — matching how audio never counts against the daily allowance.
        ``is_video`` defaults from ``height > 0`` for callers without a resolved
        stream dict; passing ``is_video=True`` ensures height-less videos still
        consume a one-time VIP pass.

        ``is_vip`` is the tier the caller actually gated on (``quota.is_vip``).
        When omitted it is derived from ``vip.is_vip_active``, which is what a
        direct caller means. Passing ``is_vip=False`` is essential for a user
        whose one-time pass is already spent: they are being served as the free
        tier, so this must not try (and fail) to spend the pass again.

        Returns whether the download may proceed. ``False`` means a one-time
        pass was needed and this call lost the race — another concurrent
        download spent it — so no row is written and the caller must refuse.
        """
        authed_user = user if user is not None and user.is_authenticated else None
        counts_as_video = (height > 0) if is_video is None else is_video

        with transaction.atomic():
            if counts_as_video and authed_user is not None:
                vip = getattr(authed_user, "vip", None)
                if vip is not None and vip.plan == VipPlan.ONE_TIME:
                    effective_vip = vip.is_vip_active if is_vip is None else is_vip
                    if effective_vip:
                        # consume_one_time() owns the "still usable" predicate
                        # inside the UPDATE, so a concurrent request cannot
                        # spend the same pass twice.
                        if not vip.consume_one_time():
                            return False

            DownloadRecord.objects.create(
                user=authed_user,
                site_key=site_key,
                height=height,
                quality=quality,
            )
        return True

    @classmethod
    def used_today(cls, user) -> int:
        """Count today's video downloads for ``user`` in UTC (not local time)."""
        today = timezone.now().astimezone(dt_timezone.utc).date()
        start = datetime.combine(today, time.min, tzinfo=dt_timezone.utc)
        return DownloadRecord.objects.filter(
            user=user,
            created_at__gte=start,
            height__gt=0,
        ).count()


# ---------------------------------------------------------------------------
# Single Responsibility: QualityGate — annotate formats as locked/unlocked
# ---------------------------------------------------------------------------

class QualityGate:
    """Marks formats above the requester's tier as locked, without mutating input.

    ``mark`` only sees the quota, so the reason for a lock is derived from the
    tier: the guest cap means "login", any other cap means "vip". Audio rows
    carry ``bitrate`` with no ``height`` and are never locked; video rows with
    unknown height (``height <= 0``) fail closed for capped tiers and remain
    unlocked only when ``max_height >= QuotaService.VIP_MAX_HEIGHT``.
    """

    @staticmethod
    def exceeds_video_cap(height: int, max_height: int) -> bool:
        if height <= 0:
            return max_height < QuotaService.VIP_MAX_HEIGHT
        return height > max_height

    @staticmethod
    def mark(formats: list[dict], quota: DownloadQuota) -> list[dict]:
        reason = "login" if quota.max_height == QuotaService.GUEST_MAX_HEIGHT else "vip"
        marked: list[dict] = []
        for fmt in formats:
            entry = dict(fmt)
            height = entry.get("height") or 0
            is_audio = "bitrate" in entry and not entry.get("height")
            locked = not is_audio and QualityGate.exceeds_video_cap(height, quota.max_height)
            entry["locked"] = locked
            entry["unlock_reason"] = reason if locked else ""
            marked.append(entry)
        return marked


# ---------------------------------------------------------------------------
# Platform registry (Open/Closed: add new platform = add entry here)
# ---------------------------------------------------------------------------

PLATFORM_DOMAINS: dict[str, tuple[str, ...]] = {
    "y2mate": (
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
        "youtube-nocookie.com",
    ),
    "snaptik": (
        "tiktok.com",
        "www.tiktok.com",
        "m.tiktok.com",
        "vm.tiktok.com",
        "vt.tiktok.com",
    ),
    "snapsound": (
        "soundcloud.com",
        "www.soundcloud.com",
        "m.soundcloud.com",
        "on.soundcloud.com",
        "snd.sc",
    ),
}

PLATFORM_LABELS: dict[str, str] = {
    "y2mate": "YouTube (youtube.com / youtu.be)",
    "snaptik": "TikTok (tiktok.com / vm.tiktok.com)",
    "snapsound": "SoundCloud (soundcloud.com)",
}


# ---------------------------------------------------------------------------
# Single Responsibility: MediaFormatter — formatting only
# ---------------------------------------------------------------------------

class MediaFormatter:
    """Pure formatting helpers — no side effects, no I/O."""

    @staticmethod
    def format_duration(seconds: int | float | None) -> str:
        if not seconds or seconds <= 0:
            return "00:00"
        total = int(seconds)
        hours, rem = divmod(total, 3600)
        minutes, secs = divmod(rem, 60)
        if hours > 0:
            return f"{hours:02d}:{minutes:02d}:{secs:02d}"
        return f"{minutes:02d}:{secs:02d}"

    @staticmethod
    def format_size(num_bytes: int | float | None) -> str:
        if not num_bytes or num_bytes <= 0:
            return "—"
        mb = float(num_bytes) / (1024 * 1024)
        if mb >= 1:
            return f"{mb:.1f} MB"
        kb = float(num_bytes) / 1024
        return f"{kb:.0f} KB"

    @staticmethod
    def safe_filename(title: str, ext: str) -> str:
        cleaned = re.sub(r"[^\w\s\-.]", "", title or "media").strip()
        cleaned = re.sub(r"\s+", "_", cleaned)[:80] or "media"
        return f"{cleaned}.{ext.lstrip('.')}"


# ---------------------------------------------------------------------------
# Single Responsibility: URLValidator — validation only
# ---------------------------------------------------------------------------

class URLValidator:
    """Validates and normalizes URLs against platform domain allowlists."""

    @classmethod
    def validate(cls, raw_url: str, site_key: str) -> str:
        url = (raw_url or "").strip()
        if not url:
            raise DownloaderError("Please enter a valid media link.")

        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise DownloaderError("Invalid URL format. Link must start with https://")

        host = parsed.netloc.lower().split(":")[0]
        allowed = PLATFORM_DOMAINS.get(site_key, ())
        if allowed and not any(host == d or host.endswith("." + d) for d in allowed):
            label = PLATFORM_LABELS.get(site_key, site_key)
            raise DownloaderError(
                f"Unsupported link for this tool. Please paste a valid {label} URL."
            )

        return url

    @classmethod
    def is_playlist_url(cls, raw_url: str, site_key: str) -> bool:
        """Detect if URL points to a playlist/folder/set rather than a single item.

        A single video that happens to carry a ``list=`` param (YouTube "watch in
        playlist") is still a single video — only genuine collection URLs count.
        """
        url = (raw_url or "").strip().lower()
        if not url:
            return False
        parsed = urlparse(url)
        path = parsed.path

        if site_key == "y2mate":
            if "/playlist" in path:
                return True
            if path in ("/watch", "/watch/"):
                return False
            return bool(parse_qs(parsed.query).get("list"))
        if site_key == "snapsound":
            return "/sets/" in path
        return False


# ---------------------------------------------------------------------------
# Single Responsibility: FormatClassifier — classify raw formats
# ---------------------------------------------------------------------------

class FormatClassifier:
    """Classifies raw yt-dlp format dicts into structured video/audio entries."""

    @classmethod
    def classify(
        cls, raw_formats: list[dict], site_key: str
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        """Return (video_formats, audio_formats) — sorted and deduplicated."""
        video_formats: list[dict[str, Any]] = []
        audio_formats: list[dict[str, Any]] = []

        for fmt in raw_formats:
            if not fmt.get("url"):
                continue

            entry = cls._classify_one(fmt, site_key)
            if entry is None:
                continue

            if entry["_type"] == "video":
                video_formats.append(entry)
            else:
                audio_formats.append(entry)

        # Sort & dedup
        video_formats = cls._dedup_video(video_formats)
        audio_formats = cls._dedup_audio(audio_formats)
        return video_formats, audio_formats

    @classmethod
    def _classify_one(cls, fmt: dict, site_key: str) -> dict[str, Any] | None:
        # Skip non-direct protocols: HLS manifests (m3u8_native, m3u8),
        # DASH manifests, and storyboards (mhtml) cannot be proxied as a
        # single file download — only direct https/http streams work.
        protocol = (fmt.get("protocol") or "").lower()
        if protocol and protocol not in ("https", "http"):
            return None

        fmt_id = str(fmt.get("format_id") or "")
        ext = (fmt.get("ext") or "mp4").lower()
        vcodec = fmt.get("vcodec") or "none"
        acodec = fmt.get("acodec") or "none"
        width = fmt.get("width") or 0
        raw_height = fmt.get("height") or 0
        effective_height = (
            min(width, raw_height) if width > 0 and raw_height > 0 else raw_height
        )
        height = int(effective_height or 0)
        abr = fmt.get("abr") or fmt.get("tbr") or 0
        size_bytes = fmt.get("filesize") or fmt.get("filesize_approx")
        note = str(fmt.get("format_note") or "").lower()

        has_video = vcodec != "none" and site_key != "snapsound"
        has_audio = acodec != "none"

        if has_video:
            is_no_wm = site_key == "snaptik" and (
                "watermark" not in note and "wm" not in fmt_id.lower()
            )
            q_label = cls._video_quality_label(height, is_no_wm)
            return {
                "_type": "video",
                "format_id": fmt_id,
                "ext": ext.upper(),
                "quality": q_label,
                "height": int(height or 0),
                "has_audio": has_audio,
                "no_watermark": is_no_wm,
                "filesize_display": MediaFormatter.format_size(size_bytes),
                "url": fmt["url"],
            }

        if has_audio or site_key == "snapsound":
            bitrate = int(round(abr)) if abr else 128
            return {
                "_type": "audio",
                "format_id": fmt_id,
                "ext": "MP3" if ext in ("mp3", "mpeg") else ext.upper(),
                "quality": f"{bitrate}kbps",
                "bitrate": bitrate,
                "filesize_display": MediaFormatter.format_size(size_bytes),
                "url": fmt["url"],
            }

        return None

    @staticmethod
    def _video_quality_label(height: int, is_no_wm: bool) -> str:
        if height >= 2160:
            label = "4K UHD"
        elif height >= 1440:
            label = "2K QHD"
        elif height >= 1080:
            label = "1080p Full HD"
        elif height >= 720:
            label = "720p HD"
        elif height > 0:
            label = f"{height}p"
        else:
            label = "HD MP4"
        return f"{label} (No Watermark)" if is_no_wm else label

    @staticmethod
    def _dedup_video(formats: list[dict[str, Any]]) -> list[dict[str, Any]]:
        formats.sort(
            key=lambda x: (
                1 if x["has_audio"] else 0,
                1 if x["no_watermark"] else 0,
                x["height"],
            ),
            reverse=True,
        )
        seen: set[tuple[str, str, bool]] = set()
        result: list[dict[str, Any]] = []
        for vf in formats:
            key = (vf["quality"], vf["ext"], vf["has_audio"])
            if key not in seen:
                seen.add(key)
                result.append(vf)
        return result

    @staticmethod
    def _dedup_audio(formats: list[dict[str, Any]]) -> list[dict[str, Any]]:
        formats.sort(key=lambda x: x["bitrate"], reverse=True)
        seen: set[tuple[str, str]] = set()
        result: list[dict[str, Any]] = []
        for af in formats:
            key = (af["quality"], af["ext"])
            if key not in seen:
                seen.add(key)
                result.append(af)
        return result


# ---------------------------------------------------------------------------
# Orchestrator: YtDlpService — delegates to components above
# ---------------------------------------------------------------------------

class YtDlpService:
    """High-level service that orchestrates URL validation → yt-dlp extraction → formatting.

    Dependency Inversion: delegates to URLValidator, FormatClassifier, MediaFormatter
    instead of implementing everything inline.
    """

    @classmethod
    def validate_url(cls, raw_url: str, site_key: str) -> str:
        """Delegate to URLValidator (backward-compatible API)."""
        return URLValidator.validate(raw_url, site_key)

    @classmethod
    def is_playlist_url(cls, raw_url: str, site_key: str) -> bool:
        """Delegate to URLValidator (backward-compatible API)."""
        return URLValidator.is_playlist_url(raw_url, site_key)

    @classmethod
    def extract_media(cls, raw_url: str, site_key: str) -> dict[str, Any]:
        """Extract media info + available formats from a single URL."""
        url = URLValidator.validate(raw_url, site_key)

        # 1. Call yt-dlp
        info = cls._run_ytdlp(url, noplaylist=True)

        # Flatten single-entry playlist
        if "entries" in info and isinstance(info["entries"], list) and info["entries"]:
            info = info["entries"][0]

        # 2. Extract metadata
        title = info.get("title") or "Untitled Media"
        uploader = info.get("uploader") or info.get("channel") or info.get("artist") or "Creator"
        duration = info.get("duration") or 0
        thumbnail = info.get("thumbnail") or ""
        webpage_url = info.get("webpage_url") or url

        # 3. Classify formats
        raw_formats = info.get("formats") or []
        video_formats, audio_formats = FormatClassifier.classify(raw_formats, site_key)

        # 4. Fallback if no formats but top-level URL exists
        if not video_formats and not audio_formats and info.get("url"):
            video_formats, audio_formats = cls._fallback_format(info, site_key)

        return {
            "id": info.get("id") or "",
            "title": title,
            "uploader": uploader,
            "duration": duration,
            "duration_display": MediaFormatter.format_duration(duration),
            "thumbnail": thumbnail,
            "webpage_url": webpage_url,
            "video_formats": video_formats[:8],
            "audio_formats": audio_formats[:6],
        }

    @staticmethod
    def _preview_key(raw_url: str, site_key: str) -> str:
        digest = hashlib.sha256(raw_url.encode()).hexdigest()
        return f"download-preview:{site_key}:{digest}"

    @classmethod
    def preview_media(cls, raw_url: str, site_key: str) -> dict[str, Any]:
        media = cls.extract_media(raw_url, site_key)
        # Store the source formats before the view annotates them for this user's tier.
        cache.set(cls._preview_key(raw_url, site_key), media, timeout=60)
        return media

    @classmethod
    def resolve_download_stream(
        cls,
        raw_url: str,
        site_key: str,
        format_id: str,
        *,
        max_height: int | None = None,
    ) -> dict[str, Any]:
        """Resolve one format to its direct stream URL plus the facts a caller must gate on.

        An empty ``format_id`` (playlist track links) means "best available". A
        non-empty id that matches nothing is an error — never a silent fallback,
        or a requester could ask for a locked format and receive another one.
        ``height`` is 0 for audio so audio never consumes the video quota;
        ``is_video`` says whether the chosen format really is a video, because a
        video with an unknown height also reports 0.

        ``max_height`` only applies to the empty-id path: it picks the highest
        video at or under the cap so the caller can degrade a playlist track
        instead of refusing it. Audio-only media still resolves. When the media
        *does* have video but none of it fits, the cap fails closed with
        ``QualityLockedError`` — never a silent upgrade to a stream the caller is
        not entitled to.
        """
        media = cache.get(cls._preview_key(raw_url, site_key)) if format_id else None
        if media is None:
            media = cls.extract_media(raw_url, site_key)
        videos = media["video_formats"]
        audios = media["audio_formats"]
        all_formats = videos + audios
        if not all_formats:
            raise DownloaderError("No downloadable stream found for this URL.")

        if format_id:
            chosen = next((f for f in all_formats if f["format_id"] == format_id), None)
            if chosen is None:
                raise DownloaderError("That format is no longer available. Please search the link again.")
            is_video = any(f is chosen for f in videos)
        elif max_height is not None:
            chosen, is_video = cls._best_under_cap(media, max_height)
        else:
            chosen = all_formats[0]
            is_video = any(f is chosen for f in videos)

        ext = chosen["ext"].lower()

        # For video-only formats, pick the best compatible audio for merging
        audio_url = ""
        if is_video and not chosen.get("has_audio") and audios:
            best_audio = cls._best_audio_for_merge(audios, ext)
            if best_audio:
                audio_url = best_audio["url"]

        return {
            "stream_url": chosen["url"],
            "audio_url": audio_url,
            "filename": MediaFormatter.safe_filename(media["title"], ext),
            "ext": ext,
            "title": media["title"],
            "height": chosen.get("height") or 0,
            "quality": chosen.get("quality", ""),
            "is_video": is_video,
        }

    @classmethod
    def extract_playlist(
        cls, raw_url: str, site_key: str, max_items: int | None = 5
    ) -> dict[str, Any]:
        """Extract playlist/folder metadata.

        ``max_items=None`` means unlimited (VIP) — the caller decides the cap.
        """
        url = URLValidator.validate(raw_url, site_key)

        if site_key == "snaptik":
            raise DownloaderError("TikTok does not support playlist/folder downloads.")

        playlist_end = None if max_items is None else max_items + 20
        info = cls._run_ytdlp(
            url, noplaylist=False, flat="in_playlist", playlist_end=playlist_end
        )

        if not info:
            raise DownloaderError("No playlist data found at the provided URL.")

        entries = info.get("entries") or []
        if not entries:
            raise DownloaderError("This playlist appears to be empty.")

        playlist_title = info.get("title") or "Untitled Playlist"
        playlist_uploader = info.get("uploader") or info.get("channel") or "Creator"
        total_count = info.get("playlist_count") or len(entries)

        tracks: list[dict[str, Any]] = []
        for entry in entries:
            if max_items is not None and len(tracks) >= max_items:
                break
            if not entry:
                continue

            entry_thumbnail = ""
            thumbnails = entry.get("thumbnails")
            if thumbnails and isinstance(thumbnails, list) and thumbnails:
                entry_thumbnail = thumbnails[0].get("url", "")
            else:
                entry_thumbnail = entry.get("thumbnail") or ""

            tracks.append({
                "id": entry.get("id") or "",
                "title": entry.get("title") or f"Track {len(tracks) + 1}",
                "uploader": entry.get("uploader") or entry.get("channel") or playlist_uploader,
                "duration": entry.get("duration") or 0,
                "duration_display": MediaFormatter.format_duration(entry.get("duration") or 0),
                "thumbnail": entry_thumbnail,
                "url": entry.get("url") or entry.get("webpage_url") or "",
                "webpage_url": entry.get("webpage_url") or entry.get("url") or "",
            })

        return {
            "is_playlist": True,
            "playlist_title": playlist_title,
            "playlist_uploader": playlist_uploader,
            "total_count": total_count,
            "fetched_count": len(tracks),
            "max_items": max_items,
            "is_truncated": max_items is not None and total_count > max_items,
            "tracks": tracks,
        }

    # --- Private helpers ---

    @staticmethod
    def _best_audio_for_merge(
        audios: list[dict[str, Any]], video_ext: str
    ) -> dict[str, Any] | None:
        """Pick the best audio format whose container is compatible with *video_ext*.

        MP4 video pairs with M4A/MP4 audio (AAC) for a clean ``-c copy`` merge;
        WEBM pairs with WEBM audio (Opus/Vorbis). When no native match exists,
        fall back to the highest-bitrate audio regardless of container — ffmpeg
        can still mux it, though it may need a codec copy into a compatible
        wrapper.  Audios are already sorted by descending bitrate from dedup.
        """
        if video_ext in ("mp4", "m4a"):
            compatible_exts = ("m4a", "mp4")
        elif video_ext == "webm":
            compatible_exts = ("webm",)
        else:
            compatible_exts = ()

        preferred = [a for a in audios if a["ext"].lower() in compatible_exts]
        candidates = preferred or audios
        return candidates[0] if candidates else None

    @staticmethod
    def _best_under_cap(
        media: dict[str, Any], max_height: int
    ) -> tuple[dict[str, Any], bool]:
        """Return ``(chosen_format, is_video)`` at or under ``max_height``.

        Preference order, and the cap fails closed rather than leaking quality:

        1. Highest video whose height is known and fits (tie-break: has audio).
        2. Audio, only when the media offers no video at all — an audio-only
           track has no quality to gate, so it is always allowed.
        3. Otherwise ``QualityLockedError``: there is video, but none of it is
           within the cap. A height-less video counts as unknown/over-cap.

        Formats are not guaranteed sorted, so "highest" is computed explicitly.
        """
        videos = media["video_formats"]
        fitting = [
            f for f in videos if 0 < (f.get("height") or 0) <= max_height
        ]
        if fitting:
            chosen = max(
                fitting,
                key=lambda f: (f.get("height") or 0, bool(f.get("has_audio"))),
            )
            return chosen, True

        audio = media["audio_formats"]
        if not videos and audio:
            return audio[0], False

        raise QualityLockedError(
            "This media is only available above your quality limit. Please sign in or upgrade to VIP."
        )

    _ANSI_ESCAPE_RE = re.compile(r"\x1b\[[0-9;]*m")
    _YTDLP_PREFIX_RE = re.compile(r"^ERROR:\s*(?:\[[^\]]+\]\s*[^:]+:\s*)?", re.IGNORECASE)

    @classmethod
    def _clean_ytdlp_error(cls, raw: str) -> str:
        """Strip ANSI color codes and noisy yt-dlp 'ERROR: [youtube] id:' prefix."""
        no_ansi = cls._ANSI_ESCAPE_RE.sub("", raw or "").strip()
        return cls._YTDLP_PREFIX_RE.sub("", no_ansi).strip() or no_ansi

    _YOUTUBE_FALLBACK_EXTRACTOR_ARGS = {
        "youtube": {
            # Fallback for YouTube Kids / SABR-only videos where default clients
            # return "This video is not available" or storyboards only.
            "player_client": ["android", "web"],
        }
    }

    @staticmethod
    def _has_direct_media_stream(info: dict[str, Any]) -> bool:
        """Return True if info contains at least one direct HTTP(S) video or audio format."""
        if not info:
            return False
        entries = info.get("entries")
        target = entries[0] if isinstance(entries, list) and entries else info
        if not isinstance(target, dict):
            return False
        for fmt in target.get("formats") or []:
            if not fmt.get("url"):
                continue
            protocol = (fmt.get("protocol") or "").lower()
            if protocol and protocol not in ("https", "http"):
                continue
            if (fmt.get("vcodec") or "none") != "none" or (fmt.get("acodec") or "none") != "none":
                return True
        return bool(target.get("url"))

    @classmethod
    def _run_ytdlp(
        cls,
        url: str,
        *,
        noplaylist: bool = True,
        flat: str | bool = False,
        playlist_end: int | None = None,
    ) -> dict[str, Any]:
        """Run yt-dlp with given options and return sanitized info dict.

        Uses yt-dlp's default player clients first (preserving 1080p/2K/4K + audio),
        and falls back to the Android client only when default extraction fails or
        yields no direct HTTP(S) streams (e.g. YouTube Kids / SABR-only videos).
        """
        opts: dict[str, Any] = {
            "quiet": True,
            "no_warnings": True,
            "no_color": True,
            "noplaylist": noplaylist,
            "skip_download": True,
            "extract_flat": flat,
        }
        if playlist_end is not None:
            opts["playlistend"] = playlist_end

        try:
            with yt_dlp.YoutubeDL(opts) as ydl:
                raw_info = ydl.extract_info(url, download=False)
                info = ydl.sanitize_info(raw_info) if raw_info else {}
            if not flat and not cls._has_direct_media_stream(info):
                fallback_opts = {**opts, "extractor_args": cls._YOUTUBE_FALLBACK_EXTRACTOR_ARGS}
                with yt_dlp.YoutubeDL(fallback_opts) as ydl:
                    raw_info = ydl.extract_info(url, download=False)
                    fallback_info = ydl.sanitize_info(raw_info) if raw_info else {}
                if cls._has_direct_media_stream(fallback_info):
                    return fallback_info
            return info
        except Exception as exc:
            if not flat:
                try:
                    fallback_opts = {**opts, "extractor_args": cls._YOUTUBE_FALLBACK_EXTRACTOR_ARGS}
                    with yt_dlp.YoutubeDL(fallback_opts) as ydl:
                        raw_info = ydl.extract_info(url, download=False)
                        return ydl.sanitize_info(raw_info) if raw_info else {}
                except Exception:
                    pass
            clean_err = cls._clean_ytdlp_error(str(exc))
            lower_err = clean_err.lower()
            if (
                "404" in clean_err
                or "not available" in lower_err
                or "video unavailable" in lower_err
                or "has been removed" in lower_err
            ):
                raise DownloaderError(
                    "Track/video not found (404). It may have been deleted or the link is incorrect. "
                    "Please check the URL and try again."
                ) from exc
            if "403" in clean_err or "forbidden" in lower_err or "private video" in lower_err:
                raise DownloaderError(
                    "Access denied. This content may be private or geo-restricted."
                ) from exc
            raise DownloaderError(f"Could not extract media: {clean_err}") from exc

    @staticmethod
    def _fallback_format(
        info: dict[str, Any], site_key: str
    ) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
        """Create a fallback format entry when yt-dlp gives a top-level URL but no formats list."""
        if site_key == "snapsound":
            return [], [{
                "format_id": "default",
                "ext": "MP3",
                "quality": "320kbps",
                "bitrate": 320,
                "filesize_display": "—",
                "url": info["url"],
            }]

        # No format list: reuse whatever resolution the top-level info carries.
        # A missing height stays 0 ("unknown"), which the gate treats as over-cap
        # for capped tiers — never invent a value, or a 4K stream would be
        # labelled 720p and handed to a guest.
        width = info.get("width") or 0
        raw_height = info.get("height") or 0
        height = (
            int(min(width, raw_height)) if width > 0 and raw_height > 0 else int(raw_height or 0)
        )
        return [{
            "format_id": "default",
            "ext": "MP4",
            "quality": FormatClassifier._video_quality_label(
                height, site_key == "snaptik"
            ),
            "height": height,
            "has_audio": True,
            "no_watermark": site_key == "snaptik",
            "filesize_display": "—",
            "url": info["url"],
        }], []
