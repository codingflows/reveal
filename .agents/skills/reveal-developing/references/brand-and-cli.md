# 品牌标识与 CLI 兼容约定

- **品牌与命令兼容**：界面产品名称使用 `Reveal`，CLI 示例使用 `reveal`，同时保留 `openchamber` 作为兼容命令以支持已有脚本、远端主机与服务重启。两个命令共用 `@openchamber/web` 的同一套 CLI 入口。
- **保持上游底层标识不变**：保留上游 package 名称（`@openchamber/*`）、配置文件路径、应用 ID（appId）及 URL scheme，避免破坏存量配置、插件和跨端通信。
- **CLI 自更新风险与变基后验证**：CLI 内置更新器仍指向官方上游包，执行上游自更新可能会覆盖 Reveal 定制内容（包括 `reveal` 命令入口）。每次完成上游 rebase 并构建后，必须基于本地构建产物同时验证 `reveal` 和 `openchamber` 两个命令。
