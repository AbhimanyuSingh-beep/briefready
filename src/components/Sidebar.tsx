import { BriefPet, type PetMood } from "./BriefPet";
import {
  BrandLogo,
  IconChecklist,
  IconCompose,
  IconFileText,
  IconLayers,
  IconMessage,
  IconShield,
} from "./Icons";

export type NavDestination = "compose" | "review" | "brief" | "checklist" | "questions";

interface SidebarProps {
  activeNav: NavDestination;
  hasAnalysis: boolean;
  projectType?: string;
  settledCount: number;
  totalCount: number;
  openCount: number;
  petMood: PetMood;
  petMessage: string;
  onNavigate: (dest: NavDestination) => void;
  onGoHome: () => void;
}

export function Sidebar({
  activeNav,
  hasAnalysis,
  projectType,
  settledCount,
  totalCount,
  openCount,
  petMood,
  petMessage,
  onNavigate,
  onGoHome,
}: SidebarProps) {
  const navItems: {
    id: NavDestination;
    label: string;
    icon: JSX.Element;
    badge?: number;
    disabled?: boolean;
  }[] = [
    { id: "compose", label: "Dashboard", icon: <IconCompose size={17} /> },
    {
      id: "review",
      label: "Review",
      icon: <IconLayers size={17} />,
      badge: hasAnalysis ? totalCount : undefined,
      disabled: !hasAnalysis,
    },
    { id: "brief", label: "Brief", icon: <IconFileText size={17} />, disabled: !hasAnalysis },
    { id: "checklist", label: "Checklist", icon: <IconChecklist size={17} />, disabled: !hasAnalysis },
    {
      id: "questions",
      label: "Questions",
      icon: <IconMessage size={17} />,
      badge: hasAnalysis && openCount > 0 ? openCount : undefined,
      disabled: !hasAnalysis,
    },
  ];

  const statusHeading = !hasAnalysis
    ? "New request"
    : projectType === "Not stated"
      ? "Type to confirm"
      : projectType;

  return (
    <aside className="sidebar" aria-label="Workspace navigation">
      <div className="sidebar-top">
        <button type="button" className="brand-lockup" onClick={onGoHome}>
          <BrandLogo size={34} className="brand-mark" />
          <span className="brand-copy">
            <span className="brand-word">
              BriefReady<span className="brand-dot" aria-hidden="true">.</span>
            </span>
            <span className="brand-sub">scope &amp; brief studio</span>
          </span>
        </button>

        {/* Desktop-2 workspace status pill */}
        <div className="profile-pill" aria-label="Workspace status">
          <span className="profile-avatar" aria-hidden="true">
            {hasAnalysis ? settledCount : "✓"}
          </span>
          <div className="profile-meta">
            <span className="profile-title">{statusHeading}</span>
            <span className="profile-sub">
              {hasAnalysis ? `${settledCount} of ${totalCount} settled` : "Paste client text"}
            </span>
          </div>
        </div>

        <nav className="side-nav" aria-label="Workspace sections">
          {navItems.map((item) => {
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`side-link${active ? " is-active" : ""}`}
                disabled={item.disabled}
                aria-current={active ? "page" : undefined}
                onClick={() => onNavigate(item.id)}
              >
                <span className="side-link-icon">{item.icon}</span>
                <span className="side-link-label">{item.label}</span>
                {item.badge !== undefined && <span className="side-badge">{item.badge}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      {/* BriefBuddy student/desk pet + Desktop-1 bottom trust card */}
      <div className="sidebar-footer">
        <BriefPet mood={petMood} message={petMessage} />
        <div className="trust-card">
          <span className="trust-icon">
            <IconShield size={16} />
          </span>
          <div>
            <p className="trust-title">Browser-only</p>
            <p className="trust-copy">Text stays local. Every quote is verified.</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
