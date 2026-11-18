from unittest.mock import MagicMock, patch
from django.test import TestCase

from apps.downloader.seo_catalog import (
    SITE_KEYS,
    get_site_seo,
    build_site_json_ld,
)
from apps.downloader.services import YtDlpService, DownloaderError


class SeoCatalogTests(TestCase):
    def test_all_three_sites_have_en_and_vi_seo_configs(self):
        self.assertEqual(set(SITE_KEYS), {"y2mate", "snaptik", "snapsound"})
        for key in SITE_KEYS:
            en_cfg = get_site_seo(key, "en")
            vi_cfg = get_site_seo(key, "vi")

            self.assertIn(key, en_cfg["title"].lower())
            self.assertTrue(len(en_cfg["meta_description"]) > 50)
            self.assertTrue(len(en_cfg["keywords"]) >= 5)
            self.assertTrue(len(en_cfg["features"]) >= 3)
            self.assertTrue(len(en_cfg["steps"]) >= 3)
            self.assertTrue(len(en_cfg["faqs"]) >= 3)

            self.assertIn(key, vi_cfg["title"].lower())
            self.assertNotEqual(en_cfg["h1"], vi_cfg["h1"])

    def test_json_ld_contains_web_application_howto_and_faqpage(self):
        schemas = build_site_json_ld("y2mate", "en", "https://y2mate.kaizan.io.vn/")
        types = {item["@type"] for item in schemas}
        self.assertEqual(types, {"WebApplication", "HowTo", "FAQPage"})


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
        # Highest resolution first (720p before 360p)
        self.assertEqual(result["video_formats"][0]["quality"], "720p HD")
        self.assertEqual(result["video_formats"][1]["quality"], "360p")
        self.assertEqual(len(result["audio_formats"]), 2)
        self.assertEqual(result["audio_formats"][0]["quality"], "160kbps")


class DownloaderViewAndMultiSiteTests(TestCase):
    def test_english_routes_render_seo_meta_and_json_ld(self):
        for site_key in SITE_KEYS:
            resp = self.client.get(f"/{site_key}/")
            self.assertEqual(resp.status_code, 200)
            html = resp.content.decode("utf-8")
            self.assertIn('lang="en"', html)
            self.assertIn('hreflang="en"', html)
            self.assertIn('hreflang="vi"', html)
            self.assertIn('hreflang="x-default"', html)
            self.assertIn('type="application/ld+json"', html)
            self.assertIn("WebApplication", html)
            self.assertIn("FAQPage", html)
            self.assertIn("HowTo", html)

    def test_vietnamese_routes_render_vi_seo(self):
        for site_key in SITE_KEYS:
            resp = self.client.get(f"/vi/{site_key}/")
            self.assertEqual(resp.status_code, 200)
            html = resp.content.decode("utf-8")
            self.assertIn('lang="vi"', html)
            cfg = get_site_seo(site_key, "vi")
            self.assertIn(cfg["h1"], html)

    def test_subdomain_host_routing_renders_dedicated_site_and_sitemap(self):
        resp = self.client.get("/", HTTP_HOST="snaptik.kaizan.io.vn")
        self.assertEqual(resp.status_code, 200)
        html = resp.content.decode("utf-8")
        self.assertIn("SnapTik — Download TikTok Video Without Watermark", html)

        resp_vi = self.client.get("/vi/", HTTP_HOST="snaptik.kaizan.io.vn")
        self.assertEqual(resp_vi.status_code, 200)
        self.assertIn("Tải Video TikTok Không Logo", resp_vi.content.decode("utf-8"))

        sitemap_resp = self.client.get("/sitemap.xml", HTTP_HOST="snaptik.kaizan.io.vn")
        self.assertEqual(sitemap_resp.status_code, 200)
        xml = sitemap_resp.content.decode("utf-8")
        self.assertIn("https://snaptik.kaizan.io.vn/", xml)
        self.assertIn("https://snaptik.kaizan.io.vn/vi/", xml)

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_submitting_url_renders_download_table(self, mock_extract):
        mock_extract.return_value = {
            "id": "abc123xyz",
            "title": "Awesome Synthwave Mix",
            "uploader": "Hataro Music",
            "duration": 210,
            "duration_display": "03:30",
            "thumbnail": "https://i.ytimg.com/vi/abc123xyz/hqdefault.jpg",
            "webpage_url": "https://www.youtube.com/watch?v=abc123xyz",
            "video_formats": [
                {
                    "format_id": "22",
                    "ext": "MP4",
                    "quality": "720p HD",
                    "height": 720,
                    "has_audio": True,
                    "no_watermark": False,
                    "filesize_display": "24.5 MB",
                    "url": "https://cdn.example.com/video720.mp4",
                }
            ],
            "audio_formats": [
                {
                    "format_id": "140",
                    "ext": "M4A",
                    "quality": "128kbps",
                    "bitrate": 128,
                    "filesize_display": "3.2 MB",
                    "url": "https://cdn.example.com/audio128.m4a",
                }
            ],
        }
        resp = self.client.get(
            "/y2mate/",
            {"url": "https://www.youtube.com/watch?v=abc123xyz"},
        )
        self.assertEqual(resp.status_code, 200)
        html = resp.content.decode("utf-8")
        self.assertIn("Awesome Synthwave Mix", html)
        self.assertIn("720p HD", html)
        self.assertIn("24.5 MB", html)
        self.assertIn("128kbps", html)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_download_endpoint_redirects_with_resolved_stream(self, mock_resolve):
        mock_resolve.return_value = {
            "stream_url": "https://cdn.example.com/video720.mp4",
            "filename": "Awesome_Synthwave_Mix.mp4",
            "ext": "mp4",
            "title": "Awesome Synthwave Mix",
        }
        resp = self.client.get(
            "/y2mate/download/",
            {
                "url": "https://www.youtube.com/watch?v=abc123xyz",
                "format_id": "22",
                "direct": "1",
            },
        )
        self.assertEqual(resp.status_code, 302)
        self.assertEqual(resp["Location"], "https://cdn.example.com/video720.mp4")

