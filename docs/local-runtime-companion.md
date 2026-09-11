# Workflow Studio local runtime companion

## What it is

The local runtime companion is a small Node.js process that runs on each user's computer. It connects a deployed Workflow Studio account to that user's locally authenticated Codex runtime and approved project folders.

It currently starts through npm, which is why it may be called the "npm companion":

```powershell
npm run runtime:connect
```

The repository includes an npm-compatible command package. It can run from a Workflow Studio checkout today and can be packed for controlled distribution with `npm run runtime:package`; publication to an npm registry is a release-channel choice, not an architectural dependency.

## Why it is needed

A website running on a deployed server cannot directly access a browser user's local folders or `localhost`. The companion solves that boundary without exposing Codex App Server to the internet:

```text
Browser -> deployed Workflow Studio -> authenticated HTTPS job queue
                                              ^
                                              |
                                   outbound companion connection
                                              |
                                   local Codex App Server
                                              |
                                   explicitly allowed folders
```

The companion:

- Uses its own Codex login stored inside the dedicated Workflow Studio folder.
- Starts Codex App Server locally over `stdio`.
- Receives only jobs assigned to that Workflow Studio user and runtime connection.
- Discovers skills installed inside that user's Workflow Studio folder.
- Inspects and works only inside folders approved during pairing.
- Returns structured progress and results to Workflow Studio.
- Relays governed command, file-change, network, permission, and MCP elicitation requests back to the owning run so the user can allow once, answer, decline, or cancel from the UI.
- Interrupts the active Codex turn when its workflow run is cancelled.
- Reclaims stale leases after an interrupted companion process while rejecting duplicate or stale completions.

Workflow Studio does not collect an OpenAI API key. The Codex login and project files remain on the user's computer.

## Dedicated app folder

The default is `%USERPROFILE%\WorkflowStudio` on Windows or `~/WorkflowStudio` elsewhere. Set `WORKFLOW_STUDIO_HOME` to an absolute path before starting the web app, or pass `--home` to the companion and login command. Use one folder per Workflow Studio account/connection.

- `projects/`: all project folders and their generated artifacts.
- `data/`: reserved local runtime state only. Users, workflows, assignments, skills, projects, runs, approvals, and audit records are stored by the deployed Workflow Studio service in PostgreSQL.
- `.codex/`: private configuration, agent definitions, authentication, sessions, and bundled skills.
- `.agents/skills/` and `.codex/skills/`: app-owned skills.
- `runtime/connection.json`: the paired connection credential.

Workflows belong to the user and remain reusable across projects. The deployed control plane retains application records in its configured local PostgreSQL or Aiven for PostgreSQL database.

The app does not import global skills, agents, configuration, or credentials. On Windows the native Codex skill scanner still discovers OS user skill paths; the launcher explicitly disables those paths for this child process without reading their instructions or modifying global settings. Only app-owned skills are offered by the Workflow Studio catalog. This is configuration and project-boundary isolation, not a separate Windows user or OS container.

For a custom folder, sign in and pair using the same path:

```powershell
npm run runtime:login -- --home "C:\Users\you\WorkflowStudio"
npm run runtime:connect -- --home "C:\Users\you\WorkflowStudio" --server "https://workflow-studio.example.com" --code "PAIRING-CODE"
```

Existing checkout data, projects, and global skills are not moved automatically. The new app home starts separately. Back up the old app data before explicitly migrating it; project paths outside the new projects folder cannot execute.

## Two different approval layers

Workflow Studio keeps two decisions separate:

- A **workflow gate** decides which stage runs next. Its buttons and keywords are defined by the workflow author and can say anything, such as `CONTINUE TO DESIGN`, `REVISE REQUIREMENTS`, `REGENERATE SCREENS`, or `STOP`.
- A **local action approval** decides whether one Codex command, file change, network request, or temporary permission may run inside the current task. The request is bound to the owning user, runtime job, workflow run, node, project path, and expiration.

Approving a workflow stage does not silently approve later local side effects. Likewise, allowing one local command does not approve the next workflow stage.

The deployed control plane persists application data in PostgreSQL. This server-side choice does not affect the companion, local Codex login, outbound HTTPS connection, or approved-folder boundary.

## Prerequisites

- Node.js `24.15.0`.
- A local checkout of Workflow Studio.
- Dependencies installed with `npm install`.
- Network access from the user's computer to the deployed Workflow Studio HTTPS URL.
- A Codex account authenticated locally with `npm run runtime:login`.

## Run Workflow Studio locally without pairing

This is the simplest development mode. Planning and execution start Codex App Server directly on the same computer, so the companion is not required. Use it for basic local development; use paired mode when testing the complete in-app command, file-change, permission, MCP-response, cancellation, and reconnect experience.

```powershell
cd C:\Users\srelangi\Downloads\WorkflowStudio
npm install
npm run runtime:login
npm run dev
```

Open `http://localhost:3000`.

Leave `CODEX_RUNTIME_MODE` unset or set it to `local` in `.env`:

```env
CODEX_RUNTIME_MODE=local
```

## Test the paired architecture locally

Use this mode to test the same browser-to-companion flow used by a deployed installation.

1. Add this to `.env`:

   ```env
   CODEX_RUNTIME_MODE=paired
   ```

2. Start Workflow Studio in the first terminal:

   ```powershell
   cd C:\Users\srelangi\Downloads\WorkflowStudio
   npm run dev
   ```

3. Open `http://localhost:3000`, create or sign in to an account, and open **Profile -> Local runtime**.

4. Enter a dedicated Workflow Studio folder, for example `C:\Users\srelangi\WorkflowStudio`, select **Pair this computer**, and copy the generated command.

5. In a second terminal, confirm Codex authentication and run the generated command:

   ```powershell
   cd C:\Users\srelangi\Downloads\WorkflowStudio
   npm run runtime:login
   npm run runtime:connect -- --server "http://localhost:3000" --code "PAIRING-CODE" --home "C:\Users\srelangi\WorkflowStudio"
   ```

6. Keep both terminals running. The profile should show **Connected to your Codex**.

After the first successful pairing, restart the same connection with:

```powershell
npm run runtime:connect
```

The local bearer credential and approved roots are stored in `<Workflow Studio folder>/runtime/connection.json`. Restart with the same `--home` argument when using a custom folder. Existing pairing files from the source checkout are not reused.

## Connect to a deployed Workflow Studio

Every user repeats the pairing process from their own Workflow Studio profile. The generated command uses the deployed HTTPS origin:

```powershell
npm run runtime:connect -- --server "https://workflow-studio.example.com" --code "PAIRING-CODE" --home "C:\Users\you\WorkflowStudio"
```

The companion initiates outbound HTTPS requests. It does not require an inbound firewall port and does not publicly expose local Codex App Server.

## What remains available when the companion stops

Users can still sign in and view persisted workflows, assignments, approvals, run history, and monitoring data. Local project inspection, installed-skill discovery, planning, and execution remain unavailable until that user's companion reconnects.

An active stage whose companion process stopped is displayed as interrupted. After reconnecting, use **Recover interrupted node**. Completed stages and append-only events are not replayed. A cancelled run cannot be resumed or overwritten by a late companion result.

## Backups, retention, and diagnostics

Open **Profile -> Data and diagnostics** to download a logical account backup, restore a validated compatible backup, or download a redacted support bundle. Finished run history can be exported or deleted from **Runs and monitoring**. The storage layer uses versioned PostgreSQL migrations, pooled connections, transactions, health checks, and corruption quarantine records.

## Troubleshooting

- **Runtime offline:** Keep `npm run runtime:connect` running and confirm the deployed URL is reachable.
- **Codex sign-in needed:** Run `npm run runtime:login`, then restart the companion.
- **Pairing code rejected:** Codes work once and expire after ten minutes; generate a new code.
- **Folder rejected:** Create the project inside `<Workflow Studio folder>/projects`. Existing projects outside this folder must be explicitly copied or moved before use.
- **Connection rejected after server data loss:** The server no longer has the matching token hash; pair again.
- **Changed deployment domain:** Generate a new pairing and use the new HTTPS URL.

## Distribution

The supported cross-platform companion is the Node.js command in this repository. `package.json` exposes the `workflow-studio-runtime` binary and pins the compatible Codex runtime. A release owner can produce and inspect the package manifest with:

```powershell
npm run runtime:package
```

The Next.js companion preserves the required user-owned Codex and local-folder boundary without a native installer.
