# Design

## Context

See [proposal.md](./proposal.md) for motivation and scope.

The workspace file API is rooted in exactly one place. `Config.file_root` (`src/config.rs:93`) is the root of a single `FileService` (`src/lib.rs:136`) and a single `GitService` (`src/lib.rs:123`); every handler reaches it through the one-line helper `service(&state)` (`src/file_service/http.rs:23`), and `GET /api/files/root` reports that service's canonical path (`src/file_service/http.rs:67`). The LSP bridge clamps its workspace-root walk to the same path (`src/lsp/relay.rs:99`), and the session-create path validates a requested working directory against the same service (`src/api.rs:1105`).

The VS Code side already anticipates several roots. `authorFolders` takes a *list* of roots and documents that "the list is what further roots are supplied through later" (`packages/vscode/browser/folders.ts:37`); the bootstrap fetches the file root and authors exactly one folder (`packages/vscode/browser/bootstrap.ts:186`); and `createPorts(folders)` binds `folders[0].uri` as the workspace root of the editor port, the editor-tabs port, the storage port and the configuration (`packages/app/src/extensionHost/appHosts.ts:177`).

Two facts follow, and they shape every decision below.

**The workspace folder must equal the file API root.** `pathForDocumentUri` strips the workspace folder's prefix from a document URI (`packages/app/src/extensionHost/workspaceUri.ts:27`) and the remainder is handed straight to the file API, which resolves it against its own root. A folder nested inside a larger root therefore mis-resolves by exactly the prefix that was stripped.

**The extension host is per browser client.** `createExtensionHostWorker` builds a `new Worker(...)` in the page (`packages/extension-host/src/session/worker-bootstrap.ts:68`), and the bootstrap, the folder authoring and the host's sessions all live there. The server-side VS Code runtime is shared; the workspace folder is not.

The far-left column is the shell's session sidebar, and it already models hosting more than one panel. `SidebarRegistry` carries `position: "left"` and `getLeftRailPanels()` (`packages/app/src/dock/surface/SidebarRegistry.ts:31`), and the `sidebar-placement` capability states that the sessions bar "SHALL show at most one panel's content at a time", that the shell "SHALL persist the left rail's active panel state", that a stale id "falls back to its first registered panel", and that toggling a rail "SHALL restore that side's most recently active panel (left)". What is missing is the shell half: `ShellLayoutController` reads `leftPanels[0]` positionally (`packages/app/src/dock/controller/ShellLayoutController.ts:391`), and the persistence's old active-panel `left` field is read-only and never written (`packages/app/src/dock/sidebarPersistence.ts:57`).

## Goals / Non-Goals

**Goals:**

- Several named projects coexist, each with one path that is its own file root.
- The user can add, rename, remove and choose a project from the shell.
- The active project decides which root every workspace operation resolves against.
- The active project's path is the VS Code runtime's single workspace folder.
- The administrator keeps the authority over where projects may live.

**Non-Goals:**

- Multi-root VS Code workspaces. A project has exactly one folder. `authorFolders` still takes a list, but nothing adds a second entry.
- Changing the server-side VS Code runtime's shared lifetime, extensions directory or port.
- Nesting a project inside another project's root. Projects are peers.
- Moving an existing terminal session between projects. A session keeps its working directory for life.
- Per-session projects. One client holds one active project.

## Decisions

### 1. A project's path is its own file root; the file API resolves per request

The file API resolves a request against the root of the project it names.

Rationale: the workspace folder must equal the file API root (Context). A project nested inside a larger root would need the file API to know the prefix — the same work with an extra layer, and the two roots would no longer match, so the document-URI mapping breaks.

Alternative rejected: *projects are directories inside the single file root*. It keeps one containment boundary and one service instance, but the file API still has to know which prefix to resolve against, and the VS Code folder ends up a subdirectory of the API root rather than equal to it. It buys a smaller diff at the cost of the binding that already constrains the design.

Alternative rejected: *the server keeps one root and a project is only a label*. Every project would show the same tree and the VS Code workspace would never change — a bookmark list, not projects.

### 2. The browser owns the list; the server owns the roots

The browser persists `{ id, alias, path }` in local storage, in the style of `surfaceZonesPersistence.ts`. The server holds `id -> Arc<Project>`, where a project carries its canonical root and the services bound to it. Registering a project is a `POST /api/projects` that the server validates and pins; the id is opaque and survives an alias rename, so the alias stays presentation-only.

Rationale: the server must know the root to enforce containment, so the root cannot live only in the browser. The *list* — aliases, order, the active choice — is device-local state, like the zone arrangement, and belongs in the browser.

Alternative rejected: *the browser sends the absolute path on every file request*. The server would trust a client-supplied root on every call, and one malformed or hostile request would widen the file API's reach. Pinning the root once, at registration, keeps the containment check in one place.

Alternative rejected: *a server-configured project list*. It puts aliases in the server's config file, where renaming a project means editing a file and restarting the server.

### 3. The permitted parent is the trust boundary

`--projects-parent` names the area; a registered path must name an existing directory that, after canonicalization, lies at or under it. The flag is optional and defaults to `/`, so the check is always present and an administrator may narrow it to a subtree rather than widen it. Canonicalization is the check, not a symlink refusal: a symlinked path resolves to its target and is accepted or refused by where that target lands. Project registration is part of the workspace file API family and stays gated on the administrator configuring `--file-root`, exactly as today.

Rationale: the file API is authenticated and same-origin checked, but authentication is not a filesystem boundary, so the server keeps a containment check on the roots it will serve. With the default at `/` that check admits every directory, which is the requested posture — the administrator's lever is narrowing the flag, and the reach of a deployment that never registers a second project is unchanged.

### 4. The active project is a client-side fact carried on every request

The client holds `activeId` and sends `?project=<id>` on every workspace file call; the server resolves the project per request from its registry. The extension host's bootstrap and its file-system port carry the same id.

Rationale: the extension host is per client, so the workspace folder is per client; making the file API project-scoped per request keeps the server stateless, so two browser tabs can hold different active projects without fighting over server state. The server-side VS Code runtime stays shared, as it already is.

Alternative rejected: *the server holds one current project*. It simplifies the request signatures, but two tabs would fight over it, and the shared server-side runtime would be pointed at whichever tab wrote last.

Alternative rejected: *the project is bound to the session*. Attractive, since sessions already carry a cwd, but the VS Code host has one folder list per bootstrap — a per-session folder would need the multi-root support this change explicitly does not build.

### 5. The VS Code workspace folder is the active project's root; a switch re-initializes the host

`bootstrap()` already means "end every session and bootstrap again" (`packages/vscode/browser/bootstrap.ts:246`), and the app exposes it as `rebootstrap()` (`packages/app/src/extensionHost/appHosts.ts:217`). Switching the active project calls it, so the new folder is authored and the old host's sessions end.

Rationale: `createPorts(folders)` binds `folders[0].uri` to the editor port, the editor-tabs port, the storage port and the configuration. Those are per-folder facts, and `confineEditorPort` re-confines them to the new folders. Re-initializing is the existing, tested path for that transition.

Alternative rejected: *author several folders and let extensions see them all*. `createPorts` uses `folders[0]`, the editor port has one root, and the file API resolves one path — a multi-folder host would need all three generalized, which is out of scope for a project that has one path.

### 6. The explorer follows the active project; the session's cwd navigates within it

The active project is the explorer's root. When the active session's cwd lies inside that project, the explorer navigates to it — the behavior `align-file-explorer-with-session-cwd` introduces. When the cwd lies in another project, or outside every project, the explorer stays at the active project's root and shows the banner.

Rationale: the user chose that the explorer always shows the active project. The session-cwd navigation is kept because it is existing in-flight behavior and is useful *within* the active project; dropping it would regress that change.

Alternative rejected: *the explorer follows the session's project*. It would move the explorer's content without the active project changing, and the tree's paths would silently re-point at another root.

### 7. The projects panel lives in the far-left session sidebar

The projects panel registers as a left-rail panel — `registerSidebarPanel({ id: "projects", position: "left" })` — so it is hosted in the shell's far-left column beside the sessions panel, not in a surface zone.

The left rail already models exactly this. `sidebar-placement` states that the sessions bar "SHALL show at most one panel's content at a time", that the shell "SHALL persist the left rail's active panel state", that a stale id "falls back to its first registered panel", and that toggling a rail "SHALL restore that side's most recently active panel (left)". The registry already carries `position: "left"` and `getLeftRailPanels()` (`packages/app/src/dock/surface/SidebarRegistry.ts:31`). What is missing is the shell half: `ShellLayoutController` reads `leftPanels[0]` positionally (`packages/app/src/dock/controller/ShellLayoutController.ts:391`), and the persistence's `left` field — the old active-panel id — is read-only and never written (`packages/app/src/dock/sidebarPersistence.ts:57`). This change therefore implements the capability's existing promise: an active left panel, a persisted id, and a switcher.

The switcher is a tab strip in the sidebar's existing header row; `SessionListPanel` already renders an `h-9` header there.

Rationale: the user asked for the panel in the far-left session sidebar, and `sidebar-placement` already describes a left rail that hosts several panels one at a time with a persisted active id. Two requirements of that capability change: "Panel side registration" must admit a second left-rail panel, and "Default panel placement" must list the projects panel.

Alternative rejected: *a vertical activity bar on the far left*. It would mirror the right side's `ContextPanelRail` and make `context-panel-rail`'s "the left rail SHALL keep its activity-bar style" literally true — but it restructures the shell's column layout and the sidebar chrome, which is more than placing a panel.

Alternative rejected: *the left zone*. It is a first-class surface slot needing no chrome, but it is a zone in the surface layout rather than the far-left session sidebar the user named, and it would leave the left rail hosting a single panel.

### 8. `--file-root` keeps its meaning; `--projects-parent` is new

`--file-root` is the default project's root. The deployment in `Dockerfile.runtime` (`--file-root /workspace`) keeps working unchanged, with exactly today's reach. `--projects-parent` is optional and defaults to `/`, so out of the box the only project is the default one and a further project may be added anywhere on the host unless the administrator narrows the flag.

Alternative rejected: *repurpose `--file-root` as the permitted parent*. It would silently change what today's `--file-root` means for existing deployments — the file API's root would stop being that path.

### 9. Archive order is a prerequisite

`add-app-extension-host` must be archived before this change: its delta creates the `extension-host` capability, and a MODIFIED delta needs an existing capability to modify. `align-file-explorer-with-session-cwd` must be archived first as well: this change's `file-explorer` delta supersedes its version of the same two requirements, and the later archive wins for a block both replace.

## Risks / Trade-offs

- **[Every file API call gains a project parameter]** → A call site that forgets it silently resolves against the default project — the old behavior, so wrong but not broken. Mitigate by making the client's file API helpers *require* the project id rather than defaulting it, so a missed call site fails to compile.
- **[A registered project's path disappears]** → Its file operations fail with a not-found error rather than resolving elsewhere. Mitigate: registration validates that the path names an existing directory, and the surface shows the server's error.
- **[Switching projects ends the extension host's sessions]** → An extension that was mid-work loses its state. This is the existing `rebootstrap()` semantics; keeping a stale folder would violate the folder/root binding, so ending the sessions is the correct trade.
- **[The permitted parent defaults to `/`, so the file API's reach is not bounded by `--file-root` alone]** → Any authenticated client may register a directory anywhere on the host, and the workspace file API will then serve it. This is the requested default. Mitigation: the administrator narrows `--projects-parent` to a subtree, the flag is documented as the boundary, and a deployment that registers no second project is unaffected.
- **[Each registered project holds a `FileService` and a `GitService`]** → Memory grows with the project count. Registration is an explicit user action and the count is small; the watch registry already keys by canonical root, so each project gets its own native watcher without further work.
- **[The far-left column gains a switcher and a persisted active panel]** → Every user sees the session sidebar change shape, and the sessions panel is no longer the only thing in it. The behavior is not invented here: `sidebar-placement` already requires the left rail to hold one panel at a time, to persist its active panel, and to fall back to the first registered panel. Mitigation: that fallback keeps a profile without an id landing on the sessions panel exactly as today.

## Migration Plan

- No data migration. A deployment with `--file-root` behaves exactly as before: the file root is the default project and the only project, and no path outside it is served until the user registers one.
- The browser's stored project list is empty on first run; the client seeds it from the default project the server reports.
- The left rail's persisted state gains an active-panel id. A profile saved before this change has none, so the left rail falls back to its first registered panel — the sessions panel — exactly as today.
- Rollback: the server resolves an unnamed request against the default project, so an older client against a newer server keeps working unchanged. A newer client against an older server finds the project endpoints absent, reports that projects are unavailable, and falls back to the default project.
