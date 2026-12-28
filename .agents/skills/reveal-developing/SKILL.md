---
name: reveal-developing
description: 用于基于 OpenChamber 的 Reveal 二次开发。在分析和开发定制需求、梳理代码逻辑、实现功能、修复缺陷、审查改动或同步上游代码时使用。
---

# Reveal 二次开发规范

## 与用户协作

- 面向资深程序员，先给结论，再给必要证据。技术用语准确，省去客套和基础知识铺垫。
- 分析复杂问题、解释复杂代码逻辑或需求时，**必须在答复中使用 Mermaid 图**（`flowchart` 表达分支/状态/因果链，`sequenceDiagram` 表达模块交互/异步时序）。图中使用实际模块、函数或业务概念，文字补充前提、结论和源码位置，标清推测与已验证事实。
- 用户提出技术判断时，明确说明同意、部分同意或不同意，给出源码、复现步骤或实验结果。证据不足时指出缺口和验证方法，禁止无依据附和。
- 遇到权限、环境限制或用户亲自操作更直接可靠时，立即说明限制、已完成步骤和当前状态，给出一条可直接执行的准确命令，不要反复尝试改变原始语义的绕行方案。

## git版本管理规范

日常在 `reveal` 分支开发，`main` 仅跟踪 `upstream/main`，只读任务保持当前分支。多机协作时必须先拉取并对齐 `origin/reveal`，再检查是否需要将 `reveal` 变基到最新 `main`。禁止修改官方 OpenChamber 文档（`README*`、`DOCUMENTATION.md`、`packages/docs`、guides、changelogs），同步时完整保留上游文档更新。

执行确定性同步与构建：

```bash
node .agents/skills/reveal-developing/scripts/sync-upstream.mjs
```

多机同步顺序、备份规则、冲突消解与推送规范见 [git-workflow.md](references/git-workflow.md)。

## 按需求跟踪

定制需求与缺陷修复在 `requirements/<requirement-name>/` 下维护 `requirements.md`、`design.md` 和 `progress.md`；外部参考源码放入 `/references/<产品名>/`。详见 [requirement-tracking.md](references/requirement-tracking.md)。

## 选择改动位置

1. 沿调用链定位入口、分发点和拥有业务规则的模块，核对受影响宿主（Web、Desktop、VS Code、Mobile、CLI/Server）。优先在 `packages/extensions`、`packages/sdk`、`RuntimeAPIs` 适配层或业务模块内完成改动。
2. **禁止污染公共入口。** 路由挂载、启动引导、全局命令面板和跨端桥接分发器只做通用接入与转发，业务逻辑放在对应业务模块或扩展中。
3. 缩小与上游代码的交叉范围。必须修改共享代码时遵守 `tools/oxlint/openchamber`、`anti-slop` 与单文件 800 行上限，在 `design.md` 记录原因与 rebase 复查项。
4. 产品界面文案展示为 `Reveal`，CLI 示例使用 `reveal` 并保持 `openchamber` 命令兼容；保留上游包名、配置路径、应用 ID 与 URL scheme。详见 [brand-and-cli.md](references/brand-and-cli.md)。

## 错误处理与验收

- **禁止用兜底代码掩盖问题。** 不吞异常、不静默失败、不伪造成功、不用 `any` 或无依据断言。区分请求失败与空结果，保留原始错误和上下文。
- 确需临时降级时，明确触发条件、清理时机和可见提示，权威状态到达后立即清除。
- 运行 `bun run check:changed` 及对应包测试验证定制行为、上游行为和失败路径，不通过关闭规则或降级类型绕过门禁。
