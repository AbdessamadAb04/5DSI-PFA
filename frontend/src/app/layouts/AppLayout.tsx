import { NavLink, Outlet } from "react-router-dom";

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
  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="app-brand">
            <h1>
              <img
                src="/Nextlytics_logo_text_nobg.png"
                alt="Nextlytics"
                className="app-brand-logo"
              />
            </h1>
          </div>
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
          <div className="app-header-actions">
            <NavLink to="/login" className="app-cta app-cta--ghost">
              Sign in
            </NavLink>
            <NavLink to="/register" className="app-cta app-cta--primary">
              Get started
            </NavLink>
          </div>
        </div>
        <hr className="app-header-rule" />
      </header>
      <main className="app-content">
        <Outlet />
      </main>
      <footer className="app-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <p className="footer-logo">Nextlytics</p>
            <p>Customer intelligence that makes the next decision clearer.</p>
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
            <span>Workspace-scoped data</span>
            <span>CSV and XLSX import</span>
          </div>
        </div>
        <div className="footer-bottom">
          <span>Customer intelligence workspace</span>
          <span>Beyond Customer Data.</span>
        </div>
      </footer>
    </div>
  );
}
