import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { __resetHotkeysForTests } from "../../hotkeys/store";
import { DockShell } from "../components/shell/DockShell";
import { resetPaneContentForTests } from "../components/surface/SurfacePanes";
import { resetRailPeekForTests } from "../controller/RailPeekController";
import { resetSurfaceZonesStoreForTests } from "../controller/SurfaceZonesController";
import { activateSidebarPanel } from "../sidebarActions";
import {
  registerSidebarPanel,
  resetSidebarRegistry,
  type SidebarPanelDef,
} from "../surface/SidebarRegistry";
import { resetZoneHostsForTests } from "../zone/zoneHosts";

const Panel =
  ({ id }: { id: string }) =>
  () => <div data-testid={`panel-${id}`}>{id} panel</div>;

const makePanel = (
  id: string,
  position?: "left" | "right",
): SidebarPanelDef => ({
  id,
  icon: <span>{id}-icon</span>,
  label: id,
  content: Panel({ id }),
  position,
});

function stubBrowserApis() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation(() => ({
      matches: false,
      media: "(max-width: 599px)",
      addEventListener: () => {},
      removeEventListener: () => {},
    })),
  });
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
}

function registerLeftRail() {
  registerSidebarPanel(makePanel("sessions", "left"));
  registerSidebarPanel(makePanel("projects", "left"));
  registerSidebarPanel(makePanel("info", "right"));
}

beforeEach(() => {
  stubBrowserApis();
  resetSidebarRegistry();
  resetSurfaceZonesStoreForTests();
  resetRailPeekForTests();
  resetZoneHostsForTests();
  resetPaneContentForTests();
  localStorage.clear();
  __resetHotkeysForTests();
});

afterEach(() => {
  cleanup();
  resetZoneHostsForTests();
  resetPaneContentForTests();
  vi.unstubAllGlobals();
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: 1024,
  });
});

describe("the left rail's active panel", () => {
  test("hosts the panel the profile selected", () => {
    localStorage.setItem(
      "ttyd-sidebar-active",
      JSON.stringify({ leftOpen: true, leftPanel: "projects" }),
    );
    registerLeftRail();

    const { getByTestId, queryByTestId } = render(<DockShell />);

    expect(getByTestId("panel-projects")).toBeTruthy();
    expect(queryByTestId("panel-sessions")).toBeNull();
  });

  test("falls back to the first registered panel for a stale id", () => {
    localStorage.setItem(
      "ttyd-sidebar-active",
      JSON.stringify({ leftOpen: true, leftPanel: "gone" }),
    );
    registerLeftRail();

    const { getByTestId, queryByTestId } = render(<DockShell />);

    expect(getByTestId("panel-sessions")).toBeTruthy();
    expect(queryByTestId("panel-projects")).toBeNull();
  });

  test("falls back to the first registered panel when the id is absent", () => {
    registerLeftRail();

    const { getByTestId, queryByTestId } = render(<DockShell />);

    expect(getByTestId("panel-sessions")).toBeTruthy();
    expect(queryByTestId("panel-projects")).toBeNull();
  });

  test("a left panel request switches the hosted panel", () => {
    registerLeftRail();
    const { getByTestId, queryByTestId } = render(<DockShell />);

    act(() => activateSidebarPanel("left", "projects"));

    expect(getByTestId("panel-projects")).toBeTruthy();
    expect(queryByTestId("panel-sessions")).toBeNull();
  });
});

describe("the left rail's switcher", () => {
  test("lists the registered left-rail panels and swaps the hosted content", () => {
    registerLeftRail();
    const { getByTestId, queryByTestId } = render(<DockShell />);

    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "sessions",
      "projects",
    ]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");

    fireEvent.click(tabs[1]);

    expect(getByTestId("panel-projects")).toBeTruthy();
    expect(queryByTestId("panel-sessions")).toBeNull();
    expect(screen.getAllByRole("tab")[1].getAttribute("aria-selected")).toBe(
      "true",
    );
  });

  test("the choice persists across a reload", () => {
    registerLeftRail();
    const first = render(<DockShell />);
    fireEvent.click(screen.getAllByRole("tab")[1]);
    first.unmount();

    resetSidebarRegistry();
    registerLeftRail();
    const second = render(<DockShell />);

    expect(second.getByTestId("panel-projects")).toBeTruthy();
    const stored = localStorage.getItem("ttyd-sidebar-active");
    expect(JSON.parse(stored ?? "{}")).toMatchObject({ leftPanel: "projects" });
  });
});

describe("the narrow-viewport overlay", () => {
  test("hosts the left rail's active panel", () => {
    localStorage.setItem(
      "ttyd-sidebar-active",
      JSON.stringify({ leftOpen: true, leftPanel: "projects" }),
    );
    registerLeftRail();
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 500,
    });

    const { container, getByTestId, queryByTestId } = render(<DockShell />);

    fireEvent.click(container.querySelector(".ttyd-hamburger") as HTMLElement);

    expect(
      container.querySelector(".ttyd-sidebar-overlay--left"),
    ).not.toBeNull();
    expect(getByTestId("panel-projects")).toBeTruthy();
    expect(queryByTestId("panel-sessions")).toBeNull();
  });
});
