#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod versions;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Mutex, OnceLock};
use tauri::Manager;
type R<T> = Result<T, &'static str>;
fn cmd(program: &str) -> Command {
    #[allow(unused_mut)]
    let mut c = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x08000000);
    }
    c
}
fn folder() -> R<PathBuf> {
    let p = dirs::data_local_dir().ok_or("config")?.join("ModelHub");
    fs::create_dir_all(&p).map_err(|_| "config")?;
    Ok(p)
}
fn save<T: serde::Serialize>(items: &T) -> R<()> {
    let dir = folder()?;
    let mut file = tempfile::NamedTempFile::new_in(&dir).map_err(|_| "config")?;
    serde_json::to_writer(&mut file, items).map_err(|_| "config")?;
    file.persist(dir.join("settings.json"))
        .map_err(|_| "config")?;
    Ok(())
}
fn load<T: serde::de::DeserializeOwned + Default>() -> R<T> {
    let f = folder()?.join("settings.json");
    if !f.exists() {
        return Ok(T::default());
    }
    serde_json::from_slice(&fs::read(f).map_err(|_| "config")?).map_err(|_| "config")
}
fn id(v: &Value) -> R<usize> {
    v["id"].as_u64().map(|i| i as usize).ok_or("missing")
}
fn open_path(path: &str) -> R<Value> {
    #[cfg(windows)]
    let mut c = cmd("explorer.exe");
    #[cfg(target_os = "linux")]
    let mut c = cmd("xdg-open");
    #[cfg(target_os = "macos")]
    let mut c = cmd("open");
    c.arg(path).spawn().map_err(|_| "openError")?;
    Ok(Value::Null)
}
#[derive(Default)]
struct Tasks {
    main: bool,
    probes: usize,
}
static TASKS: Mutex<Tasks> = Mutex::new(Tasks {
    main: false,
    probes: 0,
});
static CLOSING: AtomicBool = AtomicBool::new(false);
struct Work {
    handle: tauri::AppHandle,
    gpu: bool,
}
impl Work {
    fn enter(handle: tauri::AppHandle, gpu: bool) -> R<Self> {
        let mut tasks = TASKS.lock().map_err(|_| "busy")?;
        if CLOSING.load(Ordering::Acquire) {
            return Err("cancelled");
        }
        if gpu {
            if tasks.probes >= 2 {
                return Err("busy");
            }
            tasks.probes += 1;
        } else {
            if tasks.main {
                return Err("busy");
            }
            tasks.main = true;
            STOP.store(false, Ordering::Release);
        }
        Ok(Self { handle, gpu })
    }
}
impl Drop for Work {
    fn drop(&mut self) {
        let Ok(mut tasks) = TASKS.lock() else { return };
        if self.gpu {
            tasks.probes -= 1;
        } else {
            tasks.main = false;
        }
        let exit = CLOSING.load(Ordering::Acquire) && !tasks.main && tasks.probes == 0;
        drop(tasks);
        if exit {
            self.handle.exit(0);
        }
    }
}
fn cancel_before_close() -> bool {
    let Ok(tasks) = TASKS.lock() else {
        return false;
    };
    CLOSING.store(true, Ordering::Release);
    STOP.store(true, Ordering::Release);
    tasks.main || tasks.probes != 0
}
#[tauri::command]
async fn call(window: tauri::WebviewWindow, op: String, data: Value) -> R<Value> {
    if window.label() != "main" {
        return Err("failed");
    }
    if op == "cancel" {
        STOP.store(true, Ordering::Release);
        return Ok(Value::Null);
    }
    let guard = Work::enter(window.app_handle().clone(), op == "gpu")?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = guard;
        if op == "gpu" {
            static PROBE: OnceLock<modelhub::gpu::Probe> = OnceLock::new();
            return PROBE
                .get_or_init(Default::default)
                .read(&CLOSING)
                .map(Value::String);
        }
        if STOP.load(Ordering::Acquire) {
            return Err("cancelled");
        }
        dispatch(&op, &data)
    })
    .await
    .map_err(|_| "failed")?
}
#[cfg(target_os = "macos")]
mod settings_menu;
fn main() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder.setup(|app| {
        settings_menu::install(app)?;
        Ok(())
    });
    builder
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if cancel_before_close() {
                    api.prevent_close();
                }
                #[cfg(target_os = "macos")]
                if let Some(settings) = window.app_handle().get_webview_window("settings") {
                    let _ = settings.close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            #[cfg(target_os = "macos")]
            settings_menu::settings_language,
            #[cfg(target_os = "macos")]
            settings_menu::dismiss_settings,
            versions::release_info,
            versions::release_task,
            call
        ])
        .build(tauri::generate_context!())
        .expect("ModelHub failed to start / 启动失败")
        .run(|_, event| {
            if let tauri::RunEvent::ExitRequested {
                api, code: None, ..
            } = event
            {
                if cancel_before_close() {
                    api.prevent_exit()
                }
            }
        })
}
use modelhub::{valid, DIGEST, NAME};
use std::sync::atomic::{AtomicBool, Ordering};
static STOP: AtomicBool = AtomicBool::new(false);
fn dispatch(op: &str, data: &Value) -> R<Value> {
    let mut items: Vec<PathBuf> = load()?;
    let local = modelhub::settings()?;
    let base = local
        .engine
        .parent()
        .and_then(Path::parent)
        .ok_or("config")?;
    let engine = &local.engine;
    let selected = &local.path;
    let preset = [base.join("models").join(NAME), selected.clone()];
    for p in &preset {
        if !items.contains(p) && (valid(p) || (local.custom && p == selected)) {
            items.push(p.clone())
        }
    }
    match op {
        "list" => (),
        "add" => {
            let Some(file) = rfd::FileDialog::new()
                .add_filter("GGUF", &["gguf"])
                .pick_file()
            else {
                return Ok(Value::Null);
            };
            let path = dunce::canonicalize(file).map_err(|_| "badModel")?;
            if !valid(&path) {
                return Err("badModel");
            }
            if !items.contains(&path) {
                items.push(path)
            }
        }
        "resetDocNest" => {
            modelhub::export_to_docnest(None)?;
            return Ok(Value::Null);
        }
        "resetLocal" => {
            modelhub::save(None)?;
            return Ok(Value::Null);
        }
        "download" => {
            if items
                .iter()
                .any(|p| p.file_name().is_some_and(|s| s == NAME) && valid(p))
            {
                return Err("exists");
            }
            let dir = folder()?.join("models");
            fs::create_dir_all(&dir).map_err(|_| "config")?;
            let dest = dir.join(NAME);
            if !dest.exists() {
                let tmp = tempfile::NamedTempFile::new_in(&dir).map_err(|_| "config")?;
                let mut child=modelhub::inference::Running::spawn(cmd("curl").args(["-q","--proto","=https","--proto-redir","=https","--max-time","1800","--max-filesize","2497280256","-fsSL","-o"]).arg(tmp.path()).arg("https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf").stdin(std::process::Stdio::null()).stderr(std::process::Stdio::null()).stdout(std::process::Stdio::null()),"network")?;
                if !child
                    .wait(&STOP, std::time::Duration::from_secs(1800), "network")?
                    .success()
                {
                    return Err("network");
                }
                if modelhub::digest(tmp.path(), &STOP)? != DIGEST {
                    return Err("mismatch");
                }
                if STOP.load(Ordering::Acquire) {
                    return Err("cancelled");
                }
                tmp.persist_noclobber(&dest).map_err(|_| "config")?;
            } else if modelhub::digest(&dest, &STOP)? != DIGEST {
                return Err("mismatch");
            }
            if !items.contains(&dest) {
                items.push(dest)
            }
        }
        _ => {
            let i = id(data)?;
            let p = items.get(i).ok_or("missing")?;
            // Indices can change when another instance updates the list.
            if data["path"].as_str().ok_or("missing")? != p.to_str().ok_or("missing")? {
                return Err("missing");
            }
            if op == "forget" {
                if preset.contains(p) && (valid(p) || local.custom && p == selected) {
                    return Err("preset");
                }
                items.remove(i);
            } else {
                if !valid(p) {
                    return Err("badModel");
                }
                return match op {
                    "verify" => {
                        let sha = modelhub::digest(p, &STOP)?;
                        if p.file_name().is_some_and(|s| s == NAME) && sha != DIGEST {
                            return Err("mismatch");
                        }
                        Ok(json!({"known":sha==DIGEST,"sha":sha}))
                    }
                    "test" => {
                        let prompt = data["prompt"]
                            .as_str()
                            .filter(|s| !s.trim().is_empty() && s.chars().count() <= 2000)
                            .ok_or("promptError")?;
                        modelhub::generate(
                            engine,
                            p,
                            prompt,
                            data["cpu"].as_bool().unwrap_or(false),
                            &STOP,
                        )
                    }
                    "exportDocNest" => {
                        modelhub::export_to_docnest(Some(p.clone()))?;
                        Ok(Value::Null)
                    }
                    "setLocal" => {
                        modelhub::save(Some(p.clone()))?;
                        Ok(Value::Null)
                    }
                    "open" => open_path(p.parent().and_then(Path::to_str).ok_or("missing")?),
                    _ => Err("failed"),
                };
            }
        }
    }
    if op != "list" {
        save(&items)?;
    }
    let rows: Vec<_> = items
        .iter()
        .enumerate()
        .map(|(id, p)| {
            let usable = valid(p);
            json!({
                "id": id,
                "name": p.file_name().unwrap_or_default().to_string_lossy(),
                "path": p,
                "current": p == selected,
                "preset": preset.contains(p) && (usable || local.custom && p == selected),
                "size": fs::metadata(p).map(|x| x.len()).unwrap_or(0),
                "valid": usable,
            })
        })
        .collect();
    Ok(json!({"ready":engine.is_file(), "custom":local.custom, "items":rows}))
}
