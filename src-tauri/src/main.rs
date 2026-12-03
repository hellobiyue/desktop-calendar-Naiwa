#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use std::{collections::BTreeMap, fs, path::PathBuf, sync::Mutex};
use tauri::{Manager, PhysicalPosition, WebviewWindow, WindowEvent};

#[derive(Copy, Clone, Debug, Deserialize, Serialize)]
struct Position {
    x: i32,
    y: i32,
}

#[derive(Copy, Clone, Default, Deserialize, Serialize)]
#[serde(default)]
struct Settings {
    skin: Option<Skin>,
    position: Option<Position>,
    display: DisplayOptions,
}

#[derive(Copy, Clone, Deserialize, Serialize)]
#[serde(rename_all = "kebab-case")]
enum Skin {
    PeachPond,
    MoonTide,
    MilkFamily,
}

#[derive(Copy, Clone, Deserialize, Serialize)]
#[serde(default)]
struct DisplayOptions {
    lunar: bool,
    festivals: bool,
    workdays: bool,
}

impl Default for DisplayOptions {
    fn default() -> Self {
        Self { lunar: true, festivals: true, workdays: true }
    }
}

#[derive(Copy, Clone, Deserialize)]
#[serde(rename_all = "lowercase")]
enum DisplayLayer {
    Lunar,
    Festivals,
    Workdays,
}

#[derive(Copy, Clone, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum WorkMark {
    Off,
    Work,
}

struct Store {
    path: PathBuf,
    settings: Mutex<Settings>,
}

impl Store {
    fn open(path: PathBuf) -> Self {
        // Decode fields separately so one invalid setting need not discard the other.
        let mut settings = Settings::default();
        if let Ok(bytes) = fs::read(&path) {
            if let Ok(json) = serde_json::from_slice::<serde_json::Value>(&bytes) {
                settings.skin = serde_json::from_value(json["skin"].clone()).ok();
                settings.position = serde_json::from_value(json["position"].clone()).ok();
                settings.display = serde_json::from_value(json["display"].clone()).unwrap_or_default();
            }
        }
        Self { path, settings: Mutex::new(settings) }
    }

    fn update(&self, change: impl FnOnce(&mut Settings)) -> Result<(), String> {
        let mut current = self.settings.lock().map_err(|e| e.to_string())?;
        let mut next = *current;
        change(&mut next);
        let bytes = serde_json::to_vec_pretty(&next).map_err(|e| e.to_string())?;
        let temporary = self.path.with_extension("tmp");
        fs::create_dir_all(self.path.parent().expect("settings path has a directory"))
            .map_err(|e| e.to_string())?;
        fs::write(&temporary, bytes).map_err(|e| e.to_string())?;
        fs::rename(temporary, &self.path).map_err(|e| e.to_string())?;
        *current = next;
        Ok(())
    }
}

#[tauri::command]
fn read_skin(store: tauri::State<'_, Store>) -> Option<Skin> {
    store.settings.lock().ok()?.skin
}

#[tauri::command]
fn save_skin(skin: Skin, store: tauri::State<'_, Store>) -> Result<(), String> {
    store.update(|settings| settings.skin = Some(skin))
}

#[tauri::command]
fn read_calendar_display(store: tauri::State<'_, Store>) -> DisplayOptions {
    store.settings.lock().map(|settings| settings.display).unwrap_or_default()
}

#[tauri::command]
fn set_calendar_display(layer: DisplayLayer, enabled: bool, store: tauri::State<'_, Store>) -> Result<(), String> {
    store.update(|settings| match layer {
        DisplayLayer::Lunar => settings.display.lunar = enabled,
        DisplayLayer::Festivals => settings.display.festivals = enabled,
        DisplayLayer::Workdays => settings.display.workdays = enabled,
    })
}

fn holiday_source(year: u16) -> Option<String> {
    let notices: serde_json::Value = serde_json::from_str(include_str!("../../src/annual-holidays.json")).ok()?;
    notices[year.to_string()]["source"].as_str().map(str::to_owned)
}

fn holiday_cache(app: &tauri::AppHandle, year: u16) -> Result<PathBuf, String> {
    if holiday_source(year).is_none() {
        return Err("年度公告尚未收录".into());
    }
    app.path().app_config_dir().map(|path| path.join("annual-holidays").join(format!("{year}.json")))
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn read_holiday_cache(app: tauri::AppHandle, year: u16) -> Option<BTreeMap<String, WorkMark>> {
    let path = holiday_cache(&app, year).ok()?;
    if fs::metadata(&path).ok()?.len() > 16_384 {
        return None;
    }
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}

#[tauri::command]
fn save_holiday_cache(app: tauri::AppHandle, year: u16, marks: BTreeMap<String, WorkMark>) -> Result<(), String> {
    let path = holiday_cache(&app, year)?;
    let prefix = format!("{year}-");
    if !marks.keys().all(|key| key.len() == 10 && key.starts_with(&prefix))
        || !(20..=50).contains(&marks.values().filter(|mark| matches!(mark, WorkMark::Off)).count())
    {
        return Err("班休数据校验失败".into());
    }
    let store = app.state::<Store>();
    let _guard = store.settings.lock().map_err(|error| error.to_string())?;
    let temp = path.with_extension("tmp");
    let bytes = serde_json::to_vec_pretty(&marks).map_err(|error| error.to_string())?;
    fs::create_dir_all(path.parent().expect("annual cache directory")).map_err(|error| error.to_string())?;
    fs::write(&temp, bytes).map_err(|error| error.to_string())?;
    fs::rename(temp, path).map_err(|error| error.to_string())
}

#[tauri::command]
async fn fetch_holiday_notice(year: u16) -> Result<String, String> {
    let url = holiday_source(year).ok_or_else(|| "年度公告尚未收录".to_owned())?;
    tauri::async_runtime::spawn_blocking(move || {
        let windows = std::env::var_os("SystemRoot").ok_or_else(|| "找不到 Windows 系统目录".to_owned())?;
        let client = PathBuf::from(windows).join("System32").join("curl.exe");
        let mut command = std::process::Command::new(client);
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            command.creation_flags(CREATE_NO_WINDOW);
        }
        let output = command.args([
            "--fail", "--silent", "--show-error", "--location", "--compressed", "--max-time", "12",
            "--max-filesize", "1000000", "--proto", "=https", "--proto-redir", "=https", &url,
        ]).output().map_err(|error| error.to_string())?;
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).trim().to_owned());
        }
        String::from_utf8(output.stdout).map_err(|error| error.to_string())
    }).await.map_err(|error| error.to_string())?
}

#[tauri::command]
fn window_drag_anchor(window: WebviewWindow) -> Result<Position, String> {
    let mouse = window.cursor_position().map_err(|error| error.to_string())?;
    let origin = window.outer_position().map_err(|error| error.to_string())?;
    Ok(Position { x: mouse.x as i32 - origin.x, y: mouse.y as i32 - origin.y })
}

#[tauri::command]
fn follow_window_drag(window: WebviewWindow, anchor: Position) -> Result<(), String> {
    let mouse = window.cursor_position().map_err(|error| error.to_string())?;
    window.set_position(PhysicalPosition::new(mouse.x as i32 - anchor.x, mouse.y as i32 - anchor.y))
        .map_err(|error| error.to_string())
}

fn remember_position(window: &tauri::Window) {
    if window.is_minimized().unwrap_or(false) {
        return;
    }
    if let Ok(point) = window.outer_position() {
        let store = window.state::<Store>();
        if let Err(error) = store.update(|settings| {
            settings.position = Some(Position { x: point.x, y: point.y });
        }) {
            eprintln!("Could not save calendar window position: {error}");
        }
    }
}

fn restore_position(window: &WebviewWindow, saved: Option<Position>) -> tauri::Result<()> {
    let monitors = window.available_monitors()?;
    let first = window.primary_monitor()?.or_else(|| monitors.first().cloned());
    let Some(primary) = first else { return window.center() };
    let point = saved.and_then(|point| {
        monitors.iter().find_map(|monitor| {
            let area = monitor.work_area();
            let x = i64::from(area.position.x);
            let y = i64::from(area.position.y);
            let right = x + i64::from(area.size.width);
            let bottom = y + i64::from(area.size.height);
            let px = i64::from(point.x);
            let py = i64::from(point.y);
            if px < x || px >= right || py < y || py >= bottom {
                return None;
            }
            let side = (360.0 * monitor.scale_factor()).ceil() as i64;
            Some(PhysicalPosition::new(
                px.min((right - side).max(x)) as i32,
                py.min((bottom - side).max(y)) as i32,
            ))
        })
    });
    let point = point.unwrap_or_else(|| {
        let area = primary.work_area();
        let side = (360.0 * primary.scale_factor()).ceil() as i64;
        PhysicalPosition::new(
            (i64::from(area.position.x) + ((i64::from(area.size.width) - side) / 2).max(0)) as i32,
            (i64::from(area.position.y) + ((i64::from(area.size.height) - side) / 2).max(0)) as i32,
        )
    });
    window.set_position(point)
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let store = Store::open(app.path().app_config_dir()?.join("settings.json"));
            let saved = store.settings.lock().ok().and_then(|settings| settings.position);
            app.manage(store);
            let window = app.get_webview_window("main").expect("main window configured");
            if let Err(error) = restore_position(&window, saved) {
                eprintln!("Could not restore calendar window position: {error}");
                let _ = window.center();
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if matches!(event, WindowEvent::CloseRequested { .. }) {
                remember_position(window);
            }
        })
        .invoke_handler(tauri::generate_handler![
            read_skin, save_skin, read_calendar_display, set_calendar_display, fetch_holiday_notice,
            read_holiday_cache, save_holiday_cache, window_drag_anchor, follow_window_drag
        ])
        .run(tauri::generate_context!())
        .expect("could not run desktop calendar");
}
