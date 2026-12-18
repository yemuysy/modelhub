#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
mod versions;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Mutex, OnceLock};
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
#[tauri::command]
async fn call(op: String, data: Value) -> R<Value> {
    if op == "cancel" {
        STOP.store(true, Ordering::SeqCst);
        return Ok(Value::Null);
    }
    tauri::async_runtime::spawn_blocking(move || {
        static LOCK: OnceLock<Mutex<()>> = OnceLock::new();
        let _lock = LOCK
            .get_or_init(|| Mutex::new(()))
            .try_lock()
            .map_err(|_| "busy")?;
        dispatch(&op, &data)
    })
    .await
    .map_err(|_| "failed")?
}
fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            versions::release_info,
            versions::release_task,
            call
        ])
        .run(tauri::generate_context!())
        .expect("ModelHub failed to start / 启动失败")
}
use modelhub::{valid, DIGEST, NAME};
use std::sync::atomic::{AtomicBool, Ordering};
static STOP: AtomicBool = AtomicBool::new(false);
fn gpu() -> String {
    cmd("nvidia-smi")
        .args([
            "--query-gpu=name,memory.total,memory.free",
            "--format=csv,noheader,nounits",
        ])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default()
}
fn dispatch(op: &str, data: &Value) -> R<Value> {
    STOP.store(false, Ordering::SeqCst);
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
                let mut child=cmd("curl").args(["-q","--proto","=https","--proto-redir","=https","--max-time","1800","--max-filesize","2497280256","-fsSL","-o"]).arg(tmp.path()).arg("https://huggingface.co/Qwen/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q4_K_M.gguf").spawn().map_err(|_|"network")?;
                loop {
                    if STOP.load(Ordering::Relaxed) {
                        let _ = child.kill();
                        let _ = child.wait();
                        return Err("cancelled");
                    }
                    if let Some(code) = child.try_wait().map_err(|_| "network")? {
                        if !code.success() {
                            return Err("network");
                        }
                        break;
                    }
                    std::thread::sleep(std::time::Duration::from_millis(150));
                }
                if modelhub::digest(tmp.path(), &STOP)? != DIGEST {
                    return Err("mismatch");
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
                            .filter(|s| !s.trim().is_empty() && s.len() <= 2000)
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
    Ok(json!({"gpu":gpu(), "ready":engine.is_file(), "custom":local.custom, "items":rows}))
}
