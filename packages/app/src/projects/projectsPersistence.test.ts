import { beforeEach, describe, expect, test } from "vitest";

import { loadProjects, saveProjects } from "./projectsPersistence";

describe("projectsPersistence", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("round-trips the stored list and the active project", () => {
    saveProjects({
      projects: [
        { id: "default", alias: "Workspace", path: "/srv/project" },
        { id: "p-2", alias: "Docs", path: "/srv/docs" },
      ],
      activeId: "p-2",
    });

    expect(loadProjects()).toEqual({
      projects: [
        { id: "default", alias: "Workspace", path: "/srv/project" },
        { id: "p-2", alias: "Docs", path: "/srv/docs" },
      ],
      activeId: "p-2",
    });
  });

  test("reads an empty list when nothing is stored", () => {
    expect(loadProjects()).toEqual({ projects: [], activeId: null });
  });

  test("ignores malformed storage instead of throwing", () => {
    localStorage.setItem("ttyd-projects", "{not json");
    expect(loadProjects()).toEqual({ projects: [], activeId: null });

    localStorage.setItem("ttyd-projects", '"a string"');
    expect(loadProjects()).toEqual({ projects: [], activeId: null });

    localStorage.setItem("ttyd-projects", "[]");
    expect(loadProjects()).toEqual({ projects: [], activeId: null });
  });

  test("drops the entries that are not projects", () => {
    localStorage.setItem(
      "ttyd-projects",
      JSON.stringify({
        projects: [
          { id: "p-1", alias: "One", path: "/srv/one" },
          { id: 42, alias: "Two", path: "/srv/two" },
          { id: "p-3", path: "/srv/three" },
          null,
        ],
        activeId: 7,
      }),
    );

    const state = loadProjects();
    expect(state.projects).toEqual([
      { id: "p-1", alias: "One", path: "/srv/one" },
    ]);
    // A non-string active id reads as absent, not as a broken choice.
    expect(state.activeId).toBeNull();
  });

  test("keeps an empty alias — it is a presentation choice, not a key", () => {
    saveProjects({
      projects: [{ id: "p-1", alias: "", path: "/srv/one" }],
      activeId: "p-1",
    });
    expect(loadProjects().projects[0]?.alias).toBe("");
  });
});
