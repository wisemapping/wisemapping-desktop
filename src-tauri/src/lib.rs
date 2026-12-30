mod electron_maps;
mod http;
#[cfg(desktop)]
mod menu;
mod socket;

use tauri::{webview::PageLoadEvent, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();

    // The first plugin, as its documentation asks for. On Windows and Linux the system opens the
    // app again to give it a link: this one gets it.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    }

    builder = builder
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_dialog::init())
        // The page takes care of its links: some open here, in another window (src/platform).
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_fs::init())
        .manage(http::Http::new())
        .manage(socket::Sockets::default())
        .on_page_load(|webview, payload| {
            if payload.event() == PageLoadEvent::Started {
                webview
                    .state::<socket::Sockets>()
                    .close_all_of(webview.label());
            }
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                window
                    .state::<socket::Sockets>()
                    .close_all_of(window.label());
            }
        });

    #[cfg(desktop)]
    {
        builder = builder
            .menu(menu::build)
            .on_menu_event(|app, event| menu::on_event(app, event.id().as_ref()))
            .invoke_handler(tauri::generate_handler![
                http::api_request,
                socket::socket_open,
                socket::socket_send,
                socket::socket_close,
                electron_maps::import_electron_maps,
                menu::print_page,
            ]);
    }
    #[cfg(mobile)]
    {
        builder = builder.invoke_handler(tauri::generate_handler![
            http::api_request,
            socket::socket_open,
            socket::socket_send,
            socket::socket_close,
            electron_maps::import_electron_maps,
        ]);
    }

    builder
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            // An installer registers the links of the app. An AppImage has none, nor has the
            // development build of Windows.
            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            {
                use tauri_plugin_deep_link::DeepLinkExt;
                if let Err(error) = app.deep_link().register_all() {
                    log::warn!("The links of the app could not be registered: {error}");
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
