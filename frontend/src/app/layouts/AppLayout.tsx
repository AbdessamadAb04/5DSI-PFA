import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useSession } from "@/shared/session/SessionContext";
import dashboardLogo from "../../../assets/Nextlytics_logo.png";

const navigation = [
  {
    label: "Product",
    to: "/product",
    dropdown: [
      { label: "Overview", to: "/product/overview" },
      { label: "Customer segmentation", to: "/product/segmentation" },
      { label: "Churn signals", to: "/product/predictions" },
      { label: "Business intelligence", to: "/product/intelligence" },
      { label: "Data import", to: "/product/data-import" },
    ],
  },
  {
    label: "Solutions",
    to: "/solutions",
    dropdown: [
      { label: "For Retail", to: "/solutions/retail" },
      { label: "For E-commerce", to: "/solutions/ecommerce" },
      { label: "For SaaS", to: "/solutions/saas" },
      { label: "For Financial Services", to: "/solutions/finance" },
      { label: "For Healthcare", to: "/solutions/healthcare" },
    ],
  },
  {
    label: "Resources",
    to: "/resources",
    dropdown: [
      { label: "Documentation", to: "/resources/docs" },
      { label: "API reference", to: "/resources/api" },
      { label: "Blog", to: "/resources/blog" },
      { label: "Case studies", to: "/resources/case-studies" },
      { label: "Help center", to: "/resources/help" },
    ],
  },
  { label: "Developers", to: "/developers" },
  { label: "Customers", to: "/customers" },
  { label: "Pricing", to: "/pricing" },
];

export function AppLayout() {
  const { status, name, email, workspaceId, signOut } = useSession();
  const { pathname } = useLocation();
  const isWorkspaceDashboard =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isAuthPage = pathname === "/login" || pathname === "/register";
  const isWorkspacePage = /^\/dashboard\/workspace\/[^/]+(?:\/|$)/.test(pathname);
  const importsPath = workspaceId
    ? `/dashboard/workspace/${encodeURIComponent(workspaceId)}/imports`
    : "/dashboard";
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!profileMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (!profileMenuRef.current?.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setProfileMenuOpen(false);
        profileButtonRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileMenuOpen]);

  return (
    <div className="app-shell">
      {!isAuthPage ? (
      <header className={`app-header${isWorkspaceDashboard ? " app-header--dashboard" : ""}`}>
        <div className="app-header-inner">
          <div className="app-brand">
            <h1>
              <NavLink
                to={isWorkspaceDashboard ? "/dashboard" : "/"}
                className="app-brand-link"
                aria-label={isWorkspaceDashboard ? "Nextlytics dashboard" : "Nextlytics home"}
              >
                <img
                  src={isWorkspaceDashboard ? dashboardLogo : "/Nextlytics_logo_text_nobg.png"}
                  alt={isWorkspaceDashboard ? "Nextlytics logo" : "Nextlytics"}
                  className="app-brand-logo"
                />
              </NavLink>
            </h1>
          </div>
          {!isWorkspaceDashboard ? (
            <nav aria-label="Primary navigation" className="app-nav">
              {navigation.map((item) =>
                item.dropdown ? (
                  <div key={item.to} className="nav-item nav-item--dropdown">
                    <button className="nav-trigger" aria-haspopup="true">
                      {item.label}
                      <svg className="nav-chevron" viewBox="0 0 16 16" aria-hidden="true">
                        <path d="M4 6l4 4 4-4" />
                      </svg>
                    </button>
                    <div className="nav-dropdown" role="menu">
                      {item.dropdown.map((sub) => (
                        <NavLink
                          key={sub.to}
                          to={sub.to}
                          className="nav-dropdown-item"
                          role="menuitem"
                        >
                          {sub.label}
                        </NavLink>
                      ))}
                    </div>
                  </div>
                ) : (
                  <NavLink key={item.to} to={item.to} className="nav-link">
                    {item.label}
                  </NavLink>
                )
              )}
            </nav>
          ) : null}
          <div className="app-header-actions">
            {status === "ready" ? (
              <>
                {!isWorkspaceDashboard ? (
                  <NavLink to="/dashboard" className="app-cta app-cta--ghost app-cta--dashboard">
                    Dashboard
                  </NavLink>
                ) : null}
                <div className="profile-menu" ref={profileMenuRef}>
                  <button
                    ref={profileButtonRef}
                    type="button"
                    className="profile-avatar-trigger"
                    aria-label={`Open account menu${name || email ? ` for ${name || email}` : ""}`}
                    aria-haspopup="menu"
                    aria-expanded={profileMenuOpen}
                    onClick={() => setProfileMenuOpen((open) => !open)}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="12" cy="8" r="3.5" />
                      <path d="M4.5 20c.7-3.5 3.4-5.5 7.5-5.5s6.8 2 7.5 5.5" />
                    </svg>
                  </button>
                  {profileMenuOpen ? (
                    <div className="profile-dropdown" role="menu">
                      <NavLink
                        to="/profile"
                        className="profile-dropdown-item"
                        role="menuitem"
                        onClick={() => setProfileMenuOpen(false)}
                      >
                        Profile
                      </NavLink>
                      <button
                        type="button"
                        className="profile-dropdown-item"
                        role="menuitem"
                        onClick={() => {
                          setProfileMenuOpen(false);
                          signOut();
                        }}
                      >
                        Sign out
                      </button>
                    </div>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <NavLink to="/login" className="app-cta app-cta--ghost">
                  Sign in
                </NavLink>
                <NavLink to="/register" className="app-cta app-cta--primary">
                  Get started
                </NavLink>
              </>
            )}
          </div>
        </div>
        <hr className="app-header-rule" />
      </header>
      ) : null}
      <main className={[
        "app-content",
        isWorkspaceDashboard ? "app-content--dashboard" : "",
        isWorkspacePage ? "app-content--workspace" : "",
        isAuthPage ? "app-content--auth" : ""
      ].filter(Boolean).join(" ")}>
        <Outlet />
      </main>
      {!isWorkspaceDashboard && !isAuthPage ? (
        <footer className="app-footer">
          <div className="footer-content">
            <div className="footer-brand">
              <p className="footer-logo">Nextlytics</p>
              <p>Customer intelligence that makes the next decision clearer.</p>
            </div>
            <div className="footer-group">
              <p className="footer-heading">Platform</p>
              <NavLink to="/">Home</NavLink>
              <NavLink to="/dashboard">Dashboard</NavLink>
              <NavLink to={importsPath}>Data imports</NavLink>
              <NavLink to="/analytics">Analytics</NavLink>
            </div>
            <div className="footer-group">
              <p className="footer-heading">Workspace</p>
              <NavLink to="/settings">Settings</NavLink>
              <span>Workspace-scoped data</span>
              <span>CSV and XLSX import</span>
            </div>
          </div>
          <div className="footer-bottom">
            <span>Customer intelligence workspace</span>
            <span>Beyond Customer Data.</span>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
