import { CircleHelp, Layers, type LucideIcon, PanelLeft, Settings, Truck } from "lucide-react";
import { type ReactNode, useState } from "react";

const TABS = {
  layers: { title: "Layers", description: "What is on the globe", icon: Layers },
  vehicle: { title: "Vehicle", description: "Truck on a street route", icon: Truck },
  settings: { title: "Settings", description: "How the camera moves", icon: Settings },
  help: { title: "Help", description: "Controls and documentation", icon: CircleHelp },
} satisfies Record<string, { title: string; description: string; icon: LucideIcon }>;

export type SidebarTab = keyof typeof TABS;

const TAB_IDS = Object.keys(TABS) as SidebarTab[];
const PANEL_ID = "sidebar-panel";
/** Below this the open panel covers the map, so it starts closed. Matches the media query in styles.css. */
const PHONE_QUERY = "(width < 640px)";

/** Icon rail with one panel per tab. Clicking the active tab hides the panel. */
export function Sidebar({ panels }: { panels: Record<SidebarTab, ReactNode> }) {
  const [activeTab, setActiveTab] = useState<SidebarTab>("layers");
  const [isOpen, setOpen] = useState(() => !window.matchMedia(PHONE_QUERY).matches);
  const toggleLabel = isOpen ? "Hide panel" : "Show panel";

  const renderTab = (id: SidebarTab) => {
    const { title, icon: Icon } = TABS[id];
    const isActive = id === activeTab;
    return (
      <button
        key={id}
        type="button"
        className="rail-button rail-tab"
        aria-label={title}
        aria-current={isActive ? "page" : undefined}
        aria-expanded={isActive ? isOpen : undefined}
        aria-controls={isActive ? PANEL_ID : undefined}
        data-tooltip={isActive && isOpen ? undefined : title} // it would cover the open panel
        onClick={() => {
          setActiveTab(id);
          setOpen(!isActive || !isOpen);
        }}
      >
        <span>
          <Icon aria-hidden size={20} strokeWidth={isActive ? 2.5 : 2} />
        </span>
      </button>
    );
  };

  return (
    <div className="sidebar">
      <nav className="rail" aria-label="Main">
        <h1>
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="BIM Globe" width={32} height={32} />
        </h1>
        <button
          type="button"
          className="rail-button"
          aria-label={toggleLabel}
          data-tooltip={toggleLabel}
          onClick={() => setOpen(!isOpen)}
        >
          <PanelLeft aria-hidden size={20} />
        </button>
        {TAB_IDS.filter((id) => id !== "help").map(renderTab)}
        <div className="rail-bottom">{renderTab("help")}</div>
      </nav>
      <div id={PANEL_ID} className={isOpen ? "sidebar-panel open" : "sidebar-panel"}>
        {/* All stay mounted: hiding a panel must not reset what was chosen in it. */}
        {TAB_IDS.map((id) => (
          <div key={id} className="tab" hidden={id !== activeTab}>
            <header>
              <h2>{TABS[id].title}</h2>
              <p>{TABS[id].description}</p>
            </header>
            <div className="panel tab-content">{panels[id]}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
