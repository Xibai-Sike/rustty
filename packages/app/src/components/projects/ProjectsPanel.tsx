import { Button, Input } from "@ttyx/ui-kit";
import { useCallback, useEffect, useState } from "react";
import { useProjects } from "../../projects/ProjectsController";
import {
  registerProject,
  removeProject as unregisterProject,
} from "../../projects/projectsApi";
import type { ProjectEntry } from "../../projects/projectsPersistence";
import { syncProjectsFromServer } from "../../projects/projectsSync";

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * View — the user's projects: every registered project with its alias and
 * path, the active one marked, and the interactions that add, rename, remove
 * and choose one. The server owns the roots and refuses a path it will not
 * serve; the panel shows the reason it gave.
 */
export function ProjectsPanel() {
  const {
    projects,
    activeId,
    addProject,
    renameProject,
    removeProject,
    chooseProject,
  } = useProjects();
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [message, setMessage] = useState<string | null>(null);
  const [alias, setAlias] = useState("");
  const [path, setPath] = useState("");
  const [renaming, setRenaming] = useState<{
    id: string;
    alias: string;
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

  return (
    <section
      aria-label="Projects"
      className="flex h-full min-h-0 flex-col text-foreground"
    >
      <header className="flex h-9 shrink-0 items-center border-b px-2 typography-meta text-muted-foreground">
        Projects
      </header>
      {message !== null && (
        <div
          role="alert"
          className="m-2 rounded-md border px-2 py-1 typography-micro text-[color:var(--status-warning)]"
        >
          {message}
        </div>
      )}
      <ul
        aria-label="Registered projects"
        className="m-0 min-h-0 flex-1 list-none overflow-auto p-2"
      >
        {projects.map((project) => {
          const active = project.id === activeId;
          return (
            <li key={project.id} className="flex flex-col gap-1 py-1">
              {renaming?.id === project.id ? (
                <div className="flex items-center gap-1">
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
              ) : (
                <div className="flex items-center gap-1">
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
                  {active && (
                    <span className="typography-micro text-muted-foreground">
                      Active
                    </span>
                  )}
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
              )}
            </li>
          );
        })}
      </ul>
      <div className="flex shrink-0 flex-col gap-1 border-t p-2">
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
        <Button
          size="xs"
          onClick={() => void submitAdd()}
          disabled={!path.trim()}
        >
          Add project
        </Button>
        {status === "loading" && (
          <p className="m-0 typography-micro text-muted-foreground">
            Reading projects…
          </p>
        )}
      </div>
    </section>
  );
}
