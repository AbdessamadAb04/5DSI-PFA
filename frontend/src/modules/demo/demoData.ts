export const DEMO_WORKSPACE_ID = "demo";
export const DEMO_IMPORT_ID = "demo-import-sarah-oil";
export const DEMO_WORKSPACE_NAME = "demo";
export const DEMO_FILE_NAME = "sarah_oil_health_products_raw.csv";
export const DEMO_FILE_SIZE = 8269;
export const DEMO_FILE_MIME = "text/csv";

export type DemoCustomer = {
  id: string;
  name: string;
  email: string;
  recencyDays: number;
  frequency: number;
  monetary: number;
  lastPurchase: string;
  channel: "Online" | "POS" | "Mixed";
  segment: "Champions" | "Loyal Customers" | "Promising" | "At Risk" | "Hibernating";
  cluster: number;
  rfm: string;
  churnProbability: number;
  risk: "Low" | "Medium" | "High";
  topCategory: string;
  recommendation: string;
};

export const DEMO_CUSTOMERS: DemoCustomer[] = [
  { id:"CUST-1001", name:"Sarah Mitchell", email:"sarah.mitchell@email.com", recencyDays:160, frequency:5, monetary:141.0, lastPurchase:"2026-07-08", channel:"Online", segment:"Champions", cluster:0, rfm:"4-5-4", churnProbability:0.09, risk:"Low", topCategory:"Essential Oils", recommendation:"Reward loyalty with an exclusive bundle and early access to new essential-oil launches." },
  { id:"CUST-1002", name:"James Anderson", email:"james.anderson@email.com", recencyDays:366, frequency:4, monetary:202.0, lastPurchase:"2025-12-14", channel:"POS", segment:"Loyal Customers", cluster:1, rfm:"2-4-5", churnProbability:0.34, risk:"Medium", topCategory:"Supplements", recommendation:"Send a replenishment reminder with a loyalty discount on Black Seed Oil." },
  { id:"CUST-1003", name:"Emily Carter", email:"emily.carter@email.com", recencyDays:257, frequency:4, monetary:140.0, lastPurchase:"2026-04-02", channel:"Online", segment:"Loyal Customers", cluster:1, rfm:"3-4-4", churnProbability:0.28, risk:"Medium", topCategory:"Essential Oils", recommendation:"Offer a subscription option for Peppermint/Lavender oils to lift repeat purchases." },
  { id:"CUST-1004", name:"Michael Brown", email:"", recencyDays:603, frequency:2, monetary:83.5, lastPurchase:"2025-04-21", channel:"POS", segment:"At Risk", cluster:3, rfm:"1-2-3", churnProbability:0.86, risk:"High", topCategory:"Supplements", recommendation:"Trigger a win-back offer with a time-limited discount on his usual supplements." },
  { id:"CUST-1005", name:"Olivia Wilson", email:"olivia.wilson@email.com", recencyDays:187, frequency:4, monetary:175.0, lastPurchase:"2026-06-11", channel:"Online", segment:"Champions", cluster:0, rfm:"4-4-5", churnProbability:0.11, risk:"Low", topCategory:"Skincare", recommendation:"Cross-sell premium skincare sets; invite to VIP review program." },
  { id:"CUST-1006", name:"Daniel Thomas", email:"daniel.thomas@email.com", recencyDays:577, frequency:2, monetary:110.5, lastPurchase:"2025-05-17", channel:"POS", segment:"At Risk", cluster:3, rfm:"1-2-3", churnProbability:0.81, risk:"High", topCategory:"Supplements", recommendation:"Send personalized win-back email with Black Seed Oil bundle incentive." },
  { id:"CUST-1007", name:"Sophia Martinez", email:"sophia.martinez@email.com", recencyDays:10, frequency:4, monetary:169.0, lastPurchase:"2026-12-05", channel:"Online", segment:"Champions", cluster:0, rfm:"5-4-5", churnProbability:0.06, risk:"Low", topCategory:"Supplements", recommendation:"Enroll in loyalty tier; recommend complementary immune-support products." },
  { id:"CUST-1008", name:"William Davis", email:"", recencyDays:513, frequency:2, monetary:54.0, lastPurchase:"2025-07-20", channel:"POS", segment:"At Risk", cluster:3, rfm:"1-2-2", churnProbability:0.79, risk:"High", topCategory:"Skincare", recommendation:"Offer in-store pickup coupon for herbal salve to reactivate." },
  { id:"CUST-1009", name:"Ava Robinson", email:"ava.robinson@email.com", recencyDays:103, frequency:3, monetary:131.0, lastPurchase:"2026-09-03", channel:"Online", segment:"Loyal Customers", cluster:1, rfm:"4-3-4", churnProbability:0.18, risk:"Low", topCategory:"Skincare", recommendation:"Promote Botanical Face Serum refill plan; request product review." },
  { id:"CUST-1010", name:"Ethan Walker", email:"", recencyDays:487, frequency:1, monetary:38.5, lastPurchase:"2025-08-15", channel:"POS", segment:"Hibernating", cluster:4, rfm:"1-1-2", churnProbability:0.84, risk:"High", topCategory:"Supplements", recommendation:"Low-cost reactivation SMS/email with a small incentive on next purchase." },
  { id:"CUST-1011", name:"Isabella Moore", email:"isabella.moore@email.com", recencyDays:454, frequency:1, monetary:85.0, lastPurchase:"2025-09-17", channel:"POS", segment:"At Risk", cluster:3, rfm:"1-1-3", churnProbability:0.77, risk:"High", topCategory:"Essential Oils", recommendation:"Win-back campaign featuring Argan Oil bundle; highlight new arrivals." },
  { id:"CUST-1012", name:"Lucas Taylor", email:"lucas.taylor@email.com", recencyDays:70, frequency:3, monetary:140.0, lastPurchase:"2026-10-06", channel:"Online", segment:"Loyal Customers", cluster:1, rfm:"5-3-4", churnProbability:0.16, risk:"Low", topCategory:"Supplements", recommendation:"Upsell immune-support subscription; add free-shipping threshold nudge." },
  { id:"CUST-1013", name:"Mia Johnson", email:"", recencyDays:422, frequency:1, monetary:61.0, lastPurchase:"2025-10-19", channel:"POS", segment:"At Risk", cluster:3, rfm:"1-1-2", churnProbability:0.74, risk:"High", topCategory:"Skincare", recommendation:"Re-engage with a localized in-store promotion on skincare favorites." },
  { id:"CUST-1014", name:"Noah Harris", email:"noah.harris@email.com", recencyDays:388, frequency:1, monetary:36.0, lastPurchase:"2025-11-22", channel:"POS", segment:"Hibernating", cluster:4, rfm:"2-1-1", churnProbability:0.71, risk:"High", topCategory:"Essential Oils", recommendation:"Send gentle win-back reminder with Lavender Oil discount." },
  { id:"CUST-1015", name:"Charlotte Clark", email:"charlotte.clark@email.com", recencyDays:36, frequency:2, monetary:48.0, lastPurchase:"2026-11-09", channel:"Online", segment:"Promising", cluster:2, rfm:"5-2-2", churnProbability:0.24, risk:"Medium", topCategory:"Essential Oils", recommendation:"Nurture with educational content and a second-purchase incentive." },
  { id:"CUST-1016", name:"Benjamin Lewis", email:"", recencyDays:328, frequency:1, monetary:44.0, lastPurchase:"2026-01-21", channel:"POS", segment:"Hibernating", cluster:4, rfm:"2-1-2", churnProbability:0.63, risk:"Medium", topCategory:"Skincare", recommendation:"Offer a small comeback voucher redeemable in POS Suburbs." },
  { id:"CUST-1017", name:"Amelia Lee", email:"amelia.lee@email.com", recencyDays:300, frequency:1, monetary:45.0, lastPurchase:"2026-02-18", channel:"POS", segment:"Hibernating", cluster:4, rfm:"2-1-2", churnProbability:0.59, risk:"Medium", topCategory:"Essential Oils", recommendation:"Cross-sell related oils based on Argan Oil purchase." },
  { id:"CUST-1018", name:"Henry Young", email:"", recencyDays:274, frequency:1, monetary:38.5, lastPurchase:"2026-03-16", channel:"POS", segment:"Hibernating", cluster:4, rfm:"2-1-2", churnProbability:0.57, risk:"Medium", topCategory:"Supplements", recommendation:"Send replenishment reminder around 90-day supplement cycle." },
  { id:"CUST-1019", name:"Evelyn Hall", email:"evelyn.hall@email.com", recencyDays:240, frequency:1, monetary:44.0, lastPurchase:"2026-04-19", channel:"POS", segment:"Promising", cluster:2, rfm:"3-1-2", churnProbability:0.46, risk:"Medium", topCategory:"Skincare", recommendation:"Invite to second purchase with a skincare routine bundle offer." },
  { id:"CUST-1020", name:"Jack King", email:"", recencyDays:208, frequency:1, monetary:32.0, lastPurchase:"2026-05-21", channel:"POS", segment:"Hibernating", cluster:4, rfm:"3-1-1", churnProbability:0.52, risk:"Medium", topCategory:"Essential Oils", recommendation:"Provide product-education email and a modest discount to prompt return." },
  { id:"CUST-1021", name:"Harper Scott", email:"harper.scott@email.com", recencyDays:174, frequency:1, monetary:80.0, lastPurchase:"2026-06-24", channel:"POS", segment:"Promising", cluster:2, rfm:"4-1-3", churnProbability:0.39, risk:"Medium", topCategory:"Essential Oils", recommendation:"Follow up post-purchase with complementary Argan/Lavender recommendation." },
  { id:"CUST-1022", name:"Leo Green", email:"", recencyDays:149, frequency:1, monetary:72.0, lastPurchase:"2026-07-19", channel:"POS", segment:"Promising", cluster:2, rfm:"4-1-3", churnProbability:0.35, risk:"Medium", topCategory:"Supplements", recommendation:"Encourage repeat with a supplements refill reminder." },
  { id:"CUST-1023", name:"Grace Adams", email:"grace.adams@email.com", recencyDays:132, frequency:1, monetary:44.0, lastPurchase:"2026-08-05", channel:"Online", segment:"Promising", cluster:2, rfm:"4-1-2", churnProbability:0.33, risk:"Medium", topCategory:"Skincare", recommendation:"Send post-purchase skincare routine tips and a 10% next-order offer." },
  { id:"CUST-1024", name:"Elijah Baker", email:"", recencyDays:120, frequency:1, monetary:18.0, lastPurchase:"2026-08-17", channel:"POS", segment:"Hibernating", cluster:4, rfm:"4-1-1", churnProbability:0.48, risk:"Medium", topCategory:"Essential Oils", recommendation:"Low-value one-timer; include in broad seasonal promo rather than costly outreach." },
  { id:"CUST-1025", name:"Lily Nelson", email:"lily.nelson@email.com", recencyDays:91, frequency:1, monetary:29.0, lastPurchase:"2026-09-15", channel:"POS", segment:"Promising", cluster:2, rfm:"4-1-1", churnProbability:0.29, risk:"Medium", topCategory:"Supplements", recommendation:"Introduce starter bundle to convert into a repeat buyer." },
  { id:"CUST-1026", name:"Aria Campbell", email:"", recencyDays:56, frequency:1, monetary:22.0, lastPurchase:"2026-10-20", channel:"POS", segment:"Hibernating", cluster:4, rfm:"5-1-1", churnProbability:0.42, risk:"Medium", topCategory:"Skincare", recommendation:"Send thank-you + second-purchase nudge within 60 days." },
  { id:"CUST-1027", name:"Alexander Mitchell", email:"alex.mitchell@email.com", recencyDays:22, frequency:1, monetary:45.0, lastPurchase:"2026-11-23", channel:"POS", segment:"Promising", cluster:2, rfm:"5-1-2", churnProbability:0.22, risk:"Medium", topCategory:"Essential Oils", recommendation:"Recent first purchase; trigger onboarding sequence and complementary product suggestions." },
  { id:"CUST-1028", name:"Scarlett Perez", email:"", recencyDays:0, frequency:1, monetary:36.0, lastPurchase:"2026-12-15", channel:"POS", segment:"Promising", cluster:2, rfm:"5-1-2", churnProbability:0.20, risk:"Medium", topCategory:"Essential Oils", recommendation:"Very recent buyer; ask for feedback and offer next-purchase perk." },
];

// Dataset-level numbers (from sarah_oil_health_products_raw.csv)
export const DEMO_STATS = {
  totalRows: 52,
  totalOrders: 52,
  totalCustomers: 28,
  totalRevenue: 2164.0,
  avgOrderValue: 41.62,
  repeatCustomerRate: 0.393, // 11/28
  repeatCustomers: 11,
  avgPurchaseFrequency: 1.86,
  atRiskCustomers: 5,
  highRiskCustomers: 7,
  qualityScore: 94,
};

export const DEMO_MONTHLY = [
  { month: "2025-01", label: "Jan 25", revenue: 117.5, orders: 3, customers: 3 },
  { month: "2025-02", label: "Feb 25", revenue: 161.0, orders: 3, customers: 3 },
  { month: "2025-03", label: "Mar 25", revenue: 156.0, orders: 3, customers: 3 },
  { month: "2025-04", label: "Apr 25", revenue: 92.5, orders: 3, customers: 3 },
  { month: "2025-05", label: "May 25", revenue: 101.5, orders: 2, customers: 2 },
  { month: "2025-06", label: "Jun 25", revenue: 78.0, orders: 2, customers: 2 },
  { month: "2025-07", label: "Jul 25", revenue: 61.0, orders: 2, customers: 2 },
  { month: "2025-08", label: "Aug 25", revenue: 72.5, orders: 2, customers: 2 },
  { month: "2025-09", label: "Sep 25", revenue: 101.0, orders: 2, customers: 2 },
  { month: "2025-10", label: "Oct 25", revenue: 119.0, orders: 2, customers: 2 },
  { month: "2025-11", label: "Nov 25", revenue: 70.0, orders: 2, customers: 2 },
  { month: "2025-12", label: "Dec 25", revenue: 74.5, orders: 2, customers: 2 },
  { month: "2026-01", label: "Jan 26", revenue: 76.0, orders: 2, customers: 2 },
  { month: "2026-02", label: "Feb 26", revenue: 98.0, orders: 2, customers: 2 },
  { month: "2026-03", label: "Mar 26", revenue: 101.5, orders: 2, customers: 2 },
  { month: "2026-04", label: "Apr 26", revenue: 93.0, orders: 2, customers: 2 },
  { month: "2026-05", label: "May 26", revenue: 61.0, orders: 2, customers: 2 },
  { month: "2026-06", label: "Jun 26", revenue: 114.0, orders: 2, customers: 2 },
  { month: "2026-07", label: "Jul 26", revenue: 90.0, orders: 2, customers: 2 },
  { month: "2026-08", label: "Aug 26", revenue: 62.0, orders: 2, customers: 2 },
  { month: "2026-09", label: "Sep 26", revenue: 63.0, orders: 2, customers: 2 },
  { month: "2026-10", label: "Oct 26", revenue: 75.0, orders: 2, customers: 2 },
  { month: "2026-11", label: "Nov 26", revenue: 61.0, orders: 2, customers: 2 },
  { month: "2026-12", label: "Dec 26", revenue: 65.0, orders: 2, customers: 2 },
];

export const DEMO_CHANNELS = [
  { name: "POS (In-store)", value: 1176.0, share: 0.543, orders: 26, color: "#7956D8" },
  { name: "Shopify Online", value: 988.0, share: 0.457, orders: 26, color: "#1B7D78" },
];

export const DEMO_CATEGORIES = [
  { name: "Essential Oils", revenue: 908.0, share: 0.42, qty: 46, color: "#7956D8" },
  { name: "Supplements", revenue: 713.0, share: 0.33, qty: 30, color: "#1B7D78" },
  { name: "Skincare", revenue: 543.0, share: 0.25, qty: 28, color: "#E5A000" },
];

export const DEMO_PRODUCTS = [
  { sku: "OIL-ARG-250", name: "Cold-Pressed Argan Oil 250ml", category: "Essential Oils", revenue: 425.0, qty: 10, orders: 7 },
  { sku: "SUP-BLK-500", name: "Cold-Pressed Black Seed Oil 500ml", category: "Supplements", revenue: 375.0, qty: 10, orders: 8 },
  { sku: "SUP-HRB-060", name: "Herbal Immune Support 60 Capsules", category: "Supplements", revenue: 338.0, qty: 12, orders: 8 },
  { sku: "SKN-SLV-100", name: "Herbal Salve 100g", category: "Skincare", revenue: 281.0, qty: 13, orders: 7 },
  { sku: "OIL-LAV-30", name: "Organic Lavender Oil 30ml", category: "Essential Oils", revenue: 280.0, qty: 16, orders: 9 },
  { sku: "SKN-BOT-050", name: "Botanical Face Serum 50ml", category: "Skincare", revenue: 262.0, qty: 8, orders: 6 },
  { sku: "OIL-PEP-30", name: "Organic Peppermint Oil 30ml", category: "Essential Oils", revenue: 203.0, qty: 13, orders: 7 },
];

export const DEMO_SEGMENTS = [
  { name: "Champions", count: 3, revenue: 485.0, avgMonetary: 161.7, avgFrequency: 4.3, avgRecency: 119, color: "#16A36A", description: "Recent, frequent, high-value buyers. Your most valuable customers." , action:"Reward, upsell premium lines, and enroll in loyalty program."},
  { name: "Loyal Customers", count: 4, revenue: 613.0, avgMonetary: 153.2, avgFrequency: 3.5, avgRecency: 199, color: "#1B7D78", description: "Consistent buyers with strong value. Reliable revenue base." , action:"Maintain engagement with subscriptions and replenishment reminders."},
  { name: "Promising", count: 8, revenue: 398.0, avgMonetary: 49.8, avgFrequency: 1.1, avgRecency: 106, color: "#7956D8", description: "Recent buyers with growth potential. Opportunity to convert into loyal." , action:"Nurture with onboarding, education, and second-purchase offers."},
  { name: "At Risk", count: 5, revenue: 394.0, avgMonetary: 78.8, avgFrequency: 1.6, avgRecency: 514, color: "#E5A000", description: "Used to buy but slipping away. Revenue at risk if ignored." , action:"Trigger win-back campaigns with personalized offers on past favorites."},
  { name: "Hibernating", count: 8, revenue: 274.0, avgMonetary: 34.2, avgFrequency: 1.0, avgRecency: 270, color: "#DC4545", description: "Low recent engagement and value. Low-cost reactivation only." , action:"Include in broad seasonal promos; avoid costly 1:1 outreach."},
];

export const DEMO_RFM_DISTRIBUTION = {
  recency: [
    { bucket: "0-90 days", count: 6 },
    { bucket: "91-180 days", count: 7 },
    { bucket: "181-365 days", count: 7 },
    { bucket: "366+ days", count: 8 },
  ],
  frequency: [
    { bucket: "1 order", count: 17 },
    { bucket: "2 orders", count: 4 },
    { bucket: "3 orders", count: 2 },
    { bucket: "4+ orders", count: 5 },
  ],
  monetary: [
    { bucket: "< $40", count: 8 },
    { bucket: "$40-$79", count: 9 },
    { bucket: "$80-$139", count: 5 },
    { bucket: "$140+", count: 6 },
  ],
};

export const DEMO_CLUSTER_SCATTER = DEMO_CUSTOMERS.map((c) => ({
  id: c.id,
  name: c.name,
  x: c.frequency,
  y: c.monetary,
  z: c.recencyDays,
  segment: c.segment,
  cluster: c.cluster,
}));

export const DEMO_FEATURE_IMPORTANCE = [
  { feature: "Days since last purchase (Recency)", importance: 0.34, direction: "Higher recency → higher churn risk" },
  { feature: "Order frequency", importance: 0.27, direction: "Lower frequency → higher churn risk" },
  { feature: "Total monetary value", importance: 0.18, direction: "Lower spend → higher churn risk" },
  { feature: "Average order value", importance: 0.09, direction: "Lower AOV → moderate risk" },
  { feature: "Channel diversity", importance: 0.06, direction: "Single-channel buyers churn more" },
  { feature: "Days as customer", importance: 0.04, direction: "Newer customers slightly riskier" },
  { feature: "Category diversity", importance: 0.02, direction: "Narrow baskets → slightly higher risk" },
];

export const DEMO_PREDICTIONS = DEMO_CUSTOMERS.map((c) => ({
  customerId: c.id,
  name: c.name,
  email: c.email,
  probability: c.churnProbability,
  risk: c.risk,
  segment: c.segment,
  recencyDays: c.recencyDays,
  frequency: c.frequency,
  monetary: c.monetary,
  lastPurchase: c.lastPurchase,
  topFactor: c.recencyDays > 300 ? "Long inactivity (recency)" : c.frequency <= 1 ? "Low purchase frequency" : c.monetary < 50 ? "Low monetary value" : "Healthy engagement",
  recommendation: c.recommendation,
})).sort((a,b) => b.probability - a.probability);

export const DEMO_RISK_DISTRIBUTION = {
  high: DEMO_CUSTOMERS.filter(c=>c.risk==="High").length,
  medium: DEMO_CUSTOMERS.filter(c=>c.risk==="Medium").length,
  low: DEMO_CUSTOMERS.filter(c=>c.risk==="Low").length,
};
export const DEMO_REVENUE_AT_RISK = DEMO_CUSTOMERS.filter(c=>c.risk==="High").reduce((s,c)=>s+c.monetary,0);
