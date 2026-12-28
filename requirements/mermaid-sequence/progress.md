# Verification

The two-party regression reproduced a stale center at 198 instead of 378 after expansion. The corrected viewer passed 74 tests including reset and manual zoom. `bun run check:changed -- --base HEAD` and `bun run electron:build` passed. The Windows installer was rebuilt without launching the installed client.

After the font and spacing update, all 73 renderer, viewer and chat tests passed. Light and dark SVGs kept the three reported labels on one line at 13px. Flowcharts retained 15px. `bun run check:changed -- --base HEAD` passed.

The four-column fixture rendered at 600 × 942 before expansion and 1188 × 752 at 1440px. Both palettes and the flowchart control passed. The chat and viewer suites passed 71 tests. An isolated Chrome scroll container moved 100px with 784px of content in 585px. Full app and touch interaction remain unverified.

The default `bun run check:changed` exceeded the Windows command length across 3005 files. Use `bun run check:changed -- --base HEAD` for the working tree.
