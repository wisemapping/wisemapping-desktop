# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

> **POC, not production.** Proof-of-concept prototype to evaluate the
> Tauri-based replacement for the Electron desktop app. Auth in
> localStorage, no test suite, no CI, no signing — all on the roadmap.
> Don't optimize for ship-readiness; optimize for clarity of the
> architectural choices.

> Most architectural detail (Client interface, persistence routing, Vite alias trick, folder structure, analytics consent flow) now lives in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). Read it for context before making non-trivial changes; this CLAUDE.md keeps a running list of things that bit us in this codebase.

A **Tauri 2** desktop + iOS + (eventual) Android client for the [wisemapping-open-source](https://github.com/wisemapping/wisemapping-open-source) REST API. The renderer is React 19 + MUI 7 + Vite, the shell is Rust. Sister project: [`wisemapping-desktop`](../wisemapping-desktop) (Electron, **filesystem-backed**, offline). This repo is **API-backed, online**.

## Commands

```bash
yarn deps              # build + pack @wisemapping/{web2d,mindplot,editor} from ../wisemapping-frontend.
                       # SKIP_FRONTEND_BUILD=1 yarn deps  # use existing dist/ (host Node < 24)
yarn dev               # Vite at http://localhost:5173 (no Tauri shell — fast UI iteration)
yarn typecheck         # tsc --noEmit
yarn build             # typecheck + Vite production build → dist/
yarn tauri:dev         # native window + Vite + Rust hot rebuild on file change
yarn tauri:build       # platform-native installer (.dmg / .msi / .AppImage / etc.)
yarn tauri:ios:dev     # iOS Simulator (needs Xcode 16+ + cocoapods)
yarn tauri:android:dev # Android emulator (Android Studio + JDK 17 + NDK; not yet scaffolded)
```

**Mock vs real backend** — `MockClient` is the default *factory choice* in dev (matches the README's quick-start), but the runtime default flipped to `RestClient` when production wiring landed. To force one:

```bash
VITE_WISEMAPPING_USE_MOCK=true  yarn tauri:dev   # in-memory, any creds work
VITE_WISEMAPPING_USE_MOCK=false yarn tauri:dev   # hit api.wisemapping.com (requires Tauri shell — see CORS note below)
```

There is **no test runner wired** yet. When adding tests, propose a framework (vitest seems likely) before assuming one.

## Architecture

### `Client` interface in `src/api/`

The API surface is a transport-agnostic interface (mirrors `wisemapping-frontend/packages/webapp/src/classes/client/`):

- `src/api/index.ts` — `Client` interface + factory. Exports `apiClient` (singleton).
- `src/api/RestClient.ts` — real impl, talks to wise-api.
- `src/api/MockClient.ts` — in-memory state, seeded with one "Welcome" map. Persists across navigations within a single page lifetime.

Both implement `loadMapXml` / `saveMapXml` so the persistence layer doesn't care which backend is active. **Add new endpoints to all three places** (interface + Rest + Mock) or call sites break.

### HTTP transport: custom Rust command, not `tauri-plugin-http`

`RestClient` calls `invoke('api_request', { req: {...} })` defined in `src-tauri/src/lib.rs`. Reasons it's NOT `@tauri-apps/plugin-http`:

1. The plugin's JS wrapper does `new Request(input, init)` internally, which auto-injects the WebView's `Origin` header.
2. The plugin then merges `req.headers` back into ours for keys we haven't set, so `Headers.delete('Origin')` is reverted.
3. The deployed wise-api's Spring CORS filter rejects unknown `Origin` values with `403 "Invalid CORS request"`.

The custom command uses `reqwest` directly — full header control, no merge step. **Don't replace this with `tauri-plugin-http` without re-validating against api.wisemapping.com**. If running in a regular browser via `yarn dev`, `RestClient` falls back to platform `fetch`; CORS will then bite (use the mock or the Tauri shell for real-server work).

### Persistence bridge

The mindplot editor expects an abstract `PersistenceManager` (load / save / discard / unlock). `src/persistence/MobilePersistenceManager.ts` implements it by delegating to `apiClient.loadMapXml` / `saveMapXml`. **Don't use `RESTPersistenceManager` from `@wisemapping/mindplot`** — it has hardcoded `/api/restful/maps/{id}/*` URLs and would bypass the Client abstraction (and hit the CORS issue above).

### Vite source-tree aliases for `@wisemapping/*`

`vite.config.ts` aliases `@wisemapping/{editor,mindplot,web2d}` to **source files in `../wisemapping-frontend/packages/*/src/index.ts`**, not the published dist. The dist is a UMD bundle with `require('react')` calls that Vite/ESM can't load (`Dynamic require of "react" is not supported`). React, react-dom, @mui/*, @emotion/* are also pinned to `node_modules` to prevent the editor source from pulling duplicates from the frontend's node_modules.

The aliases also mean `wisemapping-frontend` must be checked out at `../wisemapping-frontend`. Run `yarn deps` to pack the packages so types and transitive deps resolve. The packed dist isn't loaded — it's there so npm's resolver finds the package.

### Auth: JWT in `tokenStore`, session-expired toast

`src/auth/tokenStore.ts` is **localStorage-backed for now**; swap target is `tauri-plugin-stronghold` (OS keychain) — keep the get/set/clear/subscribe shape. `AuthContext` fetches account info on boot, exposes `sessionExpired` flag set by `apiClient.onSessionExpired` (401/403/405 from non-auth endpoints clear the token and surface a Snackbar via `AuthGate`).

"Create account" / "Forgot password" don't exist in-app — they open `${VITE_WISEMAPPING_WEB_URL}/c/registration` in the system browser via `@tauri-apps/plugin-opener`.

### UI shell — Apple Freeform aesthetic

`src/theme.ts` defines the palette: SF Pro stack, system-blue accent (`#0a84ff`), near-black surfaces (`#1c1c1e` / `#2c2c2e`), 16px card radius. **Dark is the default mode** (matches the Freeform reference).

`HomeScreen` is responsive:
- **Wide (`md+`)**: persistent 240px left rail + main area with toolbar + grid|list view.
- **Narrow (`xs/sm`)**: home IS the section list (Boards · All · Recents · Shared · Favorites). Tap → drills into grid; back arrow returns. Mirrors iPhone Freeform's layout.

Sections are wired to real `MapInfo` data: `Recents` = last 7 days, `Shared` = `role !== 'owner'`, `Favorites` = `m.starred`.

### Two URLs to keep distinct

- `VITE_WISEMAPPING_API_URL` (default `https://api.wisemapping.com`) — the **REST API**. Used by `RestClient`.
- `VITE_WISEMAPPING_WEB_URL` (default `https://app.wisemapping.com`) — the **public webapp**. Only used for opening registration / forgot-password pages externally.

Pointing the API at `https://app.wisemapping.com` returns `404 NOT_FOUND` (it's a Vercel frontend, not the API). Don't merge them.

### Mobile-platform status

- iOS scaffolded via `cargo tauri ios init` → `src-tauri/gen/apple/wisemapping-mobile.xcodeproj`. Code signing is unset (set `APPLE_DEVELOPMENT_TEAM` env var or `bundle.iOS.developmentTeam` in `tauri.conf.json` before shipping).
- Android **not scaffolded** — `cargo tauri android init` requires Android Studio + JDK 17 + NDK. Same Rust shell will work; treat it as a separate Step 2.5.

## File-layout map (high-signal only)

```
src/
├── api/                     Client interface + Rest/Mock impls + types
├── auth/                    AuthContext, AuthGate, LoginScreen, tokenStore
├── persistence/             MapInfoImpl, MobilePersistenceManager (bridges Client to mindplot)
├── screens/                 HomeScreen (responsive Freeform layout), EditorScreen
├── theme.ts                 Palette + MUI overrides; export `accent` for icon chips
└── env.d.ts                 Module shims for @wisemapping/* (the dist/index.d.ts files declared but not actually shipped)

src-tauri/
├── src/lib.rs               Plugins (dialog, opener, os, fs/desktop) + custom api_request command via reqwest
├── tauri.conf.json          identifier com.wisemapping.mobile, dark-aware window, icon set
└── capabilities/            default.json (cross-platform), desktop.json (fs only)
```

## Analytics is gated, not optional-ish

`src/analytics/` runs Google Analytics 4 with **Consent Mode v2** and **only in distribution builds** (`import.meta.env.PROD`). `yarn dev` and `yarn tauri:dev` do not load `gtag.js`, do not show the consent banner, and `track()` is a no-op. The default measurement ID is `G-RSDEJH16YM` (the property powering `app.wisemapping.com` — sourced at runtime from `https://api.wisemapping.com/api/restful/app/config`); override with `VITE_GA_MEASUREMENT_ID`. Setting it to an empty string disables analytics entirely.

When adding events:
- Pass only short enums, booleans, numbers. **Never** map titles, IDs, emails, names, or anything user-typed. The screen-name parameter is one of `login | home | guest_home | editor`. Anything else needs a separate review.
- The platform tag (`desktop | mobile | web`) is set automatically from `@tauri-apps/plugin-os::platform()` — don't pass it manually.
- Don't import gtag elsewhere; always go through `track()` / `trackPageView()`.

## Things that are intentional / load-bearing

- **`apiClient` is constructed at module load** (in `src/api/index.ts`). Switching `VITE_WISEMAPPING_USE_MOCK` requires a fresh page load — no runtime toggle.
- **`MapCard`'s preview is a ghost letter, not a real thumbnail.** Adding mindmap thumbnails means rendering an SVG preview from the XML — non-trivial; out of scope for now.
- **Icons must be regenerated from `wisemapping-desktop/resources/favicon.png`**, not `icon.png`. The latter is 1024x1024 with the logo only in the top-left ~25% — every downsampled icon ends up tiny.
- **Don't run `git add` from a sibling repo's working directory.** Two times now commits intended for `wisemapping-mobile` landed in `wisemapping-desktop` because the shell cwd was wrong. Always `git -C /path/to/wisemapping-mobile ...` or `cd` first.
