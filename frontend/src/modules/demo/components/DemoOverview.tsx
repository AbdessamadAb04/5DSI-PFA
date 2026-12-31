import { DEMO_STATS, DEMO_FILE_NAME, DEMO_IMPORT_ID } from "@/modules/demo/demoData";
import { Link } from "react-router-dom";

export function DemoOverview({
  workspaceName,
  onOpenImports,
  compact,
}: {
  workspaceName: string;
  onOpenImports: () => void;
  compact?: boolean;
}) {
  return (
    <div className="workspace-overview demo-overview">
      <section className="workspace-health" aria-label="Workspace health">
        <div className="workspace-overview-heading">
          <div>
            <h2 id="workspace-page-title">{workspaceName}</h2>
            <p className="demo-subtle">Sales demo workspace · preconfigured with Sarah Oil sample data</p>
          </div>
          <span className="workspace-plan-badge demo-badge">Demo</span>
        </div>
        <div className="workspace-health-stats" aria-label="Workspace statistics">
          <Stat label="DATA STATUS" value="Healthy" dot />
          <Stat label="Workspace status" value="Active" />
          <Stat label="Orders" value={DEMO_STATS.totalOrders.toLocaleString()} />
          <Stat label="Revenue" value={DEMO_STATS.totalRevenue.toLocaleString(undefined,{style:"currency",currency:"USD",maximumFractionDigits:0})} />
          <Stat label="At-risk customers" value={DEMO_STATS.atRiskCustomers.toLocaleString()} tone="warn" />
          <Stat label="Customers" value={DEMO_STATS.totalCustomers.toLocaleString()} />
        </div>
      </section>

      {!compact && (
        <section className="workspace-schema-panel demo-panel" aria-label="Demo dataset">
          <div className="workspace-schema-header">
            <div>
              <span className="workspace-schema-live">Connected</span>
              <span className="demo-subtle" style={{marginLeft:12}}>Source: {DEMO_FILE_NAME}</span>
            </div>
            <Link className="button button-secondary demo-inline-btn" to={`/dashboard/workspace/demo/imports/${DEMO_IMPORT_ID}`} state={{ startWorkflowPlayback: true }}>
              Replay import workflow
            </Link>
          </div>
          <div className="workspace-schema-canvas" aria-label="Workspace database entities">
            <div className="workspace-schema-relationships" aria-hidden="true">
              <span className="workspace-schema-relationship workspace-schema-relationship--customer-order" />
              <span className="workspace-schema-relationship workspace-schema-relationship--order-item" />
              <span className="workspace-schema-relationship workspace-schema-relationship--product-item" />
            </div>
            <div className="workspace-schema-entities">
              <Entity name="Customers" count={DEMO_STATS.totalCustomers} />
              <Entity name="Orders" count={DEMO_STATS.totalOrders} />
              <Entity name="Order Items" count={104} />
              <Entity name="Products" count={7} />
            </div>
          </div>
          <div className="demo-overview-grid">
            <div className="demo-note-card">
              <h3>What this demo shows</h3>
              <ul>
                <li>End-to-end import workflow (file → extraction → quality → preparation → mapping → validation → ready).</li>
                <li>Business KPIs and customer analytics generated from the imported dataset.</li>
                <li>Predictive analytics: churn risk, segments, drivers, and recommended actions.</li>
              </ul>
            </div>
            <div className="demo-note-card">
              <h3>Demo dataset</h3>
              <p><strong>Sarah Oil Health Products</strong> — 52 transactions, 28 customers, 24 months (2025–2026), POS + Shopify channels.</p>
              <div className="demo-note-actions">
                <button type="button" className="button button-primary" onClick={onOpenImports}>Open Imports</button>
                <Link className="button button-secondary" to="/dashboard/workspace/demo/analytics">View Analytics</Link>
              </div>
            </div>
          </div>
        </section>
      )}
      {compact && (
        <section className="workspace-dataset demo-panel" aria-label="Dataset">
          <div className="demo-note-card">
            <h3>Dataset</h3>
            <p><strong>{DEMO_FILE_NAME}</strong> is loaded for this demo workspace (52 rows, 28 customers, 52 orders).</p>
            <p className="demo-subtle">Data is static and frontend-only. No backend processing or database writes occur.</p>
            <button type="button" className="button button-primary" onClick={onOpenImports}>Go to Imports</button>
          </div>
        </section>
      )}
    </div>
  );
}

function Stat({ label, value, dot, tone }: { label: string; value: string; dot?: boolean; tone?: "warn" }) {
  return (
    <div className="workspace-stat">
      <span className="workspace-stat-icon" aria-hidden="true">
        {dot ? <span className="workspace-health-indicator is-healthy" /> : <span className={`demo-stat-dot ${tone === "warn" ? "is-warn" : ""}`} />}
      </span>
      <div className="workspace-stat-copy">
        <span className="workspace-stat-label">{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function Entity({ name, count }: { name: string; count: number }) {
  return (
    <div className="workspace-schema-entity">
      <span className="workspace-schema-entity-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="3" /><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /></svg>
      </span>
      <span className="workspace-schema-entity-copy">
        <strong>{name}</strong>
        <small>{count.toLocaleString()} records</small>
      </span>
    </div>
  );
}
