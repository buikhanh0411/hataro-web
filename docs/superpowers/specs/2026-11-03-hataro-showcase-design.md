# Design Document: Hataro Minimal Showcase (Nothing OS Style)

**Date**: 2026-11-03  
**Status**: Pending Review  
**Author**: Hataro & Antigravity  

---

## 1. Intent & The Why

The goal is to build a high-performance, ultra-minimalist personal showcase website for **Bùi Khánh (Hataro)** to present products, projects, and personal developer notes.

Initially inspired by the classless simplicity of Water.css and the tech-forward, industrial aesthetic of **Nothing Phone / Nothing OS**, the site rejects bloated, heavy frameworks (like Next.js) and generic web defaults. It goes straight to the point: no lengthy self-absorbed introductions, a focused 720px centered container, a tactile interactive LED matrix widget at the top, and a crisp 2-column project grid.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Instant Speed**: Built with **Vite + React + Tailwind CSS v4**, loading and hot-reloading in milliseconds with minimal bundle size.
- **Nothing OS Aesthetics**: Dark monochrome base (`#050505`), subtle dot-matrix background, monospace typography (`JetBrains Mono` / system monospace), semi-transparent glass cards with thin borders (`border-zinc-800`), and Nothing's signature red accent (`#D71921`).
- **Tactile Hero Toy**: An interactive 16x5 (80 LEDs) matrix at the top with a live clock, mouse-trace light trail, click-to-draw red lights, and pulse wave button.
- **Clean Information Architecture**: Tabbed navigation (`SHOWCASE`, `LOGS`, `ABOUT`) without full page reloads.
- **2-Column Showcase Grid**: Clean project cards displaying status badges (`LIVE`, `ACTIVE`, `RELEASE`), punchy 1-line descriptions, tech tags, and direct links.
- **Verified Contacts**: Direct social links with SVG icons for GitHub, Facebook, and Email in the About section and Footer.

### Non-Goals
- Full-blown e-commerce checkout or database backend in this phase (payment integration with SePay is reserved for a future backend phase).
- Multi-language localization or complex CMS backend at launch.

### Anti-Goals
- No full-width stretched layouts (content must strictly remain within a centered ~720px column).
- No unnecessary intro fluff or decorative filler paragraphs.
- No heavy runtime overhead or bloated dependency trees.

---

## 3. Approaches Considered & Tradeoffs

1. **Approach 1: Vite + React + Tailwind CSS v4 (Chosen)**
   - *Pros*: Blazing fast dev server (<50ms), simple static deployment (Vercel, Cloudflare Pages, GitHub Pages), modern React component architecture for stateful interactive widgets (like the LED matrix toy and tabs), easy to connect to any future backend API (Django/FastAPI) via standard `fetch`.
   - *Cons*: Single-page client app; requires future API calls when backend is added.
   - *Why chosen*: Perfectly satisfies the user's explicit request ("1 đi" - React + Tailwind) while avoiding Next.js bloat.

2. **Approach 2: Django Monolith + Tailwind Templates (Evaluated & Deprecated for now)**
   - *Pros*: All-in-one Python server with Django Admin.
   - *Cons*: Overkill for a lightweight static showcase; awkward asset compilation pipeline for interactive React widgets.

3. **Approach 3: Next.js + Tailwind (Rejected)**
   - *Why rejected*: Explicitly rejected by user in earlier discussion due to excessive boilerplate, complex SSR/Server Component mental model, and large build output for a personal showcase.

---

## 4. Design & Component Specifications

### 4.1. Layout & Styling
- **Container**: Fixed maximum width `max-w-[720px] mx-auto`, centered horizontally, padded on mobile (`px-4 sm:px-6`).
- **Background**: Deep black `#050505` with subtle dot-matrix grid (`radial-gradient(rgba(255,255,255,0.08) 1px, transparent 1px)` at 20px intervals).
- **Typography**: Monospace font family (`font-mono`), high contrast text (`#d4d4d4`), pure white headings (`#ffffff`).
- **Accent**: Nothing iconic red `#D71921` for live status indicators, active selections, and interactive pulses.

### 4.2. Header
- Logo: `HATARO // 01` with pulsing red dot.
- Time/Location indicator: `HANOI (UTC+7)` with clock icon and edition year `2026`.

### 4.3. Interactive Hero Toy (Glyph Matrix Widget)
- **Live Clock**: Real-time updating `HH:MM:SS` in Hanoi timezone with animated `LIVE` badge.
- **Interactive LED Matrix (16 cols x 5 rows = 80 cells)**:
  - Mouse hover / enter: Turns cell bright white with glowing box shadow, fades out smoothly.
  - Mouse click: Toggles cell to persistent Nothing red (`#dc2626`).
  - Action button `⚡ PULSE`: Triggers an animated shockwave sweep across all 80 cells.
  - Action button `CLEAR`: Resets all active cells back to idle dark state.
- **Spec Bar**: 3 tactile status chips:
  - `STACK: REACT + TW`
  - `GATEWAY: SEPAY QR`
  - `STATUS: AVAILABLE` (emerald dot)

### 4.4. Navigation (Pill Tabs)
- Bordered rounded container with 3 tabs:
  - `[01] SHOWCASE` (Default active: solid white background, black bold text, grid icon)
  - `[02] LOGS` (Muted text, document icon)
  - `[03] ABOUT` (Muted text, user icon)

### 4.5. Tab Contents
1. **Showcase Grid**:
   - 2-column responsive layout (`grid grid-cols-1 sm:grid-cols-2 gap-3`).
   - Pre-populated showcase items:
     - **SePay Gateway Core**: Status `● LIVE`, tag `CORE`, tech `Python / REST`, link `explore ↗`.
     - **Hataro OS UI**: Status `◌ ACTIVE`, tag `FRONTEND`, tech `React / Tailwind`, link `github ↗`.
     - **Telegram Sentinel**: Status `RELEASE`, tag `BOT`, tech `Async / Worker`, link `view code ↗`.
     - **VietQR Generator**: Status `● LIVE`, tag `CLI TOOL`, tech `CLI / Go`, link `install ↗`.
2. **Logs Tab**:
   - Muted, numbered timestamped developer thoughts (e.g., `#03: Less is more, ship fast`, `#02: Solo dev mindset`, `#01: Genesis`).
3. **About Tab**:
   - Short builder statement for Bùi Khánh (Hataro).
   - Direct cards with SVG icons linking to external profiles.

### 4.6. Footer
- Compact bottom bar:
  - Copyright `© 2026 BÙI KHÁNH (HATARO)` with small red dot.
  - Social icons & links:
    - GitHub: `https://github.com/buikhanh0411`
    - Facebook: `https://web.facebook.com/buikhanh0411?locale=vi_VN`
    - Email: `mailto:khanhdacodau2007@gmail.com`

---

## 5. What's Left to the Builder

- Project scaffolding: Setup Vite with React + TypeScript and `@tailwindcss/vite` in the project directory.
- Component breakdown: Organize into clean, modular files (`Header.tsx`, `HeroToy.tsx`, `SpecBar.tsx`, `Tabs.tsx`, `ShowcaseGrid.tsx`, `LogsList.tsx`, `AboutView.tsx`, `Footer.tsx`).
- Data structures: Extract showcase items, logs, and social links into a typed `data/` file for easy addition/editing.
- Verification: Run linting, build (`npm run build`), and verify in browser.
