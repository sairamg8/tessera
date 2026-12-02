use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::time::Duration;
use tauri::Manager;

const SINGLE_INSTANCE_ADDR: &str = "127.0.0.1:41739";

pub(crate) fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

pub(crate) fn toggle_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let visible = win.is_visible().unwrap_or(false);
        let minimized = win.is_minimized().unwrap_or(false);
        if visible && !minimized {
            let _ = win.hide();
        } else {
            show_main_window(app);
        }
    }
}

pub(crate) fn try_focus_existing_instance() -> Option<TcpListener> {
    match TcpListener::bind(SINGLE_INSTANCE_ADDR) {
        Ok(listener) => Some(listener),
        Err(_) => {
            if let Ok(mut stream) = TcpStream::connect_timeout(
                &SINGLE_INSTANCE_ADDR.parse().unwrap(),
                Duration::from_millis(300),
            ) {
                let _ = stream.set_read_timeout(Some(Duration::from_millis(300)));
                let _ = stream.write_all(b"TESSERA_SHOW\n");
                let mut ack = [0u8; 16];
                if let Ok(n) = stream.read(&mut ack) {
                    if std::str::from_utf8(&ack[..n])
                        .unwrap_or("")
                        .starts_with("TESSERA_ACK")
                    {
                        return None;
                    }
                }
            }
            // Port is occupied by an unrelated process; bind an ephemeral listener and continue
            TcpListener::bind("127.0.0.1:0").ok()
        }
    }
}
