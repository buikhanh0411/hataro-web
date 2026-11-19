from datetime import datetime, time, timedelta
from datetime import timezone as dt_timezone
from html import escape as html_escape
from unittest.mock import MagicMock, patch
from urllib.parse import quote

import requests
from django.contrib.auth.models import AnonymousUser, User
from django.test import RequestFactory, TestCase
from django.utils import timezone

from apps.accounts.models import VipSubscription, VipPlan
from apps.downloader import streaming
from apps.downloader.models import DownloadRecord
from apps.downloader.seo_catalog import (
    SITE_KEYS,
    get_site_seo,
    build_site_json_ld,
)
from apps.downloader.services import (
    DownloadQuota,
    DownloaderError,
    FormatClassifier,
    QualityGate,
    QualityLockedError,
    QuotaService,
    YtDlpService,
)

PLAYLIST_URL = "https://www.youtube.com/playlist?list=PL123"
VIP_UPSELL_MARKER = "Unlock the full playlist"


def _playlist_payload(tracks: int = 5, total: int = 12) -> dict:
    """Minimal playlist dict as returned by YtDlpService.extract_playlist."""
    return {
        "is_playlist": True,
        "playlist_title": "Best Synthwave Mix",
        "playlist_uploader": "Hataro Music",
        "total_count": total,
        "fetched_count": tracks,
        "max_items": None,
        "is_truncated": total > tracks,
        "tracks": [
            {
                "id": f"t{i}",
                "title": f"Playlist Track {i}",
                "uploader": "Hataro Music",
                "duration": 60,
                "duration_display": "01:00",
                "thumbnail": "",
                "url": f"https://www.youtube.com/watch?v=t{i}",
                "webpage_url": f"https://www.youtube.com/watch?v=t{i}",
            }
            for i in range(1, tracks + 1)
        ],
    }


class DownloadRecordTests(TestCase):
    def test_guest_record_has_no_user_and_keeps_site_and_height(self):
        from apps.downloader.models import DownloadRecord

        rec = DownloadRecord.objects.create(site_key="y2mate", height=1080, quality="1080p Full HD")

        self.assertIsNone(rec.user)
        self.assertEqual(rec.site_key, "y2mate")
        self.assertEqual(rec.height, 1080)
        self.assertIsNotNone(rec.created_at)


class QuotaServiceTests(TestCase):
    def test_guest_is_capped_at_720_and_unlimited(self):
        request = RequestFactory().get("/")
        request.user = AnonymousUser()

        quota = QuotaService.for_request(request)

        self.assertEqual(quota.max_height, 720)
        self.assertIsNone(quota.remaining)
        self.assertFalse(quota.is_vip)

    def test_free_user_gets_1080_and_five_per_day(self):
        user = User.objects.create_user(username="free", password="password123")
        request = RequestFactory().get("/")
        request.user = user

        quota = QuotaService.for_request(request)

        self.assertEqual(quota.max_height, 1080)
        self.assertEqual(quota.remaining, 5)

    def test_vip_gets_everything_and_no_limit(self):
        user = User.objects.create_user(username="vipuser", password="password123")
        VipSubscription.objects.create(
            user=user,
            plan=VipPlan.MONTHLY,
            expires_at=timezone.now() + timedelta(days=30),
        )
        request = RequestFactory().get("/")
        request.user = user

        quota = QuotaService.for_request(request)

        self.assertEqual(quota.max_height, QuotaService.VIP_MAX_HEIGHT)
        self.assertIsNone(quota.remaining)
        self.assertTrue(quota.unlimited_playlist)

    def test_used_today_counts_only_video_rows_from_today(self):
        user = User.objects.create_user(username="counter", password="password123")
        DownloadRecord.objects.create(user=user, site_key="y2mate", height=720, quality="720p HD")
        DownloadRecord.objects.create(user=user, site_key="snapsound", height=0, quality="128kbps")
        DownloadRecord.objects.create(user=user, site_key="y2mate", height=720, quality="720p HD")
        old = DownloadRecord.objects.create(user=user, site_key="y2mate", height=720, quality="720p HD")
        DownloadRecord.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=1))

        self.assertEqual(QuotaService.used_today(user), 2)

    def test_used_today_boundary_is_the_utc_midnight_not_local_midnight(self):
        user = User.objects.create_user(username="boundary", password="password123")
        start = datetime.combine(datetime.now(dt_timezone.utc).date(), time.min, tzinfo=dt_timezone.utc)
        inside = DownloadRecord.objects.create(
            user=user, site_key="y2mate", height=720, quality="720p HD"
        )
        outside = DownloadRecord.objects.create(
            user=user, site_key="y2mate", height=720, quality="720p HD"
        )
        DownloadRecord.objects.filter(pk=inside.pk).update(
            created_at=start + timedelta(minutes=1)
        )
        DownloadRecord.objects.filter(pk=outside.pk).update(
            created_at=start - timedelta(minutes=1)
        )

        self.assertEqual(QuotaService.used_today(user), 1)

    def test_used_today_uses_utc_midnight_even_when_local_date_is_ahead(self):
        """A local-midnight window would start earlier and count a row the UTC window excludes."""
        user = User.objects.create_user(username="tzboundary", password="password123")
        start = datetime.combine(datetime.now(dt_timezone.utc).date(), time.min, tzinfo=dt_timezone.utc)
        # The second row sits one hour before the UTC window start, inside what a local-midnight
        # window (UTC+7, i.e. 17:00 UTC) would sweep in but the UTC day must exclude.
        inside_utc_window = DownloadRecord.objects.create(
            user=user, site_key="y2mate", height=720, quality="720p HD"
        )
        inside_local_only = DownloadRecord.objects.create(
            user=user, site_key="y2mate", height=720, quality="720p HD"
        )
        DownloadRecord.objects.filter(pk=inside_utc_window.pk).update(
            created_at=start + timedelta(minutes=1)
        )
        DownloadRecord.objects.filter(pk=inside_local_only.pk).update(
            created_at=start - timedelta(hours=1)
        )

        # Force the *local* date a day ahead of the UTC date, the window where the two differ.
        ahead = start.astimezone(dt_timezone.utc).date() + timedelta(days=1)
        with patch("apps.downloader.services.timezone.localdate", return_value=ahead):
            self.assertEqual(QuotaService.used_today(user), 1)

    def test_inactive_vip_falls_back_to_free_tier(self):
        user = User.objects.create_user(username="lapsed", password="password123")
        VipSubscription.objects.create(
            user=user, plan=VipPlan.MONTHLY, is_active=False,
            expires_at=timezone.now() + timedelta(days=30),
        )
        request = RequestFactory().get("/")
        request.user = user

        quota = QuotaService.for_request(request)

        self.assertEqual(quota.max_height, QuotaService.FREE_MAX_HEIGHT)
        self.assertEqual(quota.remaining, 5)
        self.assertFalse(quota.is_vip)
        self.assertFalse(quota.unlimited_playlist)

    def test_used_one_time_vip_falls_back_to_free_tier(self):
        user = User.objects.create_user(username="spentvip", password="password123")
        VipSubscription.objects.create(
            user=user, plan=VipPlan.ONE_TIME, downloads_used=1,
        )
        request = RequestFactory().get("/")
        request.user = user

        quota = QuotaService.for_request(request)

        self.assertEqual(quota.max_height, QuotaService.FREE_MAX_HEIGHT)
        self.assertEqual(quota.remaining, 5)
        self.assertFalse(quota.is_vip)
        self.assertFalse(quota.unlimited_playlist)

    def test_exhausted_quota_reports_zero_remaining(self):
        user = User.objects.create_user(username="spent", password="password123")
        for _ in range(5):
            DownloadRecord.objects.create(
                user=user, site_key="y2mate", height=1080, quality="1080p Full HD"
            )
        request = RequestFactory().get("/")
        request.user = user

        self.assertEqual(QuotaService.for_request(request).remaining, 0)

    def test_recording_a_one_time_vip_video_download_spends_the_pass(self):
        user = User.objects.create_user(username="onetime", password="password123")
        vip = VipSubscription.objects.create(user=user, plan=VipPlan.ONE_TIME)

        QuotaService.record_download(user, "y2mate", 1080, "1080p Full HD")

        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 1)
        self.assertFalse(vip.is_vip_active)

    def test_recording_a_one_time_vip_audio_download_does_not_spend_the_pass(self):
        user = User.objects.create_user(username="onetime_audio", password="password123")
        vip = VipSubscription.objects.create(user=user, plan=VipPlan.ONE_TIME)

        QuotaService.record_download(user, "snapsound", 0, "128kbps")

        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 0)
        self.assertTrue(vip.is_vip_active)

    def test_recording_a_one_time_vip_unknown_height_video_spends_the_pass(self):
        user = User.objects.create_user(username="onetime_unk", password="password123")
        vip = VipSubscription.objects.create(user=user, plan=VipPlan.ONE_TIME)

        QuotaService.record_download(user, "y2mate", 0, "HD MP4", is_video=True)

        self.assertEqual(vip.downloads_used, 1)
        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 1)
        self.assertFalse(vip.is_vip_active)

    def test_one_time_pass_cannot_be_spent_twice(self):
        """Two requests can both see the pass as active; the UPDATE must decide.

        `consume_one_time` guards on `downloads_used < 1`, so the second call
        updates zero rows and reports that it did not spend anything.
        """
        user = User.objects.create_user(username="onetime_race", password="password123")
        vip = VipSubscription.objects.create(user=user, plan=VipPlan.ONE_TIME)
        stale = VipSubscription.objects.get(pk=vip.pk)  # both read it as unspent

        self.assertTrue(vip.consume_one_time())
        self.assertFalse(stale.consume_one_time())

        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 1)
        self.assertFalse(vip.is_vip_active)

    def test_recording_a_monthly_vip_download_never_spends_anything(self):
        user = User.objects.create_user(username="monthly", password="password123")
        vip = VipSubscription.objects.create(
            user=user, plan=VipPlan.MONTHLY, expires_at=timezone.now() + timedelta(days=30)
        )

        QuotaService.record_download(user, "y2mate", 2160, "4K UHD")

        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 0)
        self.assertTrue(vip.is_vip_active)

    def test_recording_a_guest_download_touches_no_subscription(self):
        QuotaService.record_download(AnonymousUser(), "y2mate", 720, "720p HD")

        self.assertEqual(DownloadRecord.objects.get().user, None)


class QualityGateTests(TestCase):
    def _formats(self):
        return [
            {"format_id": "18", "height": 360, "quality": "360p"},
            {"format_id": "22", "height": 720, "quality": "720p HD"},
            {"format_id": "137", "height": 1080, "quality": "1080p Full HD"},
            {"format_id": "313", "height": 2160, "quality": "4K UHD"},
            {"format_id": "default", "height": 0, "quality": "720p HD"},
        ]

    def test_guest_has_1080_and_4k_locked_with_login_reason(self):
        quota = DownloadQuota(720, None, False, False)

        marked = QualityGate.mark(self._formats(), quota)

        self.assertFalse(marked[1]["locked"])
        self.assertTrue(marked[2]["locked"])
        self.assertEqual(marked[2]["unlock_reason"], "login")
        self.assertTrue(marked[3]["locked"])

    def test_guest_unlocked_rows_have_empty_reason_and_all_keys(self):
        quota = DownloadQuota(720, None, False, False)

        marked = QualityGate.mark(self._formats(), quota)

        self.assertEqual(marked[0]["unlock_reason"], "")
        self.assertEqual(marked[1]["unlock_reason"], "")
        for entry in marked:
            self.assertIn("locked", entry)
            self.assertIn("unlock_reason", entry)

    def test_zero_height_video_is_locked_for_capped_tiers_and_unlocked_for_vip(self):
        """R14: height-less video rows fail closed on capped tiers, matching the endpoint."""
        guest_marked = QualityGate.mark(self._formats(), DownloadQuota(720, None, False, False))
        self.assertEqual(guest_marked[4]["format_id"], "default")
        self.assertTrue(guest_marked[4]["locked"])
        self.assertEqual(guest_marked[4]["unlock_reason"], "login")

        free_marked = QualityGate.mark(self._formats(), DownloadQuota(1080, 5, False, False))
        self.assertTrue(free_marked[4]["locked"])
        self.assertEqual(free_marked[4]["unlock_reason"], "vip")

        vip_marked = QualityGate.mark(
            self._formats(), DownloadQuota(QuotaService.VIP_MAX_HEIGHT, None, True, True)
        )
        self.assertFalse(vip_marked[4]["locked"])
        self.assertEqual(vip_marked[4]["unlock_reason"], "")

    def test_mark_does_not_mutate_inputs_and_returns_copies(self):
        quota = DownloadQuota(720, None, False, False)
        formats = self._formats()

        marked = QualityGate.mark(formats, quota)

        self.assertNotIn("locked", formats[0])
        self.assertNotIn("unlock_reason", formats[0])
        self.assertIsNot(marked[0], formats[0])

    def test_free_user_has_only_above_1080_locked_with_vip_reason(self):
        quota = DownloadQuota(1080, 5, False, False)

        marked = QualityGate.mark(self._formats(), quota)

        self.assertFalse(marked[2]["locked"])
        self.assertTrue(marked[3]["locked"])
        self.assertEqual(marked[3]["unlock_reason"], "vip")

    def test_vip_locks_nothing(self):
        quota = DownloadQuota(1_000_000, None, True, True)

        marked = QualityGate.mark(self._formats(), quota)

        self.assertFalse(any(f["locked"] for f in marked))

    def test_audio_rows_are_never_locked(self):
        audio = [{"format_id": "140", "bitrate": 128, "quality": "128kbps"}]
        for quota in (
            DownloadQuota(720, None, False, False),
            DownloadQuota(1080, 5, False, False),
            DownloadQuota(QuotaService.VIP_MAX_HEIGHT, None, True, True),
        ):
            with self.subTest(max_height=quota.max_height):
                marked = QualityGate.mark(audio, quota)
                self.assertFalse(marked[0]["locked"])
                self.assertEqual(marked[0]["unlock_reason"], "")
                self.assertIn("unlock_reason", marked[0])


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

    def test_y2mate_faq_copy_describes_the_shipped_tier_model(self):
        """The FAQ renders on the same page as the 429 notice: it must describe
        the real tiers (guest 720p, free 1080p/5 a day, VIP 4K) rather than
        claim free accounts have no daily limit."""
        for lang in ("en", "vi"):
            answers = " ".join(faq["a"] for faq in get_site_seo("y2mate", lang)["faqs"])
            self.assertNotIn("không giới hạn số lượt tải mỗi ngày", answers, lang)
            self.assertNotIn("no daily download limits", answers, lang)
            for fact in ("720p", "1080p", "4K"):
                self.assertIn(fact, answers, f"{lang} faq omits {fact}")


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
    def test_fallback_format_never_invents_a_height(self, mock_ydl_cls):
        """With no format list, an unlabelled stream must stay height 0.

        Labelling it 720p would hand a 4K top-level URL to a guest as "720p HD"
        and bypass the cap entirely.
        """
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
        # Highest resolution first (720p before 360p)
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


class StreamingTransportTests(TestCase):
    """The transport owns upstream fetch + relay; it must never leak a socket."""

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
        header.encode("latin-1")  # must never RFC-2047-encode

    def test_unicode_filename_is_ascii_fallback_plus_rfc5987(self):
        """Django RFC-2047-encodes a non-latin-1 header, which browsers ignore."""
        upstream = MagicMock()
        upstream.headers = {}
        upstream.iter_content.return_value = iter([])

        header = streaming.attachment_response(upstream, "Tiếng Việt mới.mp4")[
            "Content-Disposition"
        ]

        # The regression: this raised UnicodeEncodeError before the fix.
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

        # The quoted fallback must be a single token: no quote, CR, or LF inside.
        fallback = header.split('filename="', 1)[1].split('";', 1)[0]
        self.assertNotIn('"', fallback)
        self.assertNotIn("\r", fallback)
        self.assertNotIn("\n", fallback)
        self.assertNotIn("\r", header)
        self.assertNotIn("\n", header)
        header.encode("latin-1")


class DownloadEndpointGateTests(TestCase):
    URL = "https://www.youtube.com/watch?v=abc123xyz"

    def _resolved(self, height=1080, quality="1080p Full HD", url="https://cdn.example.com/v.mp4",
                  is_video=True, filename="Awesome_Synthwave_Mix.mp4"):
        return {"stream_url": url, "filename": filename,
                "ext": "mp4", "title": "Awesome Synthwave Mix",
                "height": height, "quality": quality, "is_video": is_video}

    def _open_ok(self):
        """Patch requests.get so upstream returns 200 with a 4-byte body.

        Patched at `requests.get` (not at our module's name) so it reaches
        `streaming.upstream_body`; `DownloadEndpointGateTests` patches our
        `streaming.requests.get` attribute, so only patch one of the two in
        any single test method.
        """
        upstream = MagicMock()
        upstream.status_code = 200
        upstream.headers = {"Content-Length": "4", "Content-Type": "video/mp4"}
        upstream.iter_content.return_value = iter([b"data"])
        return patch("requests.get", return_value=upstream)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_guest_cannot_fetch_4k_by_editing_format_id(self, mock_resolve):
        mock_resolve.return_value = self._resolved(height=2160, quality="4K UHD")

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "313"})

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
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "22"})
            body = b"".join(resp.streaming_content)

        self.assertEqual(resp.status_code, 200)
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

        # Rendering the page must not spend anything.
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

        # The spent pass now behaves like the free tier: 1080 cap, 4 downloads left.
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

        resp_en = self.client.get("/en/", HTTP_HOST="snaptik.kaizan.io.vn")
        self.assertEqual(resp_en.status_code, 200)
        self.assertIn("SnapTik — Download TikTok Video Without Watermark", resp_en.content.decode("utf-8"))

        resp_vi = self.client.get("/vi/", HTTP_HOST="snaptik.kaizan.io.vn")
        self.assertEqual(resp_vi.status_code, 200)
        self.assertIn("Tải Video TikTok Không Logo", resp_vi.content.decode("utf-8"))

        sitemap_resp = self.client.get("/sitemap.xml", HTTP_HOST="snaptik.kaizan.io.vn")
        self.assertEqual(sitemap_resp.status_code, 200)
        xml = sitemap_resp.content.decode("utf-8")
        self.assertIn("https://snaptik.kaizan.io.vn/en/", xml)
        self.assertIn("https://snaptik.kaizan.io.vn/vi/", xml)

    def test_search_form_posts_to_the_site_page_on_routes_and_subdomains(self):
        cases = [
            ("/y2mate/", None, 'action="/en/y2mate/"'),
            ("/en/y2mate/", None, 'action="/en/y2mate/"'),
            ("/vi/y2mate/", None, 'action="/vi/y2mate/"'),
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
        """Text of the locked-row badge for the given language.

        The template now renders both languages as data-lang spans inside
        every lock-badge.  When the badge text is ``VIP`` there are no
        spans — it is the same in both languages.
        """
        tail = html[html.index('class="lock-badge"') :]
        inner = tail[tail.index(">") + 1 : tail.index("</a>")].strip()
        # VIP badges have no spans
        if "<span" not in inner:
            return inner
        # Extract the text for the requested language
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
        """The note must render the constant, not a literal 5 — otherwise the copy
        silently lies when DAILY_FREE_VIDEO_LIMIT changes."""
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


class PlaylistSeoTests(TestCase):
    def test_playlist_copy_is_published_for_platforms_that_support_it(self):
        for site_key in ("y2mate", "snapsound"):
            for lang in ("en", "vi"):
                cfg = get_site_seo(site_key, lang)
                self.assertIn("playlist", cfg, f"{site_key}/{lang} missing playlist copy")
                self.assertTrue(cfg["playlist"]["title"])
                self.assertTrue(cfg["playlist"]["body"])
                self.assertTrue(cfg["playlist"]["cta"])

    def test_tiktok_publishes_no_playlist_copy(self):
        for lang in ("en", "vi"):
            self.assertNotIn("playlist", get_site_seo("snaptik", lang))

    def test_playlist_feature_is_mentioned_in_the_page(self):
        resp = self.client.get("/y2mate/")
        html = resp.content.decode("utf-8")
        cfg = get_site_seo("y2mate", "en")
        self.assertIn(html_escape(cfg["playlist"]["title"]), html)


class SiteBrandingTests(TestCase):
    """Each downloader site must declare its own favicon and avatar."""

    def test_every_site_page_links_the_generated_icons(self):
        for site_key in SITE_KEYS:
            resp = self.client.get(f"/{site_key}/")
            html = resp.content.decode("utf-8")
            self.assertIn('href="/static/img/favicon.ico"', html, site_key)
            self.assertIn('href="/static/img/favicon-32.png"', html, site_key)
            self.assertIn('href="/static/img/apple-touch-icon.png"', html, site_key)

    def test_every_site_page_renders_the_avatar_in_the_header(self):
        for site_key in SITE_KEYS:
            resp = self.client.get(f"/{site_key}/")
            html = resp.content.decode("utf-8")
            self.assertIn('class="brand-avatar"', html)
            self.assertIn('src="/static/img/avatar.png"', html)

    def test_subdomain_pages_keep_the_icons(self):
        resp = self.client.get("/", HTTP_HOST="snaptik.kaizan.io.vn")
        html = resp.content.decode("utf-8")
        self.assertIn('href="/static/img/favicon.ico"', html)

    def test_portfolio_no_longer_uses_the_raw_jpeg_as_favicon(self):
        resp = self.client.get("/")
        html = resp.content.decode("utf-8")
        self.assertIn('href="/static/img/favicon.ico"', html)
        self.assertNotIn('img/logo.jpg" type="image/jpeg"', html)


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

        # The refusal path must stay cheap: no second yt-dlp call, and no re-show
        # of the results the user was just refused.
        mock_extract.assert_not_called()
        self.assertEqual(resp.status_code, 429)
        html = resp.content.decode()
        self.assertIn("daily limit", html.lower())
        self.assertIn("00:00 UTC", html)
        # The notice itself, not just some other copy on the page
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
        # Navigation and the search form come from the site template, not the refusal string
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
        """An empty action on /y2mate/download/ would submit back to the download
        endpoint — a silent second download instead of listing formats."""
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

