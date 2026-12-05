use std::io::{Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{MenuBuilder, MenuItemBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WindowEvent};

mod oauth_commands;
mod oauth_storage;
mod oauth_types;
mod platform_commands;
#[cfg(test)]
mod tests;
mod window;

static TRAY_READY: AtomicBool = AtomicBool::new(false);

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let instance_listener = match window::try_focus_existing_instance() {
        Some(l) => l,
        None => return,
    };

    tauri::Builder::default()
        .setup(move |app| {
            let app_handle = app.handle().clone();
            std::thread::spawn(move || {
                for stream in instance_listener.incoming().flatten() {
                    let app_handle = app_handle.clone();
                    std::thread::spawn(move || {
                        let mut s = stream;
                        let _ = s.set_read_timeout(Some(std::time::Duration::from_millis(250)));
                        let _ = s.set_write_timeout(Some(std::time::Duration::from_millis(250)));
                        let mut buf = [0u8; 32];
                        if let Ok(n) = s.read(&mut buf) {
                            if std::str::from_utf8(&buf[..n])
                                .unwrap_or("")
                                .starts_with("TESSERA_SHOW")
                            {
                                let _ = s.write_all(b"TESSERA_ACK\n");
                                window::show_main_window(&app_handle);
                            }
                        }
                    });
                }
            });

            let show_item =
                MenuItemBuilder::with_id("show", "Show / Hide Tessera Flow").build(app)?;
            let quit_item = MenuItemBuilder::with_id("quit", "Quit").build(app)?;
            let menu = MenuBuilder::new(app)
                .item(&show_item)
                .separator()
                .item(&quit_item)
                .build()?;

            let mut tray_builder = TrayIconBuilder::with_id("tessera-tray")
                .tooltip("Tessera Flow — Running in background")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => window::toggle_main_window(app),
                    "quit" => {
                        platform_commands::invalidate_focus_alarm();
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
                        window::toggle_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            if tray_builder.build(app).is_ok() {
                TRAY_READY.store(true, Ordering::SeqCst);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" && TRAY_READY.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                    let _ = window.app_handle().emit("tessera-hidden-to-tray", ());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            oauth_commands::oauth_google_status,
            oauth_commands::oauth_save_config,
            oauth_commands::oauth_clear_config,
            oauth_commands::oauth_google_disconnect,
            oauth_commands::oauth_google_device_start,
            oauth_commands::oauth_google_device_poll,
            oauth_commands::oauth_google_token,
            platform_commands::open_external_url,
            platform_commands::save_backup_file,
            platform_commands::send_desktop_notification,
            platform_commands::sync_desktop_focus_alarm,
            platform_commands::dismiss_desktop_focus_alarm
        ])
        .run(tauri::generate_context!())
        .expect("error while running Tessera Flow desktop application");
}
