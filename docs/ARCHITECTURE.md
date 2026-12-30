# Architecture

## One web app, two shells

The app does not have an editor, a list of dialogs or an API client of its own: it is built from the sources of the web app and of the editor, in `../wisemapping-frontend/packages`. `@webapp/x` is `packages/webapp/src/x`, and `@wisemapping/{editor,mindplot,web2d}` are their sources (`vite/frontend.ts`, and `paths` in `tsconfig.json`). So a feature of the web app gets here with the next build, and a change there that this app does not follow is a type error here.

What is different is replaced module by module. `OVERRIDES` in `vite/frontend.ts` lists them:

| Module of the web app | Why |
| --- | --- |
| `jwt-token-config` | A WebView has no cookies for the address of the app |
| `utils/analytics` (web app and editor) | Only with consent, and without addresses of maps |
| `PersistenceManagerUtils` | The maps of this device are not in the API |
| `mapLink` (mindplot) | The links between maps have the address of the web app, not the one of this app |

The type check sees the original, so `test/unit/overrides.test.ts` checks that both export the same.

A new action on a map in the web app does not compile here until `src/screens/home/MapMenu.tsx` says who gets it.

## The native bridge (`src/platform`)

The API refuses requests from the address of the app (`tauri://localhost`), and a WebView lacks things that a browser has. `install.ts` gives them to the web app, which does not know that it is not in a browser:

| In a browser | Here |
| --- | --- |
| `fetch`, axios | To the API, by Rust and without `Origin` (`src-tauri/src/http.rs`). Do not use `tauri-plugin-http`: it puts the `Origin` back |
| `WebSocket` | The one of real-time editing, by Rust too (`socket.rs`) |
| Downloads | A dialog asks where to save the file |
| `window.open`, links with `target` | Another window for a page of the app, and the browser for the rest |
| `beforeunload` | Closing a window saves the map first, and asks if it could not |

Pages change by loading again, as in the web app (`leaveTo`): the designer of the editor is one per page.

## Maps

**Cloud.** `ClientContext` has the `RestClient` of the web app, and nothing is different.

**This device.** `localMapStore` keeps `<documents>/WiseMapping/<folder>/<map>.wxml`, and `folder.json` with what the file does not have (names, stars, dates). The files are the truth: a map copied there by hand is shown, and a damaged `folder.json` loses only its details. Each write goes to another file that then takes the place of the first, one change at a time. In a browser (`yarn dev`, the tests) the files are in `localStorage`.

`LocalClient` gives those maps the interface of the API, so the dialogs of the web app work on them inside `<ClientContext value={localClient}>`. Their id says where they are: `local~<folder>~<map>`. What needs an account, such as sharing, is not in their menu.

**A new map** goes where the user says (`NewMapDialog`). The dialog proposes the device from one of its folders and the cloud from the rest. Without an account or a connection only the device is possible, and if the cloud fails while saving, the dialog offers to keep the map on the device.

**The pictures of the list** (`mapPicture.ts`) are drawn here, by `createMapPreview` of mindplot, from the file of the map or from `GET /maps/{id}/document/preview`, which sends only what is drawn. A map is read when it is about to be seen, and again when it changes. Without a picture (too big, damaged, no connection) its first letter is shown.

## Session

The token is in `localStorage`, and the app starts with it without asking the API, so it also opens without a connection.

Google and the other providers do not work inside a WebView. The app opens `<web app>/c/app-login?state&key` in the browser, where `key` is a public key made for this sign-in. That page signs the user in, asks for confirmation, and opens `wisemapping://signin?state&data`, with the token encrypted for that key. Another app that took the link could not read it, and the app ignores a link that it did not ask for (`src/auth/browserSignIn.ts`).

Sign Up is the same, through `<web app>/c/registration?redirect=<that page>`. An account made with an email address can not sign in until its activation link is opened, so the app waits for a day instead of 15 minutes, and the web app remembers where to go after it, in that browser.

## New versions

On a computer, the app asks `https://www.wisemapping.com/api/desktop-release` for the version that the site offers, once each time that it starts, and says so if it is after its own (`src/updates`). The site answers with the file of its links (`app/desktop-release.json` of wise-homepage), so a version is announced when it can be downloaded. The app does not install it.

## Texts

Those of the web app are used when there is one. The rest are in `src/i18n/*.json`, with ids `app.*`, for the 14 languages.

## Mobile

- **iOS**: the Xcode project is in `src-tauri/gen/apple`. The folder of the maps can be seen in Files.
- **Android**: the project is generated by the workflow (`tauri android init`), and is not in the repository.
