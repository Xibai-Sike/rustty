import { describe, expect, test } from "vitest";

import type { ProjectEntry } from "./projectsPersistence";
import { ProjectsModel } from "./ProjectsModel";

/** A model over an in-memory profile, with the saved states recorded. */
function makeModel(initial?: {
  projects: ProjectEntry[];
  activeId: string | null;
}) {
  const saved: Array<{
    projects: ProjectEntry[];
    activeId: string | null;
  }> = [];
  const model = new ProjectsModel({
    load: () => initial ?? { projects: [], activeId: null },
    save: (state) => saved.push(state),
  });
  return { model, saved };
}

const entry = (id: string, alias = id): ProjectEntry => ({
  id,
  alias,
  path: `/srv/${id}`,
});

describe("ProjectsModel", () => {
  test("starts from the persisted profile", () => {
    const { model } = makeModel({
      projects: [entry("p-1", "One")],
      activeId: "p-1",
    });
    const state = model.store.getState();
    expect(state.projects).toEqual([entry("p-1", "One")]);
    expect(state.activeId).toBe("p-1");
  });

  test("addProject appends the project and keeps the active one", () => {
    const { model, saved } = makeModel({
      projects: [entry("p-1", "One")],
      activeId: "p-1",
    });

    model.addProject(entry("p-2", "Two"));

    const state = model.store.getState();
    expect(state.projects).toEqual([entry("p-1", "One"), entry("p-2", "Two")]);
    expect(state.activeId).toBe("p-1");
    expect(saved.at(-1)).toEqual({
      projects: [entry("p-1", "One"), entry("p-2", "Two")],
      activeId: "p-1",
    });
  });

  test("addProject makes the first project the active one", () => {
    const { model } = makeModel();
    model.addProject(entry("p-1", "One"));
    expect(model.store.getState().activeId).toBe("p-1");
  });

  test("addProject replaces an entry with the same id", () => {
    const { model } = makeModel({
      projects: [entry("p-1", "One")],
      activeId: "p-1",
    });
    model.addProject(entry("p-1", "Renamed"));
    const state = model.store.getState();
    expect(state.projects).toEqual([entry("p-1", "Renamed")]);
    expect(state.activeId).toBe("p-1");
  });

  test("renameProject changes the alias and keeps the id", () => {
    const { model, saved } = makeModel({
      projects: [entry("p-1", "One"), entry("p-2", "Two")],
      activeId: "p-1",
    });

    model.renameProject("p-2", "Second");

    const state = model.store.getState();
    expect(state.projects[1]).toEqual({
      id: "p-2",
      alias: "Second",
      path: "/srv/p-2",
    });
    expect(state.activeId).toBe("p-1");
    expect(saved.at(-1)?.projects[1]?.alias).toBe("Second");
  });

  test("removeProject drops the entry and moves the active one on", () => {
    const { model, saved } = makeModel({
      projects: [entry("p-1"), entry("p-2")],
      activeId: "p-1",
    });

    model.removeProject("p-1");

    const state = model.store.getState();
    expect(state.projects).toEqual([entry("p-2")]);
    expect(state.activeId).toBe("p-2");
    expect(saved.at(-1)?.activeId).toBe("p-2");
  });

  test("removeProject keeps the active one when another entry goes", () => {
    const { model } = makeModel({
      projects: [entry("p-1"), entry("p-2")],
      activeId: "p-2",
    });
    model.removeProject("p-1");
    expect(model.store.getState().activeId).toBe("p-2");
  });

  test("chooseProject makes the chosen project active", () => {
    const { model, saved } = makeModel({
      projects: [entry("p-1"), entry("p-2")],
      activeId: "p-1",
    });

    model.chooseProject("p-2");

    expect(model.store.getState().activeId).toBe("p-2");
    expect(saved.at(-1)?.activeId).toBe("p-2");
  });

  test("chooseProject on the active project writes nothing", () => {
    const { model, saved } = makeModel({
      projects: [entry("p-1")],
      activeId: "p-1",
    });
    model.chooseProject("p-1");
    expect(saved).toEqual([]);
    expect(model.store.getState().activeId).toBe("p-1");
  });

  test("setProjects replaces the list and repairs a stale active project", () => {
    const { model, saved } = makeModel({
      projects: [entry("p-1"), entry("p-2")],
      activeId: "p-2",
    });

    model.setProjects([entry("p-1")]);

    const state = model.store.getState();
    expect(state.projects).toEqual([entry("p-1")]);
    // The active project left the server, so the first remaining one takes
    // over rather than the list pointing at nothing.
    expect(state.activeId).toBe("p-1");
    expect(saved.at(-1)?.activeId).toBe("p-1");
  });

  test("setProjects keeps the active project that is still there", () => {
    const { model } = makeModel({
      projects: [entry("p-1")],
      activeId: "p-1",
    });
    model.setProjects([entry("p-1"), entry("p-2")]);
    expect(model.store.getState().activeId).toBe("p-1");
  });

  test("the store notifies its subscribers when the state changes", () => {
    const { model } = makeModel({ projects: [entry("p-1")], activeId: null });
    const seen: Array<string | null> = [];
    const unsubscribe = model.store.subscribe((state) => {
      seen.push(state.activeId);
    });

    model.chooseProject("p-1");
    unsubscribe();
    model.chooseProject("p-2");

    expect(seen).toEqual(["p-1"]);
  });
});
