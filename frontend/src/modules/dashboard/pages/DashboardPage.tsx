export function DashboardPage() {
  return (
    <section className="page-card">
      <p className="eyebrow">Overview</p>
      <h2>Customer intelligence dashboard</h2>
      <p>Import data to begin profiling customers, orders and business indicators.</p>
      <div className="state-message" role="status">
        Dashboard data will be loaded through the typed API client.
      </div>
    </section>
  );
}
