# Reveal display name status

Updated shared labels, host resources, packaging and the CLI. Added regression coverage for translations, user values, PWA defaults and update filenames.

## Verified on Windows

- `bun run check:changed -- --base HEAD --fast` passed type checks, lint, the comparison with HEAD and the file size check. The fast run omitted Knip, which was unavailable locally. `git diff --check` passed.
- Isolated Bun and Node tests covered the shared UI, 17 locales, native menus, tray, desktop profile selection, notifications, VS Code and packaging helpers. An isolated hidden Electron window loaded the web HTML bootstrap and verified the title, menu labels, default PWA name and a custom name containing OpenChamber.
- The web Vitest run covered 16 suites with 607 passing tests, 9 skipped and 12 failures. These same 12 CLI and update failures reproduced with the HEAD sources. Both Linux desktop suites reproduced the same 10 path and symlink failures at HEAD. A separate Linux payload fixture accepted the new desktop name, rejected the old name and kept the managed entry key.
- The startup test launcher passes a Windows drive path to Node's `--import`. Running its three scenarios directly with a file URL passed.
- `bun --conditions=openchamber-source packages/web/bin/cli.js --help` showed Reveal and the existing command. Checked dependency fields and package IDs against HEAD, lockfile and artwork diffs, VS Code locale keys, mobile XML and plists, and parsed all five changed workflow files.

## Remaining verification

The Electron check exercised the window and HTML bootstrap in isolation. A full connected app session, signed releases, native mobile builds and the VS Code extension host were outside this local check. Recheck native packaging on the corresponding platforms before distribution.
