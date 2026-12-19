/**
 * The user's project list, persisted per device: the projects they added,
 * the alias they gave each, and which one is active.
 *
 * The server holds the roots (it pins the canonical path when a project is
 * registered); this file holds the list and the choice, which is device-local
 * state in the same spirit as the zone arrangement.
 */

const STORAGE_KEY = "ttyd-projects";

/** One project: the server's identifier, the user's alias, its path. */
export interface ProjectEntry {
  id: string;
  alias: string;
  path: string;
}

/** The persisted slice: the list and the active project. */
export interface PersistedProjectsState {
  projects: ProjectEntry[];
  activeId: string | null;
}

function isProjectEntry(value: unknown): value is ProjectEntry {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    entry.id !== "" &&
    typeof entry.alias === "string" &&
    typeof entry.path === "string"
  );
}

/**
 * Read the persisted list. Malformed storage reads as empty rather than
 * throwing: a broken profile must not keep the shell from starting.
 */
export function loadProjects(): PersistedProjectsState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return { projects: [], activeId: null };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) {
      return { projects: [], activeId: null };
    }
    const record = parsed as Record<string, unknown>;
    const rawProjects = Array.isArray(record.projects) ? record.projects : [];
    const projects = rawProjects.filter(isProjectEntry);
    const activeId =
      typeof record.activeId === "string" && record.activeId !== ""
        ? record.activeId
        : null;
    return { projects, activeId };
  } catch {
    return { projects: [], activeId: null };
  }
}

/** Persist the list and the active project. */
export function saveProjects(state: PersistedProjectsState): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ projects: state.projects, activeId: state.activeId }),
    );
  } catch {
    // localStorage unavailable (private browsing, quota exceeded)
  }
}
