mod backup;
mod credentials;
mod payload;
mod processes;
mod repl;
use std::io::Write;
use std::path::PathBuf;

struct StartupLogger;

impl log::Log for StartupLogger {
    fn enabled(&self, metadata: &log::Metadata<'_>) -> bool {
        metadata.level() <= log::Level::Warn
    }

    fn log(&self, record: &log::Record<'_>) {
        if self.enabled(record.metadata()) {
            startup_log(&format!("{} {}: {}", record.level(), record.target(), record.args()));
        }
    }

    fn flush(&self) {}
}

static STARTUP_LOGGER: StartupLogger = StartupLogger;

fn startup_log_path() -> PathBuf {
    std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
        .join("PersonalAssistant")
        .join("startup.log")
}

fn startup_log(message: &str) {
    let path = startup_log_path();
    if let Some(parent) = path.parent() { let _ = std::fs::create_dir_all(parent); }
    if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "{} {message}", chrono::Local::now().to_rfc3339());
    }
    // Keep a local trace beside development builds when the usual log is inaccessible.
    if let Ok(exe) = std::env::current_exe() {
        let target = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("target");
        if exe.starts_with(&target) {
            if let Some(parent) = exe.parent() {
                if let Ok(mut file) = std::fs::OpenOptions::new().create(true).append(true)
                    .open(parent.join("personal-assistant-startup.log")) {
                    let _ = writeln!(file, "{} {message}", chrono::Local::now().to_rfc3339());
                }
            }
        }
    }
}

#[cfg(windows)]
fn show_startup_error(message: &str) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{MessageBoxW, MB_ICONERROR, MB_OK};
    let text: Vec<u16> = format!("{message}\n\nStartup log: {}", startup_log_path().display())
        .encode_utf16().chain(Some(0)).collect();
    let title: Vec<u16> = "Personal Assistant".encode_utf16().chain(Some(0)).collect();
    unsafe { MessageBoxW(std::ptr::null_mut(), text.as_ptr(), title.as_ptr(), MB_OK | MB_ICONERROR); }
}

use processes::{AppId, AppLogs, AppStatus, ProcessManager};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{image::Image, menu::{Menu, MenuItem}, Manager, State};

#[tauri::command]
async fn get_all_status(manager: State<'_, ProcessManager>) -> Result<Vec<AppStatus>, String> {
    let manager = manager.inner().clone();
    let mut statuses = tauri::async_runtime::spawn_blocking(move || manager.get_all_status())
        .await.map_err(|error| error.to_string())?;
    let status = payload::cached_status();
    statuses.push(AppStatus { id: status.id, name: status.name, running: status.running,
        rebuilding: status.rebuilding, can_rebuild: status.can_rebuild,
        url: status.url, warning: status.warning });
    Ok(statuses)
}

#[tauri::command]
fn get_app_logs(app_id: String, manager: State<'_, ProcessManager>) -> Result<AppLogs, String> {
    let id = AppId::from_str(&app_id).ok_or_else(|| format!("Unknown app: {app_id}"))?;
    Ok(manager.get_logs(id))
}

#[tauri::command]
fn start_app(app_id: String, manager: State<'_, ProcessManager>) -> Result<(), String> {
    let id = AppId::from_str(&app_id).ok_or_else(|| format!("Unknown app: {app_id}"))?;
    manager.start(id)
}

#[tauri::command]
fn stop_app(app_id: String, manager: State<'_, ProcessManager>) -> Result<(), String> {
    let id = AppId::from_str(&app_id).ok_or_else(|| format!("Unknown app: {app_id}"))?;
    manager.stop(id)
}

#[tauri::command]
fn rebuild_app(app_id: String, manager: State<'_, ProcessManager>) -> Result<(), String> {
    let id = AppId::from_str(&app_id).ok_or_else(|| format!("Unknown app: {app_id}"))?;
    manager.rebuild(id)
}

#[tauri::command]
async fn backup_repo() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(backup::create_backup)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn backup_wiki_db() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(backup::backup_wiki_database)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn start_payload() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(payload::start)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn stop_payload() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(payload::stop)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn backup_payload_database() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(backup::backup_payload_database)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn start_python_repl(version: String) -> Result<(), String> {
    repl::start(&version)
}

#[tauri::command]
async fn get_credentials_doc() -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(credentials::get_credentials_doc)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn test_credentials() -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(credentials::test_credentials)
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn list_gmail_messages(
    limit: Option<u32>,
    label: Option<String>,
) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || credentials::list_gmail_messages(limit, label))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn delete_gmail_message(id: String) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || credentials::delete_gmail_message(&id))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn get_email_filters(file_name: Option<String>) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || credentials::get_email_filters(file_name))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let _ = log::set_logger(&STARTUP_LOGGER);
    log::set_max_level(log::LevelFilter::Warn);
    startup_log("Starting Personal Assistant");
    std::panic::set_hook(Box::new(|info| {
        startup_log(&format!("Application panic: {info}"));
    }));
    let result = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(ProcessManager::new())
        .setup(|app| {
            startup_log("Tauri setup started");
            let window = app.get_webview_window("main").ok_or_else(|| {
                std::io::Error::new(std::io::ErrorKind::NotFound, "Main window was not created")
            })?;
            window.center()?;
            window.unminimize()?;
            window.show()?;
            if let Err(error) = window.set_focus() {
                startup_log(&format!("Could not focus main window: {error}"));
            }
            startup_log(&format!("Main window shown. Visible: {:?}, minimized: {:?}, position: {:?}, size: {:?}",
                window.is_visible(), window.is_minimized(), window.outer_position(), window.inner_size()));
            let app_icon = Image::from_bytes(include_bytes!("../icons/tray.png"));
            let Ok(app_icon) = app_icon else {
                startup_log("Could not load tray icon; continuing without tray");
                payload::start_status_monitor();
                return Ok(());
            };

            let _ = window.set_icon(app_icon.clone());

            let menu = (|| -> tauri::Result<_> {
                let show = MenuItem::with_id(app, "show", "Show", true, None::<&str>)?;
                let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
                Menu::with_items(app, &[&show, &quit])
            })();

            if let Ok(menu) = menu {
            if let Err(error) = TrayIconBuilder::with_id("tray")
                .icon(app_icon.clone())
                .tooltip("Personal Assistant")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "quit" => app.exit(0),
                    "show" => {
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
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
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.unminimize();
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app) { startup_log(&format!("Tray unavailable: {error}")); }
            } else { startup_log("Menu unavailable; continuing without tray"); }

            if let Some(window) = app.get_webview_window("main") { let _ = window.show(); }
            payload::start_status_monitor();
            startup_log("Tauri setup completed");
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_all_status,
            get_app_logs,
            start_app,
            stop_app,
            rebuild_app,
            backup_repo,
            backup_wiki_db,
            start_payload,
            stop_payload,
            backup_payload_database,
            start_python_repl,
            get_credentials_doc,
            test_credentials,
            list_gmail_messages,
            delete_gmail_message,
            get_email_filters
        ])
        .run(tauri::generate_context!());
    if let Err(error) = result {
        startup_log(&format!("Application failed: {error}"));
        #[cfg(windows)]
        show_startup_error(&format!("The application could not start. {error}"));
    }
}
