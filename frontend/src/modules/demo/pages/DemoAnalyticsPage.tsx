import { DEMO_STATS, DEMO_MONTHLY, DEMO_CHANNELS, DEMO_CATEGORIES, DEMO_PRODUCTS, DEMO_SEGMENTS, DEMO_CUSTOMERS, DEMO_RISK_DISTRIBUTION } from "@/modules/demo/demoData";

const fmt = (n: number) => n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const fmt1 = (n: number) => n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 2 });

export function DemoAnalyticsPage() {
  const maxRev = Math.max(...DEMO_MONTHLY.map((m) => m.revenue));
  return (
    <div className="demo-page">
      <div className="demo-page-header">
        <div>
          <p className="demo-eyebrow">Analytics Dashboard</p>
          <h2>Business performance overview</h2>
          <p className="demo-subtle">Based on imported Sarah Oil dataset · 52 orders · 28 customers · Jan 2025–Dec 2026</p>
        </div>
        <span className="demo-live-pill"><span className="demo-live-dot" />Demo data</span>
      </div>

      <div className="demo-kpi-grid">
        <Kpi label="Total revenue" value={fmt(DEMO_STATS.totalRevenue)} delta="+12.4% vs prior period" positive />
        <Kpi label="Total orders" value={String(DEMO_STATS.totalOrders)} delta="52 completed orders" />
        <Kpi label="Customers" value={String(DEMO_STATS.totalCustomers)} delta={`${DEMO_STATS.repeatCustomers} repeat buyers`} />
        <Kpi label="Avg. order value" value={fmt1(DEMO_STATS.avgOrderValue)} delta="Stable across channels" />
        <Kpi label="Repeat purchase rate" value={`${Math.round(DEMO_STATS.repeatCustomerRate * 100)}%`} delta="11 of 28 customers" positive />
        <Kpi label="At-risk customers" value={String(DEMO_STATS.atRiskCustomers)} delta="Needs win-back action" warn />
      </div>

      <div className="demo-grid-2">
        <div className="demo-card">
          <div className="demo-card-head">
            <div><h3>Revenue trend</h3><p className="demo-subtle">Monthly revenue (USD)</p></div>
            <span className="demo-chip">24 months</span>
          </div>
          <div className="demo-chart-wrap">
            <svg viewBox="0 0 720 260" className="demo-svg" role="img" aria-label="Monthly revenue trend line chart">
              <defs>
                <linearGradient id="revGrad" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#7956D8" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#7956D8" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[0,1,2,3,4].map((i)=>{ const y=30+i*45; const v=Math.round(maxRev - (i*(maxRev/4))); return (
                <g key={i}><line x1="45" y1={y} x2="700" y2={y} stroke="#E3DFEC" strokeDasharray="4 4" /><text x="5" y={y+4} fontSize="10" fill="#6B647A">${v}</text></g>
              );})}
              {(() => {
                const pts = DEMO_MONTHLY.map((m, i) => {
                  const x = 55 + (i * (630 / (DEMO_MONTHLY.length - 1)));
                  const y = 210 - ((m.revenue / maxRev) * 170);
                  return { x, y, m };
                });
                const line = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
                const area = `${line} L ${pts[pts.length-1].x.toFixed(1)} 210 L ${pts[0].x.toFixed(1)} 210 Z`;
                return (<>
                  <path d={area} fill="url(#revGrad)" />
                  <path d={line} fill="none" stroke="#7956D8" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
                  {pts.filter((_,i)=>i%3===0||i===pts.length-1).map((p)=>(
                    <g key={p.m.month}><circle cx={p.x} cy={p.y} r="3.5" fill="#fff" stroke="#7956D8" strokeWidth="2" /><text x={p.x} y="235" fontSize="9" fill="#6B647A" textAnchor="middle">{p.m.label.split(" ")[0]}</text></g>
                  ))}
                </>);
              })()}
            </svg>
          </div>
        </div>

        <div className="demo-card">
          <div className="demo-card-head"><div><h3>Revenue by channel</h3><p className="demo-subtle">Sales split and order volume</p></div></div>
          <div className="demo-channel-wrap">
            <svg viewBox="0 0 200 200" className="demo-donut" aria-label="Channel revenue donut chart">
              {(() => {
                const total = DEMO_CHANNELS.reduce((s,c)=>s+c.value,0);
                let acc = -Math.PI/2;
                return DEMO_CHANNELS.map((c) => {
                  const ang = (c.value/total)*Math.PI*2;
                  const x1=100+80*Math.cos(acc), y1=100+80*Math.sin(acc);
                  const x2=100+80*Math.cos(acc+ang), y2=100+80*Math.sin(acc+ang);
                  const large = ang > Math.PI ? 1 : 0;
                  const d = `M 100 100 L ${x1} ${y1} A 80 80 0 ${large} 1 ${x2} ${y2} Z`;
                  acc += ang;
                  return <path key={c.name} d={d} fill={c.color} opacity="0.9" />;
                });
              })()}
              <circle cx="100" cy="100" r="48" fill="#fff" />
              <text x="100" y="96" textAnchor="middle" fontSize="11" fill="#6B647A">Total</text>
              <text x="100" y="116" textAnchor="middle" fontSize="14" fontWeight="700" fill="#302448">{fmt(DEMO_STATS.totalRevenue)}</text>
            </svg>
            <div className="demo-legend">
              {DEMO_CHANNELS.map((c)=>(
                <div key={c.name} className="demo-legend-row">
                  <span className="demo-legend-dot" style={{background:c.color}} />
                  <div className="demo-legend-copy"><strong>{c.name}</strong><span className="demo-subtle">{c.orders} orders · {Math.round(c.share*100)}%</span></div>
                  <strong className="demo-legend-val">{fmt(c.value)}</strong>
                </div>
              ))}
              <div className="demo-insight">
                <strong>Insight</strong>
                <p>Revenue is balanced across POS and Online. Growing online repeat purchases is the fastest lever for margin.</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="demo-grid-2">
        <div className="demo-card">
          <div className="demo-card-head"><div><h3>Revenue by category</h3><p className="demo-subtle">Product category contribution</p></div></div>
          <div className="demo-channel-wrap">
            <svg viewBox="0 0 200 200" className="demo-donut" aria-label="Revenue by category donut chart">
              {(() => {
                const total = DEMO_CATEGORIES.reduce((s, c) => s + c.revenue, 0);
                let acc = -Math.PI / 2;
                return DEMO_CATEGORIES.map((c) => {
                  const ang = (c.revenue / total) * Math.PI * 2;
                  const x1 = 100 + 80 * Math.cos(acc);
                  const y1 = 100 + 80 * Math.sin(acc);
                  const x2 = 100 + 80 * Math.cos(acc + ang);
                  const y2 = 100 + 80 * Math.sin(acc + ang);
                  const large = ang > Math.PI ? 1 : 0;
                  const d = `M 100 100 L ${x1} ${y1} A 80 80 0 ${large} 1 ${x2} ${y2} Z`;
                  acc += ang;
                  return <path key={c.name} d={d} fill={c.color} opacity="0.92" />;
                });
              })()}
              <circle cx="100" cy="100" r="48" fill="#fff" />
              <text x="100" y="96" textAnchor="middle" fontSize="11" fill="#6B647A">Total</text>
              <text x="100" y="116" textAnchor="middle" fontSize="14" fontWeight="700" fill="#302448">{fmt(DEMO_STATS.totalRevenue)}</text>
            </svg>
            <div className="demo-legend">
              {DEMO_CATEGORIES.map((c) => (
                <div key={c.name} className="demo-legend-row">
                  <span className="demo-legend-dot" style={{ background: c.color }} />
                  <div className="demo-legend-copy">
                    <strong>{c.name}</strong>
                    <span className="demo-subtle">{c.qty} units · {Math.round(c.share * 100)}%</span>
                  </div>
                  <strong className="demo-legend-val">{fmt(c.revenue)}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="demo-card">
          <div className="demo-card-head"><div><h3>Top products</h3><p className="demo-subtle">By revenue over the selected period</p></div></div>
          <div className="demo-table-wrap">
            <table className="demo-table">
              <thead><tr><th>Product</th><th>Category</th><th>Orders</th><th>Revenue</th></tr></thead>
              <tbody>
                {DEMO_PRODUCTS.map((p)=>(
                  <tr key={p.sku}><td><div className="demo-prod"><strong>{p.name}</strong><span className="demo-subtle">{p.sku}</span></div></td><td>{p.category}</td><td>{p.orders}</td><td><strong>{fmt(p.revenue)}</strong></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="demo-grid-2">
        <div className="demo-card">
          <div className="demo-card-head"><div><h3>Customer segments</h3><p className="demo-subtle">RFM-based segmentation (rule-based demo)</p></div></div>
          <div className="demo-segment-list">
            {DEMO_SEGMENTS.map((s)=>(
              <div key={s.name} className="demo-segment-row">
                <span className="demo-segment-dot" style={{background:s.color}} />
                <div className="demo-segment-main">
                  <div className="demo-segment-top"><strong>{s.name}</strong><span className="demo-subtle">{s.count} customers · {fmt(s.revenue)}</span></div>
                  <div className="demo-bar-track"><div className="demo-bar-fill" style={{width:`${(s.count/DEMO_STATS.totalCustomers)*100}%`, background:s.color}} /></div>
                  <p className="demo-subtle">{s.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="demo-card">
          <div className="demo-card-head"><div><h3>RFM snapshot</h3><p className="demo-subtle">Recency, Frequency, Monetary distribution</p></div></div>
          <div className="demo-rfm-grid">
            <MiniBars title="Recency" items={[{label:"0-90d",v:7},{label:"91-180d",v:6},{label:"181-365d",v:7},{label:"366d+",v:8}]} color="#7956D8" />
            <MiniBars title="Frequency" items={[{label:"1 order",v:17},{label:"2 orders",v:4},{label:"3 orders",v:3},{label:"4+ orders",v:4}]} color="#1B7D78" />
            <MiniBars title="Monetary" items={[{label:"<$40",v:8},{label:"$40-79",v:9},{label:"$80-139",v:5},{label:"$140+",v:6}]} color="#E5A000" />
          </div>
          <div className="demo-insight" style={{marginTop:16}}>
            <strong>Action signal</strong>
            <p>{DEMO_RISK_DISTRIBUTION.high} customers are high churn risk ({Math.round((DEMO_RISK_DISTRIBUTION.high/DEMO_STATS.totalCustomers)*100)}%). Prioritize win-back offers for at-risk high-value buyers.</p>
          </div>
        </div>
      </div>

      <div className="demo-card">
        <div className="demo-card-head"><div><h3>Recent customers</h3><p className="demo-subtle">Sample of imported customer records with computed metrics</p></div></div>
        <div className="demo-table-wrap">
          <table className="demo-table">
            <thead><tr><th>Customer</th><th>Segment</th><th>Orders</th><th>Revenue</th><th>Last purchase</th><th>Risk</th></tr></thead>
            <tbody>
              {DEMO_CUSTOMERS.slice(0,10).map((c)=>(
                <tr key={c.id}>
                  <td><div className="demo-prod"><strong>{c.name}</strong><span className="demo-subtle">{c.id}</span></div></td>
                  <td><span className="demo-pill" style={{borderColor: segColor(c.segment), color: segColor(c.segment)}}>{c.segment}</span></td>
                  <td>{c.frequency}</td>
                  <td>{fmt1(c.monetary)}</td>
                  <td>{c.lastPurchase}</td>
                  <td><span className={`demo-risk demo-risk--${c.risk.toLowerCase()}`}>{c.risk}</span></td>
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

function MiniBars({ title, items, color }: { title: string; items: {label:string;v:number}[]; color:string }) {
  const max = Math.max(...items.map(i=>i.v));
  return (
    <div className="demo-mini-bars">
      <strong className="demo-mini-title">{title}</strong>
      {items.map((it)=>(
        <div key={it.label} className="demo-mini-row">
          <span className="demo-mini-label">{it.label}</span>
          <div className="demo-bar-track"><div className="demo-bar-fill" style={{width:`${(it.v/max)*100}%`, background:color}} /></div>
          <span className="demo-mini-val">{it.v}</span>
        </div>
      ))}
    </div>
  );
}

function segColor(name: string) {
  return ({ Champions: "#16A36A", "Loyal Customers": "#1B7D78", Promising: "#7956D8", "At Risk": "#E5A000", Hibernating: "#DC4545" } as Record<string,string>)[name] || "#7956D8";
}
