# Design

The source lives in `plugins/a2a`, outside the root package workspaces. Build a standalone ZIP using the guest manifest from `packages/sdk/examples/opencode-plugin` as the integration contract. The managed OpenCode runtime loads the plugin via `contributes.opencodePlugin`. Only the extension and OpenCode public APIs are integration points.

Use the official SDK client for discovery, messaging, task reads and cancellation. The extension owns input authorization, source selection, remote identity checks and the session-to-task mapping. Follow the host's synthetic message delivery pattern in `packages/web/server/lib/watch/server.ts`. Verify automatic permission handling against `packages/web/server/lib/permission-auto-accept/hook.ts`.

## Outbound client

- `build.mjs` bundles the client from `@a2a-js/sdk@1.3.0` into an ESM plugin. The two manifests travel separately. The development package holds the tooling and the generated guest manifest holds the installation contract. The package uses 24 of the 32 scalar plugin option fields available in this host. The full setup and command format are in [the extension guide](../../plugins/a2a/README.md).
- `config.ts` scopes records to the installed folder identity, workspace, project and directory within plugin storage. A profile revision changes with the destination, settings or credential fingerprint. Old tasks cannot migrate to a different grant. The managed vault supplies the secret field. No token or outbound body belongs in plugin storage.
- `policy.ts` reads the latest addressed user message or asks for exact text through a session form. The tool accepts no free-form body from the model. A dedicated confirmation applies to the prepared payload even when the host auto-approves ordinary permission checks. Session forms are a consent mechanism within the host trust boundary. They cannot authenticate a human independently of other authorized clients.
- `client.ts` accepts same-origin JSON-RPC interfaces, pins the selected endpoint and tenant, and refuses redirects. Only explicit bearer profiles can attach credentials. Replies are bounded and treated as external data. Long-running tasks reuse a polling client while the profile is loaded. A failed read triggers discovery on retry.
- `tasks.ts` serializes concurrent operations per local handle. It stores remote IDs, ownership and a stable synthetic message ID before scheduling a wake. Manual reads that consume a result suppress the automatic wake. A failed or ambiguous send is never retried automatically. If a remote submission succeeds but storage fails, the tool reports the remote ID and the loss of tracking.

Only loaded projects poll. Plugin cleanup aborts requests and clears timers. A reload restores pending tasks with matching grants. An uninstall, replacement that changes installation identity or changed profile can invalidate access. Cancel remote work separately before removing the plugin.

A future inbound gateway could run the SDK's DefaultRequestHandler with an AgentExecutor that maps authenticated callers to allowed projects and isolated sessions. Authorize each task lookup and cancellation against the caller. Keep inbound credentials and grants independent of outbound trust. Do not expose an endpoint in the client package.
