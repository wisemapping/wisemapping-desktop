//! The menu of the desktop app. What each option does is up to the page of the window in front,
//! which gets its id in the event `menu`.

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem, Submenu},
    AppHandle, Emitter, Manager, Runtime,
};

const EVENT: &str = "menu";

pub fn build<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let item =
        |id: &str, text: &str, key: Option<&str>| MenuItem::with_id(app, id, text, true, key);
    let line = || PredefinedMenuItem::separator(app);

    let file = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &item("new", "New Map", Some("CmdOrCtrl+N"))?,
            &item("import", "Import…", None)?,
            &line()?,
            &item("print", "Print…", Some("CmdOrCtrl+P"))?,
            &line()?,
            &PredefinedMenuItem::close_window(app, None)?,
        ],
    )?;
    let view = Submenu::with_items(
        app,
        "View",
        true,
        &[
            &item("maps", "All Maps", None)?,
            &item("reload", "Reload", Some("CmdOrCtrl+R"))?,
            &line()?,
            &PredefinedMenuItem::fullscreen(app, None)?,
        ],
    )?;
    let help = Submenu::with_items(
        app,
        "Help",
        true,
        &[
            &item("learn-more", "Learn More", None)?,
            &item("report-problem", "Report a Problem", None)?,
        ],
    )?;

    // Windows and Linux have the clipboard and the undo in the WebView: as options of the menu,
    // their keys would not get to the map.
    #[cfg(not(target_os = "macos"))]
    {
        file.append(&item("quit", "Quit", Some("CmdOrCtrl+Q"))?)?;
        Menu::with_items(app, &[&file, &view, &help])
    }
    #[cfg(target_os = "macos")]
    {
        let name = app.package_info().name.clone();
        let main = Submenu::with_items(
            app,
            &name,
            true,
            &[
                &PredefinedMenuItem::about(app, None, None)?,
                &line()?,
                &PredefinedMenuItem::services(app, None)?,
                &line()?,
                &PredefinedMenuItem::hide(app, None)?,
                &PredefinedMenuItem::hide_others(app, None)?,
                &PredefinedMenuItem::show_all(app, None)?,
                &line()?,
                // Not the one of the system, which ends the app without asking its windows: the
                // last changes of a map would be lost.
                &item("quit", &format!("Quit {name}"), Some("CmdOrCtrl+Q"))?,
            ],
        )?;
        let edit = Submenu::with_items(
            app,
            "Edit",
            true,
            &[
                &PredefinedMenuItem::undo(app, None)?,
                &PredefinedMenuItem::redo(app, None)?,
                &line()?,
                &PredefinedMenuItem::cut(app, None)?,
                &PredefinedMenuItem::copy(app, None)?,
                &PredefinedMenuItem::paste(app, None)?,
                &PredefinedMenuItem::select_all(app, None)?,
            ],
        )?;
        Menu::with_items(app, &[&main, &file, &edit, &view, &help])
    }
}

pub fn on_event<R: Runtime>(app: &AppHandle<R>, id: &str) {
    let windows = app.webview_windows();
    match id {
        // Each window saves its map before it closes; the app ends with the last one.
        "quit" => windows.values().for_each(|window| {
            let _ = window.close();
        }),
        _ => {
            let in_front = windows
                .values()
                .find(|window| window.is_focused().unwrap_or(false))
                .or_else(|| windows.values().next());
            if let Some(window) = in_front {
                let _ = app.emit_to(window.label(), EVENT, id);
            }
        }
    }
}

#[tauri::command]
pub fn print_page<R: Runtime>(window: tauri::WebviewWindow<R>) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}
