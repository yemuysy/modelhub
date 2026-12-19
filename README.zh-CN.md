# ModelHub · 本地模型管理器

简体中文 · [English](README.md)

管理本地 GGUF、校验文件、比较自动加速与 CPU 推理。可选与 DocNest 联动。

<!-- gallery -->

[下载成品](https://github.com/yemuysy/modelhub/releases/latest) · [全部版本](https://github.com/yemuysy/modelhub/releases)

[![CI](https://github.com/yemuysy/modelhub/actions/workflows/check.yml/badge.svg)](https://github.com/yemuysy/modelhub/actions) [![Release](https://img.shields.io/github/v/release/yemuysy/modelhub)](https://github.com/yemuysy/modelhub/releases) [![MIT](https://img.shields.io/badge/license-MIT-25805f)](LICENSE)

![查看本地模型和显存](docs/screenshots/zh-CN/overview.png)

桌面界面使用示例数据。

## 本机推理测试

![本机推理测试](docs/screenshots/zh-CN/detail.png)

<!-- /gallery -->

## 设置与快捷键

![设置窗口](docs/screenshots/zh-CN/settings.png)

Windows 和 Linux 在侧栏选择“设置…”或按 Ctrl + ,。macOS 使用应用菜单中的“设置…”或按 ⌘ + ,。语言可跟随系统或指定简体中文、English，修改后自动保存。按 Esc 返回当前工作。默认试跑设备可以设为自动加速或仅用 CPU。单次试跑仍可另选设备。列表加载后再读取显卡状态，查询限时 2 秒，10 秒内复用结果。此设置独立于 DocNest。

[离线推理与维护](docs/inference.md)

## 开始使用

选择可信本地 GGUF。可以计算 SHA-256，与发布方比对。内置 Qwen3 4B Q4_K_M 校验值。可选从 Hugging Face 下载，校验后再保存。不会自动下载权重。模型与引擎各自适用原许可证。

ModelHub 可以独立使用。在程序旁的 runtime 目录中安装兼容的 llama-completion。Windows x64 可运行解压包里的 Setup-AI.ps1 安装引擎。没有引擎也能添加模型、校验文件。点击试跑，在本机启动独立进程，最长 180 秒，最多生成 128 个 token。自动加速失败时可选 CPU。首次输出含模型加载。速度取自引擎日志，显存估算仅为权重加 1.5 GiB，实际用量与上下文和后端有关。NVIDIA 数据需要 nvidia-smi。

“设为默认模型”会在下次启动时选中该模型。“清除默认选择”恢复自动选择程序目录中的预设模型。移除列表记录会保留文件。升级保留已有模型列表。过去使用同级 DocNest 引擎的用户请在 ModelHub 中单独安装引擎，若列表缺少模型，可用“添加 GGUF”选择已有文件。准备卸载其他程序时，请先确认模型文件保存在稳定位置。

展开“与 DocNest 联动（可选）”，确认“供 DocNest 使用”后才把显示的路径写入 DocNest/model.json。确认“恢复 DocNest 默认模型”后会清除其自定义路径。两项操作均保留文档索引和 ModelHub 默认模型。ModelHub 不会读取 DocNest 设置或自动启动其引擎。

## 数据和构建

模型列表和默认选择分别保存在本地应用数据目录的 ModelHub/settings.json 和 ModelHub/model.json。可在设置中切换并记住语言。Ctrl 或 Command + F 搜索。

开发需要 Rust stable、Tauri 2 系统依赖和 Node.js。Windows 需要 WebView2，Linux 需要 WebKitGTK 4.1。

    node tests/messages.cjs
    node scripts/check.cjs
    cargo test --locked --no-default-features
    cargo build --locked --release

[MIT](LICENSE)

## 版本、下载与恢复

在“设置…”中点击“版本与更新”，按需访问 GitHub 稳定版。Windows x64 便携版可以启动版本管理窗口。确认路径，完成任务并退出应用，输入 YES 后才更换主程序。下载包使用 GitHub 发布附件提供的 SHA-256 核验。摘要检查不等于代码签名。若第三方依赖变化，请单独解压完整包。

上次的可执行文件会保留在 Versions 目录。可在版本窗口选择回退。如果程序无法启动，先退出所有实例，把当前主程序另存，再将 Versions 下所需的文件复制回应用目录并恢复原文件名。此回退仅覆盖主程序，不迁移或恢复用户数据。首次安装没有旧版本。

主分支运行打包检查。推送与源码版本匹配的 vX.Y.Z 标签，所有必需平台测试、构建成功后自动发布正式附件。Windows 程序未签名，macOS 使用临时签名且未经公证。

GitHub 包不含权重或推理引擎。Windows x64 可在程序所在目录运行 Setup-AI.ps1 安装经过校验的 Vulkan 推理引擎。加 -Model 可选装 Qwen3 4B，约 2.5 GB。已有权重可直接选择。
