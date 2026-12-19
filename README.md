# ModelHub · Local model manager

English · [简体中文](README.zh-CN.md)

Catalog GGUF files, verify checksums and compare accelerated and CPU inference. DocNest integration is optional.

<!-- gallery -->

[Download](https://github.com/yemuysy/modelhub/releases/latest) · [All releases](https://github.com/yemuysy/modelhub/releases)

[![CI](https://github.com/yemuysy/modelhub/actions/workflows/check.yml/badge.svg)](https://github.com/yemuysy/modelhub/actions) [![Release](https://img.shields.io/github/v/release/yemuysy/modelhub)](https://github.com/yemuysy/modelhub/releases) [![MIT](https://img.shields.io/badge/license-MIT-25805f)](LICENSE)

![Local models and VRAM](docs/screenshots/en/overview.png)

App interface shown with sample data.

## Local inference test

![Local inference test](docs/screenshots/en/detail.png)

<!-- /gallery -->

## Settings and keyboard access

![Settings window](docs/screenshots/en/settings.png)

On Windows and Linux choose **Settings…** in the sidebar or press Ctrl + comma. On macOS use the app menu or Command + comma. Follow the system language or select English or Simplified Chinese. Changes are saved immediately. Press Esc to return to your work. Set the default test device to Auto acceleration or CPU only. You can override it for a single test. GPU detection runs after the list loads, times out after two seconds and reuses readings for ten seconds. These preferences apply to ModelHub alone.

[Offline inference and maintenance](docs/inference.md)

## Getting started

Choose a trusted local GGUF. Compare SHA-256 with its publisher. Qwen3 4B Q4_K_M has a built-in reference digest. The optional Hugging Face download verifies the file before saving. No automatic model downloads. Weights and runtimes have separate licenses.

ModelHub runs independently. Install a compatible llama-completion in its own runtime directory next to the executable. On Windows x64, run Setup-AI.ps1 from the extracted package to install the engine. You can still add and verify models without it. A local test runs for up to 180 seconds and 128 generated tokens. Try CPU mode if acceleration fails. First output includes loading. Speed comes from the runtime log. The VRAM estimate adds 1.5 GiB to weight size. Context and backend affect actual usage. NVIDIA reporting requires nvidia-smi.

**Set as default** selects the model to open on the next launch. **Clear selection** restores automatic selection of the bundled model path. Removing a list entry keeps its file. Existing catalogs are preserved. If you previously relied on a neighboring DocNest installation, install the engine locally and use **Add GGUF** to register any missing model. Choose a stable file location if you plan to uninstall another application.

Under **DocNest integration (optional)**, confirm **Use in DocNest** to write the displayed path to DocNest/model.json. **Reset DocNest model** restores its default path after confirmation. Neither action changes the document index or ModelHub preference. ModelHub never reads DocNest settings or starts its runtime automatically.

## Data and build

The catalog lives in ModelHub/settings.json and the default selection lives in ModelHub/model.json under local application data. Settings remembers your language. Use Ctrl or Command + F to search.

Install stable Rust, Tauri 2 platform prerequisites and Node.js. Windows needs WebView2 and Linux needs WebKitGTK 4.1.

    node tests/messages.cjs
    node scripts/check.cjs
    cargo test --locked --no-default-features
    cargo build --locked --release

[MIT](LICENSE)

## Updates and recovery

Open **Settings… → Version & updates** to check stable releases on demand. The Windows x64 portable updater checks the archive against the SHA-256 digest published by GitHub. The digest is not a code signature. Finish active tasks, close the app, check the destination and type YES to replace the executable. Extract a full release separately when dependencies change.

The previous executable is kept under Versions. Select Restore previous in the version dialog. If startup fails, exit all instances, save the current executable separately and copy the desired version back under its original filename. Rollback covers the main binary only. User files and settings are separate. No rollback exists on a fresh install.

Main branch builds produce test packages. Push a matching vX.Y.Z tag to publish after required checks pass. Windows packages are unsigned. macOS packages use ad hoc signing without notarization.

GitHub packages exclude model weights and the runtime. On Windows x64 run Setup-AI.ps1 from the app folder for a verified Vulkan runtime. Pass -Model to also download Qwen3 4B (about 2.5 GB), or choose existing weights.
