import re
from typing import Any
from urllib.parse import urlparse

import yt_dlp


class DownloaderError(Exception):
    """Raised when URL validation or media extraction fails."""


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


def _format_duration(seconds: int | float | None) -> str:
    if not seconds or seconds <= 0:
        return "00:00"
    total = int(seconds)
    hours, rem = divmod(total, 3600)
    minutes, secs = divmod(rem, 60)
    if hours > 0:
        return f"{hours:02d}:{minutes:02d}:{secs:02d}"
    return f"{minutes:02d}:{secs:02d}"


def _format_size(num_bytes: int | float | None) -> str:
    if not num_bytes or num_bytes <= 0:
        return "Auto"
    mb = float(num_bytes) / (1024 * 1024)
    if mb >= 1:
        return f"{mb:.1f} MB"
    kb = float(num_bytes) / 1024
    return f"{kb:.0f} KB"


def _safe_filename(title: str, ext: str) -> str:
    cleaned = re.sub(r"[^\w\s\-.]", "", title or "media").strip()
    cleaned = re.sub(r"\s+", "_", cleaned)[:80] or "media"
    return f"{cleaned}.{ext.lstrip('.')}"


class YtDlpService:
    @classmethod
    def validate_url(cls, raw_url: str, site_key: str) -> str:
        url = (raw_url or "").strip()
        if not url:
            raise DownloaderError("Please enter a valid media link.")

        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            raise DownloaderError("Invalid URL format. Link must start with https://")

        host = parsed.netloc.lower().split(":")[0]
        allowed = PLATFORM_DOMAINS.get(site_key, ())
        if allowed and not any(host == d or host.endswith("." + d) for d in allowed):
            platform_label = {
                "y2mate": "YouTube (youtube.com / youtu.be)",
                "snaptik": "TikTok (tiktok.com / vm.tiktok.com)",
                "snapsound": "SoundCloud (soundcloud.com)",
            }.get(site_key, site_key)
            raise DownloaderError(f"Unsupported link for this tool. Please paste a valid {platform_label} URL.")

        return url

    @classmethod
    def extract_media(cls, raw_url: str, site_key: str) -> dict[str, Any]:
        url = cls.validate_url(raw_url, site_key)
        ydl_opts = {
            "quiet": True,
            "no_warnings": True,
            "noplaylist": True,
            "skip_download": True,
            "extract_flat": False,
        }

        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                raw_info = ydl.extract_info(url, download=False)
                info = ydl.sanitize_info(raw_info) if raw_info else {}
        except Exception as exc:
            err_str = str(exc)
            if "404" in err_str:
                raise DownloaderError(
                    "Track/video not found (404). It may have been deleted or the link is incorrect. "
                    "Please check the URL and try again."
                ) from exc
            if "403" in err_str or "Forbidden" in err_str:
                raise DownloaderError(
                    "Access denied. This content may be private or geo-restricted."
                ) from exc
            raise DownloaderError(f"Could not extract media: {exc}") from exc

        if not info:
            raise DownloaderError("No media found at the provided URL.")

        if "entries" in info and isinstance(info["entries"], list) and info["entries"]:
            info = info["entries"][0]

        title = info.get("title") or "Untitled Media"
        uploader = info.get("uploader") or info.get("channel") or info.get("artist") or "Creator"
        duration = info.get("duration") or 0
        thumbnail = info.get("thumbnail") or ""
        webpage_url = info.get("webpage_url") or url

        video_formats: list[dict[str, Any]] = []
        audio_formats: list[dict[str, Any]] = []

        raw_formats = info.get("formats") or []
        for fmt in raw_formats:
            stream_url = fmt.get("url")
            if not stream_url:
                continue

            fmt_id = str(fmt.get("format_id") or "")
            ext = (fmt.get("ext") or "mp4").lower()
            vcodec = fmt.get("vcodec") or "none"
            acodec = fmt.get("acodec") or "none"
            height = fmt.get("height") or 0
            abr = fmt.get("abr") or fmt.get("tbr") or 0
            size_bytes = fmt.get("filesize") or fmt.get("filesize_approx")
            note = str(fmt.get("format_note") or "").lower()

            has_video = vcodec != "none" and site_key != "snapsound"
            has_audio = acodec != "none"

            if has_video:
                is_no_wm = site_key == "snaptik" and ("watermark" not in note and "wm" not in fmt_id.lower())
                if height >= 2160:
                    q_label = "4K UHD"
                elif height >= 1440:
                    q_label = "2K QHD"
                elif height >= 1080:
                    q_label = "1080p Full HD"
                elif height >= 720:
                    q_label = "720p HD"
                elif height > 0:
                    q_label = f"{height}p"
                else:
                    q_label = "HD MP4"

                if is_no_wm:
                    q_label = f"{q_label} (No Watermark)"

                video_formats.append(
                    {
                        "format_id": fmt_id,
                        "ext": ext.upper(),
                        "quality": q_label,
                        "height": int(height or 0),
                        "has_audio": has_audio,
                        "no_watermark": is_no_wm,
                        "filesize_display": _format_size(size_bytes),
                        "url": stream_url,
                    }
                )
            elif has_audio or site_key == "snapsound":
                bitrate = int(round(abr)) if abr else 128
                audio_formats.append(
                    {
                        "format_id": fmt_id,
                        "ext": "MP3" if ext in ("mp3", "mpeg") else ext.upper(),
                        "quality": f"{bitrate}kbps",
                        "bitrate": bitrate,
                        "filesize_display": _format_size(size_bytes),
                        "url": stream_url,
                    }
                )

        # Fallback if top-level direct URL exists without formats list
        if not video_formats and not audio_formats and info.get("url"):
            if site_key == "snapsound":
                audio_formats.append(
                    {
                        "format_id": "default",
                        "ext": "MP3",
                        "quality": "320kbps",
                        "bitrate": 320,
                        "filesize_display": "Auto",
                        "url": info["url"],
                    }
                )
            else:
                video_formats.append(
                    {
                        "format_id": "default",
                        "ext": "MP4",
                        "quality": "HD (No Watermark)" if site_key == "snaptik" else "720p HD",
                        "height": 720,
                        "has_audio": True,
                        "no_watermark": site_key == "snaptik",
                        "filesize_display": "Auto",
                        "url": info["url"],
                    }
                )

        # Sort video formats: prioritize streams with audio + no_watermark + highest height
        video_formats.sort(
            key=lambda x: (1 if x["has_audio"] else 0, 1 if x["no_watermark"] else 0, x["height"]),
            reverse=True,
        )
        # Deduplicate video formats by (quality, ext, has_audio)
        dedup_video: list[dict[str, Any]] = []
        seen_v: set[tuple[str, str, bool]] = set()
        for vf in video_formats:
            key_v = (vf["quality"], vf["ext"], vf["has_audio"])
            if key_v not in seen_v:
                seen_v.add(key_v)
                dedup_video.append(vf)

        # Sort audio formats by bitrate descending
        audio_formats.sort(key=lambda x: x["bitrate"], reverse=True)
        dedup_audio: list[dict[str, Any]] = []
        seen_a: set[tuple[str, str]] = set()
        for af in audio_formats:
            key_a = (af["quality"], af["ext"])
            if key_a not in seen_a:
                seen_a.add(key_a)
                dedup_audio.append(af)

        return {
            "id": info.get("id") or "",
            "title": title,
            "uploader": uploader,
            "duration": duration,
            "duration_display": _format_duration(duration),
            "thumbnail": thumbnail,
            "webpage_url": webpage_url,
            "video_formats": dedup_video[:8],
            "audio_formats": dedup_audio[:6],
        }

    @classmethod
    def resolve_download_stream(cls, raw_url: str, site_key: str, format_id: str) -> dict[str, Any]:
        media = cls.extract_media(raw_url, site_key)
        all_formats = media["video_formats"] + media["audio_formats"]
        if not all_formats:
            raise DownloaderError("No downloadable stream found for this URL.")

        chosen = next((f for f in all_formats if f["format_id"] == format_id), all_formats[0])
        ext = chosen["ext"].lower()
        filename = _safe_filename(media["title"], ext)
        return {
            "stream_url": chosen["url"],
            "filename": filename,
            "ext": ext,
            "title": media["title"],
        }

    @classmethod
    def is_playlist_url(cls, raw_url: str, site_key: str) -> bool:
        """Detect if URL is a playlist/folder/set."""
        url = (raw_url or "").strip().lower()
        if site_key == "y2mate":
            return "list=" in url or "/playlist" in url
        if site_key == "snapsound":
            return "/sets/" in url
        return False

    @classmethod
    def extract_playlist(cls, raw_url: str, site_key: str, max_items: int = 5) -> dict[str, Any]:
        """
        Extract playlist/folder metadata. Returns up to max_items tracks.
        Each track contains the same structure as extract_media() output.
        """
        url = cls.validate_url(raw_url, site_key)

        if site_key == "snaptik":
            raise DownloaderError("TikTok does not support playlist/folder downloads.")

        ydl_opts = {
            "quiet": True,
            "no_warnings": True,
            "noplaylist": False,
            "skip_download": True,
            "extract_flat": "in_playlist",
            "playlistend": max_items + 20,  # fetch extra in case some fail
        }

        try:
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                raw_info = ydl.extract_info(url, download=False)
                info = ydl.sanitize_info(raw_info) if raw_info else {}
        except Exception as exc:
            err_str = str(exc)
            if "404" in err_str:
                raise DownloaderError(
                    "Playlist/folder not found (404). It may have been deleted or the link is incorrect."
                ) from exc
            raise DownloaderError(f"Could not extract playlist: {exc}") from exc

        if not info:
            raise DownloaderError("No playlist data found at the provided URL.")

        entries = info.get("entries") or []
        if not entries:
            raise DownloaderError("This playlist appears to be empty.")

        # Playlist-level metadata
        playlist_title = info.get("title") or "Untitled Playlist"
        playlist_uploader = info.get("uploader") or info.get("channel") or "Creator"
        total_count = info.get("playlist_count") or len(entries)

        # Extract individual tracks (up to max_items)
        tracks: list[dict[str, Any]] = []
        for entry in entries:
            if len(tracks) >= max_items:
                break
            if not entry:
                continue

            entry_url = entry.get("url") or entry.get("webpage_url") or ""
            entry_id = entry.get("id") or ""
            entry_title = entry.get("title") or f"Track {len(tracks) + 1}"
            entry_duration = entry.get("duration") or 0
            entry_thumbnail = entry.get("thumbnail") or entry.get("thumbnails", [{}])[0].get("url", "") if entry.get("thumbnails") else ""
            entry_uploader = entry.get("uploader") or entry.get("channel") or playlist_uploader

            tracks.append({
                "id": entry_id,
                "title": entry_title,
                "uploader": entry_uploader,
                "duration": entry_duration,
                "duration_display": _format_duration(entry_duration),
                "thumbnail": entry_thumbnail,
                "url": entry_url,
                "webpage_url": entry.get("webpage_url") or entry_url,
            })

        return {
            "is_playlist": True,
            "playlist_title": playlist_title,
            "playlist_uploader": playlist_uploader,
            "total_count": total_count,
            "fetched_count": len(tracks),
            "max_items": max_items,
            "is_truncated": total_count > max_items,
            "tracks": tracks,
        }
