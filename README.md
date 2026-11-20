# hataro-web

Personal portfolio and a growing collection of free online media tools — all server-rendered by **Pure Django SSR** (no React SPA, no frontend build step).

The site runs on `kaizan.io.vn` and serves three dedicated downloader properties from the same deployment:

| Site | Domain | What it does |
|---|---|---|
| **Y2Mate** | `y2mate.kaizan.io.vn` | YouTube → MP4 (up to 4K) / MP3 |
| **SnapTik** | `snaptik.kaizan.io.vn` | TikTok video without watermark, TikTok audio |
| **SnapSound** | `snapsound.kaizan.io.vn` | SoundCloud tracks and sets → MP3 |

Each one is also reachable by path on the main domain (`/y2mate/`, `/snaptik/`, `/snapsound/`), with explicit `/en/<site_key>/` and `/vi/<site_key>/` (plus `/vn/<site_key>/` alias) routes for SEO and an instant client-side EN/VN toggle on every page.

---

## Features

- **Portfolio** — home page, tool catalogue, tool detail pages with specs / changelogs / comments, about page, light–dark theme toggle.
- **Three SEO downloader sites** — per-site `<title>`, meta description, keywords, canonical, `hreflang` (`en` / `vi` / `x-default`), OpenGraph, and JSON-LD (`WebApplication` + `HowTo` + `FAQPage`).
- **Multi-site routing** — one Django app serves all four properties. `MultiSiteHostMiddleware` maps the `Host` subdomain to the right site and rewrites `/`, `/en/`, `/vi/`, `/vn/`, `/download/`, and `/sitemap.xml`.
- **yt-dlp extraction & ffmpeg stream merger** — lists real available direct HTTP(S) formats (filtering out HLS/DASH manifests and stripping raw ANSI terminal errors), then streams the chosen file through the server on download (not a redirect) with an RFC 6266 `Content-Disposition` filename. Video-only formats (e.g. YouTube 1080p/2K/4K) are automatically paired with the best compatible audio and muxed on the fly via `ffmpeg -c copy` (fragmented MP4 / WebM over stdout, no temp files).
- **Quality tiers & VIP pricing** — guests get 720p unlimited, signed-in free users 1080p with 5 video downloads per UTC day, VIP 4K unlimited. Audio is never capped and never counted. The gate is enforced server-side, so asking the endpoint for a locked `format_id` returns a 403 page. Dedicated `/pricing/` page with USD (`$1`/`$2`/`$2.50`) and VNĐ (`25.000đ`/`50.000đ`/`60.000đ`) tabs.
- **Playlist support** — YouTube playlists and SoundCloud sets list their tracks; free visitors preview the first 5, VIP unlocks the full list. Track links carry no `format_id`, so the server degrades them to the highest quality the tier allows.
- **Accounts** — server-rendered login / register / logout on Django sessions, plus a DRF + JWT API under `/api/`.
- **Bilingual (EN/VI)** — Explicit `/en/` and `/vi/` (plus `/vn/`) routes for search engines, plus instant client-side EN/VN switching (saved per tool in `localStorage`) covering all page copy, download progress modal, and toast notifications.

---

## Tech stack

- Python 3.14 · Django 6.1.2
- Gunicorn + WhiteNoise (static files)
- yt-dlp `2026.10.26` (`ffmpeg` required for zero-reencode 1080p–4K video+audio merging)
- Django REST Framework + SimpleJWT + dj-rest-auth, django-allauth (Google / GitHub OAuth)
- PostgreSQL via `dj-database-url`, SQLite fallback for local dev
- Nginx + Podman pod, behind a Cloudflare Tunnel

Full dependency list: [requirements.txt](file:///c:/Users/hataro/Documents/hataro-web/requirements.txt).

---

## Quick start (Windows / PowerShell)

```powershell
# Or simply run: .\dev.ps1 -Install -Migrate

# 1. Install dependencies (once)
.\.venv\Scripts\python.exe -m pip install -r requirements.txt   # or: uv pip install -r requirements.txt

# 2. Migrate database
.\.venv\Scripts\python.exe manage.py migrate

# 3. Collect static files — required, WhiteNoise serves from staticfiles/
.\.venv\Scripts\python.exe manage.py collectstatic --noinput

# 4. Optional: create admin user & seed portfolio tools
.\.venv\Scripts\python.exe manage.py createsuperuser
.\.venv\Scripts\python.exe manage.py seed_tools

# 5. Start dev server
.\.venv\Scripts\python.exe manage.py runserver
```

Then open:

- http://localhost:8000/ — portfolio
- http://localhost:8000/y2mate/ — YouTube downloader (or `/en/y2mate/`, `/vi/y2mate/`, `/vn/y2mate/`)
- http://localhost:8000/snaptik/ — TikTok downloader (or `/en/snaptik/`, `/vi/snaptik/`, `/vn/snaptik/`)
- http://localhost:8000/snapsound/ — SoundCloud downloader (or `/en/snapsound/`, `/vi/snapsound/`, `/vn/snapsound/`)
- http://localhost:8000/pricing/ — VIP pricing (USD & VND tabs)
- http://localhost:8000/admin/ — Django admin

**If the page loads without CSS**, you skipped `collectstatic`. See [docs/DEPLOYMENT.md](file:///c:/Users/hataro/Documents/hataro-web/docs/DEPLOYMENT.md#3-bẫy-whitenoise-css-trả-404).

---

## Project layout

```text
hataro-web/
  manage.py                Django CLI entrypoint
  requirements.txt         Python dependencies
  dev.ps1                  One-command local dev runner (collectstatic + runserver)
  config/                  settings, root urls, custom JSON error handlers, wsgi/asgi
  apps/
    downloader/            the three downloader sites (Y2Mate, SnapTik, SnapSound)
      services.py          URLValidator · FormatClassifier · YtDlpService · QuotaService · QualityGate
      streaming.py         upstream fetch + chunked relay + ffmpeg -c copy muxer + Content-Disposition
      models.py            DownloadRecord (the daily quota ledger)
      seo_catalog.py       per-site SEO copy (EN/VI) + JSON-LD builder
      middleware.py        Host → site_key mapping + path rewrite (/en/, /vi/, /vn/, /download/, /sitemap.xml)
      views.py             SSR views (site, download, sitemap, pricing)
      tests/               modular test suite split by feature responsibility
    tools/                 portfolio SSR views, Tool/Comment models, seed_tools command, DRF API, tests/
    accounts/              UserProfile, VipSubscription, SSR auth, JWT/allauth API, tests/
  templates/
    base.html              shared portfolio layout
    portfolio/             home, tools list, tool detail, about
    downloader/
      site.html            the downloader page (all three sites, bilingual EN/VI)
      pricing.html         VIP pricing page (USD & VND tabs, bilingual EN/VI)
    accounts/              login, register
  static/                  source CSS/images/favicons — collectstatic copies to staticfiles/
  tools/make_icons.py      favicon & avatar asset generator
  deploy/hataro-web/       Dockerfiles, nginx config, run.sh
  docs/                    architecture, API, deployment, tool template
```

---

## Documentation

- [docs/ARCHITECTURE.md](file:///c:/Users/hataro/Documents/hataro-web/docs/ARCHITECTURE.md) — request flow, multi-site routing, SEO catalog structure, yt-dlp & ffmpeg pipeline
- [docs/API.md](file:///c:/Users/hataro/Documents/hataro-web/docs/API.md) — every endpoint with params, responses, and error codes
- [docs/DEPLOYMENT.md](file:///c:/Users/hataro/Documents/hataro-web/docs/DEPLOYMENT.md) — env vars, Podman build, Cloudflare Tunnel, go-live checklist, troubleshooting
- [docs/ADD_TOOL_TEMPLATE.md](file:///c:/Users/hataro/Documents/hataro-web/docs/ADD_TOOL_TEMPLATE.md) — guide for adding a portfolio tool or a new downloader site

---

## Testing

```powershell
.\.venv\Scripts\python.exe manage.py test
```

Tests are organized by feature inside each app's `tests/` package (159 tests total):

| Test Module | Covers |
|---|---|
| `apps/downloader/tests/test_quota_and_gate.py` | `DownloadRecord`, `QuotaService` (UTC midnight window, daily allowance, atomic one-time VIP pass race protection), `QualityGate` |
| `apps/downloader/tests/test_seo_and_branding.py` | `SEO_CATALOG` EN/VI completeness, JSON-LD (`WebApplication`, `HowTo`, `FAQPage`), playlist SEO copy, favicons & branding |
| `apps/downloader/tests/test_extraction_and_formats.py` | `URLValidator`, `YtDlpService` extraction, ANSI stripping & error translation, `FormatClassifier` (portrait 9:16, protocol filter), `resolve_download_stream` |
| `apps/downloader/tests/test_streaming.py` | `upstream_body`, chunked relay, socket cleanup, RFC 6266 + RFC 5987 Unicode `Content-Disposition` |
| `apps/downloader/tests/test_download_endpoint.py` | `/<site_key>/download/` server-side quality gate (403), daily video quota (429), race conditions, 403/429 SSR refusal pages |
| `apps/downloader/tests/test_site_views_and_routing.py` | Multi-site subdomain & `/en/`, `/vi/`, `/vn/` route rewriting, sitemap XML, search form actions, locked-row badges |
| `apps/downloader/tests/test_playlist.py` | Playlist URL detection, flat playlist extraction, 5-track free preview vs VIP full unlock |
| `apps/tools/tests/test_tools_api.py` | Tool catalogue API: pagination, search/tag/paid filters, tags endpoint, nested detail, auto-slug |
| `apps/tools/tests/test_comments_api.py` | Tool comments API: authentication, 10s spam cooldown, ownership & delete permissions |
| `apps/accounts/tests/test_auth_api.py` | JWT registration, profile validation, `PATCH /api/auth/me/`, token login |
| `apps/accounts/tests/test_social_sync.py` | Google & GitHub OAuth profile synchronization |
| `apps/accounts/tests/test_auth_ssr.py` | SSR `/login/` and `/register/` shared shell & static CSS |

Tests mock the `yt-dlp` and `requests` calls — the suite runs on in-memory SQLite, makes no network requests, and needs no `ffmpeg`.

---

## License

Personal project. Media downloaded through these tools remains the property of its original owners.
