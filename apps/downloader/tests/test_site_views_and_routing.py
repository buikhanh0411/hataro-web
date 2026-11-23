"""Tests for multi-site routing (/en/, /vi/, /vn/, subdomains), search form actions, and page-level quality gate."""
from datetime import timedelta
from unittest.mock import MagicMock, patch
from urllib.parse import quote

from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import VipPlan, VipSubscription
from apps.downloader.models import DownloadRecord
from apps.downloader.seo_catalog import SITE_KEYS, get_site_seo
from apps.downloader.services import QuotaService
from apps.downloader.tests.helpers import PLAYLIST_URL, VIP_UPSELL_MARKER, _playlist_payload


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
            for prefix in ("vi", "vn"):
                resp = self.client.get(f"/{prefix}/{site_key}/")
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

        resp_en = self.client.get("/en/", HTTP_HOST="snaptik.kaizan.io.vn")
        self.assertEqual(resp_en.status_code, 200)
        self.assertIn("SnapTik — Download TikTok Video Without Watermark", resp_en.content.decode("utf-8"))

        for vi_path in ("/vi/", "/vn/"):
            resp_vi = self.client.get(vi_path, HTTP_HOST="snaptik.kaizan.io.vn")
            self.assertEqual(resp_vi.status_code, 200)
            self.assertIn("Tải Video TikTok Không Logo", resp_vi.content.decode("utf-8"))

        sitemap_resp = self.client.get("/sitemap.xml", HTTP_HOST="snaptik.kaizan.io.vn")
        self.assertEqual(sitemap_resp.status_code, 200)
        xml = sitemap_resp.content.decode("utf-8")
        self.assertIn("https://snaptik.kaizan.io.vn/en/", xml)
        self.assertIn("https://snaptik.kaizan.io.vn/vi/", xml)

    def test_root_sitemap_only_includes_the_three_downloader_tools(self):
        resp = self.client.get("/sitemap.xml", HTTP_HOST="hyuka.store")
        self.assertEqual(resp.status_code, 200)
        xml = resp.content.decode("utf-8")
        for site_key in SITE_KEYS:
            self.assertIn(f"<loc>https://hyuka.store/en/{site_key}/</loc>", xml)
            self.assertIn(f"<loc>https://hyuka.store/vi/{site_key}/</loc>", xml)
        self.assertNotIn("/tools/", xml)
        self.assertNotIn("/about/", xml)
        self.assertEqual(xml.count("<url>"), len(SITE_KEYS) * 2)

    def test_search_form_posts_to_the_site_page_on_routes_and_subdomains(self):
        cases = [
            ("/y2mate/", None, 'action="/en/y2mate/"'),
            ("/en/y2mate/", None, 'action="/en/y2mate/"'),
            ("/vi/y2mate/", None, 'action="/vi/y2mate/"'),
            ("/vn/y2mate/", None, 'action="/vi/y2mate/"'),
            ("/", "snaptik.kaizan.io.vn", 'action="/en/"'),
            ("/en/", "snaptik.kaizan.io.vn", 'action="/en/"'),
            ("/vi/", "snaptik.kaizan.io.vn", 'action="/vi/"'),
        ]
        for path, host, expected in cases:
            with self.subTest(path=path, host=host):
                resp = self.client.get(path, **({"HTTP_HOST": host} if host else {}))
                self.assertEqual(resp.status_code, 200)
                html = resp.content.decode("utf-8")
                self.assertIn(f'class="search-form" method="get" {expected}', html)
                self.assertNotIn('action=""', html)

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

    @patch("requests.get")
    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_download_endpoint_streams_the_resolved_file(self, mock_resolve, mock_get):
        mock_resolve.return_value = {
            "stream_url": "https://cdn.example.com/video720.mp4",
            "filename": "Awesome_Synthwave_Mix.mp4",
            "ext": "mp4",
            "title": "Awesome Synthwave Mix",
            "height": 720,
            "quality": "720p HD",
            "is_video": True,
        }
        upstream = MagicMock()
        upstream.status_code = 200
        upstream.headers = {"Content-Length": "4", "Content-Type": "video/mp4"}
        upstream.iter_content.return_value = iter([b"data"])
        mock_get.return_value = upstream

        resp = self.client.get(
            "/y2mate/download/",
            {
                "url": "https://www.youtube.com/watch?v=abc123xyz",
                "format_id": "22",
                "direct": "1",
            },
        )

        self.assertEqual(resp.status_code, 200)
        self.assertIn("attachment", resp["Content-Disposition"])
        self.assertIn("Awesome_Synthwave_Mix.mp4", resp["Content-Disposition"])


class ResultDownloadLinkTests(TestCase):
    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_format_rows_target_the_download_endpoint(self, mock_extract):
        mock_extract.return_value = {
            "id": "trk",
            "title": "Some Track",
            "uploader": "Artist",
            "duration": 200,
            "duration_display": "03:20",
            "thumbnail": "",
            "webpage_url": "https://soundcloud.com/artist/track",
            "video_formats": [],
            "audio_formats": [
                {
                    "format_id": "hls_mp3_128",
                    "ext": "MP3",
                    "quality": "128kbps",
                    "bitrate": 128,
                    "filesize_display": "3.1 MB",
                    "url": "https://cdn.example.com/a128.mp3",
                }
            ],
        }

        resp = self.client.get(
            "/snapsound/", {"url": "https://soundcloud.com/artist/track"}
        )

        html = resp.content.decode("utf-8")
        self.assertIn("/snapsound/download/?url=", html)
        self.assertIn("format_id=hls_mp3_128", html)


class DownloadPageGateTests(TestCase):
    @staticmethod
    def _lock_badge_text(html, lang="en"):
        """Text of the locked-row badge for the given language."""
        tail = html[html.index('class="lock-badge"') :]
        inner = tail[tail.index(">") + 1 : tail.index("</a>")].strip()
        if "<span" not in inner:
            return inner
        marker = f'data-lang="{lang}">'
        start = inner.index(marker) + len(marker)
        return inner[start : inner.index("</span>", start)]

    def _media(self):
        return {
            "id": "abc", "title": "Awesome Synthwave Mix", "uploader": "U", "duration": 210,
            "duration_display": "03:30", "thumbnail": "",
            "webpage_url": "https://www.youtube.com/watch?v=abc",
            "video_formats": [
                {"format_id": "22", "ext": "MP4", "quality": "720p HD", "height": 720,
                 "has_audio": True, "no_watermark": False, "filesize_display": "24.5 MB",
                 "url": "https://cdn.example.com/v720.mp4"},
                {"format_id": "313", "ext": "MP4", "quality": "4K UHD", "height": 2160,
                 "has_audio": False, "no_watermark": False, "filesize_display": "120 MB",
                 "url": "https://cdn.example.com/v4k.mp4"},
            ],
            "audio_formats": [],
        }

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_guest_page_shows_4k_row_locked_with_login_link(self, mock_extract):
        mock_extract.return_value = self._media()

        html = self.client.get("/y2mate/", {"url": "https://www.youtube.com/watch?v=abc"}).content.decode()

        self.assertIn('class="format-row locked"', html)
        self.assertIn("4K UHD", html)
        self.assertIn("/login/", html)
        self.assertIn("format_id=22", html)
        self.assertNotIn("format_id=313", html)
        self.assertNotIn("downloads left today", html)

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_free_user_sees_remaining_downloads(self, mock_extract):
        user = User.objects.create_user(username="free9", password="password123")
        self.client.force_login(user)
        DownloadRecord.objects.create(user=user, site_key="y2mate", height=1080, quality="1080p Full HD")
        mock_extract.return_value = self._media()

        html = self.client.get("/y2mate/", {"url": "https://www.youtube.com/watch?v=abc"}).content.decode()

        self.assertIn("4 of 5", html)
        self.assertIn("00:00 UTC", html)

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_vip_page_has_no_locked_rows(self, mock_extract):
        user = User.objects.create_user(username="vip10", password="password123")
        VipSubscription.objects.create(user=user, plan=VipPlan.MONTHLY, expires_at=timezone.now() + timedelta(days=30))
        self.client.force_login(user)
        mock_extract.return_value = self._media()

        html = self.client.get("/y2mate/", {"url": "https://www.youtube.com/watch?v=abc"}).content.decode()

        self.assertIn("format_id=313", html)
        self.assertNotIn('class="format-row locked"', html)

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_free_user_sees_4k_row_locked_with_vip_badge_and_upsell(self, mock_extract):
        user = User.objects.create_user(username="free11", password="password123")
        self.client.force_login(user)
        mock_extract.return_value = self._media()

        html = self.client.get("/y2mate/", {"url": "https://www.youtube.com/watch?v=abc"}).content.decode()

        self.assertIn('class="format-row locked"', html)
        self.assertIn("4K UHD", html)
        self.assertEqual("VIP", self._lock_badge_text(html))
        self.assertNotIn("format_id=313", html)
        self.assertIn('href="#vip-upsell"', html)
        self.assertIn('id="vip-upsell"', html)
        expected_next = quote(
            "/en/y2mate/?url=" + quote("https://www.youtube.com/watch?v=abc", safe=""),
            safe="/",
        )
        self.assertIn(f'href="/login/?next={expected_next}"', html)

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_download_links_urlencode_format_id(self, mock_extract):
        media = self._media()
        media["video_formats"] = [
            {
                "format_id": "137+140",
                "ext": "MP4",
                "quality": "720p HD",
                "height": 720,
                "has_audio": True,
                "no_watermark": False,
                "filesize_display": "24.5 MB",
                "url": "https://cdn.example.com/v720.mp4",
            }
        ]
        media["audio_formats"] = [
            {
                "format_id": "140 audio",
                "ext": "M4A",
                "quality": "128kbps",
                "bitrate": 128,
                "filesize_display": "3 MB",
                "url": "https://cdn.example.com/a128.m4a",
            }
        ]
        mock_extract.return_value = media

        html = self.client.get("/y2mate/", {"url": "https://www.youtube.com/watch?v=abc"}).content.decode()

        self.assertIn("format_id=137%2B140", html)
        self.assertIn("format_id=140%20audio", html)

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_vi_free_user_sees_localised_quota_note(self, mock_extract):
        user = User.objects.create_user(username="free12", password="password123")
        self.client.force_login(user)
        DownloadRecord.objects.create(user=user, site_key="y2mate", height=1080, quality="1080p Full HD")
        mock_extract.return_value = self._media()

        html = self.client.get("/vi/y2mate/", {"url": "https://www.youtube.com/watch?v=abc"}).content.decode()

        self.assertIn("lượt tải", html)
        self.assertIn(f"Còn {QuotaService.DAILY_FREE_VIDEO_LIMIT - 1}/{QuotaService.DAILY_FREE_VIDEO_LIMIT}", html)
        self.assertEqual("VIP", self._lock_badge_text(html))

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_quota_note_follows_the_daily_limit_constant(self, mock_extract):
        user = User.objects.create_user(username="free13", password="password123")
        self.client.force_login(user)
        DownloadRecord.objects.create(user=user, site_key="y2mate", height=1080, quality="1080p Full HD")
        mock_extract.return_value = self._media()

        with patch.object(QuotaService, "DAILY_FREE_VIDEO_LIMIT", 7):
            html = self.client.get("/y2mate/", {"url": "https://www.youtube.com/watch?v=abc"}).content.decode()

        self.assertIn("6 of 7 downloads left today", html)
        self.assertNotIn("of 5 downloads left today", html)

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_vi_guest_sees_localised_login_badge(self, mock_extract):
        mock_extract.return_value = self._media()

        html = self.client.get("/vi/y2mate/", {"url": "https://www.youtube.com/watch?v=abc"}).content.decode()

        self.assertEqual("Đăng nhập", self._lock_badge_text(html, lang="vi"))

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_guest_sees_login_badge_and_no_vip_upsell_on_a_video_page(self, mock_extract):
        mock_extract.return_value = self._media()

        html = self.client.get("/y2mate/", {"url": "https://www.youtube.com/watch?v=abc"}).content.decode()

        self.assertEqual("Login", self._lock_badge_text(html, lang="en"))
        self.assertIn('href="/login/?next=', html)
        self.assertNotIn('href="#vip-upsell"', html)
        self.assertNotIn('id="vip-upsell"', html)

    @patch("apps.downloader.views.YtDlpService.extract_playlist")
    def test_guest_still_sees_the_playlist_upsell(self, mock_extract):
        mock_extract.return_value = _playlist_payload(tracks=5, total=12)

        html = self.client.get("/y2mate/", {"url": PLAYLIST_URL}).content.decode()

        self.assertIn('id="vip-upsell"', html)
        self.assertIn(VIP_UPSELL_MARKER, html)
        self.assertIn("7+", html)
