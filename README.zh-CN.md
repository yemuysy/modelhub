# ModelHub · 本地模型管理器

简体中文 · [English](README.md)

管理 GGUF，比较显卡与 CPU 推理，并为 DocNest 选择模型。

<!-- gallery -->

[下载成品](https://github.com/yemuysy/modelhub/releases/latest) · [全部版本](https://github.com/yemuysy/modelhub/releases)

[![CI](https://github.com/yemuysy/modelhub/actions/workflows/check.yml/badge.svg)](https://github.com/yemuysy/modelhub/actions) [![Release](https://img.shields.io/github/v/release/yemuysy/modelhub)](https://github.com/yemuysy/modelhub/releases) [![MIT](https://img.shields.io/badge/license-MIT-25805f)](LICENSE)

![查看本地模型和显存](docs/screenshots/zh-CN/overview.png)

桌面界面使用示例数据。

## 本机推理测试

![本机推理测试](docs/screenshots/zh-CN/detail.png)

<!-- /gallery -->

## 开始使用

选择可信本地 GGUF。可以计算 SHA-256，与发布方比对。内置 Qwen3 4B Q4_K_M 校验值。可选从 Hugging Face 下载，校验后再保存。不会自动下载权重。模型与引擎各自适用原许可证。

把 ModelHub 和 DocNest 放在同一父目录可复用默认权重和推理引擎。只从可信安装目录运行。非 Windows 系统需自行放置兼容的 llama-completion 到程序旁的 runtime 目录。点击试跑，在本机启动独立进程，最长 180 秒，最多生成 128 个 token。自动加速失败时可选 CPU。首次输出含模型加载。速度取自引擎日志，显存估算仅为权重加 1.5 GiB，实际用量与上下文和后端有关。NVIDIA 数据需要 nvidia-smi。

“供 DocNest 使用”会改写 DocNest/model.json，不修改文档索引。先试跑再切换，失败可重新选原文件或恢复默认路径。移除记录会保留权重，默认模型和当前模型会自动发现。

## 数据和构建

配置保存在系统本地应用数据目录的 ModelHub/settings.json。侧栏可切换并记住语言。Ctrl 或 Command + F 搜索。

开发需要 Rust stable、Tauri 2 系统依赖和 Node.js。Windows 需要 WebView2，Linux 需要 WebKitGTK 4.1。

    node tests/messages.cjs
    node scripts/check.cjs
    cargo test --locked --no-default-features
    cargo build --locked --release

[MIT](LICENSE)

## 版本、下载与恢复

点击侧栏的“版本与更新”，按需访问 GitHub 稳定版。Windows x64 便携版可以启动版本管理窗口。确认路径，完成任务并退出应用，输入 YES 后才更换主程序。下载包使用 GitHub 发布附件提供的 SHA-256 核验。摘要检查不等于代码签名。若第三方依赖变化，请单独解压完整包。

上次的可执行文件会保留在 Versions 目录。可在版本窗口选择回退。如果程序无法启动，先退出所有实例，把当前主程序另存，再将 Versions 下所需的文件复制回应用目录并恢复原文件名。此回退仅覆盖主程序，不迁移或恢复用户数据。首次安装没有旧版本。

主分支运行打包检查。推送与源码版本匹配的 vX.Y.Z 标签，所有必需平台测试、构建成功后自动发布正式附件。Windows 程序未签名，macOS 使用临时签名且未经公证。

GitHub 包不含权重或推理引擎。Windows x64 可在程序所在目录运行 Setup-AI.ps1 安装经过校验的 Vulkan 推理引擎。加 -Model 可选装 Qwen3 4B，约 2.5 GB。已有权重可直接选择。
