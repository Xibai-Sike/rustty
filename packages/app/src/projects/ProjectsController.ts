import { useMemo } from "react";
import { useStore } from "zustand";

import type { ProjectEntry } from "./projectsPersistence";
import type { ProjectsApi, ProjectsState } from "./ProjectsModel";
import {
  DEFAULT_PROJECT_ID,
  getSharedProjectsModel,
  projectOwningPath,
} from "./projectsStore";

/**
 * Controller — subscribes the ProjectsModel and returns its snapshot plus
 * bound actions.
 *
 * Ownership: the model is a lazily created, app-wide singleton (see
 * `projectsStore`); the project list and the active project are
 * workspace-wide facts: the file explorer, the extension host and every
 * workspace file request follow them, and they must survive panel
 * unmounts. Created lazily so importing this module stays side-effect
 * free.
 */

/**
 * React subscription to the project facts — zustand's binding over the
 * model's vanilla store.
 */
export function useProjects(): ProjectsApi {
  const model = getSharedProjectsModel();
  const state = useStore(model.store);
  // The model's own bound arrow properties — their identities never churn.
  const actions = useMemo(
    () => ({
      setProjects: model.setProjects,
      addProject: model.addProject,
      renameProject: model.renameProject,
      removeProject: model.removeProject,
      chooseProject: model.chooseProject,
    }),
    [model],
  );
  return useMemo(
    () => ({ ...state, ...actions }),
    [state, actions],
  );
}

/**
 * The module API for non-hook call sites (the file API helpers, the
 * extension host).
 */
export const projectsApi: ProjectsApi = {
  get projects(): readonly ProjectEntry[] {
    return getSharedProjectsModel().store.getState().projects;
  },
  get activeId(): string | null {
    return getSharedProjectsModel().store.getState().activeId;
  },
  setProjects: (projects) => getSharedProjectsModel().setProjects(projects),
  addProject: (project) => getSharedProjectsModel().addProject(project),
  renameProject: (id, alias) => getSharedProjectsModel().renameProject(id, alias),
  removeProject: (id) => getSharedProjectsModel().removeProject(id),
  chooseProject: (id) => getSharedProjectsModel().chooseProject(id),
};

export { DEFAULT_PROJECT_ID, projectOwningPath };
export type { ProjectEntry };
export type { ProjectsApi, ProjectsState };
