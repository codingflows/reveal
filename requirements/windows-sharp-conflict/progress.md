# Verification

- Reproduced both load orders in fresh Node 24.22.2 processes on Windows x64.
- Verified a clean offline install in a detached worktree and an existing install on `reveal` with Bun 1.5.0. The existing install retained obsolete junctions. Removed the stale local links and packages after checking that no retained package referenced them.
- Ran `bun install --offline --frozen-lockfile` again. The lockfile stayed unchanged. `bun why sharp` listed only 0.35.6. Node loaded one libvips DLL and neither workspace could resolve Transformers.
- 36 tests passed across `scripts/brand/generate.test.mjs`, `useDictation.test.ts`, `browserVoiceService.test.ts`, `speechTurns.test.ts` and `routing/iuliia/worker.test.js`.
- Verified all 344 direct runtime and development dependency declarations across 25 workspaces. The lockfile dropped 49 entries and preserved all 2,006 remaining entries. Electron's binary check passed.
- `bun run check:changed -- --base HEAD --fast` passed with existing UI lint warnings. The fast check excludes dead code. Verification covered module loading and tests on Windows, without launching the desktop UI.
