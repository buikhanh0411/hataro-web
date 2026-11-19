# Server-side Downloads + Quality Gate + Daily Quota — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Serve downloads through Django instead of redirecting to the CDN, gate video quality by tier (guest 720p / free 1080p / VIP 4K) and give logged-in free users 5 video downloads per UTC day.

**Architecture:** A single `QuotaService` decides a user's tier; a `QualityGate` annotates formats as locked/unlocked; `/download/` re-validates the requested format server-side and streams the upstream bytes as a `StreamingHttpResponse` with a real filename, recording one `DownloadRecord` per successful video download. The record table *is* the counter.

**Tech Stack:** Django 6.1, `requests` (already a dependency), `unittest.mock` for test isolation, Django test client.

**Spec:** `docs/superpowers/specs/2026-11-19-download-proxy-and-vip-quota-design.md`

## Global Constraints

- Guest: max video height **720**, unlimited downloads, playlist capped at **5** tracks.
- Logged-in non-VIP: max video height **1080**, **5** video downloads per day, playlist capped at **5**.
- VIP (active subscription): max video height **1000000** (everything), unlimited, full playlist.
- Quota day resets at **00:00 UTC** — use `timezone.now().astimezone(dt.timezone.utc).date()`, never `timezone.localdate()` (`TIME_ZONE = "Asia/Ho_Chi_Minh"`).
- Audio formats are **never** quality-gated and **never** counted against the daily quota.
- Downloads are **recorded only after the upstream response opens successfully**; failures write no record.
- Existing public names keep working: `YtDlpService.extract_media`, `.extract_playlist`, `.is_playlist_url`, `.validate_url`, `DownloaderError`.
- Never redirect to the CDN from `/download/` again.
- Tests run offline: the suite must never make network calls. Run with:
  `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader`

## Review Focus

- A user edits `format_id=137` (1440p) on a guest page → must get **403**, not a 4K file.
- A free user's 6th video download in a UTC day → **429**, and the 6th is **not** recorded.
- A download record made at 23:59 UTC must not count after 00:00 UTC.
- SoundCloud (audio-only) downloads must never be blocked by the quality gate or by an exhausted video quota.
- Upstream CDN returns 403/404 → the user gets a readable **400** and **no** `DownloadRecord` is written.

---

### Task 1: `DownloadRecord` model

**Files:**
- Create: `backend/apps/downloader/models.py`
- Create: `backend/apps/downloader/migrations/0001_initial.py` (generated)
- Test: `backend/apps/downloader/tests.py`

**Interfaces:**
- Consumes: nothing.
- Produces: `DownloadRecord(user, site_key, height, quality, created_at)`; `user` is `null=True` so guest rows can be stored.

- [ ] **Step 1: Write the failing test**

Add to `backend/apps/downloader/tests.py` (imports needed by later tasks as well):

```python
from django.test import RequestFactory
from django.contrib.auth.models import AnonymousUser

from apps.downloader.models import DownloadRecord
from apps.downloader.services import QuotaService, QualityGate, DownloadQuota
```

```python
class DownloadRecordTests(TestCase):
    def test_guest_record_has_no_user_and_keeps_site_and_height(self):
        from apps.downloader.models import DownloadRecord

        rec = DownloadRecord.objects.create(site_key="y2mate", height=1080, quality="1080p Full HD")

        self.assertIsNone(rec.user)
        self.assertEqual(rec.site_key, "y2mate")
        self.assertEqual(rec.height, 1080)
        self.assertIsNotNone(rec.created_at)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.DownloadRecordTests -v 2`
Expected: FAIL — `ModuleNotFoundError: No module named 'apps.downloader.models'`

- [ ] **Step 3: Create `backend/apps/downloader/models.py`**

Fields: `user` (`FK(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=CASCADE, related_name="downloads")`), `site_key` (`CharField(max_length=20)`), `height` (`PositiveIntegerField(default=0)`), `quality` (`CharField(max_length=50)`), `created_at` (`DateTimeField(auto_now_add=True, db_index=True)`).
`Meta` gets `ordering = ["-created_at"]` and `indexes = [models.Index(fields=["user", "created_at"])]`. `__str__` returns `f"{site_key} {quality} @ {created_at}"`.

- [ ] **Step 4: Generate the migration**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py makemigrations downloader`
Expected: `Create model DownloadRecord` in `apps/downloader/migrations/0001_initial.py`.

- [ ] **Step 5: Run the test to verify it passes**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.DownloadRecordTests -v 2`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add backend/apps/downloader/models.py backend/apps/downloader/migrations/0001_initial.py backend/apps/downloader/tests.py
git commit -m "feat: add DownloadRecord to count daily downloads"
```

---

### Task 2: `QuotaService` — one place decides the tier and the count

**Files:**
- Modify: `backend/apps/downloader/services.py` (append after `DownloaderError`)
- Test: `backend/apps/downloader/tests.py`

**Interfaces:**
- Consumes: `DownloadRecord` (Task 1), `VipSubscription.is_vip_active` (existing).
- Produces:
  - `DownloadQuota(max_height: int, remaining: int | None, is_vip: bool, unlimited_playlist: bool)` — a `NamedTuple`; `remaining is None` means unlimited.
  - `QuotaService.GUEST_MAX_HEIGHT = 720`, `.FREE_MAX_HEIGHT = 1080`, `.VIP_MAX_HEIGHT = 1000000`, `.DAILY_FREE_VIDEO_LIMIT = 5`
  - `QuotaService.for_request(request) -> DownloadQuota`
  - `QuotaService.record_download(user, site_key, height, quality) -> None`
  - `QuotaService.used_today(user) -> int` (UTC-day count, video rows only, i.e. `height > 0`)

- [ ] **Step 1: Write the failing tests**

```python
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
        VipSubscription.objects.create(user=user, plan=VipPlan.MONTHLY, expires_at=timezone.now() + timedelta(days=30))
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

    def test_exhausted_quota_reports_zero_remaining(self):
        user = User.objects.create_user(username="spent", password="password123")
        for _ in range(5):
            DownloadRecord.objects.create(user=user, site_key="y2mate", height=1080, quality="1080p Full HD")
        request = RequestFactory().get("/")
        request.user = user

        self.assertEqual(QuotaService.for_request(request).remaining, 0)
```

- [ ] **Step 2: Run to verify failure**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.QuotaServiceTests -v 2`
Expected: FAIL — `ImportError: cannot import name 'QuotaService'`

- [ ] **Step 3: Implement in `backend/apps/downloader/services.py`**

```python
from datetime import timezone as dt_timezone
from typing import NamedTuple

class DownloadQuota(NamedTuple):
    max_height: int
    remaining: int | None
    is_vip: bool
    unlimited_playlist: bool

class QuotaService:
    GUEST_MAX_HEIGHT = 720
    FREE_MAX_HEIGHT = 1080
    VIP_MAX_HEIGHT = 1_000_000
    DAILY_FREE_VIDEO_LIMIT = 5

    @classmethod
    def for_request(cls, request) -> DownloadQuota:
        user = getattr(request, "user", None)
        if user is not None and user.is_authenticated:
            vip = getattr(user, "vip", None)
            if vip is not None and vip.is_vip_active:
                return DownloadQuota(cls.VIP_MAX_HEIGHT, None, True, True)
            used = cls.used_today(user)
            remaining = max(cls.DAILY_FREE_VIDEO_LIMIT - used, 0)
            return DownloadQuota(cls.FREE_MAX_HEIGHT, remaining, False, False)
        return DownloadQuota(cls.GUEST_MAX_HEIGHT, None, False, False)

    @classmethod
    def record_download(cls, user, site_key: str, height: int, quality: str) -> None:
        DownloadRecord.objects.create(
            user=user if user is not None and user.is_authenticated else None,
            site_key=site_key, height=height, quality=quality,
        )

    @classmethod
    def used_today(cls, user) -> int:
        today = timezone.now().astimezone(dt_timezone.utc).date()
        start = datetime.combine(today, time.min, tzinfo=dt_timezone.utc)
        return DownloadRecord.objects.filter(
            user=user, created_at__gte=start, height__gt=0,
        ).count()
```

Import `DownloadRecord` from `apps.downloader.models` at the top of `services.py` (this is the first model import in that module; no circular import — `models.py` imports nothing from `services.py`).

- [ ] **Step 4: Run to verify pass**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.QuotaServiceTests -v 2`
Expected: PASS (5 tests)

- [ ] **Step 5: Commit**

```bash
git add backend/apps/downloader/services.py backend/apps/downloader/tests.py
git commit -m "feat: add QuotaService with UTC daily video quota"
```

---

### Task 3: `QualityGate` — annotate formats as locked

**Files:**
- Modify: `backend/apps/downloader/services.py`
- Test: `backend/apps/downloader/tests.py`

**Interfaces:**
- Consumes: `DownloadQuota` (Task 2).
- Produces: `QualityGate.mark(formats: list[dict], quota: DownloadQuota) -> list[dict]` — mutates nothing, returns copies with `locked: bool` and `unlock_reason: str` (`""`, `"login"`, or `"vip"`). `unlock_reason` derives from the tier alone (ruling R1): `"login"` when `quota.max_height == QuotaService.GUEST_MAX_HEIGHT`, otherwise `"vip"`.

- [ ] **Step 1: Write the failing tests**

```python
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
        quota = DownloadQuota(720, None, False, False)
        audio = [{"format_id": "140", "bitrate": 128, "quality": "128kbps"}]

        self.assertFalse(QualityGate.mark(audio, quota)[0]["locked"])
```

- [ ] **Step 2: Run to verify failure**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.QualityGateTests -v 2`
Expected: FAIL — `NameError: name 'QualityGate' is not defined`

- [ ] **Step 3: Implement `QualityGate`**

`QualityGate.mark` does not take the signed-in state — only `quota`. The reason for a lock is therefore derived from the tier: `unlock_reason = "login"` when `quota.max_height == QuotaService.GUEST_MAX_HEIGHT`, otherwise `"vip"`.

```python
class QualityGate:
    @staticmethod
    def mark(formats: list[dict], quota: DownloadQuota) -> list[dict]:
        reason = "login" if quota.max_height == QuotaService.GUEST_MAX_HEIGHT else "vip"
        marked = []
        for fmt in formats:
            entry = dict(fmt)
            height = entry.get("height") or 0
            entry["locked"] = bool(height) and height > quota.max_height
            entry["unlock_reason"] = reason if entry["locked"] else ""
            marked.append(entry)
        return marked
```

- [ ] **Step 4: Run to verify pass**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.QualityGateTests -v 2`
Expected: PASS (4 tests)

- [ ] **Step 5: Commit**

```bash
git add backend/apps/downloader/services.py backend/apps/downloader/tests.py
git commit -m "feat: add QualityGate to lock formats above a tier"
```

---

### Task 4: `resolve_download_stream` returns height and quality, not a redirect

**Files:**
- Modify: `backend/apps/downloader/services.py` (`YtDlpService.resolve_download_stream`)
- Test: `backend/apps/downloader/tests.py`

**Interfaces:**
- Consumes: existing `extract_media` output.
- Produces: `resolve_download_stream(raw_url, site_key, format_id) -> dict` with keys `stream_url`, `filename`, `ext`, `title`, `height` (int, `0` for audio), `quality` (str). Still raises `DownloaderError` when nothing is downloadable or `format_id` matches no format **and** the caller passed a non-empty `format_id` that the media does not contain.

- [ ] **Step 1: Write the failing tests**

```python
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
```

- [ ] **Step 2: Run to verify failure**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.ResolveDownloadStreamTests -v 2`
Expected: FAIL — `KeyError: 'height'` (and the unknown-id test fails because today it falls back to the first format).

- [ ] **Step 3: Update `resolve_download_stream`**

Look up `chosen` by `format_id`; if `format_id` is non-empty and no match exists, raise `DownloaderError("That format is no longer available. Please search the link again.")`. Return the six keys listed in Interfaces, deriving `height = chosen.get("height") or 0` and `quality = chosen.get("quality", "")`.

- [ ] **Step 4: Run to verify pass**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.ResolveDownloadStreamTests -v 2`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add backend/apps/downloader/services.py backend/apps/downloader/tests.py
git commit -m "refactor: resolve_download_stream returns height and quality"
```

---

### Task 5: Streaming download endpoint with server-side gate and recording

**Files:**
- Modify: `backend/apps/downloader/views.py` (`downloader_download_view`)
- Create: `backend/apps/downloader/streaming.py`
- Test: `backend/apps/downloader/tests.py`

**Interfaces:**
- Consumes: `QuotaService` (Task 2), `QualityGate` (Task 3), `resolve_download_stream` (Task 4).
- Produces:
  - `streaming.upstream_body(stream_url, referer="") -> tuple[requests.Response, Iterator[bytes]]` — opens the URL with `stream=True`, raises `DownloaderError` on non-2xx.
  - `streaming.attachment_response(response, filename) -> StreamingHttpResponse` — sets `Content-Disposition: attachment` and passes through `Content-Length`/`Content-Type` when present.
  - `downloader_download_view` returns `StreamingHttpResponse` (200), 403 for a locked format, 429 for an exhausted quota, 400 for upstream/extraction errors.

- [ ] **Step 1: Write the failing tests**

```python
class DownloadEndpointGateTests(TestCase):
    URL = "https://www.youtube.com/watch?v=abc123xyz"

    def _resolved(self, height=1080, quality="1080p Full HD", url="https://cdn.example.com/v.mp4"):
        return {"stream_url": url, "filename": "Awesome_Synthwave_Mix.mp4",
                "ext": "mp4", "title": "Awesome Synthwave Mix",
                "height": height, "quality": quality}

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
        mock_resolve.return_value = self._resolved(height=0, quality="128kbps", url="https://cdn.example.com/a.m4a")

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "140"})

        self.assertEqual(resp.status_code, 200)

    @patch("apps.downloader.views.YtDlpService.resolve_download_stream")
    def test_playlist_track_without_format_id_degrades_to_the_allowed_height(self, mock_resolve):
        """A guest on a playlist track must get 720p, not a 403 for the best 4K format."""
        mock_resolve.side_effect = [
            self._resolved(height=2160, quality="4K UHD"),
            self._resolved(height=720, quality="720p HD"),
        ]

        with self._open_ok():
            resp = self.client.get("/y2mate/download/", {"url": self.URL})

        self.assertEqual(resp.status_code, 200)
        self.assertEqual(mock_resolve.call_count, 2)
        self.assertEqual(mock_resolve.call_args_list[1].kwargs["max_height"], 720)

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
```

Also update the old test `test_download_endpoint_redirects_with_resolved_stream` in `DownloaderViewAndMultiSiteTests`: it must now expect a **streamed 200**, not a 302. Rename it `test_download_endpoint_streams_the_resolved_file` and assert `resp.status_code == 200` and a `Content-Disposition` containing the filename, with `requests.get` patched.

- [ ] **Step 2: Run to verify failure**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.DownloadEndpointGateTests -v 2`
Expected: FAIL — `ModuleNotFoundError: No module named 'apps.downloader.streaming'`

- [ ] **Step 3: Create `backend/apps/downloader/streaming.py`**

```python
CHUNK_SIZE = 1024 * 1024
TIMEOUT = (10, 60)   # (connect, read) seconds

def upstream_body(stream_url: str, referer: str = ""):
    headers = {"User-Agent": "Mozilla/5.0", **({"Referer": referer} if referer else {})}
    response = requests.get(stream_url, headers=headers, stream=True, timeout=TIMEOUT)
    if not response.ok:
        response.close()
        raise DownloaderError(f"Could not fetch the media file (HTTP {response.status_code}).")
    return response

def attachment_response(response, filename: str):
    resp = StreamingHttpResponse(
        (chunk for chunk in response.iter_content(CHUNK_SIZE) if chunk),
        content_type=response.headers.get("Content-Type", "application/octet-stream"),
    )
    resp["Content-Disposition"] = f'attachment; filename="{filename}"'
    if response.headers.get("Content-Length"):
        resp["Content-Length"] = response.headers["Content-Length"]
    return resp
```

- [ ] **Step 4: Rewrite `downloader_download_view`**

Order of checks — each returns before the next runs:

1. `site_key = _resolve_site_key(...)`; not in `SITE_KEYS` → `HttpResponse("Not Found", status=404)`.
2. Missing `url` → `HttpResponseBadRequest("Missing 'url' parameter.")`.
3. `quota = QuotaService.for_request(request)` **before** extraction.
4. Resolve, and **degrade rather than refuse when no explicit format was asked for**:

   ```python
   result = YtDlpService.resolve_download_stream(raw_url, site_key, format_id)
   if not format_id and result["height"] > quota.max_height:
       result = YtDlpService.resolve_download_stream(raw_url, site_key, best_allowed_id)
   ```

   Concretely: playlist track links carry **no** `format_id` (see `site.html`), and
   `resolve_download_stream("")` returns the best muxed format, which can be 1080p or 4K. A guest
   clicking a playlist track must still get their allowed 720p track — **not** a 403, which would
   break the advertised "first 5 tracks" preview. So on the empty-id path, pick the highest format
   whose `height` is `<= quota.max_height` (pass a `max_height` argument to
   `resolve_download_stream` — add it as an optional keyword with default `None` meaning "no cap"
   — rather than re-extracting). Only an **explicit** `format_id` above the cap is a 403.
   Keep the whole call inside `try/except DownloaderError` → 400 with the message.
5. Quota check: `if result["height"] > 0 and quota.remaining is not None and quota.remaining <= 0` → 429 with the message `"Daily limit reached. Your 5 downloads reset at 00:00 UTC."`
6. Locked check (explicit `format_id` only): `if format_id and result["height"] > quota.max_height` → 403 with a message naming the tier (`"Sign in to download up to 1080p."` for guests, `"This quality requires VIP."` for logged-in free).
7. `response = streaming.upstream_body(result["stream_url"])` in `try/except DownloaderError` → 400.
8. `QuotaService.record_download(request.user, site_key, result["height"], result["quality"])` — only **after** step 7 succeeded.

   Record scope, precisely: always write a row (guest rows are analytics), but `used_today` only counts `height > 0`, so audio rows can never block anyone.
9. Return `streaming.attachment_response(response, result["filename"])`.

Delete `_check_vip` and `_activate_playlist_access` from `views.py` and replace their use in `downloader_site_view` with `quota = QuotaService.for_request(request)`; pass each field into the template context under its own name (`max_height`, `remaining`, `is_vip`, `unlimited_playlist`) and keep `is_vip` as `quota.is_vip` so the existing template badge keeps working. Playlist extraction uses `max_items=None if quota.unlimited_playlist else FREE_PLAYLIST_LIMIT`.

`downloader_site_view` must also wrap `media["video_formats"]` in `QualityGate.mark(media["video_formats"], quota)` once the gate exists (Task 3), and `_render_site_with_notice` (Task 7) is `downloader_site_view` plus a `quota_notice` context key — so the site view is the single owner of rendering.

- [ ] **Step 5: Run to verify pass**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader -v 2`
Expected: PASS. The playlist tests that asserted `downloads_used == 1` after a page render (`test_one_time_vip_is_spent_after_a_full_playlist`) now fail by design — replace it with `test_one_time_vip_is_not_spent_by_viewing` asserting `downloads_used == 0` after render, and that the one-time VIP still gets `unlimited_playlist=True` while `is_vip_active` holds.

- [ ] **Step 6: Commit**

```bash
git add backend/apps/downloader/streaming.py backend/apps/downloader/views.py backend/apps/downloader/tests.py
git commit -m "feat: stream downloads through Django with quality gate and quota"
```

---

### Task 6: Template — locked rows, remaining count, inline notices

**Files:**
- Modify: `backend/templates/downloader/site.html`
- Modify: `backend/static/css/style.css`
- Test: `backend/apps/downloader/tests.py`

**Interfaces:**
- Consumes: context `quota` (Task 5), and `locked` / `unlock_reason` on each format (Task 3).
- Produces: no Python API.

- [ ] **Step 1: Write the failing tests**

```python
class DownloadPageGateTests(TestCase):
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

        self.assertIn("locked", html)
        self.assertIn("4K UHD", html)
        self.assertIn("/login/", html)
        self.assertIn("format_id=22", html)
        self.assertNotIn("format_id=313", html)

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
```

- [ ] **Step 2: Run to verify failure**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.DownloadPageGateTests -v 2`
Expected: FAIL — no `locked` class, `format_id=313` present for a guest.

- [ ] **Step 3: Update `site.html`**

Video and audio rows iterate the same way; for each `fmt`: add `class="format-row{% if fmt.locked %} locked{% endif %}"` to the `<tr>`; in the last `<td>`, `{% if fmt.locked %}` render `<a class="lock-badge" href="{% if fmt.unlock_reason == 'vip' %}...#playlist-vip{% else %}/login/?next={{ request.get_full_path|urlencode }}{% endif %}">{% if fmt.locked %}{% if fmt.unlock_reason == 'vip' %}VIP{% else %}Login{% endif %}{% endif %}</a>` **instead of** the download link, `{% else %}` keep the existing `/{{ site_key }}/download/?url=…&format_id=…` anchor `{% endif %}`.
Above the video table, when `quota.remaining != None`: `<p class="quota-note">{{ quota.remaining }} of 5 downloads left today — resets 00:00 UTC</p>` (VI variant: `Còn {{ quota.remaining }}/5 lượt tải hôm nay — làm mới lúc 00:00 UTC`).
Add a `{% if quota_notice %}<div class="error-msg">{{ quota_notice }}</div>{% endif %}` block next to the existing `{% if error_message %}` block (both may render; they carry different messages).

- [ ] **Step 4: Add CSS to `backend/static/css/style.css`**

`.format-row.locked td { opacity: .45; }`, `.lock-badge { … }` — a small pill matching the existing accent variable `--accent`, `text-decoration: none`, padding `2px 8px`, `border-radius: 999px`, `font-size: .75rem`, uppercase. `.quota-note { font-size: .85rem; opacity: .8; }`. Follow the file's existing section-comment style.

- [ ] **Step 5: Run to verify pass, then the whole suite**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader -v 2`
Expected: PASS, all downloader tests green.

- [ ] **Step 6: Commit**

```bash
git add backend/templates/downloader/site.html backend/static/css/style.css backend/apps/downloader/tests.py
git commit -m "feat: show locked formats and remaining daily downloads"
```

---

### Task 7: Serve 429/403 as a page instead of a bare body, and register the model in admin

**Files:**
- Modify: `backend/apps/downloader/views.py`
- Create: `backend/apps/downloader/admin.py`
- Test: `backend/apps/downloader/tests.py`

**Interfaces:**
- Consumes: everything from Task 5.
- Produces: no new public API; `downloader_download_view` keeps returning 403/429 status codes, but the body is now the rendered site page with a `quota_notice`.

**Why:** the download button on the page leads to a bare-text 403/429, so a refused user lands on a dead end with no navigation and no way back to the page. The template already has a `{% if quota_notice %}` block (Task 6) that nothing passes yet.

- [ ] **Step 1: Write the failing tests**

A new class at the end of `tests.py`. Note the resolved dict **must** carry `is_video` — the view reads it.

```python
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

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "137"})

        self.assertEqual(resp.status_code, 429)
        html = resp.content.decode()
        self.assertIn("download limit", html.lower())
        self.assertIn("00:00 UTC", html)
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

        resp = self.client.get("/y2mate/download/", {"url": self.URL, "format_id": "313"})

        self.assertEqual(resp.status_code, 403)
        html = resp.content.decode()
        self.assertIn("<html", html)
        self.assertIn("Sign in to download up to 1080p.", html)
        self.assertEqual(DownloadRecord.objects.count(), 0)

    def test_record_is_registered_in_admin(self):
        from django.contrib import admin

        self.assertIn(DownloadRecord, admin.site._registry)
```

- [ ] **Step 2: Run to verify failure**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader.tests.DownloadRefusalPageTests -v 2`
Expected: FAIL — the body is a plain string (no `<html`, no `search-form`), and `DownloadRecord` is not registered.

- [ ] **Step 3: Implement**

**Do not** call `downloader_site_view` from the download view — it would re-run `extract_media` on `request.GET["url"]`, i.e. a second yt-dlp call on exactly the refusal path that must stay cheap, and it would re-show the results the user was just refused.

Instead extract the context build out of `downloader_site_view` so both views share one rendering path:

```python
def _site_context(request, site_key, lang, *, media=None, playlist=None,
                  error_message=None, submitted_url="", quota_notice=None):
    """Build the template context. Single owner of the page's variables."""
    quota = QuotaService.for_request(request)
    seo = get_site_seo(site_key, lang)
    urls = _SiteUrlBuilder(request, site_key)
    ...
    return context


def _render_site(request, site_key, lang, status=200, **overrides):
    context = _site_context(request, site_key, lang, **overrides)
    html = render_to_string("downloader/site.html", context, request=request)
    return HttpResponse(html, status=status)
```

Then:
- `downloader_site_view` keeps its own flow (resolve site, extract, `QualityGate.mark`) and ends with `return _render_site(request, site_key, lang, media=media, playlist=playlist, error_message=error_message, submitted_url=submitted_url)`.
- The 429 branch: `return _render_site(request, site_key, "en", status=429, submitted_url=raw_url, quota_notice=DAILY_LIMIT_MESSAGE)`.
- The 403 branch: same with `quota_notice=_quality_message(request)`.

`quota_notice` must be a real key in the context (default `None`) so the template's `{% if quota_notice %}` is not an undefined-variable lookup.

Also make the 429 text derive from the constant instead of hardcoding "5", the way Task 6 made the on-page note derive its limit:

```python
DAILY_LIMIT_MESSAGE = (
    f"Daily limit reached. Your {QuotaService.DAILY_FREE_VIDEO_LIMIT} downloads "
    "reset at 00:00 UTC."
)
```

(Keep the wording; only the number becomes derived. Assert it with a test that patches `DAILY_FREE_VIDEO_LIMIT` — mirror `test_quota_note_follows_the_daily_limit_constant`, which is already in the suite.)

`backend/apps/downloader/admin.py`:

```python
@admin.register(DownloadRecord)
class DownloadRecordAdmin(admin.ModelAdmin):
    list_display = ("created_at", "user", "site_key", "quality", "height")
    list_filter = ("site_key",)
    search_fields = ("user__username",)
```

- [ ] **Step 4: Run to verify pass**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test apps.downloader -v 2`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add backend/apps/downloader/views.py backend/apps/downloader/admin.py backend/apps/downloader/tests.py
git commit -m "feat: render quota and quality refusals as a page with a notice"
```

---

### Task 8: Docs — the redirect is gone, the tiers are real

**Files:**
- Modify: `docs/ARCHITECTURE.md` (§5.3, §8)
- Modify: `docs/API.md` (download endpoint)
- Modify: `README.md` (features table)
- Test: none (documentation)

**Interfaces:**
- Consumes: the finished behaviour.
- Produces: nothing.

- [ ] **Step 1: Rewrite `docs/ARCHITECTURE.md` §5.3**

Replace "Luồng tải file — thực tế là 302 redirect" with the streaming flow: `resolve_download_stream` → quota check → quality check → `streaming.upstream_body` → `attachment_response` → record. State the 400/403/429 matrix and that `filename` now reaches the browser via `Content-Disposition`.

- [ ] **Step 2: Rewrite `docs/ARCHITECTURE.md` §8**

Replace "VIP là khung dữ liệu + badge" with the tier table (guest 720p unlimited / free 1080p 5-per-UTC-day / VIP 4K unlimited), note the counter is `DownloadRecord` rows since 00:00 UTC, and that audio is never gated. Keep the "no purchase endpoint, create in admin" caveat.

- [ ] **Step 3: Update `docs/API.md`**

Document `/download/` params (`url`, `format_id`), the success response (streamed attachment), and each error status with its message.

- [ ] **Step 4: Update `README.md`**

Change the yt-dlp bullet to mention server-side streaming, and add "Quality tiers — guests 720p, logged-in 1080p with 5 downloads/day, VIP 4K".

- [ ] **Step 5: Verify the suite as a whole**

Run: `cd backend; .\.venv\Scripts\python.exe manage.py test -v 1`
Expected: PASS (all apps, no network).

- [ ] **Step 6: Commit**

```bash
git add docs/ARCHITECTURE.md docs/API.md README.md
git commit -m "docs: describe streaming downloads and the quality tiers"
```
