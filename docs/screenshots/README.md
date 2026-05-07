# Screenshots

Drop the following PNG files in this directory to make the README image references resolve. All shots taken from `yarn tauri:dev` on macOS in dark mode (the default).

| File | What's in it |
|---|---|
| `01-login.png` | Login screen with the "Continue without account" / guest-mode panel visible |
| `02-home-cloud.png` | Home with the sidebar open, **All Maps** selected, a few cloud cards in the grid |
| `03-home-local.png` | Home with a **local folder** selected, local map cards visible, "+" toolbar icon |
| `04-create-dialog.png` | The "Create new mindmap" dialog with name + description + "Save locally" + folder select |
| `05-editor.png` | The mindmap editor with one map open |
| `06-drag-and-drop.png` | Mid-drag of a local card with a cloud sidebar row highlighted as the drop target |
| `07-drill-down-phone.png` | Narrow viewport (resize the window to ~400 px wide) showing the iPhone-style drill-down list |

## Capturing on macOS

```bash
# Active window only, with shadow:
screencapture -W docs/screenshots/01-login.png

# Active window, no shadow (cleaner for README):
screencapture -W -o docs/screenshots/01-login.png

# Region (drag to select):
screencapture -i docs/screenshots/06-drag-and-drop.png
```

`Cmd+Shift+5` opens the macOS screenshot toolbar with the same options if you prefer the GUI.

## Sizing

Aim for **~1200 px wide** in dark mode. PNGs at retina (2x the logical width) render crisp on github.com.
