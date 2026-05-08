# Architecture

Detailed implementation notes split out of the README. The README now points here for everything below the user-facing summary.

---

## High level

```
┌──────────────────────────────────────────────────┐
│ React renderer (src/, MUI 7, Vite)               │
│                                                  │
│  ┌─────────────────────────┐  ┌───────────────┐  │
│  │ Client (src/api)        │  │ localMapStore │  │
│  │   RestClient ──invoke──▶│  │  (.wxml on    │  │
│  │   MockClient            │  │   disk)       │  │
│  └────────────┬────────────┘  └────────┬──────┘  │
│               │                        │         │
│               ▼                        ▼         │
│   MobilePersistenceManager   LocalFilePersistenceManager
│               (chosen by EditorScreen via MapRef)
└──────────────────────────────┬───────────────────┘
                               │
                  invoke('api_request' | fs)
                               │
┌──────────────────────────────▼───────────────────┐
│ Rust shell (src-tauri/, Tauri 2)                 │
│   api_request command   ── reqwest ─────────────▶│ wise-api / api.wisemapping.com
│   tauri-plugin-fs       ── std::fs ─────────────▶│ ~/Documents/WiseMapping/
└──────────────────────────────────────────────────┘
```

## Why a custom Rust HTTP command?

`@tauri-apps/plugin-http`'s JS wrapper internally does `new Request(input, init)`, which auto-injects the WebView's `Origin` header. The plugin then merges those auto-injected headers into our request, so `Headers.delete('Origin')` is silently reverted.

The deployed wise-api has Spring's CORS filter set to a fixed allowlist; an unknown `Origin` returns `403 Invalid CORS request`. To bypass this **without server changes**, `RestClient` calls a custom `api_request` Tauri command in [`../src-tauri/src/lib.rs`](../src-tauri/src/lib.rs) that uses `reqwest` directly with whatever headers we send.

In a regular browser (no Tauri runtime), `RestClient` falls back to platform `fetch` — at which point the browser CORS preflight kicks in and most real-server requests fail. Use the mock or the Tauri shell.

## Client interface (transport-agnostic)

[`../src/api/index.ts`](../src/api/index.ts) defines a `Client` interface mirroring the shape of `wisemapping-frontend`'s webapp client:

```ts
interface Client {
    login(auth): Promise<void>;
    logout(): Promise<void>;
    fetchAllMaps(): Promise<MapInfo[]>;
    createMap(model): Promise<number>;
    importMap(model): Promise<number>;
    loadMapXml(id): Promise<string>;
    saveMapXml(id, xml): Promise<void>;
    // ... 8 more
}
```

Two implementations:

| | File | Notes |
|---|---|---|
| Real | [`../src/api/RestClient.ts`](../src/api/RestClient.ts) | Talks to wise-api via the Rust `api_request` command. Bearer JWT from `tokenStore`. |
| Mock | [`../src/api/MockClient.ts`](../src/api/MockClient.ts) | In-memory `Map<id, xml>`. 300 ms simulated latency. Seeded with one map on boot. |

A factory in [`../src/api/index.ts`](../src/api/index.ts) picks one based on `VITE_WISEMAPPING_USE_MOCK`. Call sites import only `apiClient` from `'../api'`.

**When you add a new endpoint, update all three places**: the interface, `RestClient`, and `MockClient`. Otherwise the mock backend will throw at runtime.

## Local map store

[`../src/persistence/localMapStore.ts`](../src/persistence/localMapStore.ts) is the desktop's [`FileManager`](../../wisemapping-desktop/src/main/fileManager.ts) re-implemented on top of `@tauri-apps/plugin-fs`. One `.wxml` per map; folders are subdirectories under `BaseDirectory.Document` (= `~/Documents/WiseMapping/`). Folder metadata (id, name) lives in `localStorage` under `wisemapping.localFolders` via [`localFolders.ts`](../src/persistence/localFolders.ts). The filesystem is the source of truth for **map content and existence**; localStorage just remembers the folder structure for the sidebar.

## Persistence routing

The `@wisemapping/editor` library expects an abstract `PersistenceManager` (loadMapDom / saveMapXml / discardChanges / unlockMap). Two implementations live alongside each other:

| For | File | Backed by |
|---|---|---|
| Cloud maps | [`MobilePersistenceManager`](../src/persistence/MobilePersistenceManager.ts) | `apiClient.loadMapXml` / `saveMapXml` (REST) |
| Local maps | [`LocalFilePersistenceManager`](../src/persistence/LocalFilePersistenceManager.ts) | `localMapStore.loadMapXml` / `saveMapXml` (filesystem) |

[`EditorScreen.tsx`](../src/screens/EditorScreen.tsx) takes a discriminated [`MapRef`](../src/persistence/MapRef.ts) — `{ kind: 'cloud'; id }` or `{ kind: 'local'; folderId; mapId }` — and resolves to the right one in a single `useQuery`. We deliberately **don't** use `RESTPersistenceManager` from `@wisemapping/mindplot`: it has hardcoded URLs that go around the Client abstraction and the CORS workaround.

## Auth flow

[`../src/auth/`](../src/auth):

- `tokenStore.ts` — JWT in localStorage with subscribe/notify. **Will swap to `tauri-plugin-stronghold`** (OS keychain) — keep the get/set/clear/subscribe shape.
- `AuthContext.tsx` — `useAuth()` hook. Exposes `status`, `account`, `sessionExpired`, **`isGuest`**, `login`, `logout`, `register`, `enterGuestMode`, `exitGuestMode`. Calls `apiClient.fetchAccountInfo()` on boot to validate any saved token.
- `LoginScreen.tsx` — email + password, plus an info alert + **"Continue without account"** button for guest mode. "Create account" / "Forgot password" open the public webapp in the system browser via `@tauri-apps/plugin-opener`.
- `AuthGate.tsx` — wraps `LoginScreen` and renders a Snackbar warning when the API returns 401/403/405 from a non-auth endpoint.

In guest mode, cloud queries are `enabled: false`, cloud sidebar rows are MUI-disabled (clicking shows a Snackbar), and the create-mindmap dialog forces "Save locally" on. Logging in clears guest mode automatically.

## Analytics

[`../src/analytics/`](../src/analytics):

- `consent.ts` — three-state consent (`unknown` / `granted` / `denied`) persisted in localStorage with a version field so we can re-prompt after policy changes.
- `analytics.ts` — Google Analytics 4 wrapper using **Consent Mode v2**. Default state is "deny all"; we only flip to grant after the user opts in. Detects `navigator.doNotTrack` and bails. Detects platform via `@tauri-apps/plugin-os` (`desktop` for macOS/Windows/Linux, `mobile` for iOS/Android, `web` outside Tauri) and tags every event with `app_platform`.
- `ConsentBanner.tsx` — bottom-of-screen banner shown only when consent is `unknown` AND analytics is available. Two CTAs: Decline / Accept.
- `PrivacyDialog.tsx` — opened from the sidebar's Privacy icon. Shows the current state and lets the user grant or revoke at any time.

**Hard rules (enforced by the module, double-check before adding new tracking):**

1. **Distribution builds only.** `isAnalyticsAvailable()` returns `false` unless `import.meta.env.PROD` is true. `yarn dev` and `yarn tauri:dev` never load `gtag.js`, never show the banner, never queue events.
2. **Default deny.** Consent Mode v2 default is `analytics_storage: 'denied'`. We only `gtag('consent', 'update', { analytics_storage: 'granted' })` after the user grants.
3. **No PII.** Never pass map titles, map IDs, emails, names, or anything user-typed. Allowed shapes: short enum strings (e.g. `storage: 'cloud' | 'local'`), booleans, numbers. The screen-name parameter is one of `login | home | guest_home | editor`.
4. **DNT honored unconditionally.** `navigator.doNotTrack === '1'` short-circuits everything.
5. **Mock mode silenced.** `VITE_WISEMAPPING_USE_MOCK=true` also disables analytics so dogfooding the mock doesn't pollute production data.

The default measurement ID is **`G-RSDEJH16YM`** — the production GA4 property used by `app.wisemapping.com` (read at build time from `https://api.wisemapping.com/api/restful/app/config`). Override with `VITE_GA_MEASUREMENT_ID` in `.env`, or set it to an empty string to disable analytics for a build.

## UI: Apple Freeform aesthetic

[`../src/theme.ts`](../src/theme.ts):

- SF Pro font stack, `letterSpacing: -0.02em` on the big heading
- System-blue accent (`#0a84ff`)
- Near-black surfaces (`#1c1c1e` background, `#2c2c2e` paper)
- 16 px card radius, 8 px button radius
- **Dark mode is the default**

[`../src/screens/HomeScreen.tsx`](../src/screens/HomeScreen.tsx):

- **Wide (`md` ≥ 900 px)** — persistent 240 px left rail with two blocks: **LOCAL** (folders + add-folder button) and **CLOUD** (All Maps · Recents · Shared · Favorites). Toolbar with new / view-toggle / search. Big bold-blue title for the active section. Sidebar collapses via the `sidebar.left` icon button.
- **Narrow (`xs/sm`)** — home IS the section list (matches iPhone Freeform). Tapping a row drills into that section's grid; a back arrow returns. Same card design.
- **Drag and drop** — local card → cloud row uploads via `moveToCloudMutation`. Cloud card → folder row downloads via `saveAsLocalMutation`. Drop targets highlight in the primary color on hover.

## URLs to keep distinct

`api.wisemapping.com` is the **REST API**. `app.wisemapping.com` is the **public webapp** (Vercel-hosted), which returns `404 NOT_FOUND` for `/api/*`. They have different CORS policies and serve different content. Don't merge them.

## Vite source-tree aliases

`vite.config.ts` aliases `@wisemapping/{editor,mindplot,web2d}` to the **source files** in `../wisemapping-frontend/packages/*/src/index.ts`, not the published dist.

The packages' published dist is a UMD bundle that uses `require('react')` at runtime. Vite's ESM module loader can't handle dynamic `require()`, so importing the dist from the renderer fails with `Dynamic require of "react" is not supported` (which manifests as a blank white screen).

React, react-dom, @mui/*, and @emotion/* are also pinned to this repo's `node_modules` so the editor's source code doesn't pull duplicate copies from the frontend's `node_modules`.

This means **`../wisemapping-frontend` must be present** during dev. `yarn deps` packs the dist into `node_modules/@wisemapping/*` so type lookups and transitive deps resolve cleanly even though we don't load the dist itself.

## Project layout

```
wisemapping-mobile/
├── src/
│   ├── main.tsx               Vite entry — wraps App in QueryClientProvider + AuthProvider
│   ├── App.tsx                Theme + screen routing (gates Login, includes guest mode)
│   ├── theme.ts               MUI theme + accent palette
│   ├── env.d.ts               Module shims for @wisemapping/*
│   ├── api/                   Client interface + RestClient + MockClient + types
│   ├── auth/                  AuthContext, AuthGate, LoginScreen, tokenStore
│   ├── analytics/             consent + GA4 wrapper + ConsentBanner + PrivacyDialog
│   ├── persistence/
│   │   ├── MapRef.ts          Discriminated union: { kind: 'cloud'; id } | { kind: 'local'; folderId; mapId }
│   │   ├── MapInfoImpl.ts     Implements @wisemapping/editor::MapInfo
│   │   ├── localFolders.ts    Folder metadata (localStorage) + dir create/remove
│   │   ├── localMapStore.ts   .wxml CRUD over @tauri-apps/plugin-fs in ~/Documents/WiseMapping/
│   │   ├── MobilePersistenceManager.ts        Editor ↔ Client (cloud)
│   │   └── LocalFilePersistenceManager.ts     Editor ↔ localMapStore (local)
│   └── screens/               HomeScreen (responsive Freeform layout), EditorScreen
├── src-tauri/
│   ├── src/lib.rs             Plugin registration + custom api_request reqwest command
│   ├── tauri.conf.json        identifier com.wisemapping.mobile, window/CSP/bundle config
│   ├── capabilities/          Permission scopes (default = cross-platform; desktop = empty)
│   ├── icons/                 Generated from ../wisemapping-desktop/resources/favicon.png
│   └── gen/apple/             Xcode project (cargo tauri ios init output)
├── scripts/
│   ├── setup-local.sh         Pack @wisemapping/{web2d,mindplot,editor} from ../wisemapping-frontend
│   └── capture-screenshots.mjs  Playwright walker that produces docs/screenshots/*.png
├── docs/
│   ├── ARCHITECTURE.md        ← you are here
│   └── screenshots/           tour.gif + per-screen PNGs
├── vite.config.ts             Source-tree aliases for @wisemapping/* + optimizeDeps
├── tsconfig.json
├── package.json
├── README.md
└── CLAUDE.md                  Per-codebase guide for future Claude Code sessions
```
