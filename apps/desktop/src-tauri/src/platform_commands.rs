use super::oauth_storage::{config_dir, unix_now_ms};
use super::oauth_types::SaveBackupResult;
use std::sync::atomic::AtomicU64;

static FOCUS_ALARM_GEN: AtomicU64 = AtomicU64::new(0);

pub(crate) fn invalidate_focus_alarm() {
    FOCUS_ALARM_GEN.fetch_add(1, Ordering::SeqCst);
}
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::Ordering;
use std::time::Duration;
use tauri::{Emitter, Manager};

pub(crate) fn is_valid_http_url(url: &str) -> bool {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    lower.starts_with("https://") || lower.starts_with("http://")
}

#[tauri::command]
pub(crate) fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim().to_string();
    if !is_valid_http_url(&trimmed) {
        return Err("Only http/https URLs can be opened externally".to_string());
    }

    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open")
            .arg(&trimmed)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&trimmed)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", &trimmed])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub(crate) fn save_backup_file(
    filename: String,
    content: String,
) -> Result<SaveBackupResult, String> {
    let safe_name: String = filename
        .trim()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '_' || c == '-' {
                c
            } else {
                '_'
            }
        })
        .collect();
    let final_name = if safe_name.is_empty() || safe_name == "." || safe_name == ".." {
        "tessera-flow-backup.json".to_string()
    } else {
        safe_name
    };

    let downloads_dir = std::env::var("XDG_DOWNLOAD_DIR")
        .ok()
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var("HOME")
                .ok()
                .map(|h| PathBuf::from(h).join("Downloads"))
        })
        .or_else(|| {
            std::env::var("USERPROFILE")
                .ok()
                .map(|p| PathBuf::from(p).join("Downloads"))
        })
        .unwrap_or_else(config_dir);

    fs::create_dir_all(&downloads_dir).map_err(|e| e.to_string())?;
    let target = downloads_dir.join(&final_name);
    fs::write(&target, content.as_bytes()).map_err(|e| e.to_string())?;
    Ok(SaveBackupResult {
        ok: true,
        location: target.to_string_lossy().to_string(),
    })
}

#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
pub(crate) fn escape_applescript_string(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', " ")
        .replace('\r', " ")
}

pub(crate) fn dispatch_desktop_notification(title: &str, body: &str) {
    #[cfg(target_os = "linux")]
    {
        let _ = Command::new("notify-send")
            .args(["--app-name=Tessera Flow", title, body])
            .spawn();
    }
    #[cfg(target_os = "macos")]
    {
        let script = format!(
            "display notification \"{}\" with title \"{}\"",
            escape_applescript_string(body),
            escape_applescript_string(title)
        );
        let _ = Command::new("osascript").args(["-e", &script]).spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let ps_title = title.replace('\'', "''");
        let ps_body = body.replace('\'', "''");
        let ps_script = format!(
            "[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null; \
             $t = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02); \
             $t.GetElementsByTagName('text').Item(0).AppendChild($t.CreateTextNode('{ps_title}')) > $null; \
             $t.GetElementsByTagName('text').Item(1).AppendChild($t.CreateTextNode('{ps_body}')) > $null; \
             [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Tessera Flow').Show([Windows.UI.Notifications.ToastNotification]::new($t))"
        );
        let _ = Command::new("powershell")
            .args([
                "-NoProfile",
                "-WindowStyle",
                "Hidden",
                "-Command",
                &ps_script,
            ])
            .spawn();
    }
}

fn dispatch_desktop_completion_sound() {
    #[cfg(target_os = "linux")]
    {
        let candidates = [
            "/usr/share/sounds/freedesktop/stereo/complete.oga",
            "/usr/share/sounds/freedesktop/stereo/alarm-clock-elapsed.oga",
            "/usr/share/sounds/alsa/Front_Center.wav",
        ];
        for sound_path in candidates {
            if !std::path::Path::new(sound_path).is_file() {
                continue;
            }
            if Command::new("paplay").arg(sound_path).spawn().is_ok()
                || Command::new("aplay").arg("-q").arg(sound_path).spawn().is_ok()
            {
                return;
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        let _ = Command::new("afplay").arg("/System/Library/Sounds/Glass.aiff").spawn();
    }
    #[cfg(target_os = "windows")]
    {
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command",
                "[System.Media.SystemSounds]::Asterisk.Play()"])
            .spawn();
    }
}

#[tauri::command]
pub(crate) fn send_desktop_notification(title: String, body: String) {
    dispatch_desktop_notification(&title, &body);
}

#[tauri::command]
pub(crate) fn sync_desktop_focus_alarm(
    app: tauri::AppHandle,
    running: bool,
    delay_ms: u64,
    task_title: String,
) {
    let gen = FOCUS_ALARM_GEN.fetch_add(1, Ordering::SeqCst) + 1;
    if !running || delay_ms == 0 {
        return;
    }
    let target_epoch_ms = unix_now_ms().saturating_add(delay_ms);
    std::thread::spawn(move || {
        loop {
            if FOCUS_ALARM_GEN.load(Ordering::SeqCst) != gen {
                return;
            }
            let now = unix_now_ms();
            if now >= target_epoch_ms {
                break;
            }
            let remaining = target_epoch_ms - now;
            std::thread::sleep(Duration::from_millis(remaining.min(1000)));
        }
        if FOCUS_ALARM_GEN.load(Ordering::SeqCst) == gen {
            let renderer_audible = app
                .get_webview_window("main")
                .map(|window| window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(false))
                .unwrap_or(false);
            if !renderer_audible {
                dispatch_desktop_completion_sound();
            }
            dispatch_desktop_notification(
                "Tessera Flow — Focus Complete",
                &format!("{} finished its focus block.", task_title),
            );
            let _ = app.emit("tessera-focus-complete", task_title);
        }
    });
}
