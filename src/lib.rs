pub mod gpu;
pub mod inference;
type Result<T> = std::result::Result<T, &'static str>;
fn clean_path(p: &std::path::Path) -> bool {
    dunce::canonicalize(p).is_ok_and(|v| v == p)
}
pub const NAME: &str = "Qwen3-4B-Q4_K_M.gguf";
pub const DIGEST: &str = "7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5";
pub fn digest(path: &Path, stop: &AtomicBool) -> Result<String> {
    use sha2::{Digest, Sha256};
    let mut file = fs::File::open(path).map_err(|_| "badModel")?;
    let mut hash = Sha256::new();
    let mut buf = vec![0; 1024 * 1024];
    loop {
        if stop.load(Ordering::Relaxed) {
            return Err("cancelled");
        }
        let n = file.read(&mut buf).map_err(|_| "badModel")?;
        if n == 0 {
            break;
        }
        hash.update(&buf[..n])
    }
    Ok(hash.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
};
#[derive(serde::Serialize)]
pub struct Info {
    pub path: PathBuf,
    pub engine: PathBuf,
    pub ready: bool,
    pub custom: bool,
}
fn data_root() -> Result<PathBuf> {
    dirs::data_local_dir().ok_or("config")
}

fn local_config(root: &Path) -> PathBuf {
    root.join("ModelHub/model.json")
}

// Only confirmed export/reset commands can write to DocNest.
pub fn export_to_docnest(path: Option<PathBuf>) -> Result<()> {
    export_at(&data_root()?, path)
}
fn export_at(root: &Path, path: Option<PathBuf>) -> Result<()> {
    save_to(&root.join("DocNest/model.json"), path)
}
pub fn valid(path: &Path) -> bool {
    if !path.is_absolute()
        || !path
            .extension()
            .is_some_and(|s| s.eq_ignore_ascii_case("gguf"))
        || !crate::clean_path(path)
        || !path.is_file()
    {
        return false;
    }
    #[cfg(windows)]
    if path.to_string_lossy().starts_with(r"\\") {
        return false;
    }
    let mut magic = [0u8; 4];
    fs::File::open(path)
        .and_then(|mut f| f.read_exact(&mut magic))
        .is_ok()
        && magic == *b"GGUF"
}
pub fn save(path: Option<PathBuf>) -> Result<()> {
    save_to(&local_config(&data_root()?), path)
}
fn save_to(cfg: &Path, path: Option<PathBuf>) -> Result<()> {
    if path.as_ref().is_some_and(|p| !valid(p)) {
        return Err("badModel");
    }
    let dir = cfg.parent().ok_or("config")?;
    fs::create_dir_all(dir).map_err(|_| "config")?;
    let mut temp = tempfile::NamedTempFile::new_in(dir).map_err(|_| "config")?;
    serde_json::to_writer(&mut temp, &path).map_err(|_| "config")?;
    temp.persist(cfg).map_err(|_| "config")?;
    Ok(())
}
pub fn settings() -> Result<Info> {
    let dir = std::env::current_exe()
        .map_err(|_| "config")?
        .parent()
        .ok_or("config")?
        .to_owned();
    Ok(settings_at(&dir, &local_config(&data_root()?)))
}
fn settings_at(dir: &Path, cfg: &Path) -> Info {
    let engine = dir.join("runtime").join(if cfg!(windows) {
        "llama-completion.exe"
    } else {
        "llama-completion"
    });
    let saved: Option<PathBuf> = fs::read(cfg)
        .ok()
        .and_then(|v| serde_json::from_slice(&v).ok());
    let custom = saved.is_some();
    let path = saved.unwrap_or_else(|| dir.join("models").join("Qwen3-4B-Q4_K_M.gguf"));
    Info {
        ready: engine.is_file() && valid(&path),
        path,
        engine,
        custom,
    }
}
pub fn generate(
    engine: &Path,
    model: &Path,
    prompt: &str,
    cpu: bool,
    stop: &AtomicBool,
) -> Result<serde_json::Value> {
    if !engine.is_file() {
        return Err("engine");
    }
    if !valid(model) {
        return Err("badModel");
    }
    let result = crate::inference::generate(engine, model, prompt, cpu, stop, 128)?;
    serde_json::to_value(result).map_err(|_| "generation")
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn remember_and_restore_model() {
        let temp = tempfile::tempdir().unwrap();
        let dir = dunce::canonicalize(temp.path()).unwrap();
        let cfg = dir.join("preferences/model.json");
        let model = dir.join("替代模型.gguf");
        fs::write(&model, b"GGUFfixture").unwrap();
        let default = settings_at(&dir, &cfg);
        assert!(!default.custom);
        save_to(&cfg, Some(model.clone())).unwrap();
        assert_eq!(settings_at(&dir, &cfg).path, model);
        assert!(save_to(&cfg, Some(dir.join("missing.gguf"))).is_err());
        assert_eq!(settings_at(&dir, &cfg).path, model);
        save_to(&cfg, None).unwrap();
        assert_eq!(settings_at(&dir, &cfg).path, default.path);
    }
    #[test]
    fn local_model_is_independent_of_docnest() {
        let tmp = tempfile::tempdir().unwrap();
        let root = dunce::canonicalize(tmp.path()).unwrap();
        let base = root.join("app/ModelHub");
        let cfg = local_config(&root);
        let peer = root.join("DocNest/model.json");
        let one = root.join("one.gguf");
        let two = root.join("two.gguf");
        fs::write(&one, b"GGUFone").unwrap();
        fs::write(&two, b"GGUFtwo").unwrap();
        save_to(&cfg, Some(one.clone())).unwrap();
        assert!(!peer.exists());
        export_at(&root, Some(two.clone())).unwrap();
        let peer_bytes = fs::read(&peer).unwrap();
        assert_eq!(settings_at(&base, &cfg).path, one);
        assert_eq!(settings_at(&base, &peer).path, two);
        let sibling = root.join("app/DocNest/runtime");
        fs::create_dir_all(&sibling).unwrap();
        let standalone = settings_at(&base, &cfg);
        let engine_name = standalone.engine.file_name().unwrap();
        fs::write(sibling.join(engine_name), b"fixture").unwrap();
        assert!(!settings_at(&base, &cfg).ready);
        assert_eq!(standalone.engine, base.join("runtime").join(engine_name));
        fs::create_dir_all(base.join("runtime")).unwrap();
        fs::write(&standalone.engine, b"fixture").unwrap();
        assert!(settings_at(&base, &cfg).ready);
        fs::remove_file(&one).unwrap();
        assert!(!settings_at(&base, &cfg).ready);
        assert!(export_at(&root, Some(one)).is_err());
        save_to(&cfg, None).unwrap();
        assert_eq!(fs::read(&peer).unwrap(), peer_bytes);
        save_to(&cfg, Some(two.clone())).unwrap();
        export_at(&root, None).unwrap();
        assert!(!settings_at(&base, &peer).custom);
        fs::remove_file(&peer).unwrap();
        assert_eq!(settings_at(&base, &cfg).path, two);
    }

    #[test]
    fn invalid_weights() {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("model.gguf");
        fs::write(&p, b"test").unwrap();
        assert!(!valid(&p))
    }
}
