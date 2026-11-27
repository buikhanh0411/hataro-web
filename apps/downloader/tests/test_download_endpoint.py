"""Tests for /<site_key>/download/ quality gate, quota enforcement, and 403/429 refusal pages."""
from datetime import timedelta
from unittest.mock import MagicMock, patch
from urllib.parse import quote

import requests
from django.contrib.auth.models import User
from django.test import RequestFactory, TestCase
from django.utils import timezone

from apps.accounts.models import VipPlan, VipSubscription
from apps.downloader.models import DownloadRecord
from apps.downloader.services import DownloadQuota, QualityLockedError, QuotaService


class DownloadEndpointGateTests(TestCase):
    URL = "https://www.youtube.com/watch?v=abc123xyz"

    def _resolved(self, height=1080, quality="1080p Full HD", url="https://cdn.example.com/v.mp4",
                  is_video=True, filename="Awesome_Synthwave_Mix.mp4"):
        return {"stream_url": url, "filename": filename,
                "ext": "mp4", "title": "Awesome Synthwave Mix",
                "height": height, "quality": quality, "is_video": is_video}

    def _open_ok(self):
        """Patch requests.get so upstream returns 200 with a 4-byte body."""
        upstream = MagicMock()
        upstream.status_code = 200
        upstream.headers = {"Content-Length": "4", "Content-Type": "video/mp4"}
        upstream.iter_content.return_value = iter([b"data"])
        return patch("requests.get", return_value=upstream)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_guest_cannot_fetch_4k_by_editing_format_id(self, mock_resolve):
        mock_resolve.return_value = self._resolved(height=2160, quality="4K UHD")

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "313", "download_token": "a" * 32})

        self.assertNotIn("dl_started_" + "a" * 32, resp.cookies)
        self.assertEqual(resp.status_code, 403)
        self.assertEqual(DownloadRecord.objects.count(), 0)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_free_user_cannot_fetch_1440p(self, mock_resolve):
        user = User.objects.create_user(username="free2", password="password123")
        self.client.force_login(user)
        mock_resolve.return_value = self._resolved(height=1440, quality="2K QHD")

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "271"})

        self.assertEqual(resp.status_code, 403)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_guest_streams_720_with_filename_and_records_it(self, mock_resolve):
        mock_resolve.return_value = self._resolved(height=720, quality="720p HD")

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "22", "download_token": "a" * 32})
            body = b"".join(resp.streaming_content)

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.cookies["dl_started_" + "a" * 32].value, "1")
        self.assertIn("attachment", resp["Content-Disposition"])
        self.assertIn("Awesome_Synthwave_Mix.mp4", resp["Content-Disposition"])
        self.assertEqual(body, b"data")
        self.assertEqual(DownloadRecord.objects.count(), 1)
        self.assertIsNone(DownloadRecord.objects.first().user)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_free_user_sixth_video_download_is_rejected_and_unrecorded(self, mock_resolve):
        user = User.objects.create_user(username="free6", password="password123")
        self.client.force_login(user)
        for _ in range(5):
            DownloadRecord.objects.create(user=user, site_key="y2mate", height=1080, quality="1080p Full HD")
        mock_resolve.return_value = self._resolved(height=1080, quality="1080p Full HD")

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        self.assertEqual(resp.status_code, 429)
        self.assertEqual(QuotaService.used_today(user), 5)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_yesterdays_records_do_not_block_today(self, mock_resolve):
        user = User.objects.create_user(username="free7", password="password123")
        self.client.force_login(user)
        for _ in range(5):
            old = DownloadRecord.objects.create(user=user, site_key="y2mate", height=1080, quality="1080p Full HD")
            DownloadRecord.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=1))
        mock_resolve.return_value = self._resolved(height=1080, quality="1080p Full HD")

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        self.assertEqual(resp.status_code, 200)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_audio_download_ignores_an_exhausted_video_quota(self, mock_resolve):
        user = User.objects.create_user(username="free8", password="password123")
        self.client.force_login(user)
        for _ in range(5):
            DownloadRecord.objects.create(user=user, site_key="y2mate", height=1080, quality="1080p Full HD")
        mock_resolve.return_value = self._resolved(
            height=0, quality="128kbps", url="https://cdn.example.com/a.m4a", is_video=False
        )

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "140"})

        self.assertEqual(resp.status_code, 200)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_audio_only_media_streams_for_a_guest_without_format_id(self, mock_resolve):
        """SoundCloud tracks have no video formats at all — the cap must not refuse them."""
        mock_resolve.return_value = self._resolved(
            height=0, quality="128kbps", url="https://cdn.example.com/a.mp3",
            is_video=False, filename="Some_Track.mp3",
        )

        with self._open_ok():
            resp = self.client.get("/snapsound/download/", {"url": "https://soundcloud.com/artist/track"})

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(DownloadRecord.objects.count(), 1)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_unknown_height_video_is_refused_at_guest_tier(self, mock_resolve):
        """A video with no height is unknown quality, not 0p — fail closed (R9)."""
        mock_resolve.return_value = self._resolved(
            height=0, quality="HD MP4", is_video=True
        )

        resp = self.client.get("/y2mate/download/", {"url": self.URL})

        self.assertEqual(resp.status_code, 403)
        self.assertEqual(DownloadRecord.objects.count(), 0)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_unknown_height_video_streams_for_an_unlimited_tier(self, mock_resolve):
        """An unknown height cannot exceed VIP's unlimited cap — don't upsell VIP to VIP."""
        user = User.objects.create_user(username="vip_unknown", password="password123")
        VipSubscription.objects.create(
            user=user, plan=VipPlan.MONTHLY, expires_at=timezone.now() + timedelta(days=30)
        )
        self.client.force_login(user)
        mock_resolve.return_value = self._resolved(
            height=0, quality="HD MP4", is_video=True
        )

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL})

        self.assertEqual(resp.status_code, 200)
        self.assertIsNone(mock_resolve.call_args.kwargs["max_height"])
        self.assertEqual(DownloadRecord.objects.count(), 1)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_exhausted_quota_blocks_a_height_less_video(self, mock_resolve):
        """Quota counting stays on height > 0, but an unknown-height video is still a video."""
        user = User.objects.create_user(username="free9", password="password123")
        self.client.force_login(user)
        for _ in range(5):
            DownloadRecord.objects.create(user=user, site_key="y2mate", height=1080, quality="1080p Full HD")
        mock_resolve.return_value = self._resolved(height=0, quality="HD MP4", is_video=True)

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "default"})

        self.assertEqual(resp.status_code, 429)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_oversized_media_without_a_format_id_is_a_403_not_a_best_effort(self, mock_resolve):
        """R9: the capped resolution fails closed — refuse, don't leak a >cap stream."""
        mock_resolve.side_effect = QualityLockedError("This quality requires VIP.")

        resp = self.client.get("/y2mate/download/", {"url": self.URL})

        self.assertEqual(resp.status_code, 403)
        self.assertEqual(mock_resolve.call_count, 1)
        self.assertEqual(mock_resolve.call_args.kwargs["max_height"], 720)
        self.assertEqual(DownloadRecord.objects.count(), 0)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_exhausted_free_user_empty_format_id_quality_locked_gets_429_before_403(
        self, mock_resolve
    ):
        """429 takes precedence over 403 even when QualityLockedError fires on empty format_id."""
        user = User.objects.create_user(username="free_exhausted_ql", password="password123")
        self.client.force_login(user)
        for _ in range(5):
            DownloadRecord.objects.create(
                user=user, site_key="y2mate", height=1080, quality="1080p Full HD"
            )
        mock_resolve.side_effect = QualityLockedError("This quality requires VIP.")

        resp = self.client.get("/y2mate/download/", {"url": self.URL})

        self.assertEqual(resp.status_code, 429)
        self.assertEqual(mock_resolve.call_count, 1)
        self.assertEqual(mock_resolve.call_args.kwargs["max_height"], 1080)
        self.assertIn("Daily limit reached", resp.content.decode())

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_degradation_picks_and_records_the_allowed_height_end_to_end(self, mock_extract):
        """Real selection: 2160 + 1080 offered, guest gets 720 and extract_media runs once."""
        mock_extract.return_value = {
            "title": "Awesome Synthwave Mix",
            "uploader": "Hataro Music",
            "duration": 210,
            "duration_display": "03:30",
            "thumbnail": "",
            "id": "abc",
            "webpage_url": self.URL,
            "video_formats": [
                {"format_id": "313", "ext": "MP4", "quality": "4K UHD", "height": 2160,
                 "has_audio": True, "no_watermark": False, "filesize_display": "1 GB",
                 "url": "https://cdn.example.com/v2160.mp4"},
                {"format_id": "137", "ext": "MP4", "quality": "1080p Full HD", "height": 1080,
                 "has_audio": True, "no_watermark": False, "filesize_display": "80 MB",
                 "url": "https://cdn.example.com/v1080.mp4"},
                {"format_id": "22", "ext": "MP4", "quality": "720p HD", "height": 720,
                 "has_audio": True, "no_watermark": False, "filesize_display": "24 MB",
                 "url": "https://cdn.example.com/v720.mp4"},
            ],
            "audio_formats": [],
        }

        with self._open_ok() as mock_get:
            resp = self.client.get("/y2mate/download/", {"url": self.URL})

        self.assertEqual(resp.status_code, 200)
        mock_extract.assert_called_once()
        self.assertEqual(mock_get.call_args.args[0], "https://cdn.example.com/v720.mp4")
        self.assertEqual(DownloadRecord.objects.get().height, 720)

    @patch("apps.downloader.services.YtDlpService._run_ytdlp")
    def test_portrait_720x1280_snaptik_streams_for_guest(self, mock_run):
        tiktok_url = "https://www.tiktok.com/@user/video/123456"
        mock_run.return_value = {
            "id": "123456",
            "title": "Vertical Dance",
            "uploader": "creator",
            "duration": 15,
            "webpage_url": tiktok_url,
            "formats": [
                {
                    "format_id": "download",
                    "ext": "mp4",
                    "width": 720,
                    "height": 1280,
                    "vcodec": "h264",
                    "acodec": "aac",
                    "url": "https://cdn.example.com/tt720.mp4",
                }
            ],
        }

        with self._open_ok():
            resp = self.client.get(
                "/snaptik/download/", {"url": tiktok_url, "format_id": "download"}
            )

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(DownloadRecord.objects.get().height, 720)

    @patch("apps.downloader.services.YtDlpService._run_ytdlp")
    def test_portrait_1080x1920_shorts_streams_for_free_user(self, mock_run):
        user = User.objects.create_user(username="free_shorts", password="password123")
        self.client.force_login(user)
        shorts_url = "https://www.youtube.com/watch?v=short123"
        mock_run.return_value = {
            "id": "short123",
            "title": "Vertical Short",
            "uploader": "creator",
            "duration": 30,
            "webpage_url": shorts_url,
            "formats": [
                {
                    "format_id": "137",
                    "ext": "mp4",
                    "width": 1080,
                    "height": 1920,
                    "vcodec": "avc1",
                    "acodec": "mp4a",
                    "url": "https://cdn.example.com/short1080.mp4",
                }
            ],
        }

        with self._open_ok():
            resp = self.client.get(
                "/y2mate/download/", {"url": shorts_url, "format_id": "137"}
            )

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(DownloadRecord.objects.get().height, 1080)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_monthly_vip_streams_4k_and_records_its_height(self, mock_resolve):
        user = User.objects.create_user(username="vip4k", password="password123")
        VipSubscription.objects.create(
            user=user, plan=VipPlan.MONTHLY, expires_at=timezone.now() + timedelta(days=30)
        )
        self.client.force_login(user)
        mock_resolve.return_value = self._resolved(height=2160, quality="4K UHD")

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "313"})

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(DownloadRecord.objects.get().height, 2160)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_guest_downloads_are_unlimited(self, mock_resolve):
        mock_resolve.return_value = self._resolved(height=720, quality="720p HD")

        for _ in range(3):
            with self._open_ok():
                resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "22"})
            self.assertEqual(resp.status_code, 200)

        self.assertEqual(DownloadRecord.objects.count(), 3)
        self.assertFalse(DownloadRecord.objects.filter(user__isnull=False).exists())

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_one_time_vip_download_spends_the_pass_then_falls_back_to_free(self, mock_resolve):
        """R10: the pass is spent by a download, never by viewing the page."""
        user = User.objects.create_user(username="onetime_dl", password="password123")
        vip = VipSubscription.objects.create(user=user, plan=VipPlan.ONE_TIME)
        self.client.force_login(user)
        mock_resolve.return_value = self._resolved(height=1080, quality="1080p Full HD")

        self.client.get("/y2mate/")
        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 0)
        self.assertTrue(vip.is_vip_active)

        with self._open_ok():
            first = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        self.assertEqual(first.status_code, 200)
        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 1)
        self.assertFalse(vip.is_vip_active)

        self.assertEqual(QuotaService.used_today(user), 1)
        request = RequestFactory().get("/")
        request.user = user
        quota = QuotaService.for_request(request)
        self.assertEqual(quota.max_height, QuotaService.FREE_MAX_HEIGHT)
        self.assertEqual(quota.remaining, 4)

        with self._open_ok():
            second = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        self.assertEqual(second.status_code, 200)
        self.assertEqual(QuotaService.used_today(user), 2)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_one_time_vip_losing_the_pass_race_is_refused_not_streamed(self, mock_resolve):
        """A VIP request whose pass was just spent by another must not stream 4K."""
        user = User.objects.create_user(username="onetime_lost", password="password123")
        VipSubscription.objects.create(
            user=user, plan=VipPlan.ONE_TIME, downloads_used=1
        )
        self.client.force_login(user)
        mock_resolve.return_value = self._resolved(height=2160, quality="4K UHD")
        stale_vip = DownloadQuota(
            QuotaService.VIP_MAX_HEIGHT, None, True, unlimited_playlist=True
        )

        with (
            patch(
                "apps.downloader.views.QuotaService.for_request",
                return_value=stale_vip,
            ),
            self._open_ok() as mock_get,
        ):
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "313"})

        self.assertEqual(resp.status_code, 403)
        self.assertEqual(DownloadRecord.objects.count(), 0)
        mock_get.return_value.close.assert_called_once()

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_client_error_while_fetching_upstream_is_400(self, mock_resolve):
        mock_resolve.return_value = self._resolved(height=720, quality="720p HD")

        with patch("apps.downloader.streaming.requests.get", side_effect=requests.ConnectionError("boom")):
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "22"})

        self.assertEqual(resp.status_code, 400)
        self.assertEqual(DownloadRecord.objects.count(), 0)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_playlist_track_without_format_id_degrades_to_the_allowed_height(self, mock_resolve):
        """A guest on a playlist track gets 720p in a single resolve call."""
        mock_resolve.return_value = self._resolved(height=720, quality="720p HD")

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL})

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(mock_resolve.call_count, 1)
        self.assertEqual(mock_resolve.call_args.kwargs["max_height"], 720)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_one_time_vip_unknown_height_video_download_spends_the_pass(self, mock_resolve):
        user = User.objects.create_user(username="onetime_unk_dl", password="password123")
        vip = VipSubscription.objects.create(user=user, plan=VipPlan.ONE_TIME)
        self.client.force_login(user)
        mock_resolve.return_value = self._resolved(
            height=0, quality="HD MP4", is_video=True
        )

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL})

        self.assertEqual(resp.status_code, 200)
        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 1)
        self.assertFalse(vip.is_vip_active)

    @patch("apps.downloader.views.QuotaService.record_download", side_effect=RuntimeError("db down"))
    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_upstream_is_closed_if_record_download_raises(self, mock_resolve, _mock_record):
        mock_resolve.return_value = self._resolved(height=720, quality="720p HD")
        upstream = MagicMock()
        upstream.status_code = 200
        upstream.headers = {"Content-Length": "4", "Content-Type": "video/mp4"}

        with patch("requests.get", return_value=upstream):
            with self.assertRaises(RuntimeError):
                self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "22"})

        upstream.close.assert_called_once()

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_concurrent_quota_exhaustion_before_upstream_returns_429_without_opening_stream(
        self, mock_resolve
    ):
        user = User.objects.create_user(username="race_pre", password="password123")
        self.client.force_login(user)
        for _ in range(4):
            DownloadRecord.objects.create(
                user=user, site_key="y2mate", height=1080, quality="1080p Full HD"
            )

        def exhaust_during_resolve(*_args, **_kwargs):
            DownloadRecord.objects.create(
                user=user, site_key="y2mate", height=1080, quality="1080p Full HD"
            )
            return self._resolved(height=1080, quality="1080p Full HD")

        mock_resolve.side_effect = exhaust_during_resolve

        with self._open_ok() as mock_get:
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        self.assertEqual(resp.status_code, 429)
        mock_get.assert_not_called()
        self.assertEqual(DownloadRecord.objects.count(), 5)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_concurrent_quota_exhaustion_in_transaction_closes_upstream_and_returns_429(
        self, mock_resolve
    ):
        user = User.objects.create_user(username="race_tx", password="password123")
        self.client.force_login(user)
        mock_resolve.return_value = self._resolved(height=1080, quality="1080p Full HD")
        upstream = MagicMock()
        upstream.status_code = 200
        upstream.headers = {"Content-Length": "4", "Content-Type": "video/mp4"}

        with (
            patch(
                "apps.downloader.views.QuotaService.used_today",
                side_effect=[4, 4, 5],
            ),
            patch("requests.get", return_value=upstream),
        ):
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        self.assertEqual(resp.status_code, 429)
        upstream.close.assert_called_once()
        self.assertEqual(DownloadRecord.objects.count(), 0)

    @patch("apps.downloader.streaming.requests.get")
    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_upstream_failure_is_400_and_writes_no_record(self, mock_resolve, mock_get):
        mock_resolve.return_value = self._resolved(height=720, quality="720p HD")
        upstream = MagicMock()
        upstream.status_code = 403
        mock_get.return_value = upstream

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "22"})

        self.assertEqual(resp.status_code, 400)
        self.assertEqual(DownloadRecord.objects.count(), 0)


class DownloadRefusalPageTests(TestCase):
    URL = "https://www.youtube.com/watch?v=abc"

    def _resolved(self, height=1080, quality="1080p Full HD", is_video=True):
        return {"stream_url": "https://cdn.example.com/u.mp4", "filename": "f.mp4",
                "ext": "mp4", "title": "t", "height": height, "quality": quality,
                "is_video": is_video}

    def _exhaust(self, user):
        for _ in range(5):
            DownloadRecord.objects.create(
                user=user, site_key="y2mate", height=1080, quality="1080p Full HD"
            )

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_quota_refusal_renders_the_site_page_with_a_notice(self, mock_resolve):
        user = User.objects.create_user(username="free11", password="password123")
        self.client.force_login(user)
        self._exhaust(user)
        mock_resolve.return_value = self._resolved()

        with patch("apps.downloader.views.YtDlpService.extract_media") as mock_extract:
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        mock_extract.assert_not_called()
        self.assertEqual(resp.status_code, 429)
        html = resp.content.decode()
        self.assertIn("daily limit", html.lower())
        self.assertIn("00:00 UTC", html)
        self.assertIn("Daily limit reached. Your 5 downloads reset at 00:00 UTC.", html)
        self.assertNotIn('class="results"', html)
        self.assertEqual(DownloadRecord.objects.count(), 5)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_quota_refusal_page_is_a_real_page_not_a_bare_body(self, mock_resolve):
        user = User.objects.create_user(username="free12", password="password123")
        self.client.force_login(user)
        self._exhaust(user)
        mock_resolve.return_value = self._resolved()

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        self.assertEqual(resp["Content-Type"], "text/html; charset=utf-8")
        html = resp.content.decode()
        self.assertIn("<html", html)
        self.assertIn('class="search-form"', html)
        self.assertIn('name="url"', html)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_quality_refusal_renders_the_site_page_with_a_notice(self, mock_resolve):
        """A guest asking for 4K gets the page + an upsell notice, not a bare line of text."""
        mock_resolve.return_value = self._resolved(height=2160, quality="4K UHD")

        with patch("apps.downloader.views.YtDlpService.extract_media") as mock_extract:
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "313"})

        mock_extract.assert_not_called()
        self.assertEqual(resp.status_code, 403)
        html = resp.content.decode()
        self.assertIn("<html", html)
        self.assertNotIn('class="results"', html)
        self.assertIn("Sign in to download up to 1080p.", html)
        self.assertEqual(DownloadRecord.objects.count(), 0)

    def test_daily_limit_message_follows_the_constant(self):
        from apps.downloader.views import _daily_limit_message

        with patch.object(QuotaService, "DAILY_FREE_VIDEO_LIMIT", 7):
            message = _daily_limit_message()

        self.assertIn("7", message)
        self.assertNotIn(" 5 ", message)
        self.assertIn("00:00 UTC", message)

    def test_record_is_registered_in_admin(self):
        from django.contrib import admin

        self.assertIn(DownloadRecord, admin.site._registry)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_refusal_page_form_returns_to_the_site_not_the_download_route(self, mock_resolve):
        mock_resolve.return_value = self._resolved(height=2160, quality="4K UHD")

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "313"})

        html = resp.content.decode()
        self.assertIn('action="/en/y2mate/"', html)
        self.assertNotIn('action=""', html)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_403_refusal_page_login_link_points_to_site_page_with_url(self, mock_resolve):
        mock_resolve.return_value = self._resolved(height=2160, quality="4K UHD")

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "313"})

        self.assertEqual(resp.status_code, 403)
        html = resp.content.decode()
        expected_next = quote("/en/y2mate/?url=" + quote(self.URL, safe=""), safe="/")
        self.assertIn(f'href="/login/?next={expected_next}"', html)
        self.assertNotIn("next=/y2mate/download/", html)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_429_refusal_page_logout_link_points_to_site_page_with_url(self, mock_resolve):
        user = User.objects.create_user(username="free_refusal_nav", password="password123")
        self.client.force_login(user)
        self._exhaust(user)
        mock_resolve.return_value = self._resolved()

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        self.assertEqual(resp.status_code, 429)
        html = resp.content.decode()
        expected_next = quote("/en/y2mate/?url=" + quote(self.URL, safe=""), safe="/")
        self.assertIn(f'href="/logout/?next={expected_next}"', html)
        self.assertNotIn("next=/y2mate/download/", html)
