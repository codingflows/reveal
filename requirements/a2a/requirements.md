# A2A extension

Ship an independently installable outbound client using the official A2A JavaScript SDK.
Keep the upstream workspaces, lockfile, routes, UI and build unchanged.

- Display `A2A` and use `a2a` for the extension ID, plugin ID and tool name. Keep the `a2a NAME: text` chat syntax.
- Produce `dist/a2a.zip` and `dist/unpacked/` with identical contents for archive and folder installs.
- Connect to generic A2A 1.0 JSON-RPC agents. Accept text replies and tasks.
- Require confirmation by default. Configure automatic sending and access to related project source independently per target.
- Return pending tasks immediately. Check or cancel from the owning session. Resume it once with the result, even after a reload.
- Stop local polling when unloaded. Resume on the next load of that project, without a separate daemon or a new listener.
- Test with two targets and sessions, including failures, authorization changes, cancellation races, and interrupted delivery.
- Inbound delegation is design work only in this release.
