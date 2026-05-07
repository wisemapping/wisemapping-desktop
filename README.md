# WiseMapping Mobile

> **Status: Proof of concept.** Exploratory prototype, not production-ready. Auth still uses localStorage instead of the OS keychain, there's no test suite, no CI, packaging/code-signing is unconfigured, and several UX flows are stub-quality. Architecture, error handling, and security posture will all change before any release. Use it to evaluate feasibility, not to ship to users.

A cross-platform mind-mapping client for the [WiseMapping](https://www.wisemapping.com) cloud, built on **Tauri 2**.

One Rust shell. One React renderer. Five targets: macOS, Windows, Linux, iOS, Android.

The cloud-connected sibling of [`wisemapping-desktop`](../wisemapping-desktop) — which writes mind-maps to the local filesystem and never talks to a server. **This repo does both:** it talks to the [wisemapping-open-source](https://github.com/wisemapping/wisemapping-open-source) REST API for cloud sync, and it stores local-only mindmaps as `.wxml` files under `~/Documents/WiseMapping/`.

---

## Screenshots

> Files live in [`docs/screenshots/`](./docs/screenshots/) — see that folder's [README](./docs/screenshots/README.md) for capture instructions if any of these images are missing locally.

### Login

|  |  |
|---|---|
| ![Login screen with Continue without account](./docs/screenshots/01-login.png) | Email + password sign-in. The info panel below explains guest mode; **Continue without account** drops you straight into the app with cloud features disabled. |

### Home

|  |  |
|---|---|
| ![Cloud section with sidebar](./docs/screenshots/02-home-cloud.png) | LOCAL / CLOUD sidebar, big bold-blue title for the active section, Freeform-style cards with a ghost-letter preview. |
| ![Local folder view](./docs/screenshots/03-home-local.png) | A user folder selected — same card grid, sourced from `.wxml` files on disk under `~/Documents/WiseMapping/`. |
| ![Phone drill-down](./docs/screenshots/07-drill-down-phone.png) | Narrow viewport — home becomes a Boards list. Tap a row to drill into its grid, back arrow returns. |

### Create mindmap

|  |  |
|---|---|
| ![New mindmap dialog](./docs/screenshots/04-create-dialog.png) | Name + optional description + **Save locally** checkbox + folder picker. The checkbox pre-toggles based on the active sidebar selection (folder = on, cloud section = off). Guests get it forced on + disabled. |

### Editor & drag-and-drop

|  |  |
|---|---|
| ![Editor](./docs/screenshots/05-editor.png) | `@wisemapping/editor` mounted with a `MobilePersistenceManager` (cloud) or `LocalFilePersistenceManager` (local), chosen by `MapRef`. |
| ![Drag a card from local to cloud](./docs/screenshots/06-drag-and-drop.png) | Local card → cloud row uploads via `apiClient.importMap`. Cloud card → folder row downloads via `loadMapXml` + `localMapStore.createMap`. Drop targets highlight in primary color. |

---

## What's implemented vs. pending

### Implemented

**Auth**
- Email + password login against `api.wisemapping.com` (custom Rust HTTP command bypasses CORS)
- "Continue without account" / **guest mode** — disables cloud features, keeps local fully usable
- Session-expired Snackbar (401/403/405 from any non-auth endpoint signs the user out)
- "Create account" / "Forgot password" open the public webapp in the system browser

**Cloud maps**
- Browse, create (with name + description), delete
- Sections: All Maps · Recents (last 7 days) · Shared (`role !== 'owner'`) · Favorites (`m.starred`) — wired to real `MapInfo` data
- Open in editor; autosave through a custom `PersistenceManager` over the Client interface
- Mock backend (`VITE_WISEMAPPING_USE_MOCK=true`) for offline UI iteration

**Local maps (offline)**
- One `.wxml` file per map under `~/Documents/WiseMapping/<folderId>/<mapId>.wxml` — discoverable from Finder / Explorer / Files.app
- User-created folders (sidebar LOCAL section); seed folder "My Maps" on first boot
- Per-folder map counts that update live as you create / delete / move
- Open / edit / autosave through a separate `LocalFilePersistenceManager`
- Title extracted from the central topic on every read (matches desktop's `FileManager`)

**Cross-storage moves**
- **Move to cloud** — context-menu action on a local card. Reads the .wxml, calls `apiClient.importMap`, deletes the local file
- **Save as local** — drop a cloud card on a local folder in the sidebar. Downloads the XML, creates a local file
- **Drag and drop** — both directions, with HTML5 dataTransfer (`application/x-wisemapping-map`). Drop targets highlight on hover

**UI**
- Apple-Freeform-style: SF Pro stack, system-blue accent, near-black surfaces, 16 px card radius
- Dark mode default; light/dark toggle in the sidebar
- Collapsible sidebar with toggle button (matches Freeform's `sidebar.left`)
- Responsive: persistent rail on `md+`, drill-down on `xs/sm`
- Two-block sidebar layout — **LOCAL** with "Add folder" button + folder list, **CLOUD** with the four sections
- Snackbar feedback on every mutation (create / delete / move / save-as-local)
- "+ New mindmap" dialog with **name + description + Save locally checkbox + folder selector** (defaults preselect based on the active sidebar selection)

**Tauri shell**
- Custom Rust `api_request` command via `reqwest` for HTTP (sidesteps CORS without a server change)
- Plugins: `dialog`, `opener`, `os`, `fs` (filesystem scope on `$DOCUMENT/**`)
- iOS scaffold via `cargo tauri ios init` — Simulator runs without signing
- Icons regenerated from `wisemapping-desktop/resources/favicon.png`

### Pending

| Area | Item | Notes |
|---|---|---|
| Auth | Google / Facebook OAuth | Phase 2. Uses `tauri-plugin-deep-link` + a `wisemapping://callback` URL scheme |
| Auth | Keychain-backed JWT | Swap `tokenStore`'s localStorage for `tauri-plugin-stronghold` (or `keyring`) |
| Auth | Skip CORS by extending the wise-api allowlist | Server-side fix; client workaround in place |
| Maps | Rename | Cloud `apiClient.renameMap` is wired but no UI |
| Maps | Star / unstar | `apiClient.updateStarred` wired; no UI button |
| Maps | Sharing, labels, history | Wise-api endpoints exist; no UI |
| Maps | Real card thumbnails | Cards show a ghost-letter initial; SVG-from-XML preview is the upgrade |
| Maps | Offline editing of cloud maps | Local store of unsynced XML + reconcile on reconnect |
| Maps | Move-to-local context menu on cloud cards | Currently only via drag-and-drop |
| Local | Folder rename | Add icon in the row; `localFolders.rename` already exists |
| Local | Folder reordering | New on the to-do |
| Local | Description for local maps | Dialog accepts it but local store ignores it; sidecar JSON or wxml note |
| Mobile | Android scaffolding | `cargo tauri android init` once toolchain is installed |
| Mobile | Code signing for iOS device builds | Set `APPLE_DEVELOPMENT_TEAM` |
| Tests | Any tests at all | vitest for the Client implementations + Tauri-driver smoke test |
| Build | CI pipeline | GitHub Actions matrix — none yet |
| Packaging | Notarization (macOS), MSI signing (Windows) | Standard wiring once we ship |
| UX | Empty-state copy + first-run tour | Generic placeholders today |
| UX | Search across LOCAL too | Currently the search box only filters the active section |

---

## Prerequisites

| Need | For |
|---|---|
| Node ≥ 20 | Renderer build |
| Rust toolchain via [rustup](https://rustup.rs) | Tauri shell |
| `cargo install tauri-cli@^2` | `yarn tauri:*` commands |
| `wisemapping-frontend` checked out at `../wisemapping-frontend` | Source-aliased `@wisemapping/{editor,mindplot,web2d}` |

Optional, only if you target the matching platform:

| Need | For |
|---|---|
| Xcode 16+, Apple Developer account, `brew install cocoapods` | iOS build |
| Android Studio + JDK 17 + Android SDK + NDK r25+ | Android build (not yet scaffolded) |

`wisemapping-frontend` requires Node 24 to build from source. If you're on Node 22, build the frontend once on a Node 24 machine then run `SKIP_FRONTEND_BUILD=1 yarn deps` to skip the rebuild.

---

## Quick start

```bash
git clone https://github.com/wisemapping/wisemapping-mobile.git
cd wisemapping-mobile

cp .env.example .env       # tweak URLs if you self-host
yarn install
yarn deps                  # pack @wisemapping/{web2d,mindplot,editor} from ../wisemapping-frontend
yarn tauri:dev             # native window, hot-reload renderer + Rust shell
```

Want browser-only iteration with no native shell?

```bash
yarn dev                   # http://localhost:5173
```

The renderer runs in a regular browser, but **two things break:**
- Real API calls — CORS preflight blocks them. Use the mock or run `tauri:dev`.
- Local maps — `@tauri-apps/plugin-fs` requires the Tauri runtime; fs ops will throw.

---

## Configuration

All env vars are read at startup, so changes need a restart.

| Var | Default | Purpose |
|---|---|---|
| `VITE_WISEMAPPING_API_URL` | `https://api.wisemapping.com` | REST API root. Set to `http://localhost:8080` to hit a local wise-api. |
| `VITE_WISEMAPPING_WEB_URL` | `https://app.wisemapping.com` | Public webapp URL. Used to open registration / forgot-password pages externally. |
| `VITE_WISEMAPPING_USE_MOCK` | `false` | Set to `true` to use the in-memory `MockClient` instead of the real backend. Any email/password works; one "Welcome" map is seeded. |

### Mock mode

```bash
VITE_WISEMAPPING_USE_MOCK=true yarn tauri:dev
```

300 ms of fake latency, in-memory persistence (resets on reload), no network. Useful for UI work and tests.

### Pointing at a local backend

```bash
VITE_WISEMAPPING_API_URL=http://localhost:8080 yarn tauri:dev
```

The custom `api_request` command in Rust hits whatever URL the renderer passes — no allowlist to edit.

---

## Architecture

### High level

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

### Why a custom Rust HTTP command?

`@tauri-apps/plugin-http`'s JS wrapper internally does `new Request(input, init)`, which auto-injects the WebView's `Origin` header. The plugin then merges those auto-injected headers into our request, so `Headers.delete('Origin')` is silently reverted.

The deployed wise-api has Spring's CORS filter set to a fixed allowlist; an unknown `Origin` returns `403 Invalid CORS request`. To bypass this **without server changes**, `RestClient` calls a custom `api_request` Tauri command in [`src-tauri/src/lib.rs`](./src-tauri/src/lib.rs) that uses `reqwest` directly with whatever headers we send.

In a regular browser (no Tauri runtime), `RestClient` falls back to platform `fetch` — at which point the browser CORS preflight kicks in and most real-server requests fail. Use the mock or the Tauri shell.

### Client interface (transport-agnostic)

[`src/api/index.ts`](./src/api/index.ts) defines a `Client` interface mirroring the shape of `wisemapping-frontend`'s webapp client:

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
| Real | [`RestClient.ts`](./src/api/RestClient.ts) | Talks to wise-api via the Rust `api_request` command. Bearer JWT from `tokenStore`. |
| Mock | [`MockClient.ts`](./src/api/MockClient.ts) | In-memory `Map<id, xml>`. 300 ms simulated latency. Seeded with one map on boot. |

A factory in [`src/api/index.ts`](./src/api/index.ts) picks one based on `VITE_WISEMAPPING_USE_MOCK`. Call sites import only `apiClient` from `'../api'`.

**When you add a new endpoint, update all three places**: the interface, `RestClient`, and `MockClient`. Otherwise the mock backend will throw at runtime.

### Local map store

[`src/persistence/localMapStore.ts`](./src/persistence/localMapStore.ts) is the desktop's [`FileManager`](../wisemapping-desktop/src/main/fileManager.ts) re-implemented on top of `@tauri-apps/plugin-fs`. One `.wxml` per map; folders are subdirectories under `BaseDirectory.Document` (= `~/Documents/WiseMapping/`). Folder metadata (id, name) lives in `localStorage` under `wisemapping.localFolders` via [`localFolders.ts`](./src/persistence/localFolders.ts). The filesystem is the source of truth for **map content and existence**; localStorage just remembers the folder structure for the sidebar.

### Persistence routing

The `@wisemapping/editor` library expects an abstract `PersistenceManager` (loadMapDom / saveMapXml / discardChanges / unlockMap). Two implementations live alongside each other:

| For | File | Backed by |
|---|---|---|
| Cloud maps | [`MobilePersistenceManager`](./src/persistence/MobilePersistenceManager.ts) | `apiClient.loadMapXml` / `saveMapXml` (REST) |
| Local maps | [`LocalFilePersistenceManager`](./src/persistence/LocalFilePersistenceManager.ts) | `localMapStore.loadMapXml` / `saveMapXml` (filesystem) |

[`EditorScreen.tsx`](./src/screens/EditorScreen.tsx) takes a discriminated [`MapRef`](./src/persistence/MapRef.ts) — `{ kind: 'cloud'; id }` or `{ kind: 'local'; folderId; mapId }` — and resolves to the right one in a single `useQuery`. We deliberately **don't** use `RESTPersistenceManager` from `@wisemapping/mindplot`: it has hardcoded URLs that go around the Client abstraction and the CORS workaround.

### Auth flow

[`src/auth/`](./src/auth):

- `tokenStore.ts` — JWT in localStorage with subscribe/notify. **Will swap to `tauri-plugin-stronghold`** (OS keychain) — keep the get/set/clear/subscribe shape.
- `AuthContext.tsx` — `useAuth()` hook. Exposes `status`, `account`, `sessionExpired`, **`isGuest`**, `login`, `logout`, `register`, `enterGuestMode`, `exitGuestMode`. Calls `apiClient.fetchAccountInfo()` on boot to validate any saved token.
- `LoginScreen.tsx` — email + password, plus an info alert + **"Continue without account"** button for guest mode. "Create account" / "Forgot password" open the public webapp in the system browser via `@tauri-apps/plugin-opener`.
- `AuthGate.tsx` — wraps `LoginScreen` and renders a Snackbar warning when the API returns 401/403/405 from a non-auth endpoint.

In guest mode, cloud queries are `enabled: false`, cloud sidebar rows are MUI-disabled (clicking shows a Snackbar), and the create-mindmap dialog forces "Save locally" on. Logging in clears guest mode automatically.

### UI: Apple Freeform aesthetic

[`src/theme.ts`](./src/theme.ts):

- SF Pro font stack, `letterSpacing: -0.02em` on the big heading
- System-blue accent (`#0a84ff`)
- Near-black surfaces (`#1c1c1e` background, `#2c2c2e` paper)
- 16 px card radius, 8 px button radius
- **Dark mode is the default**

[`HomeScreen.tsx`](./src/screens/HomeScreen.tsx):

- **Wide (`md` ≥ 900 px)** — persistent 240 px left rail with two blocks: **LOCAL** (folders + add-folder button) and **CLOUD** (All Maps · Recents · Shared · Favorites). Toolbar with new / view-toggle / search. Big bold-blue title for the active section. Sidebar collapses via the `sidebar.left` icon button.
- **Narrow (`xs/sm`)** — home IS the section list (matches iPhone Freeform). Tapping a row drills into that section's grid; a back arrow returns. Same card design.
- **Drag and drop** — local card → cloud row uploads via `moveToCloudMutation`. Cloud card → folder row downloads via `saveAsLocalMutation`. Drop targets highlight in the primary color on hover.

### URLs to keep distinct

`api.wisemapping.com` is the **REST API**. `app.wisemapping.com` is the **public webapp** (Vercel-hosted), which returns `404 NOT_FOUND` for `/api/*`. They have different CORS policies and serve different content. Don't merge them.

---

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
│   └── setup-local.sh         Pack @wisemapping/{web2d,mindplot,editor} from ../wisemapping-frontend
├── vite.config.ts             Source-tree aliases for @wisemapping/* + optimizeDeps
├── tsconfig.json
├── package.json
├── README.md                  ← you are here
└── CLAUDE.md                  Per-codebase guide for future Claude Code sessions
```

---

## Commands

```bash
yarn deps              # build + pack @wisemapping/{web2d,mindplot,editor} (set SKIP_FRONTEND_BUILD=1 to skip rebuild)
yarn dev               # Vite at http://localhost:5173 — no Tauri (no fs, no real API)
yarn typecheck         # tsc --noEmit
yarn build             # typecheck + Vite production build into dist/
yarn tauri:dev         # native window, Vite + Rust hot rebuild
yarn tauri:build       # platform-native installer (.dmg / .msi / .AppImage / etc.)
yarn tauri:ios:dev     # iOS Simulator
yarn tauri:android:dev # Android emulator (once android init is done)
```

There is **no test runner wired** yet. Adding one is on the roadmap.

---

## Vite source-tree aliases (why)

`vite.config.ts` aliases `@wisemapping/{editor,mindplot,web2d}` to the **source files** in `../wisemapping-frontend/packages/*/src/index.ts`, not the published dist.

The packages' published dist is a UMD bundle that uses `require('react')` at runtime. Vite's ESM module loader can't handle dynamic `require()`, so importing the dist from the renderer fails with `Dynamic require of "react" is not supported` (which manifests as a blank white screen).

React, react-dom, @mui/*, and @emotion/* are also pinned to this repo's `node_modules` so the editor's source code doesn't pull duplicate copies from the frontend's `node_modules`.

This means **`../wisemapping-frontend` must be present** during dev. `yarn deps` packs the dist into `node_modules/@wisemapping/*` so type lookups and transitive deps resolve cleanly even though we don't load the dist itself.

---

## Building for distribution

```bash
yarn tauri:build
```

Output paths:

| Target | Where |
|---|---|
| macOS | `src-tauri/target/release/bundle/dmg/*.dmg`, `*.app` |
| Windows | `src-tauri/target/release/bundle/msi/*.msi`, `nsis/*.exe` |
| Linux | `src-tauri/target/release/bundle/appimage/*.AppImage`, `deb/*.deb` |
| iOS | `cargo tauri ios build` → `.ipa` (signing required) |

Code signing:

- **macOS**: set `APPLE_SIGNING_IDENTITY`, `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID` env vars before `yarn tauri:build`.
- **Windows**: set `bundle.windows.certificateThumbprint` in `tauri.conf.json`.
- **iOS**: set `bundle.iOS.developmentTeam` in `tauri.conf.json` or `APPLE_DEVELOPMENT_TEAM` env var.

---

## Mobile platforms

### iOS

Scaffolded. The Xcode project lives at [`src-tauri/gen/apple/wisemapping-mobile.xcodeproj`](./src-tauri/gen/apple/wisemapping-mobile.xcodeproj). Code signing is **not** configured — running on a device requires a developer team ID:

```bash
APPLE_DEVELOPMENT_TEAM=ABCDE12345 yarn tauri:ios:dev
```

The Simulator works without signing.

Cocoapods is required (`brew install cocoapods`).

### Android

**Not scaffolded.** Running `cargo tauri android init` requires Android Studio + JDK 17 + NDK r25+ on `PATH`. Track progress in the Phase 1.6 milestone.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| White screen, console: `Dynamic require of "react" is not supported` | Loading the published `@wisemapping/*` dist instead of the aliased source | Confirm `vite.config.ts` aliases point at `../wisemapping-frontend/packages/*/src/index.ts` and `../wisemapping-frontend` is checked out |
| Login fails with `Network error` against the real API | Running in a regular browser (CORS), or `RestClient` no longer routes through `api_request` | Run `yarn tauri:dev`, not `yarn dev`; verify `RestClient.request` calls `invoke('api_request', ...)` |
| `403 Invalid CORS request` from wise-api | `Origin` header reached the server's filter | Make sure no recent change pulled `tauri-plugin-http` back in or stripped the custom `api_request` command |
| `404 NOT_FOUND` from `app.wisemapping.com/api/...` | API URL points at the public webapp, not the API | Set `VITE_WISEMAPPING_API_URL=https://api.wisemapping.com` |
| `504 Outdated Optimize Dep` from Vite | New dep discovered mid-session | `rm -rf node_modules/.vite && yarn tauri:dev` |
| Editor renders but cards have NaN transforms | Mock seed XML had child topics without `position` attributes | Reload to re-seed |
| App icon looks tiny | Source PNG had logo only in top-left quadrant | Always regen icons from `../wisemapping-desktop/resources/favicon.png`, not `icon.png` |
| Folder count badge shows 0 even after adding a map | localStorage `mapIds` is metadata-only — filesystem is the source of truth | `folderCountsQuery` invalidates on every local mutation. If badge sticks, hard-reload to bust the react-query cache |
| Sidebar drag highlight doesn't clear | A child element fired `dragLeave` mid-hover | Drop or click outside; HMR-safe drop is on the to-do |

---

## Roadmap

Tracked in **Implemented vs. pending** above. The big lines:

- **Phase 2** — Google OAuth via `tauri-plugin-deep-link` (`wisemapping://callback`)
- **Phase 3** — Offline editing of cloud maps (queue + reconcile), keychain JWT (`tauri-plugin-stronghold`)
- **Tests** — vitest for the Client + persistence layer, Tauri-driver smoke test for login → list → editor
- **Android scaffolding** + CI matrix
- **Real card thumbnails** rendered from XML

---

## Contributing

This repo follows the same patterns as the rest of the [WiseMapping](https://github.com/wisemapping) ecosystem. PRs welcome; run `yarn typecheck` and `yarn build` before submitting. New endpoints must land in all three of `Client` / `RestClient` / `MockClient` (see Architecture above).

For deeper context on why each piece works the way it does, see [`CLAUDE.md`](./CLAUDE.md).

---

## License

[WiseMapping Public License v1.0](https://github.com/wisemapping/wisemapping-open-source/blob/main/LICENSE.md) — Apache 2.0 plus an attribution requirement.
