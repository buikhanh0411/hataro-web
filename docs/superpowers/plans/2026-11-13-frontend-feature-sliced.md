# Frontend Feature-Sliced Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Refactor the entire `frontend/src/` directory into a Feature-Sliced Architecture (`src/features/*` + `src/shared/*`) on a dedicated Git branch (`refactor/frontend-feature-sliced`), splitting all large multi-purpose files into focused, single-responsibility components and custom hooks with zero UI or functional regressions.

**Architecture:** Co-locate views, components, hooks, context, and API calls inside 6 domain feature slices (`auth`, `layout`, `about`, `profile`, `hero`, `tools`) and shared primitives in `src/shared/`. Keep `src/data/`, `src/types/`, and `src/i18n/` in place so `src/data.verify.ts` (`npm test`) continues to pass unchanged.

**Tech Stack:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4, React Router v7, i18next, Lucide React, `qrcode`.

**Spec:** [`docs/superpowers/specs/2026-11-13-frontend-feature-sliced-design.md`](file:///C:/Users/hataro/Documents/hataro-web/docs/superpowers/specs/2026-11-13-frontend-feature-sliced-design.md)

## Global Constraints

- Preserve all routes (`/`, `/about`, `/tools`, `/projects`, `/login`, `/login/callback`, `/user-profile`, `/tools/:slug`, `/products/:slug`, `*`), DOM structure, and Tailwind classes.
- Preserve all `localStorage` keys (`hataro_theme`, `hataro_token`, `hataro_user`, `hataro_profile`, `hataro_provider`) and custom event `hataro-auth`.
- Preserve `src/data/tools.ts`, `src/data/social.ts`, `src/data/logoMatrix.ts`, `src/types/index.ts`, and `src/i18n/index.ts`.
- Remove legacy directories (`src/views/`, `src/components/`, `src/api/`, `src/context/`, `src/utils/`) once `App.tsx` is wired to `src/features/*`.
- Both `cd frontend && npm test` and `cd frontend && npm run build` (`tsc -b && vite build`) must pass with zero errors.

## Review Focus

1. **SocialIcon color parity:** `Footer` colors Facebook (`text-[var(--accent)]`) and Mail (`text-red-500`), whereas `AboutView` uses `currentColor` for all icons — `SocialIcon` must support `colorize?: boolean`.
2. **Conway animation cleanup on redirect cancel:** `useConwaySimulation` and `useQrRedirect` must share `activeAnimCancelRef` so cancelling a 10s QR redirect stops any active `requestAnimationFrame` loop before dispersing particles.
3. **Static showcase fallback in `ToolDetailView`:** Clicking a static showcase tool whose slug is not in the backend DB must still fall back to `buildStaticToolFallback(slug)` using `DEFAULT_TOOLS`.
4. **Comment 401 session expiry handling:** Both `addToolComment` and `deleteToolComment` in `CommentSection` must call `logout()` when catching `ApiError` with `status === 401`.
5. **Outside-click & Escape handling in `UserMenu`:** `UserMenu` must close on `mousedown`/`touchoutside` and `Escape` key press without leaking listeners when closed.

---

### Task 1: Git Cleanup, Branch Setup, and `src/shared` Foundation

**Files:**
- Delete: `docs/superpowers/plans/2026-11-13-component-split-refactor.md`
- Create: `frontend/src/shared/api/client.ts`
- Create: `frontend/src/shared/utils/text.ts`
- Create: `frontend/src/shared/components/SocialIcon.tsx`
- Create: `frontend/src/shared/components/Pagination.tsx`

**Interfaces:**
- Produces:
  - `API_BASE_URL: string`, `ApiError`, `getJson<T>`, `postJson<T>`, `patchJson<T>`, `deleteRequest` in `frontend/src/shared/api/client.ts`
  - `toTitleCase(value: string): string` in `frontend/src/shared/utils/text.ts`
  - `SocialIcon: React.FC<{ iconName: 'github' | 'facebook' | 'mail'; className?: string; colorize?: boolean }>` in `frontend/src/shared/components/SocialIcon.tsx`
  - `Pagination: React.FC<{ page: number; totalPages: number; onPageChange: (nextPage: number) => void }>` in `frontend/src/shared/components/Pagination.tsx`

- [x] **Step 1: Clean up old worktree/branch and create `refactor/frontend-feature-sliced`**
  Run:
  ```powershell
  git worktree remove --force .worktrees/component-split
  git branch -D refactor/component-split
  Remove-Item -Force docs/superpowers/plans/2026-11-13-component-split-refactor.md -ErrorAction SilentlyContinue
  git checkout -b refactor/frontend-feature-sliced
  ```
  Expected: Switched to a new branch `'refactor/frontend-feature-sliced'`.

- [x] **Step 2: Create `frontend/src/shared/api/client.ts` and `frontend/src/shared/utils/text.ts`**
  Copy exact implementation from `frontend/src/api/client.ts` to `frontend/src/shared/api/client.ts` and `frontend/src/utils/text.ts` to `frontend/src/shared/utils/text.ts`.

- [x] **Step 3: Create `frontend/src/shared/components/SocialIcon.tsx`**
  Implement `SocialIcon({ iconName, className = 'w-4 h-4', colorize = false })` rendering the exact GitHub, Facebook (`colorize ? 'text-[var(--accent)]' : ''`), and Mail (`colorize ? 'text-red-500' : ''`) SVGs from `AboutView.tsx` and `Footer.tsx`.

- [x] **Step 4: Create `frontend/src/shared/components/Pagination.tsx`**
  Implement `Pagination({ page, totalPages, onPageChange })` returning `null` when `totalPages <= 1`, otherwise rendering the prev/next `ChevronLeft`/`ChevronRight` pagination controls from `AllToolsView.tsx` lines 139–163.

- [x] **Step 5: Verify TypeScript compilation**
  Run: `cd frontend && npm run build`
  Expected: PASS with zero errors.

- [x] **Step 6: Commit**
  ```powershell
  git add docs/superpowers/specs/2026-11-13-frontend-feature-sliced-design.md docs/superpowers/plans/2026-11-13-frontend-feature-sliced.md frontend/src/shared
  git commit -m "refactor(frontend): add shared module and feature-sliced spec/plan"
  ```

---

### Task 2: Feature Slice `auth` (`src/features/auth`)

**Files:**
- Create: `frontend/src/features/auth/utils/authStorage.ts`
- Create: `frontend/src/features/auth/api/authApi.ts`
- Create: `frontend/src/features/auth/context/AuthContext.tsx`
- Create: `frontend/src/features/auth/components/SocialAuthButtons.tsx`
- Create: `frontend/src/features/auth/components/AuthForm.tsx`
- Create: `frontend/src/features/auth/components/AuthModal.tsx`
- Create: `frontend/src/features/auth/views/AuthView.tsx`
- Create: `frontend/src/features/auth/views/SocialCallbackView.tsx`
- Create: `frontend/src/features/auth/index.ts`

**Interfaces:**
- Consumes: `API_BASE_URL`, `getJson`, `postJson`, `patchJson` from `src/shared/api/client`
- Produces (via `src/features/auth/index.ts`):
  - `AuthProvider`, `useAuth`, `emitAuthChange`
  - `AuthForm`, `AuthModal`, `AuthView`, `SocialCallbackView`
  - `fetchMe`, `updateMe`, `loginRequest`, `registerRequest`, `socialLoginUrl`, `exchangeSocialCode`
  - Types: `HataroProfile`, `AuthProviderType` (`'password' | 'google' | 'github'`), `ProfileUpdatePayload`, `RegisterPayload`, `AuthTokens`

- [x] **Step 1: Create `utils/authStorage.ts`, `api/authApi.ts`, and `context/AuthContext.tsx`**
  Move `src/utils/auth.ts` -> `src/features/auth/utils/authStorage.ts`, `src/api/auth.ts` -> `src/features/auth/api/authApi.ts` (importing from `../../../shared/api/client` and `../utils/authStorage`), and `src/context/AuthContext.tsx` -> `src/features/auth/context/AuthContext.tsx`.

- [x] **Step 2: Split `AuthForm` into `SocialAuthButtons.tsx` and `AuthForm.tsx`, plus `AuthModal.tsx`**
  - `components/SocialAuthButtons.tsx`: renders the `"hoặc"` divider and `['google', 'github']` redirect buttons using `socialLoginUrl(provider)`.
  - `components/AuthForm.tsx`: login/register tabs, form inputs, submit handler, and `<SocialAuthButtons />`.
  - `components/AuthModal.tsx`: modal wrapper around `<AuthForm />`.

- [x] **Step 3: Create `views/AuthView.tsx`, `views/SocialCallbackView.tsx`, and `index.ts`**
  Move `AuthView` and `SocialCallbackView` to `src/features/auth/views/` and re-export the feature's public API from `src/features/auth/index.ts`.

- [x] **Step 4: Verify build**
  Run: `cd frontend && npm run build`
  Expected: PASS with zero errors.

- [x] **Step 5: Commit**
  ```powershell
  git add frontend/src/features/auth
  git commit -m "refactor(frontend): extract auth feature slice and split SocialAuthButtons"
  ```

---

### Task 3: Feature Slices `layout` (`src/features/layout`) and `about` (`src/features/about`)

**Files:**
- Create: `frontend/src/features/layout/components/ProviderLogo.tsx`
- Create: `frontend/src/features/layout/components/DesktopNav.tsx`
- Create: `frontend/src/features/layout/components/MobileMenu.tsx`
- Create: `frontend/src/features/layout/components/UserMenu.tsx`
- Create: `frontend/src/features/layout/components/Header.tsx`
- Create: `frontend/src/features/layout/components/Footer.tsx`
- Create: `frontend/src/features/layout/index.ts`
- Create: `frontend/src/features/about/views/AboutView.tsx`
- Create: `frontend/src/features/about/index.ts`

**Interfaces:**
- Consumes: `useAuth`, `AuthProviderType` from `src/features/auth`; `SocialIcon` from `src/shared/components/SocialIcon`
- Produces:
  - `Header`, `Footer`, `ProviderLogo` from `src/features/layout`
  - `AboutView` from `src/features/about`

- [x] **Step 1: Create `ProviderLogo.tsx`, `DesktopNav.tsx`, `MobileMenu.tsx`, `UserMenu.tsx`, and `Header.tsx`**
  - `ProviderLogo.tsx`: renders Google/GitHub SVG or `UserIcon` based on `provider?: AuthProviderType`.
  - `DesktopNav.tsx`: exports `NavItem`, `NAV_ITEMS`, and `DesktopNav({ items, isActive, onNavClick })`.
  - `MobileMenu.tsx`: exports `MobileMenu({ items, isActive, onNavClick })`.
  - `UserMenu.tsx`: exports `UserMenu({ theme, onToggleTheme })` with outside-click/Escape handling, avatar/dropdown, or `LogIn` button.
  - `Header.tsx`: composes brand `<Link>`, `<DesktopNav />`, `<UserMenu />`, standalone theme toggle, mobile menu button, and conditional `<MobileMenu />`.

- [x] **Step 2: Create `Footer.tsx`, `layout/index.ts`, `AboutView.tsx`, and `about/index.ts`**
  - `Footer.tsx`: renders copyright and `SOCIAL_CONTACTS` links with `<SocialIcon iconName={item.iconName} className="w-3.5 h-3.5" colorize />`.
  - `AboutView.tsx`: renders bio and `SOCIAL_CONTACTS` links with `<SocialIcon iconName={item.iconName} className="w-4 h-4" />`.
  - Export via `src/features/layout/index.ts` and `src/features/about/index.ts`.

- [x] **Step 3: Verify build**
  Run: `cd frontend && npm run build`
  Expected: PASS with zero errors.

- [x] **Step 4: Commit**
  ```powershell
  git add frontend/src/features/layout frontend/src/features/about
  git commit -m "refactor(frontend): extract layout and about feature slices"
  ```

---

### Task 4: Feature Slice `profile` (`src/features/profile`)

**Files:**
- Create: `frontend/src/features/profile/components/ProfileHeader.tsx`
- Create: `frontend/src/features/profile/components/ProfileInfoList.tsx`
- Create: `frontend/src/features/profile/components/ProfileEditForm.tsx`
- Create: `frontend/src/features/profile/views/UserProfileView.tsx`
- Create: `frontend/src/features/profile/index.ts`

**Interfaces:**
- Consumes: `useAuth`, `fetchMe`, `updateMe`, `emitAuthChange`, `HataroProfile`, `ProfileUpdatePayload`, `AuthProviderType` from `src/features/auth`; `ProviderLogo` from `src/features/layout`
- Produces: `UserProfileView` from `src/features/profile`

- [x] **Step 1: Create `ProfileHeader.tsx`, `ProfileInfoList.tsx`, and `ProfileEditForm.tsx`**
  - `ProfileHeader({ profile, provider })`: manages `avatarFailed` state and renders avatar/provider logo, display name, and `@username`.
  - `ProfileInfoList({ profile, provider })`: renders the 6 profile metadata rows (`GENDER_LABELS` mapping) and the `"Đăng nhập qua"` footer row.
  - `ProfileEditForm({ profile, token })`: manages `form` state (`display_name`, `avatar_url`, `bio`), `saving`, `message`, calls `updateMe(token, payload)`, updates `hataro_profile` in `localStorage`, and triggers `emitAuthChange()`.

- [x] **Step 2: Create `UserProfileView.tsx` and `profile/index.ts`**
  - `UserProfileView`: runs `fetchMe(token)` effect on mount, renders login prompt card when `!profile`, otherwise composes `<ProfileHeader />`, `<ProfileInfoList />`, and `<ProfileEditForm />`.

- [x] **Step 3: Verify build**
  Run: `cd frontend && npm run build`
  Expected: PASS with zero errors.

- [x] **Step 4: Commit**
  ```powershell
  git add frontend/src/features/profile
  git commit -m "refactor(frontend): extract profile feature slice into focused subcomponents"
  ```

---

### Task 5: Feature Slice `hero` (`src/features/hero`)

**Files:**
- Create: `frontend/src/features/hero/constants/conwayConstants.ts`
- Create: `frontend/src/features/hero/hooks/useConwaySimulation.ts`
- Create: `frontend/src/features/hero/hooks/useQrRedirect.ts`
- Create: `frontend/src/features/hero/components/RedirectBanner.tsx`
- Create: `frontend/src/features/hero/components/ConwayBox.tsx`
- Create: `frontend/src/features/hero/index.ts`

**Interfaces:**
- Consumes: `getLogoMatrix`, `LOGO_GRID_SIZE` from `src/data/logoMatrix`; `QRCode` from `qrcode`
- Produces: `ConwayBox` from `src/features/hero`

- [x] **Step 1: Create `constants/conwayConstants.ts` and `components/RedirectBanner.tsx`**
  - `conwayConstants.ts`: exports `GRID_SIZE`, `CELL_SIZE`, `Particle`, `RedirectTarget`, `ConwayBoxProps`, `DisplayMode`, `R_PENTOMINO`, `ACORN`, `GLIDER`, `LWSS`, and `spawnPattern`.
  - `RedirectBanner.tsx`: exports `RedirectBanner({ url, countdown, onCancel })` rendering the 10s countdown banner and external link.

- [x] **Step 2: Create `hooks/useConwaySimulation.ts` and `hooks/useQrRedirect.ts`**
  - `useConwaySimulation`: encapsulates theme colors memo, `seedRandom`, `drawConway`, `drawLogoGrid`, `animateSwarm`, anti-oscillator Conway loop, and `handleToggleMode`.
  - `useQrRedirect`: encapsulates `countdown` state, `createOptimalQR`, QR particle swarm transition, 10s interval timer (`window.open`), and `handleSmoothCancelRedirect`.

- [x] **Step 3: Create `components/ConwayBox.tsx` and `hero/index.ts`**
  - `ConwayBox.tsx`: wires `canvasRef`, `gridRef`, pointer drawing handlers, `useConwaySimulation`, `useQrRedirect`, canvas + mode badge, and `<RedirectBanner />`.

- [x] **Step 4: Verify build**
  Run: `cd frontend && npm run build`
  Expected: PASS with zero errors.

- [x] **Step 5: Commit**
  ```powershell
  git add frontend/src/features/hero
  git commit -m "refactor(frontend): extract hero feature slice with Conway and QR hooks"
  ```

---

### Task 6: Feature Slice `tools` (`src/features/tools`)

**Files:**
- Create: `frontend/src/features/tools/api/toolsApi.ts`
- Create: `frontend/src/features/tools/utils/staticToolFallback.ts`
- Create: `frontend/src/features/tools/components/ToolCard.tsx`
- Create: `frontend/src/features/tools/components/ShowcaseGrid.tsx`
- Create: `frontend/src/features/tools/components/ToolFilterBar.tsx`
- Create: `frontend/src/features/tools/components/ImageGallery.tsx`
- Create: `frontend/src/features/tools/components/SpecTable.tsx`
- Create: `frontend/src/features/tools/components/ChangelogTimeline.tsx`
- Create: `frontend/src/features/tools/components/CommentForm.tsx`
- Create: `frontend/src/features/tools/components/CommentItem.tsx`
- Create: `frontend/src/features/tools/components/CommentSection.tsx`
- Create: `frontend/src/features/tools/components/ToolHeroMedia.tsx`
- Create: `frontend/src/features/tools/components/ToolSummaryCard.tsx`
- Create: `frontend/src/features/tools/components/ToolTabs.tsx`
- Create: `frontend/src/features/tools/components/ToolSidebar.tsx`
- Create: `frontend/src/features/tools/components/ToolCheckoutModal.tsx`
- Create: `frontend/src/features/tools/views/HomeView.tsx`
- Create: `frontend/src/features/tools/views/AllToolsView.tsx`
- Create: `frontend/src/features/tools/views/ToolDetailView.tsx`
- Create: `frontend/src/features/tools/index.ts`

**Interfaces:**
- Consumes: `ConwayBox` from `src/features/hero`; `useAuth`, `AuthModal` from `src/features/auth`; `Pagination` from `src/shared/components/Pagination`; `toTitleCase` from `src/shared/utils/text`; `ApiError` from `src/shared/api/client`
- Produces: `HomeView`, `AllToolsView`, `ToolDetailView` from `src/features/tools`

- [x] **Step 1: Create `api/toolsApi.ts`, `utils/staticToolFallback.ts`, `ToolCard.tsx`, `ShowcaseGrid.tsx`, and `ToolFilterBar.tsx`**
  - Move `src/api/tools.ts` -> `src/features/tools/api/toolsApi.ts`.
  - Extract static showcase fallback builder into `src/features/tools/utils/staticToolFallback.ts`.
  - Move `ToolCard.tsx` and `ShowcaseGrid.tsx`, and extract `ToolFilterBar.tsx` (`searchQuery`, `onSearchChange`, `tags`, `selectedTag`, `onSelectTag`).

- [x] **Step 2: Create `ImageGallery.tsx`, `SpecTable.tsx`, `ChangelogTimeline.tsx`, `CommentForm.tsx`, `CommentItem.tsx`, and `CommentSection.tsx`**
  - Move `ImageGallery.tsx`, `SpecTable.tsx`, `ChangelogTimeline.tsx`.
  - Split `CommentSection` into `CommentForm.tsx` (textarea form or login prompt), `CommentItem.tsx` (comment card + inline delete confirmation), and `CommentSection.tsx`.

- [x] **Step 3: Create `ToolHeroMedia.tsx`, `ToolSummaryCard.tsx`, `ToolTabs.tsx`, `ToolSidebar.tsx`, and `ToolCheckoutModal.tsx`**
  - Extract each section of `ToolDetailView` into its dedicated component with exact Tailwind classes and behavior.

- [x] **Step 4: Create `views/HomeView.tsx`, `views/AllToolsView.tsx`, `views/ToolDetailView.tsx`, and `tools/index.ts`**
  - Compose the extracted components inside each view and export `HomeView`, `AllToolsView`, `ToolDetailView` from `src/features/tools/index.ts`.

- [x] **Step 5: Verify build**
  Run: `cd frontend && npm run build`
  Expected: PASS with zero errors.

- [x] **Step 6: Commit**
  ```powershell
  git add frontend/src/features/tools
  git commit -m "refactor(frontend): extract tools feature slice and split detail/catalog/comment components"
  ```

---

### Task 7: Wire `App.tsx`, Remove Legacy Directories, and Verify

**Files:**
- Modify: `frontend/src/App.tsx`
- Delete: `frontend/src/views/`
- Delete: `frontend/src/components/`
- Delete: `frontend/src/api/`
- Delete: `frontend/src/context/`
- Delete: `frontend/src/utils/`

**Interfaces:**
- Consumes: `Header`, `Footer` from `./features/layout`; `AuthProvider`, `AuthView`, `SocialCallbackView` from `./features/auth`; `HomeView`, `AllToolsView`, `ToolDetailView` from `./features/tools`; `AboutView` from `./features/about`; `UserProfileView` from `./features/profile`

- [x] **Step 1: Update `frontend/src/App.tsx` imports to use `src/features/*`**
  Update eager and `lazy()` imports in `App.tsx` to point to `./features/layout`, `./features/auth`, `./features/tools`, `./features/about`, and `./features/profile`.

- [x] **Step 2: Delete legacy directories**
  Remove `frontend/src/views`, `frontend/src/components`, `frontend/src/api`, `frontend/src/context`, and `frontend/src/utils`.

- [x] **Step 3: Run data verification test and production build**
  Run: `cd frontend && npm test && npm run build`
  Expected: Both `npm test` (`🎉 All data integrity checks passed!`) and `npm run build` (`tsc -b && vite build`) succeed with zero errors.

- [x] **Step 4: Commit**
  ```powershell
  git add -A frontend/src
  git commit -m "refactor(frontend): wire App to feature slices and remove legacy folders"
  ```
