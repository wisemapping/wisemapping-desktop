# WiseMapping Mobile

Tauri 2 client for the [wisemapping-open-source](https://github.com/wisemapping/wisemapping-open-source) API.

Targets: macOS, Windows, Linux, iOS, Android (single Rust shell + React renderer).

This is the cloud-connected sibling of [`wisemapping-desktop`](../wisemapping-desktop) (which writes to the local filesystem).

## Status

**Phase 1 — v1 in progress.** Current step: scaffolding (renderer only). Tauri shell, mobile-platform targets, and packaging come in subsequent steps.

| Phase | Scope |
|---|---|
| 1 | Password auth, online editing, desktop + iOS/Android targets |
| 2 | Google OAuth via deep-link |
| 3 | Offline editing with sync, shared `@wisemapping/desktop-shell` package |

## Prerequisites

- Node ≥ 20
- A running [wisemapping-open-source](https://github.com/wisemapping/wisemapping-open-source) backend (defaults to `https://app.wisemapping.com`)
- `wisemapping-frontend` checked out at `../wisemapping-frontend` (provides the `@wisemapping/editor` UI library, packed locally for now)

For Tauri builds (added in Step 2):
- Rust toolchain via rustup
- Xcode + Apple Developer account (iOS)
- Android Studio + JDK 17 + NDK (Android)

## Quick start (browser only — Tauri shell coming next)

```bash
cp .env.example .env       # adjust VITE_WISEMAPPING_API_URL if needed
yarn deps                  # builds & packs @wisemapping/{web2d,mindplot,editor} from ../wisemapping-frontend
yarn dev                   # opens http://localhost:5173 — login screen
```

## Configuration

`VITE_WISEMAPPING_API_URL` — base URL of the wise-api backend. Default: `https://app.wisemapping.com`.

## Architecture

```
src/
├── main.tsx                  Vite entry; wraps App in QueryClientProvider + AuthProvider
├── App.tsx                   Theme + auth gate (login vs home/editor routing)
├── theme.ts                  MUI theme (light/dark)
├── api/
│   ├── types.ts              Shared API shapes (MapInfo, JwtAuth, ...)
│   └── client.ts             Minimal axios client → /api/restful/*
├── auth/
│   ├── tokenStore.ts         JWT storage (localStorage in v1; keychain via tauri-plugin-stronghold in Step 2)
│   ├── AuthContext.tsx       useAuth() hook: status, login, logout, register
│   └── LoginScreen.tsx       Email/password form
├── persistence/
│   └── MapInfoImpl.ts        Implements @wisemapping/editor::MapInfo
└── screens/
    ├── HomeScreen.tsx        Map list (react-query) + create/delete/search
    └── EditorScreen.tsx      Mounts <Editor> with RestPersistenceManager
```

The renderer is browser-runnable as-is — Tauri only adds native windowing, secure token storage, deep-link handling, and packaging.

## What's NOT in v1

- Google/Facebook OAuth (Phase 2)
- Offline mindmap editing (Phase 3)
- Labels, sharing, history UI (later)
- Import/Export dialogs (port from wisemapping-desktop in a follow-up)

## License

See `../wisemapping-desktop/LICENSE.md`.
