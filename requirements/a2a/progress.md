# Implementation progress

- [x] Confirm scope, host extension points and official SDK selection.
- [x] Build standalone extension and verify installation.
- [x] Exercise automatic delivery and reload.
- [x] Validate A2A messages, authorization, queries and cancellation.
- [x] Check upstream isolation and record test results.

## A2A rename

- Separated `dist/a2a.zip` from `dist/unpacked/` and moved the previous loose build output into `unpacked/` in this checkout. Clean and repeat builds produced the same layout. The SDK and Reveal 2.12.1 accepted the unpacked directory. `npm run check`, all 18 tests including byte comparisons between the two outputs, and `bun run check:changed -- --base HEAD` passed.
- Built `dist/a2a.zip`. `npm run check` and all 17 tests passed, including checks for the packaged name, plugin and tool IDs, permission action and notification source. The SDK package check and Reveal 2.12.1's `inspectGuestPackage` accepted the build. The installed extension was left unchanged.
- `bun run check:changed` passed type checking, lint and dead code analysis. Windows rejected the branch-wide ratchet command with `ENAMETOOLONG` for 3,005 files. `bun run check:changed -- --base HEAD --ratchet-only` passed for the five changed source files.

## Validation on Windows

- In `plugins/a2a`, `npm run check` passed. `npm test` built the package and passed all 17 tests with Node 24.22.2. Running the same suite with Electron 45.8.1 in Node mode passed all 17. A fresh external directory with just the plugin's source, manifests and tests passed `npm ci`, type checking and testing and produced a byte-identical ZIP.
- `bun run check:changed` passed with Bun 1.5.0 and `NODE_OPTIONS=--max-old-space-size=8192` for the repository dead-code analysis. The default V8 heap was insufficient. No new ratchet findings.
- Exercised the managed OpenCode 2.6.7 server on Reveal `090b2e59d` and a clean, detached OpenChamber `upstream/main` checkout at `e4c510179`. Each used an isolated profile and project, a loopback model fixture and an independent HTTP A2A fixture. Installed the same ZIP via the guest upload API, granted the plugin capability and confirmed active registration. After pausing, remote completion and re-enabling, each original session contained one result and a subsequent model turn. Further reloads did not duplicate it. Uninstall removed the plugin.
- Also installed the built folder on Reveal and observed a live wake without a reload. Exercised host forms with a rejected and an approved send. The rejected send produced no remote RPC. The approved send produced one.
- The only source additions are in `plugins/a2a/` and `requirements/a2a/`. No host routing, UI, root workspace, lockfile or upstream documentation edits.

## Remaining limits

- During repeated enable and disable checks the Windows managed OpenCode process exited once with code `3221225477`. The host restarted it. The result remained present exactly once. Three additional pause and resume cycles passed without a second exit. The cause was not established.
- The packaged desktop window was not verified. The desktop preparation script could not resolve `release-assets.githubusercontent.com` while downloading ripgrep. The web build of the pinned server and the Electron Node runtime were checked separately.
- No external provider credentials, production remote agents, mobile device, isolated space, enterprise installation or VS Code runtime were used. Inbound serving remains a future phase.
