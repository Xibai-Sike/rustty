import type { SidebarPanelDef } from "../../surface/SidebarRegistry";

interface Props {
  /** The left rail's registered panels, in registration order. */
  panels: readonly SidebarPanelDef[];
  /** The panel the sidebar hosts; the first one when none is selected. */
  activeId: string | undefined;
  onSelect: (id: string) => void;
}

/**
 * View — the left rail's switcher: a tab strip in the sidebar's header row
 * listing the registered left-rail panels. The rail hosts one panel's
 * content at a time; selecting a tab swaps it.
 */
export function LeftRailSwitcher({ panels, activeId, onSelect }: Props) {
  if (panels.length === 0) return null;
  return (
    <div
      role="tablist"
      aria-label="Sidebar panels"
      className="flex h-9 shrink-0 items-center gap-1 border-b px-2"
    >
      {panels.map((panel) => (
        <button
          key={panel.id}
          type="button"
          role="tab"
          aria-selected={panel.id === activeId}
          onClick={() => onSelect(panel.id)}
          className={
            panel.id === activeId
              ? "rounded px-2 py-1 typography-meta text-foreground"
              : "rounded px-2 py-1 typography-meta text-muted-foreground"
          }
        >
          {panel.label}
        </button>
      ))}
    </div>
  );
}
