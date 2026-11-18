# Frontend Feature-Sliced Refactor Design

**Date:** 2026-11-13
**Topic:** Full Frontend Refactor to Feature-Sliced Architecture (`src/features/*` + `src/shared/*`)

## 1. Intent & Why

The current `frontend/src/` codebase mixes multiple UI blocks, state machines, API calls, and inline SVGs inside large monolithic files (`ConwayBox.tsx` at 792 lines, `ToolDetailView.tsx` at 337 lines, `Header.tsx` at 328 lines, `CommentSection.tsx` at 212 lines, `UserProfileView.tsx` at 198 lines, `AuthForm.tsx` at 185 lines, `AllToolsView.tsx` at 166 lines) and spreads domain logic across top-level technical folders (`views/`, `components/`, `api/`, `context/`, `utils/`).

The goal is to reorganize the entire frontend into **Feature-Sliced Architecture (`src/features/<domain>`)** on a fresh Git branch (`refactor/frontend-feature-sliced` branched from `master`), splitting every multi-purpose file into focused, single-responsibility components and hooks while keeping 100% identical visual design, behavior, routes, and API contracts.

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Feature-Sliced Structure:** Group views, components, hooks, context, and domain API modules by feature (`layout`, `hero`, `tools`, `auth`, `profile`, `about`) with cross-cutting primitives in `src/shared/`.
- **Single-Responsibility Components:** Break down all 8 crowded areas so each component/hook handles one clear responsibility (~30–130 lines per file).
- **Zero Regression:** Preserve all existing routes, DOM structure, Tailwind classes, localStorage keys (`hataro_theme`, `hataro_token`, `hataro_user`, `hataro_profile`, `hataro_provider`), custom events (`hataro-auth`), and API endpoints.
- **Clean Git State:** Remove the incomplete `.worktrees/component-split` worktree, old `refactor/component-split` branch, and untracked `docs/superpowers/plans/2026-11-13-component-split-refactor.md` before working on the new branch `refactor/frontend-feature-sliced`.
- **Verification Pass:** Both `cd frontend && npm test` (`tsx src/data.verify.ts`) and `cd frontend && npm run build` (`tsc -b && vite build`) must pass with zero errors.

### Non-Goals
- Modifying backend (`backend/`) or deployment (`deploy/`) files.
- Changing UI aesthetics, translations, or adding new product features.

### Anti-Goals
- Leaving dead or duplicate files in old directories (`src/views/`, `src/components/`, `src/api/`, `src/context/`, `src/utils/` must be removed once migrated).
- Breaking `src/data.verify.ts` (keep `src/data/tools.ts`, `src/data/social.ts`, `src/data/logoMatrix.ts`, `src/types/index.ts`, and `src/i18n/index.ts` in place).
- Introducing circular dependencies between features.

## 3. Approaches Considered

1. **Approach 1: Thin `src/views/` + Domain-Grouped `src/components/`**
   - Keeps route views in `src/views/` and sub-components in `src/components/<domain>/`.
   - *Trade-off:* Minimal import churn, but domain logic (views, components, API, context) remains split across 5 top-level directories.
2. **Approach 2: Feature-Sliced Architecture (`src/features/<domain>` + `src/shared`) — SELECTED**
   - Co-locates `views/`, `components/`, `hooks/`, `api/`, `context/`, and `utils/` inside each feature folder (`src/features/auth`, `src/features/tools`, `src/features/profile`, `src/features/hero`, `src/features/layout`, `src/features/about`), with shared utilities/components in `src/shared/`.
   - *Trade-off:* Updates import paths across the frontend, but achieves full domain cohesion and clean boundaries.
3. **Approach 3: Flat Sibling Split in `src/views/`**
   - Places extracted sub-components directly inside `src/views/`.
   - *Trade-off:* Clutters `src/views/` by mixing route-level pages with small UI fragments.

## 4. Architecture & Complete File Map

### 4.1 Preserved Root Files (`frontend/src/`)
- `main.tsx` — Entry point.
- `index.css` — Theme variables and Tailwind v4 rules.
- `vite-env.d.ts` — Vite env types.
- `types/index.ts` — Shared domain TypeScript interfaces (`ToolItem`, `ToolDetailItem`, `SocialContact`, etc.).
- `i18n/index.ts` — i18next configuration.
- `data/logoMatrix.ts`, `data/social.ts`, `data/tools.ts` — Static data (kept at `src/data/` so `src/data.verify.ts` works without modification).
- `data.verify.ts` — Data integrity test script run by `npm test`.
- `App.tsx` — Root router, theme state (`hataro_theme`), lazy-loaded feature views from `src/features/*`, wrapped in `AuthProvider` (`src/features/auth`), `Header` and `Footer` (`src/features/layout`).

### 4.2 Shared Module (`frontend/src/shared/`)
- `api/client.ts` — Moved from `src/api/client.ts` (`API_BASE_URL`, `ApiError`, `getJson`, `postJson`, `patchJson`, `deleteRequest`).
- `components/SocialIcon.tsx` — Extracted SVG renderer for `iconName: 'github' | 'facebook' | 'mail'` with optional `className` and `colorize?: boolean` prop (in `Footer`, `facebook` uses `text-[var(--accent)]` and `mail` uses `text-red-500`, whereas in `AboutView` all icons inherit current text color).
- `components/Pagination.tsx` — Extracted prev/next pagination bar (`page`, `totalPages`, `onPageChange`).
- `utils/text.ts` — Moved from `src/utils/text.ts` (`toTitleCase`).

### 4.3 Feature: `layout` (`frontend/src/features/layout/`)
- `components/ProviderLogo.tsx` — Moved from `src/components/header/ProviderLogo.tsx`. Uses `AuthProvider` type from `../../auth`.
- `components/DesktopNav.tsx` — Extracted from `Header.tsx`. Exports `NavItem` interface, `NAV_ITEMS` constant, and `DesktopNav` component (`items`, `isActive`, `onNavClick`).
- `components/MobileMenu.tsx` — Extracted from `Header.tsx`. Renders mobile navigation list (`items`, `isActive`, `onNavClick`).
- `components/UserMenu.tsx` — Extracted from `Header.tsx`. Owns `userMenuOpen`, `avatarFailed`, `menuRef`, outside-click/Escape listener, user dropdown (profile navigation, theme switch, `vi`/`en` language switch, logout) when logged in, or `LogIn` button when logged out.
- `components/Header.tsx` — Header shell: brand link, `DesktopNav`, `UserMenu`, standalone theme toggle button, mobile menu button, and conditional `MobileMenu`. Owns `mobileMenuOpen`, `activeHash`, `handleNavClick`, `isNavActive`.
- `components/Footer.tsx` — Moved from `src/components/footer/Footer.tsx`, updated to render `<SocialIcon iconName={item.iconName} className="w-3.5 h-3.5" colorize />`.
- `index.ts` — Re-exports `Header`, `Footer`, `ProviderLogo`.

### 4.4 Feature: `hero` (`frontend/src/features/hero/`)
- `constants/conwayConstants.ts` — Extracted from `ConwayBox.tsx`:
  - `GRID_SIZE = LOGO_GRID_SIZE` (96), `CELL_SIZE = 4`.
  - Types: `Particle`, `RedirectTarget`, `ConwayBoxProps`, `DisplayMode`.
  - Pattern matrices: `R_PENTOMINO`, `ACORN`, `GLIDER`, `LWSS` and `spawnPattern(grid, pattern, startX, startY)`.
- `hooks/useConwaySimulation.ts` — Extracted from `ConwayBox.tsx`:
  - Accepts `{ canvasRef, gridRef, theme, redirectTarget, displayMode, setDisplayMode }`.
  - Owns `isRunningRef`, `isAnimatingRef`, `activeAnimCancelRef`, `colors` memo, `seedRandom`, `drawConway`, `drawLogoGrid`, theme redraw effect, `animateSwarm`, anti-oscillator Conway loop effect, initial seed effect, and `handleToggleMode`.
  - Returns `{ colors, animateSwarm, handleToggleMode, activeAnimCancelRef }`.
- `hooks/useQrRedirect.ts` — Extracted from `ConwayBox.tsx`:
  - Accepts `{ canvasRef, gridRef, redirectTarget, displayMode, setDisplayMode, onCancelRedirect, animateSwarm, colors, activeAnimCancelRef }`.
  - Owns `countdown` state, QR module calculation (`createOptimalQR`), particle swarm animation to QR, 10-second countdown interval & `window.open`, and `handleSmoothCancelRedirect`.
  - Returns `{ countdown, handleSmoothCancelRedirect }`.
- `components/RedirectBanner.tsx` — Extracted from `ConwayBox.tsx` lines 758–788:
  - Props: `{ url: string; countdown: number; onCancel: () => void }`.
  - Renders the 10-second countdown bar, pulsing indicator, cancel button, and external URL link.
- `components/ConwayBox.tsx` — Orchestrates refs, pointer drawing (`paintAtPointer`, `handlePointerDown`, `handlePointerMove`, `handlePointerUp`), `useConwaySimulation`, `useQrRedirect`, canvas box + hover mode badge, and `<RedirectBanner />`.
- `index.ts` — Re-exports `ConwayBox`.

### 4.5 Feature: `auth` (`frontend/src/features/auth/`)
- `utils/authStorage.ts` — Moved from `src/utils/auth.ts` (`HataroProfile`, `AuthProvider`, `AUTH_EVENT`, `emitAuthChange`, `saveSession`, `loadProfile`, `loadProvider`, `clearSession`).
- `api/authApi.ts` — Moved from `src/api/auth.ts` (`loginRequest`, `registerRequest`, `fetchMe`, `updateMe`, `socialLoginUrl`, `exchangeSocialCode`, payload types).
- `context/AuthContext.tsx` — Moved from `src/context/AuthContext.tsx` (`AuthProvider`, `useAuth`, `emitAuthChange`).
- `components/SocialAuthButtons.tsx` — Extracted from `AuthForm.tsx` lines 163–182: renders the `"hoặc"` divider and Google/GitHub OAuth redirect buttons.
- `components/AuthForm.tsx` — Login/Register tabs, credential/profile inputs, submit logic, and `<SocialAuthButtons />`.
- `components/AuthModal.tsx` — Modal overlay wrapping `<AuthForm />`.
- `views/AuthView.tsx` — Moved from `src/views/AuthView.tsx`.
- `views/SocialCallbackView.tsx` — Moved from `src/views/SocialCallbackView.tsx`.
- `index.ts` — Re-exports `AuthProvider`, `useAuth`, `emitAuthChange`, `AuthForm`, `AuthModal`, `AuthView`, `SocialCallbackView`, `fetchMe`, `updateMe`, `HataroProfile`, `ProfileUpdatePayload`, `AuthProvider as AuthProviderType`.

### 4.6 Feature: `profile` (`frontend/src/features/profile/`)
- `components/ProfileHeader.tsx` — Extracted from `UserProfileView.tsx` lines 112–134: renders avatar image (with `avatarFailed` state fallback to `<ProviderLogo />`), display name, and `@username`.
- `components/ProfileInfoList.tsx` — Extracted from `UserProfileView.tsx` lines 94–107 & 136–149: formats and renders read-only profile rows (`Tên hiển thị`, `Họ tên`, `Email`, `Ngày sinh`, `Giới tính`, `Bio`) and the `"Đăng nhập qua"` provider badge.
- `components/ProfileEditForm.tsx` — Extracted from `UserProfileView.tsx` lines 54–76 & 151–194: owns form state (`display_name`, `avatar_url`, `bio`), `saving`, `message`, and calls `onSave(payload)`.
- `views/UserProfileView.tsx` — Syncs profile via `fetchMe`, handles `updateMe`, renders unauthenticated card when `!profile`, or composes `<ProfileHeader />`, `<ProfileInfoList />`, and `<ProfileEditForm />`.
- `index.ts` — Re-exports `UserProfileView`.

### 4.7 Feature: `tools` (`frontend/src/features/tools/`)
- `api/toolsApi.ts` — Moved from `src/api/tools.ts`.
- `utils/staticToolFallback.ts` — Extracted from `ToolDetailView.tsx` lines 41–74: `buildStaticToolFallback(slug: string): ToolDetailItem | null` matching `DEFAULT_TOOLS`.
- `components/ToolCard.tsx` — Moved from `src/components/showcase/ToolCard.tsx`.
- `components/ShowcaseGrid.tsx` — Moved from `src/components/showcase/ShowcaseGrid.tsx`.
- `components/ToolFilterBar.tsx` — Extracted from `AllToolsView.tsx` lines 90–121: renders search input and horizontal scrollable tag filter buttons (`searchQuery`, `onSearchChange`, `tags`, `selectedTag`, `onSelectTag`).
- `components/ImageGallery.tsx` — Moved from `src/components/tools/ImageGallery.tsx`.
- `components/SpecTable.tsx` — Moved from `src/components/tools/SpecTable.tsx`.
- `components/ChangelogTimeline.tsx` — Moved from `src/components/tools/ChangelogTimeline.tsx`.
- `components/CommentForm.tsx` — Extracted from `CommentSection.tsx` lines 100–138: renders authenticated comment form or unauthenticated login prompt bar (`onOpenAuth`).
- `components/CommentItem.tsx` — Extracted from `CommentSection.tsx` lines 146–201: renders single comment card with timestamp, delete button for author, and inline delete confirmation.
- `components/CommentSection.tsx` — Orchestrates comment list state, `addToolComment` / `deleteToolComment` handlers, header bar, `<CommentForm />`, `<CommentItem />` list, and `<AuthModal />`.
- `components/ToolHeroMedia.tsx` — Extracted from `ToolDetailView.tsx` lines 153–179: renders primary aspect-video image (or `Package` icon placeholder) and conditional `<ImageGallery />` when `images.length > 1`.
- `components/ToolSummaryCard.tsx` — Extracted from `ToolDetailView.tsx` lines 181–200: renders tag badge, paid/free badge, `h1` title, and short description.
- `components/ToolTabs.tsx` — Extracted from `ToolDetailView.tsx` lines 18, 122–127, 202–238: exports `TabMode`, renders tab buttons and active panel (`content`, `specs`, `changelogs`, `comments`).
- `components/ToolSidebar.tsx` — Extracted from `ToolDetailView.tsx` lines 241–275: sticky sidebar with formatted price, status, `"Mua ngay"` button (`onCheckout`), and GitHub source link.
- `components/ToolCheckoutModal.tsx` — Extracted from `ToolDetailView.tsx` lines 278–334: VietQR modal (`open`, `productName`, `slug`, `unitPrice`, `onClose`).
- `views/HomeView.tsx` — Moved from `src/views/HomeView.tsx` (imports `ConwayBox` from `../../hero` and `ShowcaseGrid` from `../components/ShowcaseGrid`).
- `views/AllToolsView.tsx` — Moved from `src/views/AllToolsView.tsx`, simplified by composing `<ToolFilterBar />`, `<ToolCard />` grid, and shared `<Pagination />`.
- `views/ToolDetailView.tsx` — Moved from `src/views/ToolDetailView.tsx`, simplified to ~110 lines by using `buildStaticToolFallback`, `<ToolHeroMedia />`, `<ToolSummaryCard />`, `<ToolTabs />`, `<ToolSidebar />`, and `<ToolCheckoutModal />`.
- `index.ts` — Re-exports `HomeView`, `AllToolsView`, `ToolDetailView`.

### 4.8 Feature: `about` (`frontend/src/features/about/`)
- `views/AboutView.tsx` — Moved from `src/views/AboutView.tsx`, uses shared `<SocialIcon iconName={item.iconName} className="w-4 h-4" />`.
- `index.ts` — Re-exports `AboutView`.

## 5. Git Branch & Cleanup Strategy
1. Remove the unfinished `.worktrees/component-split` worktree (`git worktree remove --force .worktrees/component-split`), delete branch `refactor/component-split`, and remove untracked `docs/superpowers/plans/2026-11-13-component-split-refactor.md`.
2. Create and switch to a new branch from `master`: `git checkout -b refactor/frontend-feature-sliced`.
3. Commit the spec and implementation plan, execute the refactor step-by-step, and verify with `npm test` and `npm run build`.
