"""Tests for streaming transport, upstream error wrapping, and RFC 6266 Content-Disposition."""
from unittest.mock import MagicMock, patch
from urllib.parse import quote

import requests
from django.test import TestCase

from apps.downloader import streaming
from apps.downloader.services import DownloaderError


class StreamingTransportTests(TestCase):
    """The transport owns upstream fetch + relay; it must never leak a socket."""

    @patch("apps.downloader.streaming.YOUTUBE_RANGE_SIZE", 4)
    @patch("apps.downloader.streaming.requests.get")
    def test_youtube_ranges_stream_one_complete_attachment(self, get):
        first, second = MagicMock(), MagicMock()
        for part, bounds, payload in ((first, "0-3", b"abcd"), (second, "4-5", b"ef")):
            part.status_code = 206
            part.headers = {"Content-Range": f"bytes {bounds}/6", "Content-Length": str(len(payload))}
            part.iter_content.return_value = [payload]
        get.side_effect = [first, second]
        upstream = streaming.upstream_body("https://media.googlevideo.com/v")
        response = streaming.attachment_response(upstream, "audio.m4a")
        self.assertEqual(response["Content-Length"], "6")
        self.assertEqual(b"".join(response.streaming_content), b"abcdef")
        self.assertEqual([call.kwargs["headers"]["Range"] for call in get.call_args_list],
                         ["bytes=0-3", "bytes=4-5"])
        first.close.assert_called_once()
        second.close.assert_called_once()

    @patch("apps.downloader.streaming.requests.get")
    def test_non_2xx_raises_and_closes_the_upstream(self, mock_get):
        upstream = MagicMock()
        upstream.status_code = 403
        mock_get.return_value = upstream

        with self.assertRaises(DownloaderError):
            streaming.upstream_body("https://cdn.example.com/v.mp4")

        upstream.close.assert_called_once()

    @patch("apps.downloader.streaming.requests.get")
    def test_requests_exception_becomes_a_downloader_error(self, mock_get):
        """A CDN timeout must be a 400, not an uncaught 500."""
        mock_get.side_effect = requests.ConnectionError("connection reset")

        with self.assertRaises(DownloaderError):
            streaming.upstream_body("https://cdn.example.com/v.mp4")

    @patch("apps.downloader.streaming.requests.get")
    def test_timeout_is_reported_as_a_downloader_error(self, mock_get):
        mock_get.side_effect = requests.Timeout("read timed out")

        with self.assertRaises(DownloaderError) as caught:
            streaming.upstream_body("https://cdn.example.com/v.mp4")

        self.assertIn("try again", str(caught.exception))

    def test_attachment_response_passes_headers_and_skips_empty_chunks(self):
        upstream = MagicMock()
        upstream.headers = {"Content-Length": "4", "Content-Type": "video/mp4"}
        upstream.iter_content.return_value = iter([b"", b"da", b"ta"])

        resp = streaming.attachment_response(upstream, 'my"file".mp4')

        self.assertEqual(resp["Content-Length"], "4")
        self.assertEqual(resp["Content-Type"], "video/mp4")
        self.assertEqual(b"".join(resp.streaming_content), b"data")
        upstream.close.assert_called_once()

    def test_attachment_response_omits_missing_length_and_defaults_type(self):
        upstream = MagicMock()
        upstream.headers = {}
        upstream.iter_content.return_value = iter([])

        resp = streaming.attachment_response(upstream, "file.mp4")

        self.assertNotIn("Content-Length", resp)
        self.assertEqual(resp["Content-Type"], "application/octet-stream")

    def test_attachment_response_defaults_empty_content_type(self):
        upstream = MagicMock()
        upstream.headers = {"Content-Type": ""}
        upstream.iter_content.return_value = iter([])

        resp = streaming.attachment_response(upstream, "file.mp4")

        self.assertEqual(resp["Content-Type"], "application/octet-stream")

    @patch("apps.downloader.streaming.requests.get")
    def test_upstream_body_requests_identity_encoding(self, mock_get):
        upstream = MagicMock()
        upstream.status_code = 200
        mock_get.return_value = upstream

        streaming.upstream_body("https://cdn.example.com/v.mp4")

        self.assertEqual(
            mock_get.call_args.kwargs["headers"]["Accept-Encoding"], "identity"
        )

    def test_ascii_filename_uses_a_plain_quoted_filename(self):
        upstream = MagicMock()
        upstream.headers = {}
        upstream.iter_content.return_value = iter([])

        header = streaming.attachment_response(upstream, "Awesome_Synthwave_Mix.mp4")[
            "Content-Disposition"
        ]

        self.assertIn('filename="Awesome_Synthwave_Mix.mp4"', header)
        header.encode("latin-1")

    def test_unicode_filename_is_ascii_fallback_plus_rfc5987(self):
        """Django RFC-2047-encodes a non-latin-1 header, which browsers ignore."""
        upstream = MagicMock()
        upstream.headers = {}
        upstream.iter_content.return_value = iter([])

        header = streaming.attachment_response(upstream, "Tiếng Việt mới.mp4")[
            "Content-Disposition"
        ]

        header.encode("latin-1")
        self.assertIn('filename="Ti_ng Vi_t m_i.mp4"', header)
        self.assertIn(
            "filename*=UTF-8''" + quote("Tiếng Việt mới.mp4", safe=""), header
        )

    def test_fully_non_ascii_filename_does_not_become_a_hidden_file(self):
        """'日本語.mp4' must fall back to 'download.mp4', not the extension alone."""
        upstream = MagicMock()
        upstream.headers = {}
        upstream.iter_content.return_value = iter([])

        header = streaming.attachment_response(upstream, "日本語.mp4")[
            "Content-Disposition"
        ]

        self.assertIn('filename="download.mp4"', header)
        self.assertNotIn('filename=".mp4"', header)
        header.encode("latin-1")

    def test_quotes_and_newlines_cannot_break_out_of_the_filename(self):
        """A name with ``"``/CR/LF must not inject header syntax (or a second header)."""
        upstream = MagicMock()
        upstream.headers = {}
        upstream.iter_content.return_value = iter([])

        resp = streaming.attachment_response(upstream, 'a"b\r\nc')
        header = resp["Content-Disposition"]

        fallback = header.split('filename="', 1)[1].split('";', 1)[0]
        self.assertNotIn('"', fallback)
        self.assertNotIn("\r", fallback)
        self.assertNotIn("\n", fallback)
        self.assertNotIn("\r", header)
        self.assertNotIn("\n", header)
        header.encode("latin-1")
