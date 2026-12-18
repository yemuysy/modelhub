fn main() {
    let base = std::path::PathBuf::from(std::env::args().nth(1).unwrap());
    let m = base.join("models").join(modelhub::NAME);
    let stop = std::sync::atomic::AtomicBool::new(false);
    assert_eq!(modelhub::digest(&m, &stop).unwrap(), modelhub::DIGEST);
    let engine = base.join("runtime").join(if cfg!(windows) {
        "llama-completion.exe"
    } else {
        "llama-completion"
    });
    println!(
        "{:?}",
        modelhub::generate(
            &engine,
            &m,
            "用一句话解释为什么天空是蓝色。",
            std::env::args().any(|s| s == "--cpu"),
            &stop
        )
        .unwrap()
    )
}
