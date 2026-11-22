import { NavLink, Outlet } from "react-router-dom";

const navigation = [
  { label: "Home", to: "/" },
  { label: "Imports", to: "/imports" },
  { label: "Analytics", to: "/analytics" },
  { label: "Settings", to: "/settings" }
];

export function AppLayout() {
  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <h1>Nextlytics</h1>
        </div>
        <nav aria-label="Primary navigation">
          {navigation.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === "/"}>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="app-content">
        <Outlet />
      </main>
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <p className="footer-logo">Nextlytics</p>
            <p>Turn customer data into clear, actionable intelligence.</p>
          </div>
          <div className="footer-group">
            <p className="footer-heading">Platform</p>
            <NavLink to="/">Home</NavLink>
            <NavLink to="/imports">Data imports</NavLink>
            <NavLink to="/analytics">Analytics</NavLink>
          </div>
          <div className="footer-group">
            <p className="footer-heading">Workspace</p>
            <NavLink to="/settings">Settings</NavLink>
            <span>Secure workspace context</span>
            <span>CSV and Excel ready</span>
          </div>
        </div>
        <div className="footer-bottom">
          <span>Customer intelligence workspace</span>
          <span>Built for better business decisions.</span>
        </div>
      </footer>
    </div>
  );
}
