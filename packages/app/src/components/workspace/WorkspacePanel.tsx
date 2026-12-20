import { Button, Icon, Input } from "@ttyx/ui-kit";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useSessionController } from "../../controller/SessionController";
import { useActiveSession } from "../../dock/controller/ActiveSessionController";
import {
  dropTerminalSession,
  openTerminalSession,
} from "../../dock/sessionActions";
import { useProjects } from "../../projects/ProjectsController";
import {
  registerProject,
  removeProject as unregisterProject,
} from "../../projects/projectsApi";
import type { ProjectEntry } from "../../projects/projectsPersistence";
import { syncProjectsFromServer } from "../../projects/projectsSync";
import { SessionRow } from "./SessionRow";

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * View — the shell's one left-rail panel: every registered project as a
 * group header, the sessions that project owns beneath it, and a trailing
 * group for the sessions no project owns. The server owns the roots and
 * resolves which project owns a session; the panel shows the reason it
 * gives when it refuses a registration or a session start.
 */
export function WorkspacePanel() {
  const {
    projects,
    activeId,
    collapsedIds,
    addProject,
    renameProject,
    removeProject,
    chooseProject,
    setGroupCollapsed,
  } = useProjects();
  const { sessions, createSession, deleteSession } = useSessionController();
  const { activeSessionId, deleteSession: forgetActiveSession } =
    useActiveSession();

  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [message, setMessage] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [alias, setAlias] = useState("");
  const [path, setPath] = useState("");
  const [renaming, setRenaming] = useState<{
    id: string;
    alias: string;
  } | null>(null);
  const [starting, setStarting] = useState<{
    id: string;
    name: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void syncProjectsFromServer()
      .then(() => {
        if (!cancelled) setStatus("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStatus("error");
        setMessage(messageOf(error, "The projects could not be read."));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelect = useCallback((name: string) => {
    openTerminalSession(name);
  }, []);

  const handleDelete = useCallback(
    async (name: string) => {
      if (activeSessionId === name) forgetActiveSession(name);
      dropTerminalSession(name);
      await deleteSession(name);
    },
    [activeSessionId, forgetActiveSession, deleteSession],
  );

  const submitStart = useCallback(
    async (project: ProjectEntry) => {
      if (!starting) return;
      const name = starting.name.trim();
      if (!name) return;
      setMessage(null);
      try {
        // The empty cwd is the project's own root; the server validates it
        // against the named project and records the project on the session.
        await createSession(name, { project: project.id, cwd: "" });
        setStarting(null);
        openTerminalSession(name);
      } catch (error) {
        setMessage(messageOf(error, "The session could not be started."));
      }
    },
    [starting, createSession],
  );

  const submitAdd = useCallback(async () => {
    const target = path.trim();
    if (!target) return;
    setMessage(null);
    try {
      const registered = await registerProject(target);
      const name = alias.trim();
      addProject({
        id: registered.id,
        alias:
          name ||
          registered.path.split("/").filter(Boolean).pop() ||
          registered.id,
        path: registered.path,
      });
      setAlias("");
      setPath("");
      setAdding(false);
    } catch (error) {
      setMessage(messageOf(error, "The project could not be added."));
    }
  }, [alias, path, addProject]);

  const submitRename = useCallback(() => {
    if (!renaming) return;
    const name = renaming.alias.trim();
    if (name) renameProject(renaming.id, name);
    setRenaming(null);
  }, [renaming, renameProject]);

  const remove = useCallback(
    async (project: ProjectEntry) => {
      setMessage(null);
      try {
        await unregisterProject(project.id);
        removeProject(project.id);
      } catch (error) {
        setMessage(messageOf(error, "The project could not be removed."));
      }
    },
    [removeProject],
  );

  const groups = useMemo(
    () =>
      projects.map((project) => ({
        project,
        sessions: sessions.filter((session) => session.project === project.id),
      })),
    [projects, sessions],
  );

  // A session that owns no project — or names one the client no longer
  // lists — belongs to the trailing group.
  const unassigned = useMemo(
    () =>
      sessions.filter(
        (session) =>
          !projects.some((project) => project.id === session.project),
      ),
    [projects, sessions],
  );

  const renderSession = (session: (typeof sessions)[number]) => (
    <SessionRow
      key={session.name}
      session={session}
      active={session.name === activeSessionId}
      onSelect={handleSelect}
      onDelete={(name) => void handleDelete(name)}
    />
  );

  return (
    <section
      aria-label="Workspace"
      className="flex h-full min-h-0 flex-col text-foreground"
    >
      <header className="flex h-9 shrink-0 items-center border-b px-2 typography-meta text-muted-foreground">
        Workspace
      </header>
      {message !== null && (
        <div
          role="alert"
          className="m-2 rounded-md border px-2 py-1 typography-micro text-[color:var(--status-warning)]"
        >
          {message}
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-1">
        {groups.map(({ project, sessions: groupSessions }) => {
          const active = project.id === activeId;
          const collapsed = collapsedIds.includes(project.id);
          return (
            <div key={project.id} className="flex flex-col">
              <div className="flex items-center gap-1 rounded px-1 py-1">
                <button
                  type="button"
                  className="shrink-0 rounded p-0.5 text-muted-foreground"
                  aria-expanded={!collapsed}
                  aria-label={`${collapsed ? "Expand" : "Collapse"} ${project.alias}`}
                  onClick={() => setGroupCollapsed(project.id, !collapsed)}
                >
                  <Icon
                    name="arrow-right-s"
                    className={collapsed ? undefined : "rotate-90"}
                  />
                </button>
                <button
                  type="button"
                  aria-current={active ? "true" : undefined}
                  onClick={() => chooseProject(project.id)}
                  className="flex min-w-0 grow flex-col items-start rounded px-1 py-0.5 text-left"
                >
                  <span className="truncate typography-meta">
                    {project.alias}
                  </span>
                  <span className="truncate typography-micro text-muted-foreground">
                    {project.path}
                  </span>
                </button>
                {active ? (
                  <span
                    aria-hidden
                    title="Active"
                    className="size-1.5 shrink-0 rounded-full bg-[var(--status-success)]"
                  />
                ) : null}
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label={`New session in ${project.alias}`}
                  onClick={() => setStarting({ id: project.id, name: "" })}
                >
                  New
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label={`Rename ${project.alias}`}
                  onClick={() =>
                    setRenaming({ id: project.id, alias: project.alias })
                  }
                >
                  Rename
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label={`Remove ${project.alias}`}
                  onClick={() => void remove(project)}
                >
                  Remove
                </Button>
              </div>
              {renaming?.id === project.id ? (
                <div className="flex items-center gap-1 px-2 pb-1">
                  <Input
                    inputSize="compact"
                    aria-label={`Alias for ${project.alias}`}
                    value={renaming.alias}
                    onChange={(e) =>
                      setRenaming({ id: project.id, alias: e.target.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") submitRename();
                      if (e.key === "Escape") setRenaming(null);
                    }}
                  />
                  <Button size="xs" onClick={submitRename}>
                    Save
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setRenaming(null)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : null}
              {starting?.id === project.id ? (
                <div className="flex items-center gap-1 px-2 pb-1">
                  <Input
                    inputSize="compact"
                    placeholder="Session name"
                    aria-label={`Session name in ${project.alias}`}
                    value={starting.name}
                    onChange={(e) =>
                      setStarting({ id: project.id, name: e.target.value })
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void submitStart(project);
                      if (e.key === "Escape") setStarting(null);
                    }}
                  />
                  <Button
                    size="xs"
                    onClick={() => void submitStart(project)}
                    disabled={!starting.name.trim()}
                  >
                    Start
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => setStarting(null)}
                  >
                    Cancel
                  </Button>
                </div>
              ) : null}
              {collapsed || groupSessions.length === 0 ? null : (
                <ul
                  aria-label={`Sessions in ${project.alias}`}
                  className="m-0 flex list-none flex-col gap-0.5 p-0"
                >
                  {groupSessions.map(renderSession)}
                </ul>
              )}
            </div>
          );
        })}
        {unassigned.length > 0 ? (
          <div className="flex flex-col">
            <div className="flex items-center px-2 py-1">
              <span className="typography-meta text-muted-foreground">
                No project
              </span>
            </div>
            <ul
              aria-label="Sessions with no project"
              className="m-0 flex list-none flex-col gap-0.5 p-0"
            >
              {unassigned.map(renderSession)}
            </ul>
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-col gap-1 border-t p-2">
        {adding ? (
          <>
            <Input
              inputSize="compact"
              placeholder="Alias"
              aria-label="Project alias"
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
            />
            <Input
              inputSize="compact"
              placeholder="Path"
              aria-label="Project path"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && void submitAdd()}
            />
            <div className="flex items-center gap-1">
              <Button
                size="xs"
                onClick={() => void submitAdd()}
                disabled={!path.trim()}
              >
                Add
              </Button>
              <Button
                size="xs"
                variant="ghost"
                onClick={() => setAdding(false)}
              >
                Cancel
              </Button>
            </div>
          </>
        ) : (
          <Button
            size="xs"
            variant="ghost"
            className="justify-start"
            onClick={() => setAdding(true)}
          >
            Add project
          </Button>
        )}
        {status === "loading" && (
          <p className="m-0 typography-micro text-muted-foreground">
            Reading projects…
          </p>
        )}
      </div>
    </section>
  );
}
