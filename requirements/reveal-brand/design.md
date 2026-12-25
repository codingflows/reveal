# Display name boundaries

The shared UI owns catalog rendering. Native menus, static HTML, install manifests and packaging run outside it and need their own labels. An extension cannot change those labels before the host starts.

- `packages/ui/src/lib/brand.ts` defines the display name and product tool labels. `formatCatalogMessage` applies the name to trusted localized templates before interpolation. The shared page and startup messages follow the same rule. The catalog retains the upstream publisher's name.
- `packages/web` supplies web and PWA defaults, CLI output, server messages and notifications. The manifest handler gives user settings and request overrides precedence.
- Both `packages/web/package.json` bin entries target `build/bin/cli.js`. The entry detector checks real paths and supports both wrapper names. The foreground process check resolves a POSIX `reveal` launcher against the actual CLI before accepting it. The API routes, service IDs and PID files remain shared.
- `packages/electron` uses the display name in packaging and native menus. The entry point calls `configureDesktopIdentity` in `desktop-identity.mjs` before starting the compile cache. It keeps the existing profile directory and honors explicit overrides. The browser panel handles both product tokens.
- `packages/mobile` and `packages/vscode` use native display resources. Bundle IDs, URL schemes, VS Code commands and configuration keys stay stable.
- Desktop build scripts and workflows use the new product filenames. The release mirror and Android update parser accept both filename prefixes. Existing registries and update destinations stay in place.

The fork's maintenance rules live in the [Reveal development skill](../../.agents/skills/reveal-developing/SKILL.md).
