# Hataro Minimal Showcase (Nothing OS Style) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a blazing-fast, modular, ultra-minimalist personal showcase website for Bùi Khánh (Hataro) using Vite, React (TypeScript), and Tailwind CSS v4, adhering to SOLID principles and clean component separation.

**Architecture:** Component-driven modular React architecture strictly separated by responsibility: UI components in categorized subdirectories (`components/header`, `components/hero`, `components/showcase`, `components/logs`, `components/about`, `components/footer`), stateful business logic encapsulated in custom hooks (`hooks/`), typed data models separated in `data/`, and contracts in `types/`.

**Tech Stack:** Vite 6+, React 19 / TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React.

**Spec:** [`docs/superpowers/specs/2026-11-03-hataro-showcase-design.md`](file:///home/kaizan/Projects/hataro-web/docs/superpowers/specs/2026-11-03-hataro-showcase-design.md)

## Global Constraints

- Container layout must be strictly centered and constrained to `max-w-[720px] mx-auto` with `px-4`.
- Theme must use deep dark `#050505`, subtle dot grid background, monospace typography (`font-mono`), and Nothing red `#D71921`.
- Clean modular directory layout: no single monolithic file; components split into dedicated folders with SRP (Single Responsibility Principle).
- Tailwind v4 configured via `@tailwindcss/vite` and `@import "tailwindcss";` without legacy config files.
- All external links (GitHub, Facebook, Email) must accurately reflect user data.

## Review Focus

1. **LED Matrix Performance**: Rapid mouse hovering across 80 cells must run smoothly without jank or React re-render lag.
2. **Clock Timezone Accuracy**: Live clock must accurately format Hanoi time (UTC+7, 24h format `HH:MM:SS`).
3. **Tab Switch State Integrity**: Switching between Showcase, Logs, and About must preserve LED matrix state and active indicators cleanly.
4. **Responsive Grid**: Project cards must display in 2 columns on screens >= 640px and stack cleanly in 1 column on mobile devices.
5. **Clean Production Build**: `npm run build` must succeed with zero TypeScript or bundle errors.

---

### Task 1: Scaffolding Vite + React (TypeScript) + Tailwind CSS v4

**Files:**
- Create: `package.json`
- Create: `vite.config.ts`
- Create: `tsconfig.json`
- Create: `tsconfig.app.json`
- Create: `tsconfig.node.json`
- Create: `index.html`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `src/index.css`

**Steps:**
- [ ] Initialize Vite React + TypeScript project dependencies: `react`, `react-dom`, `lucide-react`, `@tailwindcss/vite`, `tailwindcss`.
- [ ] Configure `vite.config.ts` to register `react()` and `tailwindcss()`.
- [ ] Set up `src/index.css` with `@import "tailwindcss";` and custom dot-matrix background utilities.
- [ ] Verify dev server launches and Tailwind classes compile properly.
- [ ] Commit changes: `feat: scaffold Vite + React + Tailwind v4 project structure`.

---

### Task 2: Data Models, Types, and Contracts (SOLID: OCP & ISP)

**Files:**
- Create: `src/types/index.ts`
- Create: `src/data/projects.ts`
- Create: `src/data/logs.ts`
- Create: `src/data/social.ts`

**Steps:**
- [ ] Define TypeScript interfaces in `src/types/index.ts` (`ProjectItem`, `LogItem`, `SocialContact`, `TabKey`).
- [ ] Populate `src/data/projects.ts` with the 4 showcase projects (SePay Gateway, Hataro OS UI, Telegram Sentinel, VietQR Generator).
- [ ] Populate `src/data/logs.ts` with developer notes.
- [ ] Populate `src/data/social.ts` with verified links (GitHub `buikhanh0411`, Facebook `buikhanh0411`, Email `khanhdacodau2007@gmail.com`).
- [ ] Write a unit test `src/data/data.test.ts` to verify data completeness and valid URL formats.
- [ ] Commit changes: `feat: add typed data models and contracts`.

---

### Task 3: Header & Live Clock Components (SOLID: SRP)

**Files:**
- Create: `src/hooks/useLiveClock.ts`
- Create: `src/components/header/LiveClock.tsx`
- Create: `src/components/header/Header.tsx`

**Steps:**
- [ ] Create custom hook `useLiveClock` to manage real-time tick in `Asia/Ho_Chi_Minh` timezone.
- [ ] Build `LiveClock` displaying live `HH:MM:SS` with pulsating Nothing red badge.
- [ ] Build `Header` with logo `HATARO // 01`, pulsing status indicator, and edition badge.
- [ ] Write test for `useLiveClock` and render in `App.tsx` to verify time ticking.
- [ ] Commit changes: `feat: implement Header and LiveClock components`.

---

### Task 4: Interactive Hero Toy (Glyph Matrix & Spec Bar)

**Files:**
- Create: `src/hooks/useLedMatrix.ts`
- Create: `src/components/hero/LedCell.tsx`
- Create: `src/components/hero/LedGrid.tsx`
- Create: `src/components/hero/SpecBar.tsx`
- Create: `src/components/hero/HeroToy.tsx`

**Steps:**
- [ ] Create `useLedMatrix` hook managing 80 LED cells (16x5) state, hover light trail, click-to-draw red toggle, shockwave pulse sweep, and clear functions.
- [ ] Build atomic `LedCell` with smooth brightness decay transitions.
- [ ] Build `LedGrid` with 16-column CSS grid.
- [ ] Build `SpecBar` showing tactile system chips (`STACK: REACT + TW`, `GATEWAY: SEPAY QR`, `STATUS: AVAILABLE`).
- [ ] Assemble `HeroToy` container combining `LiveClock`, `LedGrid`, action buttons (`⚡ PULSE`, `CLEAR`), and `SpecBar`.
- [ ] Test mouse interactions, pulse animation, and reset behavior.
- [ ] Commit changes: `feat: implement interactive Nothing Glyph Matrix hero toy`.

---

### Task 5: Navigation Tabs & Tab Views (Showcase, Logs, About)

**Files:**
- Create: `src/components/navigation/PillTabs.tsx`
- Create: `src/components/showcase/ProjectCard.tsx`
- Create: `src/components/showcase/ShowcaseGrid.tsx`
- Create: `src/components/logs/LogItem.tsx`
- Create: `src/components/logs/LogsList.tsx`
- Create: `src/components/about/AboutView.tsx`

**Steps:**
- [ ] Build `PillTabs` with segmented pill design and Lucide icons (`Grid`, `FileText`, `User`).
- [ ] Build `ProjectCard` and `ShowcaseGrid` (2-column responsive layout, status badges, external link arrows).
- [ ] Build `LogItem` and `LogsList` (minimalist 1-line chronological notes).
- [ ] Build `AboutView` with builder bio and link cards.
- [ ] Wire active tab state into `App.tsx` and verify seamless tab switching.
- [ ] Commit changes: `feat: implement navigation tabs and modular tab views`.

---

### Task 6: Footer & Final Polish (Verified Links & Responsive Container)

**Files:**
- Create: `src/components/footer/Footer.tsx`
- Modify: `src/App.tsx`
- Modify: `src/index.css`

**Steps:**
- [ ] Build `Footer` with copyright, status indicator, and verified links with SVG icons.
- [ ] Assemble full layout in `src/App.tsx` wrapped in `max-w-[720px] mx-auto space-y-6`.
- [ ] Verify responsive behavior on mobile (single column) and desktop (two column).
- [ ] Run `npm run build` and ensure zero errors and clean bundle output.
- [ ] Commit changes: `feat: complete Hataro showcase layout with footer and styling polish`.

---

### Task 7: Full System Verification & Handoff

**Files:**
- Verification: `npm run build`
- Verification: Preview production build `npm run preview`

**Steps:**
- [ ] Execute `npm run build` to verify production assets build cleanly in `dist/`.
- [ ] Validate all interactive features: LED hover, red click draw, pulse sweep, clear, live clock, tab switching, and all external links.
- [ ] Clean up temporary artifact/brainstorm processes.
- [ ] Commit final updates: `chore: complete system verification and build validation`.
