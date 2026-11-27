"""Streaming transport — fetch an upstream media URL and relay it to the client.

Owns every HTTP concern of the download endpoint (upstream request, chunking,
response headers). ``views`` only orchestrates: it decides *whether* to stream,
this module knows *how*.
"""
import logging
import re
import shutil
import subprocess
from urllib.parse import quote, urlsplit

import requests
from django.http import StreamingHttpResponse

from apps.downloader.services import DownloaderError

logger = logging.getLogger(__name__)

#: Bytes read per ``iter_content`` call.
CHUNK_SIZE = 64 * 1024
#: ``(connect, read)`` timeout in seconds.
TIMEOUT = (10, 60)

USER_AGENT = "Mozilla/5.0"

#: Resolved once at import time; ``None`` when ffmpeg is not installed.
FFMPEG_PATH: str | None = shutil.which("ffmpeg")

#: Everything outside printable ASCII is unsafe inside a quoted HTTP header,
#: and ``"``/``\`` would need escaping Django does not do for us.
_UNSAFE_FILENAME = re.compile(r'[^ -!#-\[\]-~]')


def upstream_body(stream_url: str, referer: str = ""):
    """Open ``stream_url`` for streaming, or raise ``DownloaderError``.

    Both the non-2xx response and every transport-level failure (timeout, DNS,
    reset, redirect loop, bad URL) become a ``DownloaderError`` so the view can
    answer 400. A CDN timeout must never surface as a 500. The response is
    closed before an error escapes so no socket leaks on the failure path.
    """
    headers = {
        "User-Agent": USER_AGENT,
        "Accept-Encoding": "identity",
        **({"Referer": referer} if referer else {}),
    }
    if (urlsplit(stream_url).hostname or "").endswith(".googlevideo.com"):
        headers["Range"] = f"bytes=0-{YOUTUBE_RANGE_SIZE - 1}"
        response = _open_media(stream_url, headers)
        if response.status_code == 206:
            return _YoutubeRanges(stream_url, headers, response)
        return response
    return _open_media(stream_url, headers)


YOUTUBE_RANGE_SIZE = 4 * 1024 * 1024


def _open_media(stream_url, headers):
    try:
        response = requests.get(
            stream_url, headers=headers, stream=True, timeout=TIMEOUT
        )
    except requests.RequestException as exc:
        raise DownloaderError(
            "Could not fetch the media file. Please try again."
        ) from exc

    if not 200 <= response.status_code < 300:
        response.close()
        raise DownloaderError(
            f"Could not fetch the media file (HTTP {response.status_code})."
        )
    return response


class _YoutubeRanges:
    """Expose consecutive CDN byte ranges as one attachment to the browser."""

    def __init__(self, url, headers, first):
        self.url = url
        self.request_headers = headers
        self.current = first
        self.end, self.total = self._bounds(0, YOUTUBE_RANGE_SIZE - 1)
        self.headers = first.headers.copy()
        self.headers["Content-Length"] = str(self.total)

    def _bounds(self, start, limit):
        match = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", self.current.headers.get("Content-Range", ""))
        if match and self.current.status_code == 206:
            first, last, total = map(int, match.groups())
            if (first == start and start <= last <= limit and last < total
                    and self.current.headers.get("Content-Encoding", "identity").lower() == "identity"):
                return last, total
        self.close()
        raise DownloaderError("Invalid byte range from the media server.")

    def iter_content(self, chunk_size):
        offset = 0
        while True:
            for chunk in self.current.iter_content(chunk_size):
                offset += len(chunk)
                if offset > self.end + 1:
                    raise DownloaderError("Media range longer than requested.")
                yield chunk
            if offset != self.end + 1:
                raise DownloaderError("Media range ended early.")
            if offset == self.total:
                return
            self.close()
            limit = min(offset + YOUTUBE_RANGE_SIZE, self.total) - 1
            headers = {**self.request_headers, "Range": f"bytes={offset}-{limit}"}
            self.current = _open_media(self.url, headers)
            self.end, total = self._bounds(offset, limit)
            if total != self.total:
                raise DownloaderError("Media size changed during download.")

    def close(self):
        self.current.close()


def attachment_response(response, filename: str) -> StreamingHttpResponse:
    """Relay ``response`` as a download, naming it per RFC 6266.

    The upstream is closed when the chunk iterator ends, which also covers a
    client that disconnects mid-stream — Django closes the generator then.
    """
    content_type = response.headers.get("Content-Type") or "application/octet-stream"
    stream = StreamingHttpResponse(
        _chunks(response),
        content_type=content_type,
    )
    stream["Content-Disposition"] = content_disposition(filename)
    content_length = response.headers.get("Content-Length")
    if content_length and response.headers.get("Content-Encoding", "identity").lower() == "identity":
        stream["Content-Length"] = content_length
    return stream


def content_disposition(filename: str) -> str:
    """Build an ``attachment`` header browsers can actually use for any name.

    A Vietnamese or Japanese title is not latin-1, and Django would then
    RFC-2047-encode the whole header — which browsers do not decode in
    ``Content-Disposition``, leaving the file inline with a garbage name. So:

    * ``filename=`` carries a pure-ASCII fallback (non-ASCII replaced, runs of
      underscores collapsed) for old clients, and
    * ``filename*=UTF-8''`` carries the real name percent-encoded for every
      browser from the last decade (RFC 5987).
    """
    fallback = _ascii_fallback(filename)
    header = f'attachment; filename="{fallback}"'
    if fallback != filename:
        header += f"; filename*=UTF-8''{quote(filename, safe='')}"
    return header


def _ascii_fallback(filename: str) -> str:
    """Replace non-ASCII with ``_``, collapse repeats, never return empty.

    Only the stem is sanitised and the extension is preserved, so an all-non-ASCII
    title becomes ``download.mp4`` rather than ``.mp4`` (a hidden file).
    """
    stem, sep, ext = filename.rpartition(".")
    if not sep:
        stem, ext = filename, ""

    cleaned = re.sub(r"_{2,}", "_", _UNSAFE_FILENAME.sub("_", stem)).strip("_ -")
    ext = _UNSAFE_FILENAME.sub("_", ext).strip("_ ")
    if not cleaned:
        cleaned = "download"
    return f"{cleaned}.{ext}" if ext else cleaned


def _chunks(response):
    """Yield the upstream body in ``CHUNK_SIZE`` pieces, always closing it."""
    try:
        for chunk in response.iter_content(CHUNK_SIZE):
            if chunk:
                yield chunk
    finally:
        response.close()


# ---------------------------------------------------------------------------
# ffmpeg merge — video-only + audio-only → single muxed file
# ---------------------------------------------------------------------------

_CONTENT_TYPES = {
    "mp4": "video/mp4",
    "webm": "video/webm",
}


def can_merge() -> bool:
    """Whether ffmpeg is available for video+audio merging."""
    return FFMPEG_PATH is not None


def merge_response(
    video_url: str,
    audio_url: str,
    filename: str,
    ext: str,
) -> StreamingHttpResponse:
    """Merge a video-only and audio-only stream via ffmpeg, piped to the client.

    ffmpeg fetches both URLs itself (no ``upstream_body`` needed), remuxes with
    ``-c copy`` (no re-encoding — fast), and writes fragmented output to stdout
    so Django can stream it chunk by chunk.

    The response has no ``Content-Length`` because the final size is unknown
    until ffmpeg finishes.  Browsers show an indeterminate progress bar; this is
    acceptable because the alternative (downloading to a temp file first) would
    double latency and disk usage.

    Raises ``DownloaderError`` if the subprocess fails to start.
    """
    if not FFMPEG_PATH:
        raise DownloaderError("ffmpeg is not available on the server.")

    out_format = "webm" if ext == "webm" else "mp4"
    content_type = _CONTENT_TYPES.get(out_format, "application/octet-stream")

    # Build the ffmpeg command.
    # -headers must precede each -i it applies to.
    ua_header = f"User-Agent: {USER_AGENT}\r\n"
    cmd = [
        FFMPEG_PATH,
        "-loglevel", "error",
        "-y",
        "-headers", ua_header,
        "-i", video_url,
        "-headers", ua_header,
        "-i", audio_url,
        "-c", "copy",
        "-map", "0:v:0",
        "-map", "1:a:0",
    ]
    if out_format == "mp4":
        # Fragmented MP4 so the moov atom appears early and stdout is streamable.
        cmd.extend(["-movflags", "frag_keyframe+empty_moov+faststart"])
    cmd.extend(["-f", out_format, "pipe:1"])

    try:
        process = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            bufsize=CHUNK_SIZE,
        )
    except FileNotFoundError as exc:
        raise DownloaderError("ffmpeg is not available on the server.") from exc
    except OSError as exc:
        raise DownloaderError(f"Could not start ffmpeg: {exc}") from exc

    stream = StreamingHttpResponse(
        _ffmpeg_chunks(process),
        content_type=content_type,
    )
    stream["Content-Disposition"] = content_disposition(filename)
    return stream


def _ffmpeg_chunks(process: subprocess.Popen):
    """Yield chunks from ffmpeg stdout, ensuring the process is cleaned up."""
    try:
        while True:
            chunk = process.stdout.read1(CHUNK_SIZE)
            if not chunk:
                break
            yield chunk
    finally:
        process.stdout.close()
        # Read any leftover stderr for logging, then reap the process.
        stderr_tail = b""
        try:
            stderr_tail = process.stderr.read(4096) if process.stderr else b""
        except Exception:
            pass
        finally:
            if process.stderr:
                process.stderr.close()
        process.wait()
        if process.returncode and process.returncode != 0:
            logger.warning(
                "ffmpeg exited %d: %s",
                process.returncode,
                stderr_tail.decode(errors="replace").strip()[:200],
            )
    if process.returncode:
        raise DownloaderError("Media merge interrupted before the file was complete.")
