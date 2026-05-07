# WiseMapping Mobile

> **Status: Proof of concept.** This is an exploratory prototype, **not production-ready.** Auth uses localStorage instead of the OS keychain, there is no test suite, no offline mode, no CI pipeline, and packaging/code-signing is unconfigured. Architecture, error handling, and security posture will all change before any release. Use it to evaluate feasibility, not to ship to users.

A cross-platform mind-mapping client for the [WiseMapping](https://www.wisemapping.com) cloud, built on **Tauri 2**.

One Rust shell. One React renderer. Five targets: macOS, Windows, Linux, iOS, Android.

The cloud-connected sibling of [`wisemapping-desktop`](../wisemapping-desktop) — which writes mind-maps to the local filesystem and never talks to a server. This repo talks to the [wisemapping-open-source](https://github.com/wisemapping/wisemapping-open-source) REST API, so your maps sync across every device that signs in.

---

## Status

**Phase 1 — desktop + iOS shell shipping; Android pending.**

| Phase | Scope | State |
|---|---|---|
| 1 | Password auth, online editing, desktop targets | done |
| 1.5 | iOS scaffolding | done (signing not configured) |
| 1.6 | Android scaffolding | not started |
| 2 | Google OAuth via deep-link | planned |
| 3 | Offline editing with sync, keychain-backed token | planned |

What works today on desktop:
- Sign in with email + password against `api.wisemapping.com`
- Browse, create, rename, delete, star mind maps
- Open the editor, edit, autosave to the cloud
- Apple-Freeform-style UI with sidebar (wide screens) or drill-down (phones)
- Mock backend for offline UI iteration (`VITE_WISEMAPPING_USE_MOCK=true`)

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

The renderer runs in a regular browser, but **CORS will block real API calls** — use the mock (next section) or the Tauri window for anything that hits the network.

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

Add the URL to the http capability allowlist in [`src-tauri/capabilities/default.json`](./src-tauri/capabilities/default.json) if you change to a non-default origin.

---

## Architecture

### High level

```
┌────────────────────────────────────────────┐
│ React renderer  (src/, MUI 7, Vite)        │
│   ┌──────────────────────────────────────┐ │
│   │ Client interface (src/api)           │ │
│   │   RestClient ── invoke ──┐           │ │
│   │   MockClient (in-memory) │           │ │
│   └──────────────────────────┼───────────┘ │
│                              │             │
│   PersistenceManager ←───────┘             │
│   (src/persistence/MobilePersistenceManager) │
└──────────────────────────────┼─────────────┘
                               │
                  invoke('api_request')
                               │
┌──────────────────────────────▼─────────────┐
│ Rust shell  (src-tauri/, Tauri 2)          │
│   api_request command  ──── reqwest ──────▶│ → wise-api / api.wisemapping.com
└────────────────────────────────────────────┘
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

### Persistence bridge

The `@wisemapping/editor` library expects an abstract `PersistenceManager` (loadMapDom / saveMapXml / discardChanges / unlockMap). [`src/persistence/MobilePersistenceManager.ts`](./src/persistence/MobilePersistenceManager.ts) implements it by delegating to `apiClient.loadMapXml` / `saveMapXml`, so the editor gets the same behavior whether you're hitting the real backend or the mock.

We deliberately **don't** use `RESTPersistenceManager` from `@wisemapping/mindplot`: it has hardcoded `/api/restful/maps/{id}/*` URLs that go around the Client abstraction (and around the CORS workaround above).

### Auth flow

[`src/auth/`](./src/auth):

- `tokenStore.ts` — JWT in localStorage with subscribe/notify. Will swap to `tauri-plugin-stronghold` (OS keychain) in Phase 3 — keep the get/set/clear/subscribe shape.
- `AuthContext.tsx` — `useAuth()` hook exposes `status`, `account`, `login`, `logout`, `sessionExpired` flag. Calls `apiClient.fetchAccountInfo()` on boot to validate any saved token.
- `LoginScreen.tsx` — email + password. "Create account" / "Forgot password" don't render in-app — they open `${VITE_WISEMAPPING_WEB_URL}/c/registration` (resp. `/c/forgot-password`) in the system browser via `@tauri-apps/plugin-opener`. The web flow already has reCAPTCHA, terms acceptance, and email verification; no need to duplicate.
- `AuthGate.tsx` — wraps `LoginScreen` and renders a Snackbar warning when the API returns 401/403/405 from a non-auth endpoint (`apiClient.onSessionExpired`).

### UI: Apple Freeform aesthetic

[`src/theme.ts`](./src/theme.ts) defines:

- SF Pro font stack, `letterSpacing: -0.02em` on the big heading
- System-blue accent (`#0a84ff`)
- Near-black surfaces (`#1c1c1e` background, `#2c2c2e` paper)
- 16 px card radius, 8 px button radius
- **Dark mode is the default**

[`HomeScreen.tsx`](./src/screens/HomeScreen.tsx) is responsive:

- **Wide (`md` ≥ 900 px)** — persistent 240 px left rail with four sections (All Maps · Recents · Shared · Favorites), colored icon chips, count badges. Toolbar with new / view-toggle / search. Big bold-blue title for the active section.
- **Narrow (`xs/sm`)** — home IS the section list (matches iPhone Freeform). Tapping a row drills into that section's grid; a back arrow returns. Same card design as wide.

Sections are wired to real `MapInfo` data: `Recents` = last 7 days, `Shared` = `role !== 'owner'`, `Favorites` = `m.starred`.

### URLs to keep distinct

`api.wisemapping.com` is the **REST API**. `app.wisemapping.com` is the **public webapp** (Vercel-hosted), which returns `404 NOT_FOUND` for `/api/*`. They have different CORS policies and serve different content. Don't merge them.

---

## Project layout

```
wisemapping-mobile/
├── src/
│   ├── main.tsx               Vite entry — wraps App in QueryClientProvider + AuthProvider
│   ├── App.tsx                Theme + screen routing
│   ├── theme.ts               MUI theme + accent palette
│   ├── env.d.ts               Module shims for @wisemapping/* (their dist d.ts files aren't shipped)
│   ├── api/                   Client interface + RestClient + MockClient + types
│   ├── auth/                  AuthContext, AuthGate, LoginScreen, tokenStore
│   ├── persistence/           MapInfoImpl, MobilePersistenceManager
│   └── screens/               HomeScreen (responsive Freeform layout), EditorScreen
├── src-tauri/
│   ├── src/lib.rs             Plugin registration + custom api_request reqwest command
│   ├── tauri.conf.json        identifier com.wisemapping.mobile, window/CSP/bundle config
│   ├── capabilities/          Permission scopes (default = cross-platform, desktop = fs)
│   ├── icons/                 Generated from ../wisemapping-desktop/resources/favicon.png
│   └── gen/apple/             Xcode project (cargo tauri ios init output)
├── scripts/
│   └── setup-local.sh         Pack @wisemapping/{web2d,mindplot,editor} from ../wisemapping-frontend
├── vite.config.ts             Source-tree aliases for @wisemapping/* + optimizeDeps for plugins
├── tsconfig.json
├── package.json
└── CLAUDE.md                  Per-codebase guide for future Claude Code sessions
```

---

## Commands

```bash
yarn deps              # build + pack @wisemapping/{web2d,mindplot,editor} (set SKIP_FRONTEND_BUILD=1 to skip rebuild)
yarn dev               # Vite at http://localhost:5173 — no Tauri, no native shell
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
| Login fails with `Network error` against the real API | The browser's CORS preflight blocked the request, or `tauri-plugin-http` got back into the chain | Make sure you're running in the Tauri window (not `localhost:5173`); confirm `RestClient` uses `invoke('api_request', ...)` |
| `403 Invalid CORS request` from wise-api | `Origin` header reached the server's filter | Reqwest path; verify nothing reverted the `api_request` command |
| `404 NOT_FOUND` from `app.wisemapping.com/api/...` | API URL points at the public webapp, not the API | Set `VITE_WISEMAPPING_API_URL=https://api.wisemapping.com` |
| `504 Outdated Optimize Dep` from Vite | New dep discovered mid-session | `rm -rf node_modules/.vite && yarn tauri:dev` (the plugin is now in `optimizeDeps.include` so this should be rare) |
| Editor renders but cards have NaN transforms | Mock seed XML had child topics without `position` attributes | Fixed; reload to re-seed |
| App icon looks tiny | Source PNG had logo only in top-left quadrant | Always regen icons from `../wisemapping-desktop/resources/favicon.png`, not `icon.png` |

---

## Roadmap

- **Phase 2** — Google OAuth via `tauri-plugin-deep-link`. The webapp's existing OAuth redirects target `https://app.wisemapping.com/c/oauth-callback`; we'll register a custom URL scheme (`wisemapping://callback`) and handle it in the Rust shell.
- **Phase 3** — Offline editing. Store the unsynced XML in a local SQLite database, queue saves when online, conflict-resolve against `lastModificationTime`. Same Phase brings keychain-backed JWT via `tauri-plugin-stronghold`.
- **Test framework** — vitest for the Client implementations and the persistence bridge, plus a Tauri-driver smoke test for login → list → editor.
- **Android scaffolding** — once a contributor with the toolchain installed picks it up.
- **Real card thumbnails** — render an SVG preview from the XML for each card on the home screen, instead of the ghost-letter placeholder.

---

## Contributing

This repo follows the same patterns as the rest of the [WiseMapping](https://github.com/wisemapping) ecosystem. PRs welcome; run `yarn typecheck` and `yarn build` before submitting. New endpoints must land in all three of `Client` / `RestClient` / `MockClient` (see Architecture above).

For deeper context on why each piece works the way it does, see [`CLAUDE.md`](./CLAUDE.md).

---

## License

[WiseMapping Public License v1.0](https://github.com/wisemapping/wisemapping-open-source/blob/main/LICENSE.md) — Apache 2.0 plus an attribution requirement.
