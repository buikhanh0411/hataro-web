"""Tests for URL validation, yt-dlp media extraction, format classification, and stream resolution."""
from unittest.mock import MagicMock, patch

from django.test import TestCase

from apps.downloader.services import (
    DownloaderError,
    DownloadQuota,
    FormatClassifier,
    QualityGate,
    QualityLockedError,
    YtDlpService,
)


class YtDlpServiceTests(TestCase):
    def test_validate_url_accepts_matching_platform_and_rejects_invalid(self):
        # YouTube valid
        self.assertEqual(
            YtDlpService.validate_url("https://www.youtube.com/watch?v=dQw4w9WgXcQ", "y2mate"),
            "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        )
        self.assertEqual(
            YtDlpService.validate_url("https://youtu.be/dQw4w9WgXcQ", "y2mate"),
            "https://youtu.be/dQw4w9WgXcQ",
        )
        # TikTok valid
        self.assertEqual(
            YtDlpService.validate_url("https://www.tiktok.com/@user/video/123456", "snaptik"),
            "https://www.tiktok.com/@user/video/123456",
        )
        # SoundCloud valid
        self.assertEqual(
            YtDlpService.validate_url("https://soundcloud.com/artist/track-name", "snapsound"),
            "https://soundcloud.com/artist/track-name",
        )

        # Reject empty or wrong platform
        with self.assertRaises(DownloaderError):
            YtDlpService.validate_url("", "y2mate")
        with self.assertRaises(DownloaderError):
            YtDlpService.validate_url("javascript:alert(1)", "y2mate")
        with self.assertRaises(DownloaderError):
            YtDlpService.validate_url("https://soundcloud.com/artist/track", "y2mate")

    @patch("apps.downloader.services.yt_dlp.YoutubeDL")
    def test_ansi_codes_and_unavailable_video_error_are_translated_cleanly(self, mock_ydl_cls):
        """yt-dlp errors with ANSI colors and 'This video is not available' must map to a clean message."""
        mock_ydl_cls.return_value.__enter__.return_value.extract_info.side_effect = RuntimeError(
            "\x1b[0;31mERROR:\x1b[0m [youtube] _GGuteoP5Yo: This video is not available"
        )

        with self.assertRaises(DownloaderError) as ctx:
            YtDlpService.extract_media("https://www.youtube.com/watch?v=_GGuteoP5Yo", "y2mate")

        msg = str(ctx.exception)
        self.assertNotIn("\x1b", msg)
        self.assertNotIn("[0;31m", msg)
        self.assertIn("Track/video not found (404)", msg)

    @patch("apps.downloader.services.yt_dlp.YoutubeDL")
    def test_generic_ytdlp_error_strips_ansi_and_extractor_prefix(self, mock_ydl_cls):
        mock_ydl_cls.return_value.__enter__.return_value.extract_info.side_effect = RuntimeError(
            "\x1b[0;31mERROR:\x1b[0m [youtube] abc123: Live event will begin in 2 hours."
        )

        with self.assertRaises(DownloaderError) as ctx:
            YtDlpService.extract_media("https://www.youtube.com/watch?v=abc123", "y2mate")

        self.assertEqual(
            str(ctx.exception),
            "Could not extract media: Live event will begin in 2 hours.",
        )

    @patch("apps.downloader.services.yt_dlp.YoutubeDL")
    def test_extract_media_uses_default_clients_first_and_falls_back_to_android_on_failure(
        self, mock_ydl_cls
    ):
        """Default clients must run first (for 1080p/4K); android fallback runs only when default fails."""
        info = {
            "id": "_GGuteoP5Yo",
            "title": "DADDY",
            "webpage_url": "https://www.youtube.com/watch?v=_GGuteoP5Yo",
            "formats": [
                {
                    "format_id": "18",
                    "ext": "mp4",
                    "height": 360,
                    "vcodec": "avc1.42001E",
                    "acodec": "mp4a.40.2",
                    "protocol": "https",
                    "url": "https://cdn.example.com/v360.mp4",
                }
            ],
        }
        first_ctx = MagicMock()
        first_ctx.__enter__.return_value = first_ctx
        first_ctx.extract_info.side_effect = RuntimeError(
            "ERROR: [youtube] _GGuteoP5Yo: This video is not available"
        )

        second_ctx = MagicMock()
        second_ctx.__enter__.return_value = second_ctx
        second_ctx.extract_info.return_value = info
        second_ctx.sanitize_info.side_effect = lambda x: x

        mock_ydl_cls.side_effect = [first_ctx, second_ctx]

        media = YtDlpService.extract_media("https://youtu.be/_GGuteoP5Yo", "y2mate")

        self.assertEqual(mock_ydl_cls.call_count, 2)
        first_opts = mock_ydl_cls.call_args_list[0][0][0]
        second_opts = mock_ydl_cls.call_args_list[1][0][0]
        self.assertNotIn("extractor_args", first_opts)
        self.assertEqual(
            second_opts["extractor_args"]["youtube"]["player_client"],
            ["android", "web"],
        )
        self.assertEqual(len(media["video_formats"]), 1)
        self.assertEqual(media["video_formats"][0]["format_id"], "18")

    @patch("apps.downloader.services.yt_dlp.YoutubeDL")
    def test_fallback_format_never_invents_a_height(self, mock_ydl_cls):
        """With no format list, an unlabelled stream must stay height 0."""
        info = {
            "id": "solo",
            "title": "Single Stream",
            "webpage_url": "https://www.youtube.com/watch?v=solo",
            "url": "https://cdn.example.com/solo.mp4",
        }
        mock_ydl_cls.return_value.__enter__.return_value.extract_info.return_value = info
        mock_ydl_cls.return_value.__enter__.return_value.sanitize_info.side_effect = lambda x: x

        media = YtDlpService.extract_media("https://www.youtube.com/watch?v=solo", "y2mate")

        fmt = media["video_formats"][0]
        self.assertEqual(fmt["height"], 0)
        self.assertEqual(fmt["quality"], "HD MP4")

    @patch("apps.downloader.services.yt_dlp.YoutubeDL")
    def test_fallback_format_keeps_the_real_top_level_height(self, mock_ydl_cls):
        """When the info dict does carry width/height, the fallback reports it."""
        info = {
            "id": "solo4k",
            "title": "Solo 4K",
            "webpage_url": "https://www.youtube.com/watch?v=solo4k",
            "url": "https://cdn.example.com/solo4k.mp4",
            "width": 3840,
            "height": 2160,
        }
        mock_ydl_cls.return_value.__enter__.return_value.extract_info.return_value = info
        mock_ydl_cls.return_value.__enter__.return_value.sanitize_info.side_effect = lambda x: x

        media = YtDlpService.extract_media("https://www.youtube.com/watch?v=solo4k", "y2mate")

        fmt = media["video_formats"][0]
        self.assertEqual(fmt["height"], 2160)
        self.assertEqual(fmt["quality"], "4K UHD")

    @patch("apps.downloader.services.yt_dlp.YoutubeDL")
    def test_extract_media_normalizes_video_and_audio_formats(self, mock_ydl_cls):
        raw_info = {
            "id": "abc123xyz",
            "title": "Sample Track & Video",
            "uploader": "Hataro Studio",
            "duration": 185,
            "thumbnail": "https://i.ytimg.com/vi/abc123xyz/maxresdefault.jpg",
            "webpage_url": "https://www.youtube.com/watch?v=abc123xyz",
            "formats": [
                {
                    "format_id": "18",
                    "ext": "mp4",
                    "height": 360,
                    "vcodec": "avc1.42001E",
                    "acodec": "mp4a.40.2",
                    "filesize": 10 * 1024 * 1024,
                    "url": "https://cdn.example.com/v360.mp4",
                },
                {
                    "format_id": "22",
                    "ext": "mp4",
                    "height": 720,
                    "vcodec": "avc1.64001F",
                    "acodec": "mp4a.40.2",
                    "filesize": 28 * 1024 * 1024,
                    "url": "https://cdn.example.com/v720.mp4",
                    "format_note": "hd720",
                },
                {
                    "format_id": "140",
                    "ext": "m4a",
                    "vcodec": "none",
                    "acodec": "mp4a.40.2",
                    "abr": 128,
                    "filesize": 3 * 1024 * 1024,
                    "url": "https://cdn.example.com/a128.m4a",
                },
                {
                    "format_id": "251",
                    "ext": "webm",
                    "vcodec": "none",
                    "acodec": "opus",
                    "abr": 160,
                    "filesize": 4 * 1024 * 1024,
                    "url": "https://cdn.example.com/a160.webm",
                },
            ],
        }

        mock_ydl = MagicMock()
        mock_ydl.__enter__.return_value = mock_ydl
        mock_ydl.extract_info.return_value = raw_info
        mock_ydl.sanitize_info.return_value = raw_info
        mock_ydl_cls.return_value = mock_ydl

        result = YtDlpService.extract_media(
            "https://www.youtube.com/watch?v=abc123xyz", "y2mate"
        )

        self.assertEqual(result["title"], "Sample Track & Video")
        self.assertEqual(result["duration_display"], "03:05")
        self.assertEqual(len(result["video_formats"]), 2)
        self.assertEqual(result["video_formats"][0]["quality"], "720p HD")
        self.assertEqual(result["video_formats"][1]["quality"], "360p")
        self.assertEqual(len(result["audio_formats"]), 2)
        self.assertEqual(result["audio_formats"][0]["quality"], "160kbps")

    def test_portrait_720x1280_classified_as_720_and_unlocked_for_guest(self):
        """R12: portrait videos use the shorter dimension as effective height."""
        videos, _ = FormatClassifier.classify(
            [
                {
                    "format_id": "v720p",
                    "ext": "mp4",
                    "width": 720,
                    "height": 1280,
                    "vcodec": "avc1.64001F",
                    "acodec": "mp4a.40.2",
                    "url": "https://cdn.example.com/portrait720.mp4",
                }
            ],
            "snaptik",
        )

        self.assertEqual(len(videos), 1)
        self.assertEqual(videos[0]["height"], 720)
        self.assertIn("720p HD", videos[0]["quality"])
        marked = QualityGate.mark(videos, DownloadQuota(720, None, False, False))
        self.assertFalse(marked[0]["locked"])
        self.assertEqual(marked[0]["unlock_reason"], "")

    def test_portrait_1080x1920_classified_as_1080_and_unlocked_for_free_user(self):
        """R12: 1080x1920 Shorts classify as 1080p Full HD (locked for guest, open for free)."""
        videos, _ = FormatClassifier.classify(
            [
                {
                    "format_id": "shorts1080",
                    "ext": "mp4",
                    "width": 1080,
                    "height": 1920,
                    "vcodec": "avc1.640028",
                    "acodec": "mp4a.40.2",
                    "url": "https://cdn.example.com/shorts1080.mp4",
                }
            ],
            "y2mate",
        )

        self.assertEqual(len(videos), 1)
        self.assertEqual(videos[0]["height"], 1080)
        self.assertEqual(videos[0]["quality"], "1080p Full HD")
        guest_marked = QualityGate.mark(videos, DownloadQuota(720, None, False, False))
        self.assertTrue(guest_marked[0]["locked"])
        self.assertEqual(guest_marked[0]["unlock_reason"], "login")
        free_marked = QualityGate.mark(videos, DownloadQuota(1080, 5, False, False))
        self.assertFalse(free_marked[0]["locked"])


class ResolveDownloadStreamTests(TestCase):
    def _media(self):
        return {
            "title": "Awesome Synthwave Mix", "uploader": "U", "duration": 210,
            "duration_display": "03:30", "thumbnail": "", "id": "abc",
            "webpage_url": "https://www.youtube.com/watch?v=abc",
            "video_formats": [
                {"format_id": "22", "ext": "MP4", "quality": "720p HD", "height": 720,
                 "has_audio": True, "no_watermark": False, "filesize_display": "24.5 MB",
                 "url": "https://cdn.example.com/v720.mp4"},
                {"format_id": "137", "ext": "MP4", "quality": "1080p Full HD", "height": 1080,
                 "has_audio": False, "no_watermark": False, "filesize_display": "80 MB",
                 "url": "https://cdn.example.com/v1080.mp4"},
            ],
            "audio_formats": [],
        }

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_download_reuses_preview_formats_before_expiry(self, extract):
        url = "https://www.youtube.com/watch?v=preview-cache"
        extract.return_value = self._media()
        YtDlpService.preview_media(url, "y2mate")
        result = YtDlpService.resolve_download_stream(url, "y2mate", "22")
        self.assertEqual(result["height"], 720)
        extract.assert_called_once_with(url, "y2mate")

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_returns_height_quality_and_safe_filename(self, mock_extract):
        mock_extract.return_value = self._media()

        result = YtDlpService.resolve_download_stream("https://www.youtube.com/watch?v=abc", "y2mate", "137")

        self.assertEqual(result["stream_url"], "https://cdn.example.com/v1080.mp4")
        self.assertEqual(result["height"], 1080)
        self.assertEqual(result["quality"], "1080p Full HD")
        self.assertEqual(result["filename"], "Awesome_Synthwave_Mix.mp4")

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_unknown_format_id_raises_instead_of_silently_picking_default(self, mock_extract):
        mock_extract.return_value = self._media()

        with self.assertRaises(DownloaderError):
            YtDlpService.resolve_download_stream("https://www.youtube.com/watch?v=abc", "y2mate", "999")

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_empty_format_id_still_picks_the_best_stream(self, mock_extract):
        mock_extract.return_value = self._media()

        result = YtDlpService.resolve_download_stream("https://www.youtube.com/watch?v=abc", "y2mate", "")

        self.assertEqual(result["height"], 720)

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_audio_format_reports_zero_height_and_keeps_quality_label(self, mock_extract):
        media = self._media()
        media["audio_formats"] = [
            {"format_id": "140", "ext": "M4A", "quality": "128kbps", "bitrate": 128,
             "filesize_display": "3 MB", "url": "https://cdn.example.com/a128.m4a"},
        ]
        mock_extract.return_value = media

        result = YtDlpService.resolve_download_stream("https://www.youtube.com/watch?v=abc", "y2mate", "140")

        self.assertEqual(result["height"], 0)
        self.assertEqual(result["quality"], "128kbps")
        self.assertEqual(result["filename"], "Awesome_Synthwave_Mix.m4a")
        self.assertEqual(result["stream_url"], "https://cdn.example.com/a128.m4a")

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_max_height_picks_the_tallest_video_under_the_cap(self, mock_extract):
        media = self._media()
        media["video_formats"].append(
            {"format_id": "313", "ext": "MP4", "quality": "4K UHD", "height": 2160,
             "has_audio": True, "no_watermark": False, "filesize_display": "1 GB",
             "url": "https://cdn.example.com/v2160.mp4"}
        )
        mock_extract.return_value = media

        result = YtDlpService.resolve_download_stream(
            "https://www.youtube.com/watch?v=abc", "y2mate", "", max_height=1080
        )

        self.assertEqual(result["height"], 1080)
        self.assertEqual(result["stream_url"], "https://cdn.example.com/v1080.mp4")

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_reports_whether_the_chosen_format_is_video(self, mock_extract):
        mock_extract.return_value = self._media()

        video = YtDlpService.resolve_download_stream(
            "https://www.youtube.com/watch?v=abc", "y2mate", "137"
        )

        self.assertTrue(video["is_video"])

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_audio_only_media_is_not_video_and_survives_the_cap(self, mock_extract):
        media = self._media()
        media["video_formats"] = []
        media["audio_formats"] = [
            {"format_id": "hls_mp3_128", "ext": "MP3", "quality": "128kbps",
             "bitrate": 128, "filesize_display": "3 MB",
             "url": "https://cdn.example.com/a128.mp3"},
        ]
        mock_extract.return_value = media

        result = YtDlpService.resolve_download_stream(
            "https://soundcloud.com/artist/track", "snapsound", "", max_height=720
        )

        self.assertIs(result["is_video"], False)
        self.assertEqual(result["height"], 0)

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_cap_fails_closed_when_only_oversized_video_exists(self, mock_extract):
        """R9: no silent fallback to a >cap stream — a guest gets 4K-only media refused."""
        media = self._media()
        media["video_formats"] = [
            {"format_id": "271", "ext": "MP4", "quality": "2K QHD", "height": 1440,
             "has_audio": True, "no_watermark": False, "filesize_display": "200 MB",
             "url": "https://cdn.example.com/v1440.mp4"},
            {"format_id": "313", "ext": "MP4", "quality": "4K UHD", "height": 2160,
             "has_audio": True, "no_watermark": False, "filesize_display": "1 GB",
             "url": "https://cdn.example.com/v2160.mp4"},
        ]
        mock_extract.return_value = media

        with self.assertRaises(QualityLockedError):
            YtDlpService.resolve_download_stream(
                "https://www.youtube.com/watch?v=abc", "y2mate", "", max_height=720
            )

    @patch("apps.downloader.services.YtDlpService.extract_media")
    def test_video_without_a_height_is_not_treated_as_audio(self, mock_extract):
        """A height-less video is unknown, not 0p — it must not slip under the cap."""
        media = self._media()
        media["video_formats"] = [
            {"format_id": "default", "ext": "MP4", "quality": "HD MP4",
             "has_audio": True, "no_watermark": False, "filesize_display": "—",
             "url": "https://cdn.example.com/unknown.mp4"},
        ]
        mock_extract.return_value = media

        with self.assertRaises(QualityLockedError):
            YtDlpService.resolve_download_stream(
                "https://www.youtube.com/watch?v=abc", "y2mate", "", max_height=720
            )
