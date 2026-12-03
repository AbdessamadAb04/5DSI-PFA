export function DashboardPage() {
  return (
    <section className="page-card">
      <p className="eyebrow">Overview</p>
      <h2>Customer intelligence dashboard</h2>
      <p>Import data to see customer, order and revenue trends in one place.</p>
      <div className="state-message" role="status">
        Connect an import to load dashboard data through the workspace API.
      </div>
    </section>
  );
}
