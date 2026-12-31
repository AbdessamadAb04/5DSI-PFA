import { DEMO_FILE_NAME } from "@/modules/demo/demoData";

type Row = Record<string, string | number>;
type TableDef = { name: string; label: string; description: string; columns: string[]; rows: Row[]; recordCount: number };

const TABLES: TableDef[] = [
  {
    name: "customers",
    label: "Customers",
    description: "Canonical customer records (deduplicated).",
    columns: ["customer_id", "external_id", "first_name", "last_name", "email", "phone", "city", "country"],
    recordCount: 28,
    rows: [
      { customer_id: "CUS-0001", external_id: "CUST-1001", first_name: "Sarah", last_name: "Mitchell", email: "sarah.mitchell@email.com", phone: "+1-202-555-0142", city: "New York", country: "USA" },
      { customer_id: "CUS-0002", external_id: "CUST-1002", first_name: "James", last_name: "Anderson", email: "james.anderson@email.com", phone: "+1-202-555-0175", city: "Chicago", country: "USA" },
      { customer_id: "CUS-0003", external_id: "CUST-1003", first_name: "Emily", last_name: "Carter", email: "emily.carter@email.com", phone: "+1-202-555-0139", city: "Los Angeles", country: "USA" },
      { customer_id: "CUS-0004", external_id: "CUST-1004", first_name: "Michael", last_name: "Brown", email: "", phone: "+1-202-555-0184", city: "Houston", country: "USA" },
      { customer_id: "CUS-0005", external_id: "CUST-1005", first_name: "Olivia", last_name: "Wilson", email: "olivia.wilson@email.com", phone: "+1-202-555-0161", city: "Miami", country: "USA" },
      { customer_id: "CUS-0006", external_id: "CUST-1006", first_name: "Daniel", last_name: "Thomas", email: "daniel.thomas@email.com", phone: "+1-202-555-0117", city: "Dallas", country: "USA" },
      { customer_id: "CUS-0007", external_id: "CUST-1007", first_name: "Sophia", last_name: "Martinez", email: "sophia.martinez@email.com", phone: "+1-202-555-0192", city: "San Francisco", country: "USA" },
      { customer_id: "CUS-0008", external_id: "CUST-1008", first_name: "William", last_name: "Davis", email: "", phone: "+1-202-555-0153", city: "Seattle", country: "USA" },
    ],
  },
  {
    name: "orders",
    label: "Orders",
    description: "Canonical order headers.",
    columns: ["order_id", "external_order_id", "customer_id", "order_date", "status", "sales_channel", "store_location", "total_amount"],
    recordCount: 52,
    rows: [
      { order_id: "ORD-0001", external_order_id: "ORD-2025-0001", customer_id: "CUS-0001", order_date: "2025-01-12", status: "completed", sales_channel: "Shopify_Online", store_location: "Online Store", total_amount: 50.0 },
      { order_id: "ORD-0002", external_order_id: "ORD-2025-0002", customer_id: "CUS-0002", order_date: "2025-01-18", status: "completed", sales_channel: "POS_Downtown", store_location: "Downtown Store", total_amount: 33.0 },
      { order_id: "ORD-0003", external_order_id: "ORD-2025-0003", customer_id: "CUS-0003", order_date: "2025-01-25", status: "completed", sales_channel: "Shopify_Online", store_location: "Online Store", total_amount: 34.5 },
      { order_id: "ORD-0004", external_order_id: "ORD-2025-0004", customer_id: "CUS-0004", order_date: "2025-02-03", status: "completed", sales_channel: "POS_Suburbs", store_location: "Suburbs Store", total_amount: 45.0 },
      { order_id: "ORD-0005", external_order_id: "ORD-2025-0005", customer_id: "CUS-0005", order_date: "2025-02-10", status: "completed", sales_channel: "Shopify_Online", store_location: "Online Store", total_amount: 72.0 },
      { order_id: "ORD-0006", external_order_id: "ORD-2025-0006", customer_id: "CUS-0006", order_date: "2025-02-14", status: "completed", sales_channel: "POS_Downtown", store_location: "Downtown Store", total_amount: 44.0 },
      { order_id: "ORD-0007", external_order_id: "ORD-2025-0007", customer_id: "CUS-0007", order_date: "2025-03-02", status: "completed", sales_channel: "Shopify_Online", store_location: "Online Store", total_amount: 67.0 },
      { order_id: "ORD-0008", external_order_id: "ORD-2025-0008", customer_id: "CUS-0008", order_date: "2025-03-08", status: "completed", sales_channel: "POS_Suburbs", store_location: "Suburbs Store", total_amount: 22.0 },
    ],
  },
  {
    name: "order_items",
    label: "Order Items",
    description: "Canonical line items linked to orders and products.",
    columns: ["order_item_id", "order_id", "product_id", "product_sku", "quantity", "unit_price", "line_total"],
    recordCount: 104,
    rows: [
      { order_item_id: "ITM-0001", order_id: "ORD-0001", product_id: "PRD-0001", product_sku: "OIL-ARG-250", quantity: 1, unit_price: 32.0, line_total: 32.0 },
      { order_item_id: "ITM-0002", order_id: "ORD-0001", product_id: "PRD-0002", product_sku: "OIL-LAV-30", quantity: 1, unit_price: 18.0, line_total: 18.0 },
      { order_item_id: "ITM-0003", order_id: "ORD-0002", product_id: "PRD-0003", product_sku: "SKN-SLV-100", quantity: 1, unit_price: 22.0, line_total: 22.0 },
      { order_item_id: "ITM-0004", order_id: "ORD-0002", product_id: "PRD-0004", product_sku: "SUP-HRB-060", quantity: 1, unit_price: 11.0, line_total: 11.0 },
      { order_item_id: "ITM-0005", order_id: "ORD-0003", product_id: "PRD-0005", product_sku: "OIL-PEP-30", quantity: 1, unit_price: 16.0, line_total: 16.0 },
      { order_item_id: "ITM-0006", order_id: "ORD-0003", product_id: "PRD-0002", product_sku: "OIL-LAV-30", quantity: 1, unit_price: 18.5, line_total: 18.5 },
      { order_item_id: "ITM-0007", order_id: "ORD-0004", product_id: "PRD-0006", product_sku: "SUP-BLK-500", quantity: 1, unit_price: 45.0, line_total: 45.0 },
      { order_item_id: "ITM-0008", order_id: "ORD-0005", product_id: "PRD-0007", product_sku: "SKN-BOT-050", quantity: 2, unit_price: 36.0, line_total: 72.0 },
    ],
  },
  {
    name: "products",
    label: "Products",
    description: "Canonical product catalog.",
    columns: ["product_id", "sku", "product_name", "category", "unit_price"],
    recordCount: 7,
    rows: [
      { product_id: "PRD-0001", sku: "OIL-ARG-250", product_name: "Cold-Pressed Argan Oil 250ml", category: "Essential Oils", unit_price: 45.0 },
      { product_id: "PRD-0002", sku: "OIL-LAV-30", product_name: "Organic Lavender Oil 30ml", category: "Essential Oils", unit_price: 18.0 },
      { product_id: "PRD-0003", sku: "SKN-SLV-100", product_name: "Herbal Salve 100g", category: "Skincare", unit_price: 22.0 },
      { product_id: "PRD-0004", sku: "SUP-HRB-060", product_name: "Herbal Immune Support 60 Capsules", category: "Supplements", unit_price: 29.0 },
      { product_id: "PRD-0005", sku: "OIL-PEP-30", product_name: "Organic Peppermint Oil 30ml", category: "Essential Oils", unit_price: 16.0 },
      { product_id: "PRD-0006", sku: "SUP-BLK-500", product_name: "Cold-Pressed Black Seed Oil 500ml", category: "Supplements", unit_price: 38.5 },
      { product_id: "PRD-0007", sku: "SKN-BOT-050", product_name: "Botanical Face Serum 50ml", category: "Skincare", unit_price: 36.0 },
    ],
  },
];

function toCsv(tables: TableDef[]) {
  const sections = tables.map((t) => {
    const header = t.columns.join(",");
    const lines = t.rows.map((r) => t.columns.map((c) => {
      const v = r[c] ?? "";
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(","));
    return [`# ${t.name}`, header, ...lines].join("\n");
  });
  return sections.join("\n\n");
}

function download(name: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function DemoDatasetPage() {
  return (
    <div className="demo-page demo-dataset-page">
      <div className="demo-page-header">
        <div>
          <p className="demo-eyebrow">Dataset</p>
          <h2>Canonical data model</h2>
          <p className="demo-subtle">Normalized canonical tables produced from <strong>{DEMO_FILE_NAME}</strong>. Export the full model as CSV for reporting or downstream use.</p>
        </div>
        <div className="demo-header-actions">
          <button type="button" className="button button-primary demo-download-btn" onClick={() => download("nextlytics_demo_canonical_model.csv", toCsv(TABLES))}>
            <svg viewBox="0 0 24 24" aria-hidden="true" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 17v2h14v-2"/></svg>
            Download canonical model (CSV)
          </button>
        </div>
      </div>

      <div className="demo-card demo-dataset-card">
        <div className="demo-card-head demo-card-head--row">
          <div>
            <h3>Canonical tables</h3>
            <p className="demo-subtle">The dataset is organized into clean, analysis-ready tables.</p>
          </div>
          <span className="demo-chip">{TABLES.length} tables</span>
        </div>

        <div className="demo-table-list">
          {TABLES.map((t) => (
            <div key={t.name} className="demo-table-list-item">
              <div className="demo-table-list-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7"><ellipse cx="12" cy="5" rx="7" ry="2.5"/><path d="M5 5v14c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5V5"/><path d="M5 12c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5"/></svg>
              </div>
              <div className="demo-table-list-main">
                <div className="demo-table-list-top">
                  <div>
                    <strong className="demo-table-list-name">{t.label}</strong>
                    <span className="demo-table-list-code">{t.name}</span>
                  </div>
                  <div className="demo-table-list-meta">
                    <span className="demo-meta-pill">{t.recordCount} records</span>
                    <span className="demo-meta-pill">{t.columns.length} columns</span>
                  </div>
                </div>
                <p className="demo-subtle">{t.description}</p>
                <div className="demo-column-tags">
                  {t.columns.map((c) => <span key={c} className="demo-column-tag">{c}</span>)}
                </div>
              </div>
              <button type="button" className="button button-secondary demo-table-dl" onClick={() => download(`${t.name}.csv`, toCsv([t]))}>Download CSV</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
