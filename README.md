# hataro-web

Personal portfolio and a growing collection of free online media tools — all server-rendered by Django, no SPA.

The site runs on `kaizan.io.vn` and serves three dedicated downloader properties from the same deployment:

| Site | Domain | What it does |
|---|---|---|
| **Y2Mate** | `y2mate.kaizan.io.vn` | YouTube → MP4 (up to 4K) / MP3 |
| **SnapTik** | `snaptik.kaizan.io.vn` | TikTok video without watermark, TikTok audio |
| **SnapSound** | `snapsound.kaizan.io.vn` | SoundCloud tracks and sets → MP3 |

Each one is also reachable by path on the main domain (`/y2mate/`, `/snaptik/`, `/snapsound/`), with explicit `/en/<site_key>/` and `/vi/<site_key>/` (plus `/vn/<site_key>/` alias) routes for SEO and an instant client-side EN/VN toggle on every page.

> This repo used to ship a React SPA in `frontend/`. That is gone. Everything is Django templates now — Google gets complete HTML on the first byte, with no JS required to render content.

---

## Features

- **Portfolio** — home page, tool catalogue, tool detail pages with specs / changelogs / comments, about page, light–dark theme toggle.
- **Three SEO downloader sites** — per-site `<title>`, meta description, keywords, canonical, `hreflang` (en / vi / x-default), OpenGraph, and JSON-LD (`WebApplication` + `HowTo` + `FAQPage`).
- **Multi-site routing** — one Django app serves all four properties. A middleware maps the `Host` subdomain to the right site and rewrites the path.
- **yt-dlp extraction & ffmpeg stream merger** — lists real available direct HTTP(S) formats (filtering out HLS/DASH manifests), then streams the chosen file through the server on download (not a redirect) with an RFC 6266 `Content-Disposition` filename. Video-only formats (e.g. YouTube 1080p/2K/4K) are automatically paired with the best compatible audio and muxed on the fly via `ffmpeg -c copy` (fragmented MP4 / WebM over stdout, no temp files).
- **Quality tiers & VIP pricing** — guests get 720p unlimited, signed-in free users 1080p with 5 video downloads per UTC day, VIP 4K unlimited. Audio is never capped and never counted. The gate is enforced server-side, so asking the endpoint for a locked `format_id` returns a 403 page. Dedicated `/pricing/` page with USD (`$1`/`$2`/`$2.50`) and VNĐ (`25.000đ`/`50.000đ`/`60.000đ`) tabs.
- **Playlist support** — YouTube playlists and SoundCloud sets list their tracks; free visitors preview the first 5, VIP unlocks the full list. Track links carry no `format_id`, so the server degrades them to the highest quality the tier allows.
- **Accounts** — server-rendered login / register / logout on Django sessions, plus a DRF + JWT API under `/api/`.
- **Bilingual (EN/VI)** — Explicit `/en/` and `/vi/` (plus `/vn/`) routes for search engines, plus instant client-side EN/VN switching (saved per tool in `localStorage`) covering all page copy, download progress modal, and toast notifications.

---

## Tech stack

- Python 3.14 · Django 6.1.2
- Gunicorn + WhiteNoise (static files)
- yt-dlp `2026.10.26` (ffmpeg required for merging/converting)
- Django REST Framework + SimpleJWT + dj-rest-auth, django-allauth (Google / GitHub OAuth)
- PostgreSQL via `dj-database-url`, SQLite fallback for local dev
- Nginx + Podman pod, behind a Cloudflare Tunnel

Full dependency list: `backend/requirements.txt`.

---

## Quick start (Windows / PowerShell)

```powershell
cd backend

# deps (once)
.\.venv\Scripts\python.exe -m pip install -r requirements.txt   # or: uv sync

# database
.\.venv\Scripts\python.exe manage.py migrate

# static files — required, WhiteNoise serves from staticfiles/
.\.venv\Scripts\python.exe manage.py collectstatic --noinput

# optional: admin user
.\.venv\Scripts\python.exe manage.py createsuperuser

# run
.\.venv\Scripts\python.exe manage.py runserver
```

Then open:

- http://localhost:8000/ — portfolio
- http://localhost:8000/y2mate/ — YouTube downloader (or `/en/y2mate/`, `/vi/y2mate/`, `/vn/y2mate/`)
- http://localhost:8000/snaptik/ — TikTok downloader (or `/en/snaptik/`, `/vi/snaptik/`, `/vn/snaptik/`)
- http://localhost:8000/snapsound/ — SoundCloud downloader (or `/en/snapsound/`, `/vi/snapsound/`, `/vn/snapsound/`)
- http://localhost:8000/pricing/ — VIP pricing (USD & VND tabs)
- http://localhost:8000/admin/ — admin

**If the page loads without CSS**, you skipped `collectstatic`. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#3-bẫy-whitenoise-css-trả-404).

---

## Project layout

```
backend/
  config/                  settings, root urls, wsgi
  apps/
    downloader/            the three downloader sites
      services.py          URLValidator · FormatClassifier · YtDlpService · QuotaService
      streaming.py         upstream fetch + chunked relay + Content-Disposition
      models.py            DownloadRecord (the daily quota ledger)
      seo_catalog.py       per-site SEO copy (EN/VI) + JSON-LD builder
      middleware.py        Host → site_key mapping + path rewrite
      views.py             SSR views (page, download, sitemap)
    tools/                 portfolio views, Tool/Comment models, DRF API
    accounts/              profiles, VIP subscription, SSR auth, JWT API
  templates/
    base.html              shared layout
    portfolio/             home, tools list, tool detail, about
    downloader/
      site.html            the downloader page (all three sites, bilingual EN/VI)
      pricing.html         VIP pricing page (USD & VND tabs, bilingual EN/VI)
    accounts/              login, register
  static/                  source CSS/JS/SVG — collectstatic copies to staticfiles/
deploy/hataro-web/         Dockerfiles, nginx config, run.sh
docs/                      architecture, API, deployment
```

---

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — request flow, multi-site routing, SEO catalog structure, yt-dlp pipeline
- [docs/API.md](docs/API.md) — every endpoint with params, responses and error codes
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — env vars, Podman build, Cloudflare Tunnel, go-live checklist, troubleshooting
- [docs/ADD_TOOL_TEMPLATE.md](docs/ADD_TOOL_TEMPLATE.md) — template for adding another tool page

---

## Testing

```powershell
cd backend
.\.venv\Scripts\python.exe manage.py test
```

Test modules:

| File | Covers |
|---|---|
| `apps/downloader/tests.py` | SEO catalog + JSON-LD, URL validation, format classification, multi-site/en/vi routing, playlist preview and VIP unlock, the quality gate (403) and daily video quota (429), streaming transport and `Content-Disposition`, download links |
| `apps/tools/tests.py` | Tool & comment API: pagination, search/tag/paid filters, tags endpoint, comment cooldown, ownership permissions, unique slugs |
| `apps/accounts/tests.py` | Registration, profile patching, JWT login, social profile sync |

Tests mock the yt-dlp call — the suite makes no network requests and needs no ffmpeg.

---

## License

Personal project. Media downloaded through these tools remains the property of its original owners.
