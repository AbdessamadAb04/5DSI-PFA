import { useMemo, useState } from "react";
import { DEMO_STATS, DEMO_PREDICTIONS, DEMO_SEGMENTS, DEMO_CLUSTER_SCATTER, DEMO_FEATURE_IMPORTANCE, DEMO_RISK_DISTRIBUTION, DEMO_REVENUE_AT_RISK } from "@/modules/demo/demoData";

const fmt = (n: number) => n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pct = (n: number) => `${Math.round(n * 100)}%`;

export function DemoPredictivePage() {
  const [riskFilter, setRiskFilter] = useState<"All" | "High" | "Medium" | "Low">("All");
  const [query, setQuery] = useState("");
  const rows = useMemo(() => DEMO_PREDICTIONS.filter((p) => {
    const okRisk = riskFilter === "All" || p.risk === riskFilter;
    const q = query.trim().toLowerCase();
    const okQ = !q || p.name.toLowerCase().includes(q) || p.customerId.toLowerCase().includes(q) || p.email.toLowerCase().includes(q);
    return okRisk && okQ;
  }), [riskFilter, query]);

  const segMax = Math.max(...DEMO_SEGMENTS.map(s=>s.count));
  return (
    <div className="demo-page demo-page--predictive">
      <div className="demo-page-header demo-page-header--predictive">
        <div>
          <p className="demo-eyebrow">Predictive Analytics</p>
          <h2>Churn risk &amp; customer intelligence</h2>
          <p className="demo-subtle">Anticipate churn, identify high-value segments, and act before revenue is lost. <span className="demo-muted-note">Demo model (rule-based RFM scoring) — no live ML execution.</span></p>
        </div>
        <div className="demo-header-actions">
          <span className="demo-live-pill"><span className="demo-live-dot" />Model: Demo v1</span>
          <span className="demo-live-pill demo-live-pill--accent">28 customers scored</span>
        </div>
      </div>

      <div className="demo-predictive-hero">
        <div className="demo-predictive-hero-main">
          <span className="demo-hero-kicker">Priority signal</span>
          <strong className="demo-hero-value">{DEMO_RISK_DISTRIBUTION.high} customers at high churn risk</strong>
          <p>{fmt(DEMO_REVENUE_AT_RISK)} in historical revenue is exposed. Focus retention on high-recency, previously valuable buyers.</p>
          <div className="demo-hero-actions">
            <button type="button" className={`demo-hero-filter ${riskFilter === "High" ? "is-active" : ""}`} onClick={() => setRiskFilter("High")}>View high-risk customers</button>
            <button type="button" className={`demo-hero-filter ${riskFilter === "All" ? "is-active" : ""}`} onClick={() => setRiskFilter("All")}>View all</button>
          </div>
        </div>
        <div className="demo-predictive-hero-stats">
          <div className="demo-hero-stat"><span>Revenue at risk</span><strong>{fmt(DEMO_REVENUE_AT_RISK)}</strong></div>
          <div className="demo-hero-stat"><span>Model confidence</span><strong>0.84</strong></div>
          <div className="demo-hero-stat"><span>Quality score</span><strong>94/100</strong></div>
        </div>
      </div>

      <div className="demo-kpi-grid">
        <Kpi label="Customers scored" value={String(DEMO_STATS.totalCustomers)} delta="100% coverage" positive />
        <Kpi label="High churn risk" value={String(DEMO_RISK_DISTRIBUTION.high)} delta={`${Math.round((DEMO_RISK_DISTRIBUTION.high/DEMO_STATS.totalCustomers)*100)}% of base`} warn />
        <Kpi label="Medium risk" value={String(DEMO_RISK_DISTRIBUTION.medium)} delta="Monitor & nurture" />
        <Kpi label="Low risk" value={String(DEMO_RISK_DISTRIBUTION.low)} delta="Healthy / loyal" positive />
        <Kpi label="Revenue at risk" value={fmt(DEMO_REVENUE_AT_RISK)} delta="From high-risk customers" warn />
        <Kpi label="Model confidence" value="0.84" delta="Demo quality score: 94/100" />
      </div>

      <div className="demo-grid-2">
        <div className="demo-card">
          <div className="demo-card-head"><div><h3>Churn risk distribution</h3><p className="demo-subtle">Customers by predicted risk band</p></div></div>
          <div className="demo-risk-bars">
            <RiskBar label="High risk" count={DEMO_RISK_DISTRIBUTION.high} total={DEMO_STATS.totalCustomers} color="#DC4545" note="Act now: win-back campaign" />
            <RiskBar label="Medium risk" count={DEMO_RISK_DISTRIBUTION.medium} total={DEMO_STATS.totalCustomers} color="#E5A000" note="Nurture and monitor" />
            <RiskBar label="Low risk" count={DEMO_RISK_DISTRIBUTION.low} total={DEMO_STATS.totalCustomers} color="#16A36A" note="Reward and retain" />
          </div>
          <div className="demo-insight" style={{marginTop:16}}>
            <strong>Recommended priority</strong>
            <p>Target the 6 high-risk customers first. They represent {fmt(DEMO_REVENUE_AT_RISK)} in historical revenue and show long inactivity (high recency).</p>
          </div>
        </div>

        <div className="demo-card">
          <div className="demo-card-head"><div><h3>Top churn drivers</h3><p className="demo-subtle">Global feature importance (explainability)</p></div></div>
          <div className="demo-bars">
            {DEMO_FEATURE_IMPORTANCE.map((f) => (
              <div key={f.feature} className="demo-bar-row">
                <div className="demo-bar-meta"><span>{f.feature}</span><strong>{Math.round(f.importance*100)}%</strong></div>
                <div className="demo-bar-track"><div className="demo-bar-fill" style={{width:`${(f.importance/0.34)*100}%`, background:"#7956D8"}} /></div>
                <div className="demo-subtle" style={{fontSize:12}}>{f.direction}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="demo-grid-2">
        <div className="demo-card">
          <div className="demo-card-head"><div><h3>Customer segments (RFM clusters)</h3><p className="demo-subtle">Segment profiles and recommended actions</p></div></div>
          <div className="demo-segment-cards">
            {DEMO_SEGMENTS.map((s) => (
              <div key={s.name} className="demo-segment-card">
                <div className="demo-segment-card-top">
                  <span className="demo-segment-dot" style={{background:s.color}} />
                  <strong>{s.name}</strong>
                  <span className="demo-count-pill">{s.count}</span>
                </div>
                <div className="demo-segment-metrics">
                  <span>Avg revenue <strong>{fmt(s.avgMonetary)}</strong></span>
                  <span>Avg freq <strong>{s.avgFrequency}</strong></span>
                  <span>Avg recency <strong>{s.avgRecency}d</strong></span>
                </div>
                <div className="demo-bar-track" style={{margin:"8px 0"}}><div className="demo-bar-fill" style={{width:`${(s.count/segMax)*100}%`, background:s.color}} /></div>
                <p className="demo-subtle" style={{margin:0}}>{s.action}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="demo-card">
          <div className="demo-card-head"><div><h3>Segment scatter (Frequency vs Monetary)</h3><p className="demo-subtle">Each dot is a customer; color = segment</p></div></div>
          <div className="demo-chart-wrap">
            <svg viewBox="0 0 620 320" className="demo-svg" role="img" aria-label="Customer segment scatter plot">
              {[0,1,2,3,4].map(i=>{ const y=30+i*55; return <line key={i} x1="55" y1={y} x2="590" y2={y} stroke="#E3DFEC" strokeDasharray="4 4" />; })}
              {[0,1,2,3,4,5].map(i=>{ const x=55+i*107; return <line key={i} x1={x} y1="30" x2={x} y2="250" stroke="#F0EDF5" />; })}
              <line x1="55" y1="250" x2="590" y2="250" stroke="#D4CCE3" />
              <line x1="55" y1="30" x2="55" y2="250" stroke="#D4CCE3" />
              {[0,50,100,150,200].map((v,i)=>{ const y=250-(v/220)*220; return <text key={v} x="10" y={y+4} fontSize="10" fill="#6B647A">${v}</text>; })}
              {[0,1,2,3,4,5].map((v)=>{ const x=55+(v/5)*535; return <text key={v} x={x} y="275" fontSize="10" fill="#6B647A" textAnchor="middle">{v}</text>; })}
              <text x="300" y="305" fontSize="11" fill="#6B647A" textAnchor="middle">Purchase frequency (orders)</text>
              <text x="14" y="150" fontSize="11" fill="#6B647A" transform="rotate(-90 14 150)" textAnchor="middle">Monetary ($)</text>
              {DEMO_CLUSTER_SCATTER.map((p) => {
                const x = 55 + (p.x / 5) * 535;
                const y = 250 - (Math.min(p.y, 220) / 220) * 220;
                return <g key={p.id}><circle cx={x} cy={y} r={6} fill={segColor(p.segment)} opacity="0.82" /><title>{`${p.name}: ${p.segment}, freq ${p.x}, $${p.y}`}</title></g>;
              })}
            </svg>
          </div>
          <div className="demo-legend-inline">
            {DEMO_SEGMENTS.map(s => (<span key={s.name} className="demo-legend-chip"><span className="demo-legend-dot" style={{background:s.color}} />{s.name}</span>))}
          </div>
        </div>
      </div>

      <div className="demo-card">
        <div className="demo-card-head demo-card-head--row">
          <div><h3>Customer risk predictions</h3><p className="demo-subtle">Per-customer churn probability, drivers, and recommended action</p></div>
          <div className="demo-filters">
            <input className="demo-input" placeholder="Search customer..." value={query} onChange={(e)=>setQuery(e.target.value)} />
            <select className="demo-input" value={riskFilter} onChange={(e)=>setRiskFilter(e.target.value as "All"|"High"|"Medium"|"Low")}>
              <option value="All">All risks</option>
              <option value="High">High risk</option>
              <option value="Medium">Medium risk</option>
              <option value="Low">Low risk</option>
            </select>
          </div>
        </div>
        <div className="demo-table-wrap">
          <table className="demo-table">
            <thead><tr><th>Customer</th><th>Segment</th><th>Recency</th><th>Freq</th><th>Monetary</th><th>Churn prob.</th><th>Risk</th><th>Top driver</th><th>Recommended action</th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.customerId}>
                  <td><div className="demo-prod"><strong>{p.name}</strong><span className="demo-subtle">{p.customerId}</span></div></td>
                  <td><span className="demo-pill" style={{borderColor: segColor(p.segment), color: segColor(p.segment)}}>{p.segment}</span></td>
                  <td>{p.recencyDays}d</td>
                  <td>{p.frequency}</td>
                  <td>{fmt(p.monetary)}</td>
                  <td>
                    <div className="demo-prob">
                      <div className="demo-bar-track demo-bar-track--sm"><div className="demo-bar-fill" style={{width:`${p.probability*100}%`, background: p.risk==="High"?"#DC4545":p.risk==="Medium"?"#E5A000":"#16A36A"}} /></div>
                      <span>{pct(p.probability)}</span>
                    </div>
                  </td>
                  <td><span className={`demo-risk demo-risk--${p.risk.toLowerCase()}`}>{p.risk}</span></td>
                  <td className="demo-subtle">{p.topFactor}</td>
                  <td className="demo-action-cell">{p.recommendation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value, delta, positive, warn }: { label: string; value: string; delta: string; positive?: boolean; warn?: boolean }) {
  return (
    <div className="demo-kpi">
      <span className="demo-kpi-label">{label}</span>
      <strong className="demo-kpi-value">{value}</strong>
      <span className={`demo-kpi-delta ${positive ? "is-pos" : ""} ${warn ? "is-warn" : ""}`}>{delta}</span>
    </div>
  );
}

function RiskBar({ label, count, total, color, note }: { label: string; count: number; total: number; color: string; note: string }) {
  const p = (count / total) * 100;
  return (
    <div className="demo-riskbar">
      <div className="demo-bar-meta"><span><span className="demo-legend-dot" style={{background:color, marginRight:8}} />{label}</span><strong>{count} <span className="demo-subtle">({Math.round(p)}%)</span></strong></div>
      <div className="demo-bar-track"><div className="demo-bar-fill" style={{width:`${p}%`, background:color}} /></div>
      <div className="demo-subtle" style={{fontSize:12}}>{note}</div>
    </div>
  );
}

function segColor(name: string) {
  return ({ Champions: "#16A36A", "Loyal Customers": "#1B7D78", Promising: "#7956D8", "At Risk": "#E5A000", Hibernating: "#DC4545" } as Record<string,string>)[name] || "#7956D8";
}
