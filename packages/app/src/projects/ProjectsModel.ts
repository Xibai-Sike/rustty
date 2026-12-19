import { createStore, type StoreApi } from "zustand/vanilla";

import type { ProjectEntry } from "./projectsPersistence";

/**
 * Model — the user's project list and which one the workspace acts on.
 *
 * Plain class, no React import, no IO: the persistence seam is injected as
 * load/save functions, so the model never touches localStorage itself.
 */

export interface ProjectsState {
  projects: readonly ProjectEntry[];
  /** The project the workspace files and the VS Code runtime act on. */
  activeId: string | null;
}

export interface ProjectsApi extends ProjectsState {
  /** Replace the list (the server's listing, merged with the aliases). */
  setProjects: (projects: readonly ProjectEntry[]) => void;
  addProject: (project: ProjectEntry) => void;
  renameProject: (id: string, alias: string) => void;
  removeProject: (id: string) => void;
  chooseProject: (id: string) => void;
}

export interface ProjectsModelOptions {
  load: () => { projects: ProjectEntry[]; activeId: string | null };
  save: (state: { projects: ProjectEntry[]; activeId: string | null }) => void;
}

export class ProjectsModel {
  /** The zustand vanilla store: the state plus its notification plumbing. */
  readonly store: StoreApi<ProjectsState>;

  readonly #save: ProjectsModelOptions["save"];

  constructor(options: ProjectsModelOptions) {
    this.#save = options.save;
    const saved = options.load();
    this.store = createStore<ProjectsState>(() => ({
      projects: saved.projects,
      activeId: saved.activeId,
    }));
  }

  setProjects = (projects: readonly ProjectEntry[]): void => {
    this.store.setState((state) => {
      // A project that left the server leaves the list; the active project
      // falls back to one that is still there.
      const next = [...projects];
      const activeId =
        state.activeId !== null &&
        next.some((project) => project.id === state.activeId)
          ? state.activeId
          : (next[0]?.id ?? null);
      this.#save({ projects: next, activeId });
      return { projects: next, activeId };
    });
  };

  addProject = (project: ProjectEntry): void => {
    this.store.setState((state) => {
      const next = [
        ...state.projects.filter((entry) => entry.id !== project.id),
        project,
      ];
      const activeId = state.activeId ?? project.id;
      this.#save({ projects: next, activeId });
      return { projects: next, activeId };
    });
  };

  renameProject = (id: string, alias: string): void => {
    this.store.setState((state) => {
      const next = state.projects.map((entry) =>
        entry.id === id ? { ...entry, alias } : entry,
      );
      this.#save({ projects: [...next], activeId: state.activeId });
      return { projects: next };
    });
  };

  removeProject = (id: string): void => {
    this.store.setState((state) => {
      const next = state.projects.filter((entry) => entry.id !== id);
      const activeId =
        state.activeId === id ? (next[0]?.id ?? null) : state.activeId;
      this.#save({ projects: [...next], activeId });
      return { projects: next, activeId };
    });
  };

  chooseProject = (id: string): void => {
    this.store.setState((state) => {
      if (state.activeId === id) return state;
      this.#save({ projects: [...state.projects], activeId: id });
      return { activeId: id };
    });
  };
}
