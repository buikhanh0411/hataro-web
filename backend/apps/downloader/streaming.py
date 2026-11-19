"""Streaming transport — fetch an upstream media URL and relay it to the client.

Owns every HTTP concern of the download endpoint (upstream request, chunking,
response headers). ``views`` only orchestrates: it decides *whether* to stream,
this module knows *how*.
"""
import requests
from django.http import StreamingHttpResponse

from apps.downloader.services import DownloaderError

#: Bytes read per ``iter_content`` call.
CHUNK_SIZE = 1024 * 1024
#: ``(connect, read)`` timeout in seconds.
TIMEOUT = (10, 60)

USER_AGENT = "Mozilla/5.0"


def upstream_body(stream_url: str, referer: str = ""):
    """Open ``stream_url`` for streaming, or raise ``DownloaderError``.

    A non-2xx upstream is closed before the error escapes so no socket leaks on
    the failure path. The status is checked directly rather than via
    ``response.ok`` because ``ok`` accepts 3xx and is truthy on any mock.
    """
    headers = {"User-Agent": USER_AGENT, **({"Referer": referer} if referer else {})}
    response = requests.get(stream_url, headers=headers, stream=True, timeout=TIMEOUT)
    if not 200 <= response.status_code < 300:
        response.close()
        raise DownloaderError(
            f"Could not fetch the media file (HTTP {response.status_code})."
        )
    return response


def attachment_response(response, filename: str) -> StreamingHttpResponse:
    """Relay ``response`` as a download with the sanitised ``filename``.

    The upstream is closed when the chunk iterator ends, which also covers a
    client that disconnects mid-stream — Django closes the generator then.
    """
    stream = StreamingHttpResponse(
        _chunks(response),
        content_type=response.headers.get("Content-Type", "application/octet-stream"),
    )
    stream["Content-Disposition"] = f'attachment; filename="{filename}"'
    content_length = response.headers.get("Content-Length")
    if content_length:
        stream["Content-Length"] = content_length
    return stream


def _chunks(response):
    """Yield the upstream body in ``CHUNK_SIZE`` pieces, always closing it."""
    try:
        for chunk in response.iter_content(CHUNK_SIZE):
            if chunk:
                yield chunk
    finally:
        response.close()
