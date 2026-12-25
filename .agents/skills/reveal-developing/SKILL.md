---
name: reveal-developing
description: >-
  用于基于 OpenChamber 的 Reveal 二次开发。在分析和开发定制需求、梳理代码逻辑、实现功能、修复缺陷、审查改动或将官方 main 同步到 reveal 分支时使用。
---

# Reveal 二次开发规范

## 与用户协作

- 面向资深程序员，先给结论，再给必要证据。技术用语准确，省去客套和基础知识铺垫。
- 分析复杂问题、解释复杂代码逻辑或需求时，**必须在答复中使用 Mermaid 图**。用 `flowchart` 表达关键分支、状态变化或因果链，用 `sequenceDiagram` 表达模块交互和异步时序。图中使用实际模块、函数或业务概念，文字补充前提、结论和可核对的源码位置。标清推测与已验证事实。
- 用户提出技术判断时，明确说明同意、部分同意或不同意，给出源码、复现步骤或实验结果。证据不足时指出缺口和验证方法，禁止无依据附和。
- 遇到权限、环境或工具限制，或用户亲自操作明显更直接可靠时，立即说明限制、已完成的步骤和当前状态，给出一条适合用户当前终端、可直接执行的准确命令。不要反复尝试会改变原始语义的绕行方案。

## Upstream documentation and Reveal conventions

- Leave official OpenChamber documentation unchanged when customizing Reveal. This includes all README translations, package READMEs, `DOCUMENTATION.md`, the documentation site, guides and changelogs. Keep upstream documentation updates intact during sync. Before committing, check the diff for accidental documentation changes.
- Record important Reveal decisions, compatibility constraints and recurring pitfalls in this skill. Keep task scope, implementation details and test results in the corresponding local `requirements/` directory.
- Use Reveal for product labels and `reveal` in CLI examples. Keep `openchamber` as a compatible command for existing scripts, remote hosts and service restarts. Both commands use the same `@openchamber/web` CLI. Preserve upstream package names, configuration paths, app IDs and URL schemes.
- The CLI updater still targets the upstream package. Installing an upstream build can replace Reveal customizations, including the `reveal` command. Test both commands from the locally built package after rebasing.

## 分支与上游同步

Develop on `reveal`. Keep `main` tracking `upstream/main`. For read-only tasks stay on the current branch.

1. Check `git status -sb`, `git branch -avv` and `git remote -v`. Preserve local edits without stashing. Verify `upstream` is `openchamber/openchamber` and `origin` is `codingflows/reveal`.
2. Run `git fetch upstream main`. Stop if `git rev-list --left-right --count main...upstream/main` shows local-only commits. Otherwise run `git switch main` then `git merge --ff-only upstream/main`.
3. Run `git switch reveal`, `git branch <unique-backup> reveal`, then `git rebase --no-autostash --no-update-refs main`. Resolve conflicts per commit and verify `git merge-base --is-ancestor main reveal`. Push only on request. Use `--force-with-lease` for rewritten `reveal` history.

## 按需求跟踪

每项定制需求或缺陷修复在仓库根目录的 `requirements/<requirement-name>/` 下至少维护以下三份文档，随 `reveal` 分支跟踪。先查找已有目录，续做时先读三份文档，再核对当前代码和工作区。新需求可用简短、稳定的名称，如 `requirements/custom-command-palette/`。纯咨询不创建需求目录。

| 文档 | 维护内容 | 更新时机 |
| --- | --- | --- |
| `requirements.md` | 背景、目标、范围、可验证的验收标准。缺陷写明复现条件、实际行为和预期行为。 | 需求建立或范围变化时 |
| `design.md` | 相关源码路径与符号、探索结论、实现方案、关键设计取舍、受影响宿主与影响范围。说明为何在此处接入、哪些上游行为必须保留。 | 调研得出结论或方案变化时 |
| `progress.md` | 待办、已完成事项、验证命令与实际结果、未验证项和待解决问题。 | 取得进展、遇到阻塞或结束本次工作时 |

参考其他产品实现时，可将所需源码复制到仓库根目录的 `references/<产品名>/`，不带 `.git` 元数据。用根 `.gitignore` 的 `/references/` 排除本地副本，在 `design.md` 记录来源链接和版本。

## 选择改动位置

1. 先沿调用链定位入口、分发点和实际拥有业务规则的模块，核对受影响的宿主运行时：Web、Desktop、VS Code、Mobile 和 CLI/Server。修复缺陷时先确认错误状态最早出现的位置。能通过内置扩展 `packages/extensions` 与 `packages/sdk`、`RuntimeAPIs` 适配层、已有配置注册表或业务模块处理函数完成的改动，优先在这些位置完成。
2. **禁止污染公共入口。** 公共入口如服务路由挂载、窗口启动引导、全局命令面板和跨端桥接分发器只做通用接入、参数校验转换、调度和转发。具体业务的条件判断、分支和执行放在对应的业务模块或扩展实现中。例如，新增面板或状态栏能力优先走 `@openchamber/sdk` 扩展契约，跨端数据访问通过 `RuntimeAPIs` 按宿主实现，避免在共享 UI 组件里硬编码特定运行时分支或裸调 `fetch`。
3. 集中维护定制逻辑，缩小与上游代码的交叉范围。必须修改共享代码时，只保留必要的通用接入点，遵守仓库 `tools/oxlint/openchamber` 与 `anti-slop` 规则及单源码文件 800 行上限，在 `design.md` 记录现有扩展点为何不足、涉及哪些调用方与运行时，以及 rebase 后要复查的行为。避免无关重构、批量格式化和复制整段上游实现。

## 错误处理与验收

- **禁止用兜底代码掩盖问题。** 不吞异常、不静默失败、不伪造成功、不无依据地返回默认值，不添加捕获所有错误的宽泛回退，也不用 `any` 或无依据的类型断言掩盖未知数据结构。区分请求失败与空结果；发现异常状态、非法输入、配置缺失或依赖失败时及时暴露，保留原始错误和定位所需的操作、对象或配置键。异步失败要传递到能告知用户的层级。
- 确需降级或临时回退时，明确触发条件、影响范围、清理时机和观察方式。仅处理已识别的情形，权威状态到达后立即清除临时回退，并通过日志、诊断信息或界面提示使降级可见，其他错误继续传播。
- 按验收标准验证定制行为、受影响宿主上的原有上游行为和相关失败路径，运行 `bun run check:changed` 及对应包的测试，不通过关闭规则或降级类型绕过门禁。修复缺陷时对照修复前后的复现结果。检查最终差异是否包含可避免的公共入口改动，更新需求文档，明确报告验证结果、未验证项及原因。
