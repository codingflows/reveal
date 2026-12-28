# Git 版本管理与上游同步

## 为什么必须先同步 `origin` 再判断 `main` 变基

`reveal` 分支在多台电脑上协同开发，并定期变基到 `main`（跟踪 `upstream/main`）。如果不先拉取并对齐 `origin/reveal`，直接拿本机旧的 `reveal` 变基到 `upstream/main`，会把另一台电脑已经做过变基并 force-push 的历史在本机重放一遍，导致重复解冲突并漏掉 `origin/reveal` 上的新提交。

```mermaid
flowchart TD
    Pre["1. 校验工作区干净与远端配置\norigin = codingflows/reveal\nupstream = openchamber/openchamber"] --> Fetch["2. 同时拉取双远端\ngit fetch origin --prune\ngit fetch upstream main"]
    Fetch --> MainFF["3. 快进更新本地 main\n校验 main...upstream/main 左侧为 0\ngit switch main && git merge --ff-only upstream/main"]
    MainFF --> ReconcileReveal["4. 对齐本地 reveal 与 origin/reveal\n快进或重置到已变基的 origin/reveal\n（保留本机尚未推送的独有提交）"]
    ReconcileReveal --> Ancestor{"5. main 是否已是\nreveal 的祖先？"}
    Ancestor -->|"是（另一台电脑已完成变基）"| Build["6. 安装依赖并重新构建\nbun install --frozen-lockfile\nbun run build"]
    Ancestor -->|"否（官方有新提交）"| Rebase["创建 backup/reveal-before-rebase-<sha>\ngit rebase --no-autostash --no-update-refs main"]
    Rebase --> Build
```

## 同步与构建脚本

在仓库根目录执行：

```bash
node .agents/skills/reveal-developing/scripts/sync-upstream.mjs
```

可选参数：
- `--dry-run`：仅检查工作区、远端差异和祖先关系，不修改分支、不执行构建。
- `--no-build`：仅完成分支同步，跳过 `bun install` 与 `bun run build`。

## 冲突消解与推送规范

当 `git rebase --no-autostash --no-update-refs main` 遇到冲突暂停（退出码 `2`）时：

1. 检查 `git status -sb`，对照两侧改动意图（`git show REBASE_HEAD` 与 `git log -p -n 3 HEAD -- <file>`）。
2. 结合上游改动与 Reveal 定制逻辑逐文件解决冲突，禁止盲目用单侧整文件覆盖。
3. 暂存解决后的文件，执行 `GIT_EDITOR=true git rebase --continue`。
4. 完成后校验 `git merge-base --is-ancestor main reveal`，并检查未误改官方 OpenChamber 文档（`README*`、`DOCUMENTATION.md`、`packages/docs`、guides、changelogs）。
5. 执行 `bun install --frozen-lockfile && bun run build` 与 `bun run check:changed -- --base main --ratchet-only`。
6. 仅在用户明确要求推送时才推送远端：`git push origin main` 与 `git push --force-with-lease origin reveal`。
