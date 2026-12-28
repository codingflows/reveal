# A2A

An independently installed OpenCode tool for delegating text tasks to A2A 1.0 JSON-RPC agents. It uses the [official JavaScript SDK](https://github.com/a2aproject/a2a-js) and runs inside the host-managed OpenCode process. It opens no inbound port.

## Install

If you have Reveal A2A installed, finish or cancel pending tasks and pause the old extension first. The host treats `a2a` as a separate installation. Configure your agents and credentials again, and update any permission rules for `reveal_a2a` to use `a2a` before sending a task. Old task handles and approvals stay with the old installation.

1. In Reveal, open **Settings → Extensions** and install `dist/a2a.zip`. For development, select the `dist/unpacked/` directory. Approve the OpenCode plugin capability only if you trust the package. OpenCode plugins run with the host process's privileges.
2. In the extension options, set up one of the four agent slots. For example, name it `review` and set the full card URL to `https://agent.example.com/.well-known/agent-card.json`. The example domain is a placeholder.
3. Save the settings. Check that `a2a` is active in **Settings → Plugins**. Ask OpenCode to list the available A2A agents.

Use a managed local OpenCode instance. Remote OpenCode servers, VS Code and isolated spaces do not automatically load this package. Enterprise installation policies still apply.

## Options

- **Name** is a unique lowercase identifier starting with a letter, up to 32 letters, digits, underscores or hyphens. Clear it to disable a slot.
- **Card URL** must use HTTPS. HTTP is allowed on localhost, 127.0.0.1 and [::1] for development. Do not put credentials, queries or fragments in URLs.
- **JSON-RPC URL** optionally selects an interface on the same origin as the card. Bearer authentication requires this URL. The plugin pins the selected URL and tenant for each profile revision. It refuses redirects.
- **Bearer token** is optional and belongs in the host's protected settings field. On first use, confirm the destination before sharing it. The token is used for both discovery and RPC. Other authentication flows and required protocol extensions are unsupported.
- **Auto-send** defaults to off. Explicitly addressed requests can skip the per-send form when this setting is on. The host's own permission checks still apply.
- **Source access** independently allows the model to select one related source range in the current project. It defaults to off. Keep it off for untrusted destinations. When both switches are on, a selected range can leave the project without another preview.

Approving a changed profile applies to that profile in this project. Changing authorization, addresses, credentials or the installed package may invalidate existing task associations. Finish or cancel outstanding work first. A new installation cannot recover old grants.

## Delegate from chat

Start a message with the exact prefix `a2a NAME: `. The text after the prefix is the task body. Include any explicitly selected snippet in that text.

```text
a2a review: Review the following snippet for a missing null check.
const title = row.title.trim()
```

The model calls the `a2a` tool. The prefix is a convention for the tool, not a registered slash command. If the model does not call it, explicitly ask it to use the tool. A natural-language delegation without an addressed message opens a form for the text to share. The plugin never takes a free-form message body from tool arguments.

Ask to list tasks, check the local handle, or cancel it. Cancellation requires explicit confirmation. When the remote agent needs more input, use `a2a NAME HANDLE: additional text` with the handle returned by the tool. Resolve authentication requests outside chat.

The tool supports `list`, `send`, `get` and `cancel`. A send uses `agent` and optionally `handle` and `excerpt` with a project-relative `file` and inclusive, one-based `start` and `end` lines. The range is capped at 150 lines, the source file at 512 KiB and the complete outbound text at 16 KiB. Only common source extensions are supported. Hidden paths, links and recognizable credential patterns are blocked. These checks cannot detect every secret. Review the exact content before allowing a send. The host may accept form answers or prompts from other authorized clients.

## Task lifetime

Pending work returns a local handle immediately. A running plugin polls for results and wakes the original session. When unloaded it stops polling. Loading the same project with the same profile restores tracking. Archived or deleted sessions are not woken. A manual status check that returns a final result consumes the pending notification.

Only plain text is returned. Other parts are identified but never fetched or executed. If submission is ambiguous, check the external service before submitting a new request. Retrying a query does not submit another task. Disabling the extension stops local tracking and leaves the remote agent running.

## Build and test

From this directory with Node.js 24.14+ and npm:

```sh
npm ci
npm run check
npm test
npm run build
```

The build writes the archive to `dist/a2a.zip` and the same files to `dist/unpacked/`. Tests unpack the ZIP outside the checkout and use loopback fixtures with no real provider credentials. The plugin is outside the root workspaces. After an upstream sync, verify installation, approval, a delayed task, reload, and removal using the same archive.
