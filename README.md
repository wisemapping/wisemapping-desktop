# WiseMapping for desktop and mobile

The [WiseMapping](https://www.wisemapping.com) app for macOS, Windows, Linux, iOS and Android. It takes the place of [the one made with Electron](https://github.com/wisemapping/wisemapping-desktop-old).

![The maps of the cloud and of this device](docs/screenshots/home.png)

## What it does

Maps can be in two places, and you choose where each new or imported one goes:

- **On this device**: a `.wxml` file in the folder `WiseMapping` of your documents. It needs neither an account nor a connection.
- **In the cloud**: in your WiseMapping account, on all your devices. It needs a connection.

| Capability | On this device | In the cloud |
| --- | :---: | :---: |
| Create, rename, duplicate, delete, star and search | ✓ | ✓ |
| Import and export | ✓ | ✓ |
| Edit without a connection or an account | ✓ | |
| Folders, and dragging maps between them | ✓ | |
| Move to the cloud | ✓ | |
| Save a copy on this device | | ✓ |
| A picture of each map in the list | ✓ | ✓ |
| Labels | | ✓ |
| Share with other people, or with a link | | ✓ |
| Edit with other people in real time | | ✓ |
| History of changes, and going back to a version | | ✓ |
| Print | Export to PDF | ✓ |

**The editor** is the one of the web app, for both:

- Topics with notes, links, images, icons, emojis and tasks with their progress, and relationships between them.
- Layouts, themes, and styles of topics, lines, texts and the background.
- The outline, the presentation, finding a topic, undo and redo, and the keyboard shortcuts.
- On a phone or a tablet, a bar for the fingers in place of the toolbars, with drag, double tap and pinch.

**Formats**

| | |
| --- | --- |
| Import | WiseMapping (`.wxml`), FreeMind and Freeplane (`.mm`), XMind (`.xmind`), MindManager (`.mmap`, `.mmx`), OPML (`.opml`) |
| Export | SVG, PNG, JPG, PDF, plain text (`.txt`), Markdown (`.md`), WiseMapping (`.wxml`), FreeMind and Freeplane (`.mm`) |

**The app**

- Signs in with an email and a password, or through the browser with Google and the other providers. It opens without a connection, and can be used without an account.
- Copies the maps of WiseMapping Desktop (Electron) the first time. The originals are left where they are.
- Says when it starts that there is a new version, with a button to download it.
- Is in 14 languages, and follows the light or dark look of the system until you choose one.

**Not supported yet**: editing a map of the cloud without a connection (save a copy on the device), installing its updates by itself, and actions on several maps at once.

| New map | Editor | Phone |
| --- | --- | --- |
| ![The dialog of a new map](docs/screenshots/new-map.png) | ![The editor](docs/screenshots/editor.png) | <img src="docs/screenshots/phone.png" alt="The app on a phone" width="240"> |

## Install

The installers are in the [releases](https://github.com/wisemapping/wisemapping-desktop/releases): `.dmg` for macOS 11 or later (Intel and Apple silicon), `.exe` or `.msi` for Windows, and `.AppImage`, `.deb` or `.rpm` for Linux (x64 and arm64).

## Develop

You need Node 24 or later with [corepack](https://github.com/nodejs/corepack), Yarn 1, Google Chrome for the tests, and Rust with the [dependencies of Tauri](https://tauri.app/start/prerequisites/).

The app is built from the sources of [wisemapping-frontend](https://github.com/wisemapping/wisemapping-frontend), which has to be next to this repository. `yarn deps` clones it if it is not there; a checkout that you already have is used as it is.

```sh
yarn install
yarn deps

VITE_WISEMAPPING_USE_MOCK=true yarn dev   # in the browser, with a cloud in memory
yarn tauri:dev                            # the app, with the real API
yarn tauri:build                          # the installers of this system
```

| Command | What it checks |
| --- | --- |
| `yarn typecheck` | The types, also against those of wisemapping-frontend |
| `yarn test:unit` | The files, the native bridge, the texts (Vitest) |
| `yarn test:e2e` | The app in Chrome, on a desktop and on a phone (Playwright) |
| `yarn test:rust` | The shell |
| `yarn screenshots` | Nothing: it takes the images of this page again |

The settings of a build are in [.env.example](.env.example). How it works inside is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Publish a release

1. Set the same version in `package.json` and in `src-tauri/Cargo.toml`, and run `cargo check` in `src-tauri` to update its lock. `scripts/check-version.sh` checks it.
2. Merge it to `main`, then push the tag: `git tag v0.6.4 && git push origin v0.6.4`.
3. Once it is published, run the workflow **Downloads** ([Actions](https://github.com/wisemapping/wisemapping-desktop/actions/workflows/downloads.yml) > Run workflow, or `gh workflow run downloads.yml`). It puts the installers where [www.wisemapping.com](https://www.wisemapping.com/desktop) downloads them, a folder for each version.
4. Run `scripts/publish-downloads.sh 0.6.4` here, with wise-homepage next to `wiseapp`: it checks that they are there and changes the links (`app/desktop-release.json`). Commit and push it to publish them.

[release.yml](.github/workflows/release.yml) runs the tests, builds for macOS, Windows and Linux with the same commit of wisemapping-frontend, and publishes the release with the installers and their checksums. A tag with a hyphen (`v0.7.0-1`) is a prerelease; after it there can only be a number, as the `.msi` of Windows takes nothing else. The commit is the last one of the branch in [frontend.ref](frontend.ref); write a tag or a commit there to build with another. To try the installers without publishing, run the workflow **Desktop** by hand.

The apps for Android and iOS are not part of a release: run the workflow **Mobile** by hand, which can also send them to the stores.

It works without any secret, but then nothing is signed: macOS and Windows warn before they open the app, and **Mobile** makes no app for iOS or Android. These are the secrets of the repository that change it:

| Secrets | For |
| --- | --- |
| `APPLE_CERTIFICATE`, `APPLE_CERTIFICATE_PASSWORD` | Sign for macOS: a "Developer ID Application" certificate, as a `.p12` in base64 |
| `APPLE_API_ISSUER`, `APPLE_API_KEY`, `APPLE_API_KEY_P8` | Notarize for macOS, and send to App Store Connect: a key of the API with the role App Manager; the last one is its file, in base64 |
| `APPLE_TEAM_ID` | Build for iOS, with the key above. The app `com.wisemapping.mobile` has to exist in App Store Connect |
| `ANDROID_KEYSTORE`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | Sign for Android: the keystore, in base64 |
| `GOOGLE_PLAY_SERVICE_ACCOUNT` | Send to the internal testing of Google Play: the JSON of the service account. The first version has to be uploaded by hand |
| `SPACES_KEY`, `SPACES_SECRET` | Upload the installers: an access key of DigitalOcean Spaces that can write in `wisemapping-desktop`. They are secrets of the environment `downloads`, not of the repository (`gh secret set NAME --env downloads`): only that workflow reads them, and only on `main` |

`base64 -i file | gh secret set NAME` sets one from a file. The installers of Windows are not signed yet.

## Privacy

The app asks before it sends usage statistics to Google Analytics, and sends none until you agree. It never sends the names of the maps, their content or your email. You can change it at any time in Privacy.
