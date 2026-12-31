# Nextlytics — 4-Minute Pitch Deck Slide Plan

**Project Title:** Nextlytics — Customer Intelligence & Retention Platform
**Tagline:** Beyond Your Customer Data
**Track:** Hult Prize • Venture Track (AI-Native B2B SaaS Product)
**Target Format:** 8 slides • **4:00 minutes total (240s)** • 16:9 widescreen
**Visual System (consistent with the one-pager):** Arial, deep blue `#2e3a8c`, soft blue `#eef2ff`, light dividers `#d7dceb`, white background, small Nextlytics logo highlight top right, bullet `•` markers, generous top spacing on titles.

**Narrative Arc (strictly timed):** Hook (20s) → Problem + who suffers (35s) → Solution spine (25s) → Three layers (95s) → Trust & edge (30s) → Business model & ask (35s).

| Slide | Title | Time |
|---|---|---|
| 1 | Cover / Hook | 0:20 |
| 2 | The Two-Layer Problem & Who We Serve | 0:35 |
| 3 | Solution Overview: Three Layers | 0:25 |
| 4 | Data Ingestion Layer | 0:30 |
| 5 | Data Engineering Layer | 0:30 |
| 6 | Data Intelligence Layer | 0:35 |
| 7 | Differentiation, Privacy & Human-in-the-Loop | 0:30 |
| 8 | Business Model & Closing Ask | 0:35 |
| **Total** | | **4:00** |

---

### Slide 1 — Cover / Hook (0:20)
- **Headline:** Nextlytics — Customer Intelligence & Retention Platform
- **Subheadline:** Beyond Your Customer Data
- **Content:** "Transforming fragmented transaction data into actionable customer retention & revenue protection"; Hult Prize • Venture Track • 2026.
- **Visual:** Small logo highlight top right, bold blue brand wordmark, thin blue accent rule; no dense text.
- **Speaker cue (20s):** Open on the silent-churn hook: high-value buyers disappear without merchants ever noticing.

### Slide 2 — The Two-Layer Problem & Who We Serve (0:35)
- **Title:** High-value buyers churn while the data behind them is broken
- **Content:** Commercial impact: no actionable CLV visibility, repeat buyers silently churn. Technical bottleneck: fragmented platforms, CSV/XLSX spreadsheets, duplicates, missing values, broken customer–order–product links. **ICP:** independent Shopify / WooCommerce / POS brands, 12+ months of history, teams of 1–10 with no Data Engineering.
- **Visual:** Two stacked problem blocks (business / technical) on the left, compact ICP profile card on the right; 3–4 short bullets max.
- **Speaker cue (35s):** State the cost in dollars, then the root cause in one sentence, then name a specific merchant.

### Slide 3 — Solution Overview: Three Layers (0:25)
- **Title:** One validated source of truth, three sequential layers
- **Content:** Nextlytics solves silent churn and fragmented records by turning multi-source data into one validated analytical source of truth: **Data Ingestion → Data Engineering → Data Intelligence**.
- **Visual:** Horizontal 3-stage pipeline; each stage titled "<Name> Layer" with a short text-width underline in blue.
- **Speaker cue (25s):** This is the spine of the pitch — preview the deliverable of each layer in one phrase.

### Slide 4 — Data Ingestion Layer (0:30)
- **Title:** Data Ingestion Layer (Collect, Profile, Map & Validate)
- **Content:** Import CSV, XLSX, Google Sheets, Shopify, WooCommerce, POS/CRM; auto column/type detection and missing-value/duplicate profiling; AI semantic column mapping with confidence scoring; required-field and referential-integrity checks + **Mandatory Human Confirmation** of mappings.
- **Visual:** Source icons → profiling panel → mapping table with confidence % → "Human ✓" checkpoint badge.
- **Speaker cue (30s):** AI suggests, the merchant confirms — no blind automation.

### Slide 5 — Data Engineering Layer (0:30)
- **Title:** Data Engineering Layer (Clean, Stitch & Structure)
- **Content:** Deduplicate customer identities, link orders to customers and order lines to products; cast types and standardize currency/dates; canonical model of **4 Core Entities (CUSTOMER, ORDER, ORDER_ITEM, PRODUCT) across 41 attributes**; Parquet datasets on FastAPI + Polars + DuckDB + PostgreSQL.
- **Visual:** Messy records flowing into a clean 4-entity schema diagram with a "41 attributes" callout.
- **Speaker cue (30s):** This is where raw exports become trustworthy analytical data.

### Slide 6 — Data Intelligence Layer (0:35)
- **Title:** Data Intelligence Layer (Analyze, Predict & Act)
- **Content:** RFM scoring and buyer clustering; XGBoost churn probability + **SHAP** explaining *why* a buyer is at risk; BI dashboard with revenue KPIs, RFM distributions and churn-risk tables; AI Copilot (Text-to-SQL + RAG) drafting retention offers — sent only after **Mandatory Human Manager Authorization**.
- **Visual:** Split screen: dashboard/RFM chart on the left, "At-risk customer · why: 62% · offer drafted" explainability card on the right.
- **Speaker cue (35s):** Show the "why", not just the score — that is what turns insight into retained revenue.

### Slide 7 — Differentiation, Privacy & Human-in-the-Loop (0:30)
- **Title:** Vendor-neutral, privacy-first, human-approved
- **Content:** Unlike single-platform analytics (Shopify Analytics) or communication-only tools (Klaviyo), Nextlytics unifies online stores, POS and spreadsheets with BI + explainable AI; pseudonymized identifiers, access controls, data minimization, GDPR compliance; **dual checkpoints** — user validates mappings (Layer 1), manager authorizes offers (Layer 3).
- **Visual:** 3-column comparison matrix (Shopify Analytics / Klaviyo / Nextlytics) with Nextlytics highlighted in soft blue, plus two numbered checkpoint shields.
- **Speaker cue (30s):** Answer the two judge concerns in one breath: "Why not Shopify?" and "Is the AI safe?"

### Slide 8 — Business Model & Closing Ask (0:35)
- **Title:** Beyond Your Customer Data
- **Content:** "Would someone pay for this?" — Yes: merchants pay to protect CLV without $100k+ data engineering hires; B2B SaaS **MRR tiered by processed transaction volume and active customer profiles**; close with the Hult Prize Venture Track ask (pilot merchants, connector expansion, go-to-market).
- **Visual:** Brand-blue closing slide with small logo highlight, tagline, compact 3-tier pricing ladder (placeholders for real numbers), and a specific ask + contact line.
- **Speaker cue (35s):** Recap in one line — "Fragmented data → one source of truth → retained revenue" — end on the tagline and the ask.

---

### Build Notes
- **Pacing:** ~30s per slide; put detail in speaker notes, never on the slide. Rehearse to 3:45 so transitions and a brief pause land at 4:00.
- **Consistency:** Reuse the one-pager's exact layer names and blue palette so the deck reads as the same brand.
- **Proof points:** Add 1–2 real merchant metrics from `samples/` (RFM/churn numbers) once available; pricing tiers intentionally left as placeholders.
