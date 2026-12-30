# CLAUDE.md

Tauri 2 app for macOS, Windows, Linux, iOS and Android that replaces the Electron one (`wisemapping-desktop-old` in GitHub, the folder `../wisemapping-desktop` here). Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing how it works, and [README.md](README.md) for the commands and the releases.

## Rules

- **The app is the web app.** It is built from the sources in `../wisemapping-frontend`. Before writing a dialog, a text or a call to the API, look for the one of the web app. A change of what both have is made there, on its own branch.
- **`../wisemapping-frontend` is somebody's checkout.** Builds and tests here read it as it is: do not switch its branch.
- **A new override** goes in `OVERRIDES` of `vite/frontend.ts`, and exports the same as the original.
- **Every map action works on both kinds of map or is hidden**, never fails: see `OPTIONS` in `src/screens/home/MapMenu.tsx`.
- **The maps of this device never need the network**, an account included. React Query runs with `networkMode: 'always'` for that.
- **Writes to files** go through `localMapStore`, which does them one at a time and leaves no half-written file.
- **Requests to the API** go through Rust, without `Origin`. Check any change of that against the real API: with an `Origin` it answers 403.
- **Two addresses**: `VITE_WISEMAPPING_API_URL` is the API, `VITE_WISEMAPPING_WEB_URL` the web app. They are not the same host.
- **Analytics** only through `track()` and `trackPageView()`, with fixed words, booleans and numbers. Never a title, an id or an email.
- **Texts** go through react-intl, in the 14 files of `src/i18n`. German and Spanish address the user informally.
- **The look** is the one of the web app: `src/theme.ts` extends its theme, and the login and the home use its components and colours. No colour is written here; light or dark follows the system until the user chooses.
- **Types** are as strict as in wisemapping-frontend: `undefined` for what is absent, `null` only at the border with an API that has it.
- **The icons** are generated from `wisemapping-desktop/resources/favicon.png`, not from its `icon.png`, which has the logo in a corner.
- **The version** is in `package.json` and `src-tauri/Cargo.toml` (`scripts/check-version.sh`).

## Checks

`yarn typecheck && yarn test:unit && yarn test:e2e`, and in `src-tauri` `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test`. The e2e tests run in Chrome with the mock of the web app, so what only the shell does (files, windows, links, sockets) is to be tried in the app itself: use another `HOME`, as the maps in `~/Documents/WiseMapping` are the user's.
