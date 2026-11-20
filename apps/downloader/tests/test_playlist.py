"""Tests for playlist URL detection, yt-dlp flat playlist extraction, and playlist SSR views."""
from datetime import timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import VipPlan, VipSubscription
from apps.downloader.services import DownloaderError, YtDlpService
from apps.downloader.tests.helpers import PLAYLIST_URL, VIP_UPSELL_MARKER, _playlist_payload


class PlaylistUrlDetectionTests(TestCase):
    def test_youtube_playlist_urls_are_detected(self):
        self.assertTrue(
            YtDlpService.is_playlist_url("https://www.youtube.com/playlist?list=PL123", "y2mate")
        )

    def test_single_video_inside_a_playlist_stays_a_single_video(self):
        self.assertFalse(
            YtDlpService.is_playlist_url(
                "https://www.youtube.com/watch?v=abc123&list=PL123&index=4", "y2mate"
            )
        )

    def test_soundcloud_sets_are_playlists_but_tracks_are_not(self):
        self.assertTrue(
            YtDlpService.is_playlist_url(
                "https://soundcloud.com/artist/sets/album", "snapsound"
            )
        )
        self.assertFalse(
            YtDlpService.is_playlist_url("https://soundcloud.com/artist/track", "snapsound")
        )

    def test_tiktok_has_no_playlists(self):
        self.assertFalse(
            YtDlpService.is_playlist_url("https://www.tiktok.com/@user/video/123", "snaptik")
        )


class PlaylistExtractionTests(TestCase):
    def _entries(self, count: int) -> list[dict]:
        return [
            {
                "id": f"t{i}",
                "title": f"Track {i}",
                "duration": 60,
                "url": f"https://www.youtube.com/watch?v=t{i}",
            }
            for i in range(1, count + 1)
        ]

    @patch("apps.downloader.services.YtDlpService._run_ytdlp")
    def test_caps_tracks_at_max_items_and_reports_truncation(self, mock_run):
        mock_run.return_value = {
            "title": "Best Mix",
            "uploader": "DJ",
            "playlist_count": 12,
            "entries": self._entries(12),
        }

        result = YtDlpService.extract_playlist(PLAYLIST_URL, "y2mate", max_items=5)

        self.assertEqual(len(result["tracks"]), 5)
        self.assertEqual(result["total_count"], 12)
        self.assertTrue(result["is_truncated"])
        self.assertEqual(result["max_items"], 5)

    @patch("apps.downloader.services.YtDlpService._run_ytdlp")
    def test_unlimited_mode_returns_every_track_and_asks_ytdlp_for_all(self, mock_run):
        mock_run.return_value = {
            "title": "Best Mix",
            "uploader": "DJ",
            "playlist_count": 12,
            "entries": self._entries(12),
        }

        result = YtDlpService.extract_playlist(PLAYLIST_URL, "y2mate", max_items=None)

        self.assertEqual(len(result["tracks"]), 12)
        self.assertFalse(result["is_truncated"])
        self.assertIsNone(mock_run.call_args.kwargs["playlist_end"])


class PlaylistViewTests(TestCase):
    def _vip(self, plan: VipPlan, **kwargs) -> tuple[User, VipSubscription]:
        user = User.objects.create_user(username=f"vip_{plan}", password="password123")
        vip = VipSubscription.objects.create(user=user, plan=plan, **kwargs)
        return user, vip

    @patch("apps.downloader.views.YtDlpService.extract_playlist")
    def test_guest_sees_first_five_tracks_and_vip_upsell(self, mock_extract):
        mock_extract.return_value = _playlist_payload(tracks=5, total=12)

        resp = self.client.get("/y2mate/", {"url": PLAYLIST_URL})

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(mock_extract.call_args.kwargs["max_items"], 5)
        html = resp.content.decode("utf-8")
        self.assertIn("Best Synthwave Mix", html)
        self.assertIn("Playlist Track 1", html)
        self.assertIn("Playlist Track 5", html)
        self.assertNotIn("Playlist Track 6", html)
        self.assertIn(VIP_UPSELL_MARKER, html)

    @patch("apps.downloader.views.YtDlpService.extract_playlist")
    def test_playlist_tracks_link_to_the_download_endpoint(self, mock_extract):
        mock_extract.return_value = _playlist_payload(tracks=2, total=2)

        resp = self.client.get("/y2mate/", {"url": PLAYLIST_URL})

        html = resp.content.decode("utf-8")
        self.assertIn("/y2mate/download/?url=", html)
        self.assertIn("https%3A//www.youtube.com/watch%3Fv%3Dt1", html)

    @patch("apps.downloader.views.YtDlpService.extract_playlist")
    def test_monthly_vip_fetches_every_track_without_upsell(self, mock_extract):
        user, _ = self._vip(
            VipPlan.MONTHLY, expires_at=timezone.now() + timedelta(days=30)
        )
        self.client.force_login(user)
        mock_extract.return_value = _playlist_payload(tracks=12, total=12)

        resp = self.client.get("/y2mate/", {"url": PLAYLIST_URL})

        self.assertIsNone(mock_extract.call_args.kwargs["max_items"])
        html = resp.content.decode("utf-8")
        self.assertIn("Playlist Track 12", html)
        self.assertNotIn(VIP_UPSELL_MARKER, html)

    @patch("apps.downloader.views.YtDlpService.extract_playlist")
    def test_one_time_vip_is_not_spent_by_viewing(self, mock_extract):
        user, vip = self._vip(VipPlan.ONE_TIME)
        self.client.force_login(user)
        mock_extract.return_value = _playlist_payload(tracks=12, total=12)

        resp = self.client.get("/y2mate/", {"url": PLAYLIST_URL})
        self.assertEqual(resp.status_code, 200)

        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 0)
        self.assertTrue(vip.is_vip_active)
        self.assertIsNone(mock_extract.call_args.kwargs["max_items"])

    @patch("apps.downloader.views.YtDlpService.extract_playlist")
    def test_expired_vip_falls_back_to_free_limit(self, mock_extract):
        user, _ = self._vip(
            VipPlan.MONTHLY, expires_at=timezone.now() - timedelta(days=1)
        )
        self.client.force_login(user)
        mock_extract.return_value = _playlist_payload(tracks=5, total=9)

        self.client.get("/y2mate/", {"url": PLAYLIST_URL})

        self.assertEqual(mock_extract.call_args.kwargs["max_items"], 5)

    @patch(
        "apps.downloader.views.YtDlpService.extract_playlist",
        side_effect=DownloaderError("This playlist appears to be empty."),
    )
    def test_playlist_error_is_shown_inline(self, mock_extract):
        resp = self.client.get("/y2mate/", {"url": PLAYLIST_URL})

        self.assertEqual(resp.status_code, 200)
        self.assertIn("This playlist appears to be empty.", resp.content.decode("utf-8"))

    @patch("apps.downloader.views.YtDlpService.extract_media")
    def test_regular_url_with_list_param_is_not_treated_as_playlist(self, mock_extract):
        mock_extract.return_value = {
            "id": "abc",
            "title": "Single Video",
            "uploader": "Someone",
            "duration": 100,
            "duration_display": "01:40",
            "thumbnail": "",
            "webpage_url": "https://www.youtube.com/watch?v=abc",
            "video_formats": [],
            "audio_formats": [],
        }

        resp = self.client.get(
            "/y2mate/", {"url": "https://www.youtube.com/watch?v=abc&list=PL123"}
        )

        self.assertIn("Single Video", resp.content.decode("utf-8"))
