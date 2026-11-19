# Server-side downloads + quality gating + daily quota

Status: approved 2026-11-19
Scope: `apps/downloader`, `apps/accounts`, deploy docs

---

## 1. Intent

Today `/download/` resolves a format and **302-redirects the browser to the CDN**
(`apps/downloader/views.py::downloader_download_view`). Nothing is recorded, nothing is
enforced, and `resolve_download_stream()` re-runs yt-dlp only to pick a `format_id`.

We want three things that are only possible if the server serves the bytes:

1. Files arrive with a real filename instead of a CDN path.
2. Resolution is gated: guests stop at 720p, logged-in free users reach 1080p, VIP reaches 4K.
3. Logged-in free users get a **5 downloads/day** budget, resetting at **00:00 UTC**.

## 2. Rules (decided by the owner)

| Who | Max video height | Downloads per day | Playlist |
|---|---|---|---|
| Guest (anonymous) | **720p** | unlimited | first 5 tracks |
| Logged in, no VIP | **1080p** | **5**, resets 00:00 UTC | first 5 tracks |
| VIP active | 4K / 2K / 1080p / … | unlimited | full list |

Audio formats (MP3/M4A) are **never** quality-gated and **never** counted against the
daily quota. Only video rows count. SoundCloud is therefore effectively unlimited for
everyone, which matches its "free MP3" premise.

The quota day is `timezone.now()` floored to a UTC date — `timezone.localdate()` is
wrong here because `TIME_ZONE = "Asia/Ho_Chi_Minh"`.

## 3. Goals

- One place decides the quota, reused by the page view, the template and the download endpoint.
- The gate cannot be bypassed by editing `format_id` in the query string.
- Downloads stream through Django with a correct `Content-Disposition` filename.
- Failed or aborted downloads do not consume quota.
- Guests require no IP tracking (owner's explicit call) — no new proxy-trust settings.

## 4. Non-goals

- No background job queue, no disk staging of finished files. Steady-state disk use is unchanged.
- No purchase/activation endpoint for VIP. Subscriptions are still created in admin.
- No change to playlist *listing* behaviour beyond reusing the existing 5-track cap.
- 4K through a 120 s Gunicorn worker is a known, accepted limitation (see §8).

## 5. Approaches considered

**A. Keep the redirect, filter the template only.** Cheapest. Rejected: the CDN URL and
`format_id` are still in the page, so anyone can bypass the gate. Also keeps the ugly
filenames.

**B. Stream passthrough (chosen).** yt-dlp resolves the direct media URL, Django opens it
with the existing `requests` dependency and returns a `StreamingHttpResponse` that copies
`1 MB` chunks, passing through `Content-Length` when known. Record the download when the
response is built successfully.

**C. Download to disk, then serve; queue if the file is large.** Most robust for 4K and
resumable, but adds a job table, a worker, cleanup, and a polling UI. Not needed to satisfy
the rules above; revisitable if 4K abuse appears.

B was chosen because it enforces the gate, fixes filenames, and keeps memory flat without
new infrastructure. C is the escape hatch documented in §8.

## 6. Design

### 6.1 Model — `apps/downloader/models.py` (new)

```python
class DownloadRecord(models.Model):
    user = FK(User, null=True, blank=True, on_delete=CASCADE, related_name="downloads")
    site_key = CharField(20)
    height = PositiveIntegerField(default=0)   # 0 for audio
    quality = CharField(50)                     # label as shown to the user
    created_at = DateTimeField(auto_now_add=True, db_index=True)

    class Meta: indexes = [Index(fields=["user", "created_at"])]
```

The record **is** the counter: `count since UTC midnight`. No denormalised counter to drift.
Guest rows (`user IS NULL`) are still written for analytics but impose no limit.

### 6.2 Quota service — `apps/downloader/services.py`

New `DownloadQuota` class, the single source of truth:

```python
class DownloadQuota(NamedTuple):
    max_height: int          # 720 / 1080 / 10**6 (VIP)
    remaining: int | None    # None = unlimited
    is_vip: bool
    unlimited_playlist: bool

class QuotaService:
    DAILY_FREE_VIDEO_LIMIT = 5
    GUEST_MAX_HEIGHT = 720
    FREE_MAX_HEIGHT = 1080
    VIP_MAX_HEIGHT = 10**6

    @classmethod
    def resolved_from_request(cls, request) -> DownloadQuota: ...
    @classmethod
    def record_download(cls, user, site_key, height, quality) -> None: ...
```

`_check_vip()` and `_activate_playlist_access()` in `views.py` are deleted; the view calls
`QuotaService.resolved_from_request()` once and passes the result to the template.

### 6.3 Quality gate — `apps/downloader/services.py`

```python
class QualityGate:
    @staticmethod
    def mark(formats, quota) -> list[dict]:
        """Annotate each format with `locked: bool` and `unlock_reason: str`."""
```

Locked = `height > quota.max_height`. Rows stay visible (SEO pages should advertise 4K),
rendered greyed with a `VIP` / `Login` badge linking to `/login/?next=...` or the upsell
block. `extract_media()` keeps returning everything it classifies; the view applies the gate
so the same function serves both the page and the download endpoint.

### 6.4 Download endpoint — `views.py::downloader_download_view`

```
GET ?url=…&format_id=…
  ├─ site invalid               → 404
  ├─ no url                     → 400
  ├─ DownloaderError            → 400
  ├─ quota exhausted            → 429 + inline explanation (retry after next UTC midnight)
  ├─ format locked for this tier → 403 + "This quality requires login/VIP"
  └─ ok → StreamingHttpResponse of the upstream body,
          Content-Disposition: attachment; filename="<safe title>.<ext>"
          recorded once, on a successful (2xx) upstream open
```

`YtDlpService.resolve_download_stream()` stops returning a redirect target and returns
`{stream_url, filename, ext, title, height, quality}` so the view has what it needs for both
the gate and the record.

Streaming uses `requests.get(..., stream=True)` with a 60 s connect/read timeout and a
`HEAD`-free approach: the upstream status is checked before the response is committed.
The chunk iterator closes the upstream connection on client disconnect.

### 6.5 Settings

One new value, no proxy-trust changes (guests are unlimited):

```python
DOWNLOAD_QUOTA_TIMEZONE = "UTC"   # documented as fixed; changing it only moves the reset
```

Implemented as a constant in `QuotaService` rather than a setting — it is a business rule, not
deployment config. No `USE_X_FORWARDED_HOST` / `SECURE_PROXY_SSL_HEADER` work is required by
this design.

### 6.6 Template — `templates/downloader/site.html`

- Format table: locked rows get `class="format-row locked"`, a badge (`VIP` or `Login`), and
  their Download link replaced by the badge link.
- Above the table for a logged-in free user: `N of 5 downloads left today (resets 00:00 UTC)`.
- Quota-exhausted response renders the site page with an inline notice rather than a bare 429
  body, so the user is not stranded on a JSON/blank page.

### 6.7 Docs

- `docs/API.md` and `docs/ARCHITECTURE.md` §5.3/§8 describe the redirect and "VIP is a badge".
  Both are rewritten to describe the streaming endpoint, the tier table, and the UTC reset.
- README feature bullet updated.

## 7. Tests (`apps/downloader/tests.py`)

- Guest sees 720p rows unlocked and 1080p+ rows locked.
- Logged-in free sees 1080p unlocked, 1440p/4K locked.
- VIP sees everything unlocked.
- `/download/` with a locked `format_id` → 403 (the bypass case).
- Guest `/download/` → streams, no `DownloadRecord` quota effect.
- Free user: 5 downloads succeed, 6th → 429; a record from yesterday UTC does not count.
- Audio download never increments the video quota.
- Upstream failure → 400 and **no** record written.
- `Content-Disposition` carries the sanitised filename.
- Playlist `max_items` still 5 for guest/free and `None` for VIP (existing tests keep passing).

All streaming tests mock `requests.get`; the suite stays offline.

## 8. Risks and accepted limitations

- **120 s Gunicorn timeout** (`deploy/hataro-web/run.sh`). A 1080p file on a slow client can
  exceed it. Streamed passthrough does not need to *finish* within one worker slot for small
  files, but 4K to a slow client can. Accepted; raise `--timeout` for the download path or move
  to approach C if it bites.
- **Bandwidth cost.** Downloads now traverse the server. Video bandwidth is the dominant new
  cost of this design.
- **Hotlink-limited CDNs.** Passthrough actually improves this versus the redirect (the bytes
  come from the server with the right referer), but some providers serve short-lived URLs —
  resolution happens per request, so this is handled.
- **No resumable downloads.** Range requests are not proxied in this iteration.

## 9. Left to the builder

- Exact chunk size, connect/read timeouts, and upstream error mapping for the stream opener.
- Whether `DownloadRecord` gets an admin registration (nice for support, not required).
- Migration numbering for the new model.
