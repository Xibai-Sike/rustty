import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { projectsApi } from "../../../projects/ProjectsController";
import { __resetProjectsForTests } from "../../../projects/projectsStore";
import { ProjectsPanel } from "../ProjectsPanel";

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

interface ServerStub {
  /** Every request the panel made: method, URL, body. */
  readonly calls: Array<{ method: string; url: string; body?: string }>;
  /** The listing the server answers with; null answers 404 (an old server). */
  projects: Array<{ id: string; path: string; default: boolean }> | null;
  /** The status a registration answers with. */
  registerStatus: number;
  registerBody: unknown;
}

function stubServer(overrides: Partial<ServerStub> = {}): ServerStub {
  const stub: ServerStub = {
    calls: [],
    projects: [
      { id: "default", path: "/srv/project", default: true },
      { id: "project-1", path: "/srv/docs", default: false },
    ],
    registerStatus: 201,
    registerBody: { id: "project-2", path: "/srv/other", default: false },
    ...overrides,
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      stub.calls.push({
        method,
        url,
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      if (url.startsWith("/api/projects") && method === "GET") {
        return stub.projects === null
          ? json({ message: "not found" }, 404)
          : json({ projects: stub.projects, defaultId: "default" });
      }
      if (url.startsWith("/api/projects") && method === "POST") {
        return json(stub.registerBody, stub.registerStatus);
      }
      if (url.startsWith("/api/projects/") && method === "DELETE") {
        return new Response(null, { status: 204 });
      }
      if (url.startsWith("/api/files/root")) {
        return json({ path: "/srv/project" });
      }
      return json({}, 404);
    }),
  );
  return stub;
}

/** The rows the panel lists, by project alias. */
function rowOf(alias: string): HTMLElement {
  const cell = screen.getByText(alias);
  return cell.closest("li") as HTMLElement;
}

beforeEach(() => {
  localStorage.clear();
  __resetProjectsForTests();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ProjectsPanel", () => {
  test("lists each project with its alias and path and marks the active one", async () => {
    // The client remembers the alias it gave the default project.
    localStorage.setItem(
      "ttyd-projects",
      JSON.stringify({
        projects: [{ id: "default", alias: "Workspace", path: "/srv/project" }],
        activeId: "default",
      }),
    );
    stubServer();

    render(<ProjectsPanel />);

    expect(await screen.findByText("Workspace")).toBeTruthy();
    expect(screen.getByText("/srv/project")).toBeTruthy();
    // A project the client never named gets its folder's name.
    expect(screen.getByText("docs")).toBeTruthy();
    expect(screen.getByText("/srv/docs")).toBeTruthy();

    const active = rowOf("Workspace").querySelector("[aria-current='true']");
    expect(active).not.toBeNull();
    expect(rowOf("docs").querySelector("[aria-current='true']")).toBeNull();
    expect(rowOf("Workspace").textContent).toContain("Active");
  });

  test("an accepted addition registers the path on the server and joins the list", async () => {
    const server = stubServer();
    render(<ProjectsPanel />);
    await screen.findByText("docs");

    fireEvent.change(screen.getByLabelText("Project alias"), {
      target: { value: "Other" },
    });
    fireEvent.change(screen.getByLabelText("Project path"), {
      target: { value: "/srv/other" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add project" }));

    expect(await screen.findByText("Other")).toBeTruthy();
    expect(screen.getByText("/srv/other")).toBeTruthy();
    const post = server.calls.find((call) => call.method === "POST");
    expect(post?.url).toBe("/api/projects");
    expect(JSON.parse(post?.body ?? "{}")).toEqual({ path: "/srv/other" });
  });

  test("a refused addition shows the server's reason and adds no project", async () => {
    stubServer({
      registerStatus: 403,
      registerBody: {
        error: "permission_denied",
        message: "The path is outside the permitted parent.",
      },
    });
    render(<ProjectsPanel />);
    await screen.findByText("docs");

    fireEvent.change(screen.getByLabelText("Project path"), {
      target: { value: "/etc" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add project" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("The path is outside the permitted parent.");
    expect(screen.queryByText("/etc")).toBeNull();
  });

  test("a removed project leaves the list and the server", async () => {
    const server = stubServer();
    render(<ProjectsPanel />);
    await screen.findByText("docs");

    fireEvent.click(screen.getByRole("button", { name: "Remove docs" }));

    await waitFor(() => expect(screen.queryByText("docs")).toBeNull());
    expect(
      server.calls.some(
        (call) =>
          call.method === "DELETE" && call.url === "/api/projects/project-1",
      ),
    ).toBe(true);
  });

  test("renaming changes the alias the list shows", async () => {
    stubServer();
    render(<ProjectsPanel />);
    await screen.findByText("docs");

    fireEvent.click(screen.getByRole("button", { name: "Rename docs" }));
    fireEvent.change(screen.getByLabelText("Alias for docs"), {
      target: { value: "Handbook" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Handbook")).toBeTruthy();
    expect(screen.queryByText("docs")).toBeNull();
    // The path is untouched: an alias is presentation only.
    expect(screen.getByText("/srv/docs")).toBeTruthy();
  });

  test("choosing a project makes it the active one", async () => {
    stubServer();
    render(<ProjectsPanel />);
    await screen.findByText("docs");

    fireEvent.click(rowOf("docs").querySelector("button") as HTMLElement);

    await waitFor(() =>
      expect(
        rowOf("docs").querySelector("[aria-current='true']"),
      ).not.toBeNull(),
    );
    expect(projectsApi.activeId).toBe("project-1");
    expect(rowOf("project").querySelector("[aria-current='true']")).toBeNull();
  });

  test("an older server falls back to the default project", async () => {
    stubServer({ projects: null });

    render(<ProjectsPanel />);

    expect(await screen.findByText("project")).toBeTruthy();
    expect(screen.getByText("/srv/project")).toBeTruthy();
    expect(screen.queryByText("docs")).toBeNull();
  });
});
