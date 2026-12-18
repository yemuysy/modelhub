# ModelHub · Local model manager

English · [简体中文](README.zh-CN.md)

Catalog GGUF files, compare accelerated and CPU inference, and select a model for DocNest.

<!-- gallery -->

[Download](https://github.com/yemuysy/modelhub/releases/latest) · [All releases](https://github.com/yemuysy/modelhub/releases)

[![CI](https://github.com/yemuysy/modelhub/actions/workflows/check.yml/badge.svg)](https://github.com/yemuysy/modelhub/actions) [![Release](https://img.shields.io/github/v/release/yemuysy/modelhub)](https://github.com/yemuysy/modelhub/releases) [![MIT](https://img.shields.io/badge/license-MIT-25805f)](LICENSE)

![Local models and VRAM](docs/screenshots/en/overview.png)

App interface shown with sample data.

## Local inference test

![Local inference test](docs/screenshots/en/detail.png)

<!-- /gallery -->

## Getting started

Choose a trusted local GGUF. Compare SHA-256 with its publisher. Qwen3 4B Q4_K_M has a built-in reference digest. The optional Hugging Face download verifies the file before saving. No automatic model downloads. Weights and runtimes have separate licenses.

Place ModelHub and DocNest under one trusted parent folder to reuse the default weights and engine. On other systems place a compatible llama-completion in runtime next to the executable. A local test runs for up to 180 seconds and 128 generated tokens. Try CPU mode if acceleration fails. First output includes loading. Speed comes from the runtime log. The VRAM estimate adds 1.5 GiB to weight size. Context and backend affect actual usage. NVIDIA reporting requires nvidia-smi.

Use in DocNest writes DocNest/model.json without changing document indexes. Test before switching. Select the original file again or reset the default path if inference fails. Removing entries keeps weights. Current and default models are detected automatically.

## Data and build

Settings live in ModelHub/settings.json under local application data. The sidebar remembers your language. Use Ctrl or Command + F to search.

Install stable Rust, Tauri 2 platform prerequisites and Node.js. Windows needs WebView2 and Linux needs WebKitGTK 4.1.

    node tests/messages.cjs
    node scripts/check.cjs
    cargo test --locked --no-default-features
    cargo build --locked --release

[MIT](LICENSE)

## Updates and recovery

Open **Version & updates** in the sidebar to check stable releases on demand. The Windows x64 portable updater checks the archive against the SHA-256 digest published by GitHub. The digest is not a code signature. Finish active tasks, close the app, check the destination and type YES to replace the executable. Extract a full release separately when dependencies change.

The previous executable is kept under Versions. Select Restore previous in the version dialog. If startup fails, exit all instances, save the current executable separately and copy the desired version back under its original filename. Rollback covers the main binary only. User files and settings are separate. No rollback exists on a fresh install.

Main branch builds produce test packages. Push a matching vX.Y.Z tag to publish after required checks pass. Windows packages are unsigned. macOS packages use ad hoc signing without notarization.

GitHub packages exclude model weights and the runtime. On Windows x64 run Setup-AI.ps1 from the app folder for a verified Vulkan runtime. Pass -Model to also download Qwen3 4B (about 2.5 GB), or choose existing weights.
