"""Tests for DownloadRecord, QuotaService, and QualityGate."""
from datetime import datetime, time, timedelta
from datetime import timezone as dt_timezone
from unittest.mock import patch

from django.contrib.auth.models import AnonymousUser, User
from django.test import RequestFactory, TestCase
from django.utils import timezone

from apps.accounts.models import VipPlan, VipSubscription
from apps.downloader.models import DownloadRecord
from apps.downloader.services import DownloadQuota, QualityGate, QuotaService


class DownloadRecordTests(TestCase):
    def test_guest_record_has_no_user_and_keeps_site_and_height(self):
        rec = DownloadRecord.objects.create(
            site_key="y2mate", height=1080, quality="1080p Full HD"
        )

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

    def test_one_time_pass_on_a_deactivated_plan_is_not_spent(self):
        """`consume_one_time` must mirror `is_vip_active`, `is_active` included."""
        user = User.objects.create_user(username="onetime_off", password="password123")
        vip = VipSubscription.objects.create(
            user=user, plan=VipPlan.ONE_TIME, is_active=False
        )

        self.assertFalse(vip.consume_one_time())

        vip.refresh_from_db()
        self.assertEqual(vip.downloads_used, 0)

    def test_losing_the_one_time_pass_race_writes_no_row(self):
        """The loser of the pass race must not be recorded as a download."""
        user = User.objects.create_user(username="onetime_race_rec", password="password123")
        vip = VipSubscription.objects.create(user=user, plan=VipPlan.ONE_TIME)
        vip.consume_one_time()

        may_proceed = QuotaService.record_download(
            user, "y2mate", 2160, "4K UHD", is_video=True, is_vip=True
        )

        self.assertFalse(may_proceed)
        self.assertEqual(DownloadRecord.objects.count(), 0)

    def test_a_spent_one_time_user_served_as_free_does_not_need_the_pass(self):
        """A user whose pass is spent is gated as free; that must not fail."""
        user = User.objects.create_user(username="onetime_spent", password="password123")
        VipSubscription.objects.create(
            user=user, plan=VipPlan.ONE_TIME, downloads_used=1
        )

        may_proceed = QuotaService.record_download(
            user, "y2mate", 1080, "1080p Full HD", is_video=True, is_vip=False
        )

        self.assertTrue(may_proceed)
        self.assertEqual(DownloadRecord.objects.count(), 1)

    def test_one_time_pass_cannot_be_spent_twice(self):
        """Two requests can both see the pass as active; the UPDATE must decide."""
        user = User.objects.create_user(username="onetime_race", password="password123")
        vip = VipSubscription.objects.create(user=user, plan=VipPlan.ONE_TIME)
        stale = VipSubscription.objects.get(pk=vip.pk)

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
