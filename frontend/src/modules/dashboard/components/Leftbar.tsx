import type { ReactNode } from "react";
import { useState } from "react";
import { NavLink } from "react-router-dom";

type WorkspaceSection = "overview" | "dataset" | "imports" | "analytics" | "predictive" | "settings";

const navigationItems: Array<{
  section: WorkspaceSection;
  label: string;
  icon: ReactNode;
}> = [
  {
    section: "overview",
    label: "Overview",
    icon: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    ),
  },
  {
    section: "dataset",
    label: "Dataset",
    icon: (
      <>
        <path d="M4 5.5C4 4.12 7.58 3 12 3s8 1.12 8 2.5S16.42 8 12 8 4 6.88 4 5.5Z" />
        <path d="M4 5.5v13C4 19.88 7.58 21 12 21s8-1.12 8-2.5v-13" />
        <path d="M4 12c0 1.38 3.58 2.5 8 2.5s8-1.12 8-2.5" />
      </>
    ),
  },
  {
    section: "imports",
    label: "Imports",
    icon: (
      <>
        <path d="M5 4h11l3 3v13H5z" />
        <path d="M16 4v4h4M8 12h8M8 16h8" />
      </>
    ),
  },
  {
    section: "analytics",
    label: "Analytics",
    icon: (
      <>
        <path d="M4 19V5" />
        <path d="M4 19h17" />
        <path d="m7 15 4-4 3 2 6-7" />
      </>
    ),
  },
  {
    section: "predictive",
    label: "Predictive Analytics",
    icon: (
      <>
        <path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
  },
  {
    section: "settings",
    label: "Settings",
    icon: (
      <>
        <circle cx="12" cy="12" r="3.5" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1.08 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1.08Z" />
      </>
    ),
  },
];

export function Leftbar({ workspaceId }: { workspaceId: string }) {
  const workspacePath = `/dashboard/workspace/${encodeURIComponent(workspaceId)}`;
  const [locked, setLocked] = useState(false);

  return (
    <aside className={`workspace-leftbar${locked ? " is-locked" : ""}`}>
      <nav className="workspace-leftbar-nav" aria-label="Workspace sections">
        {navigationItems.map(({ section, label, icon }) => (
          <NavLink
            key={section}
            to={`${workspacePath}/${section}`}
            className={({ isActive }) =>
              `workspace-leftbar-link${isActive ? " is-active" : ""}`
            }
            aria-label={label}
            title={label}
            end
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {icon}
            </svg>
            <span className="workspace-leftbar-label">{label}</span>
          </NavLink>
        ))}
      </nav>
      <button
        type="button"
        className="workspace-leftbar-lock"
        aria-label={locked ? "Unlock workspace sidebar" : "Lock workspace sidebar"}
        aria-pressed={locked}
        title={locked ? "Unlock sidebar" : "Lock sidebar"}
        onClick={() => setLocked((current) => !current)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {locked ? (
            <>
              <rect x="4" y="10" width="16" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3" />
              <path d="M12 14v3" />
            </>
          ) : (
            <>
              <rect x="4" y="10" width="16" height="11" rx="2" />
              <path d="M8 10V7a4 4 0 0 1 7.5-2" />
              <path d="M12 14v3" />
            </>
          )}
        </svg>
        <span className="workspace-leftbar-label">
          {locked ? "Unlock sidebar" : "Lock sidebar"}
        </span>
      </button>
    </aside>
  );
}
