# Reveal display name

Use Reveal as the product name in the web app, installed PWA, desktop app, mobile apps, VS Code extension and CLI. Preserve the existing artwork and attribution to upstream publishers.

## Acceptance

- Default titles, product labels, menus, notification fallbacks and installer names show Reveal.
- Custom names, interpolated values and user content keep their spelling.
- Package names, dependency versions, lockfiles, runtime IDs, commands, scheme names, configuration paths and service endpoints stay compatible.
- The CLI exposes `reveal` and `openchamber` through the same executable. Show `reveal` in command examples and support completion for both names.
- The desktop app continues to use existing profile data. Both old and new Android canary asset names are recognized.
