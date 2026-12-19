# Spec Delta

## Purpose

Let a user organize several codebases as named projects, choose which one the workspace surfaces and the VS Code runtime act on, and keep the administrator's lever over where those projects may live.

## ADDED Requirements

### Requirement: Project registry and default project

The server SHALL hold the set of known projects, each identified by an opaque identifier and carrying a single absolute path that is the project's own file root. The configured file root SHALL be registered as the default project, and a workspace request that names no project SHALL resolve against that default project. A client SHALL be able to list the registered projects.

#### Scenario: The configured root is the default project

- **WHEN** a client lists the registered projects
- **THEN** the list contains a project whose path is the configured file root

#### Scenario: The default project serves an unnamed request

- **WHEN** a client issues a workspace request that names no project
- **THEN** the operation resolves against the default project's root

#### Scenario: Projects are listed

- **WHEN** a client requests the project list
- **THEN** the response lists each registered project's identifier and path

#### Scenario: The registry exists only when the workspace file API is enabled

- **WHEN** the server runs without a configured file root
- **THEN** it holds no projects and refuses project registration

### Requirement: Permitted project parent

The server SHALL accept a client-registered project path only when the path names an existing directory that, after canonicalization, lies at or under the server's permitted parent. The permitted parent SHALL default to the filesystem root and SHALL be narrowable by the administrator. A path outside the permitted area SHALL be refused, and the server SHALL NOT register a project whose root it did not verify.

#### Scenario: A path inside the permitted area is accepted

- **WHEN** a client registers a project whose path canonicalizes to a location at or under the permitted parent
- **THEN** the server registers the project with that canonical path as its root

#### Scenario: A path outside the permitted area is refused

- **WHEN** a client registers a project whose path canonicalizes outside the permitted parent
- **THEN** the server refuses the registration and registers no project

#### Scenario: A path that names no directory is refused

- **WHEN** a client registers a project whose path does not name an existing directory
- **THEN** the server refuses the registration with a structured error

#### Scenario: The default permitted area is the filesystem root

- **WHEN** the server runs without an explicitly configured permitted parent
- **THEN** a client may register any existing directory and the server pins its canonical path as the project's root

### Requirement: Projects panel

The frontend SHALL register a projects panel in the shell's far-left session sidebar, as one of the left rail's panels beside the sessions panel, listing the registered projects with their alias and path. The panel SHALL let the user add a project by giving it an alias and a path, rename an alias, remove a project, and choose the active project.

#### Scenario: The panel is registered

- **WHEN** the application shell initializes its sidebar panels
- **THEN** a projects panel with a distinct icon and label is available among the left rail's panels, beside the sessions panel

#### Scenario: Projects are listed

- **WHEN** a user opens the projects panel
- **THEN** it lists each registered project with its alias and path, and marks the active one

#### Scenario: A project is added

- **WHEN** a user adds a project with an alias and a path the server accepts
- **THEN** the project appears in the list and the server has registered it

#### Scenario: A refused project is reported

- **WHEN** a user adds a project whose path the server refuses
- **THEN** the panel shows the server's reason and adds no project

#### Scenario: A project is renamed

- **WHEN** a user renames a project's alias
- **THEN** the list shows the new alias for that project

#### Scenario: A project is removed

- **WHEN** a user removes a project
- **THEN** it leaves the list and the server no longer holds it

### Requirement: Active project selection

The client SHALL hold at most one active project at a time and SHALL persist the user's project list and the active project per device. Choosing a project SHALL make every subsequent workspace request name that project, and SHALL NOT alter the sessions that are already running.

#### Scenario: Choosing a project

- **WHEN** a user chooses a project in the projects panel
- **THEN** that project becomes the active one and the panel marks it as active

#### Scenario: The selection is restored

- **WHEN** the user reloads the application
- **THEN** the persisted project list and the active project are restored

#### Scenario: Running sessions are unaffected

- **WHEN** a user chooses a different project while terminal sessions are running
- **THEN** those sessions keep running with their own working directories

#### Scenario: A stale project is dropped

- **WHEN** a persisted project is no longer registered on the server
- **THEN** the client drops it and selects a remaining project
