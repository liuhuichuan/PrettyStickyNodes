mod commands;
mod dock;
mod dock_watch;
mod models;
mod persistence;
mod window_pin;

use commands::{hide_to_tray, load_state, save_state, show_main_window, AppStore};
use dock_watch::{on_window_moved, set_dock_move_ignore, DockMoveGate};
use persistence::{load_or_default, save_atomic, state_path};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, RunEvent, WindowEvent,
};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

struct AllowExit(AtomicBool);

fn sync_autostart(app: &tauri::AppHandle, enabled: bool) {
    let launcher = app.autolaunch();
    let result = if enabled {
        launcher.enable()
    } else {
        launcher.disable()
    };
    if let Err(err) = result {
        eprintln!("autostart sync failed: {err}");
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec![]),
        ))
        .setup(|app| {
            app.manage(AllowExit(AtomicBool::new(false)));
            app.manage(DockMoveGate::default());

            let data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data dir");
            let state = load_or_default(&data_dir).unwrap_or_else(|err| {
                eprintln!("load state failed: {err}");
                models::AppState::default_state()
            });

            sync_autostart(app.handle(), state.launch_at_login);

            let show_i = MenuItem::with_id(app, "show", "Show note", true, None::<&str>)?;
            let launch_i = CheckMenuItem::with_id(
                app,
                "launch",
                "Launch at login",
                true,
                state.launch_at_login,
                None::<&str>,
            )?;
            let archived_i =
                MenuItem::with_id(app, "archived", "Archived lists…", true, None::<&str>)?;
            let exit_i = MenuItem::with_id(app, "exit", "Exit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &launch_i, &archived_i, &exit_i])?;

            app.manage(AppStore(std::sync::Mutex::new(state)));

            if let Some(window) = app.get_webview_window("main") {
                let _ = commands::ensure_always_on_top(&window);
                // Ensure window is visible on startup (recover from prior hide-to-tray).
                let _ = window.show();
                let _ = window.set_focus();
            }

            let launch_item = launch_i.clone();
            let _tray = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("PrettyStickyNodes")
                .icon(app.default_window_icon().unwrap().clone())
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "show" => {
                        let _ = show_main_window(app.clone());
                    }
                    "launch" => {
                        let store = app.state::<AppStore>();
                        let mut guard = match store.0.lock() {
                            Ok(guard) => guard,
                            Err(_) => return,
                        };
                        let next = !guard.launch_at_login;
                        sync_autostart(&app, next);
                        guard.launch_at_login = next;
                        if let Ok(dir) = app.path().app_data_dir() {
                            let _ = save_atomic(&state_path(&dir), &guard);
                        }
                        let _ = launch_item.set_checked(next);
                    }
                    "archived" => {
                        let _ = show_main_window(app.clone());
                        let _ = app.emit("open-archived-lists", ());
                    }
                    "exit" => {
                        if let Some(flag) = app.try_state::<AllowExit>() {
                            flag.0.store(true, Ordering::SeqCst);
                        }
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        let _ = show_main_window(app.clone());
                    }
                })
                .build(app)?;

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                WindowEvent::CloseRequested { api, .. } => {
                    api.prevent_close();
                    let _ = window.hide();
                }
                WindowEvent::Moved(_) => {
                    on_window_moved(window.app_handle());
                }
                _ => {}
            }
        })
        .invoke_handler(tauri::generate_handler![
            load_state,
            save_state,
            hide_to_tray,
            show_main_window,
            dock::evaluate_dock_edge,
            dock::apply_dock_strip,
            dock::apply_undock_near_side,
            set_dock_move_ignore
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app_handle, event| {
            if let RunEvent::ExitRequested { api, .. } = event {
                let allow = app_handle
                    .try_state::<AllowExit>()
                    .map(|flag| flag.0.load(Ordering::SeqCst))
                    .unwrap_or(false);
                if !allow {
                    api.prevent_exit();
                }
            }
        });
}
