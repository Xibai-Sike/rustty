# Proposal

## Why

ttyx binds every workspace capability to a single configured root: `--file-root` bounds the file API, the explorer shows that one tree, and the VS Code extension host initializes its workspace folder from that same path. A user who works across several codebases cannot reach more than one of them at a time, and the extension host — which extensions resolve their files against — is welded to whichever root was configured at launch.

## What Changes

- A **Projects** panel in the shell's far-left session sidebar lists the user's projects, each an alias over a single path, and lets them add, rename, remove, and choose the active project. The left rail gains the panel switcher and the persisted active panel that the `sidebar-placement` capability already describes.
- Each project's path is its **own file root**: every workspace file operation resolves against the active project's root instead of one server-wide root.
- The **VS Code extension host** initializes its workspace folder from the active project's path and re-initializes when the active project changes.
- The **file explorer**, filename search and editor surfaces follow the active project; a session's Git enrichment resolves against the project that owns its working directory.
- The server gains an optional **permitted parent**: a project path registered by a client is accepted only when it resolves inside that area. The flag defaults to `/`, so the administrator can narrow it but is not required to.
- The configured `--file-root` keeps its meaning as the **default project**; a new optional `--projects-parent` names the area in which further projects may be added and defaults to `/`.

## Capabilities

### New Capabilities

- `projects`: the project registry, the permitted-parent trust boundary, the far-left projects panel, the active project selection, and the per-device persistence of the user's project list.

### Modified Capabilities

- `workspace-file-api`: file operations become project-scoped — a request names a project and resolves against that project's root; the root endpoint reports the named project's canonical path.
- `file-explorer`: the explorer follows the active project, and the condition that states a working directory as outside the workspace is stated against the active project.
- `extension-host`: the workspace folder comes from the active project rather than the configured file root, and the host re-initializes when the active project changes.
- `sidebar-placement`: the left rail admits more than one panel, shows one at a time with a switcher, and offers the projects panel beside the sessions panel.

## Impact

- Rust server: `Config` gains a permitted parent; `FileService` and `GitService` become per-project instances behind a registry; the workspace file handlers resolve a project per request; session creation, the Git metadata enricher and the LSP root walk scope to the project's root.
- Frontend: a projects model and persistence module, a projects panel in the far-left session sidebar, a switcher and a persisted active panel for the left rail, a project selector on every workspace file API call, and extension-host re-initialization on a project switch.
- HTTP API: new project registration and listing endpoints; workspace file endpoints gain a project parameter; the file root endpoint reports a named project's root.
- Specs: `projects` is new; `workspace-file-api`, `file-explorer`, `extension-host` and `sidebar-placement` change.
- Supersedes: this change's `file-explorer` delta supersedes the one in `align-file-explorer-with-session-cwd`, which must be archived first.
- Depends on: this change's `extension-host` delta modifies a capability that `add-app-extension-host` creates, which must be archived first.
