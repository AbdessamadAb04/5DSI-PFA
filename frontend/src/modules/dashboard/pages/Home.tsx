import type { ReactNode } from "react";
import { DatasetUpload } from "@/modules/data-import/components/DatasetUpload";
import { uploadDataset } from "@/modules/data-import/services/import-service";
import { environment } from "@/app/config/environment";

/* ── Static data ───────────────────────────────────────────────────── */

interface Step {
  num: string;
  title: string;
  description: string;
  detail: string;
}

const steps: Step[] = [
  {
    num: "01",
    title: "Import your dataset",
    description:
      "Upload a CSV, XLSX, or XLS file containing your customer records. We validate the file client-side before anything is sent.",
    detail: "Expected columns: customer ID, purchase dates, amounts, product categories, region.",
  },
  {
    num: "02",
    title: "Map & validate columns",
    description:
      "Tell Nextlytics which columns map to which concepts. We flag inconsistencies and missing values before processing begins.",
    detail: "No data leaves your workspace until validation passes.",
  },
  {
    num: "03",
    title: "Explore customer analytics",
    description:
      "Browse pre-built dashboards showing RFM scores, cohort behaviour, revenue trends, and geographic breakdowns.",
    detail: "All charts are exportable as PNG or CSV.",
  },
  {
    num: "04",
    title: "Generate segments & churn predictions",
    description:
      "Run our ML pipeline to cluster customers into actionable segments and score each one for churn likelihood.",
    detail: "Results refresh automatically with every new import.",
  },
];

interface Feature {
  icon: ReactNode;
  label: string;
  desc: string;
}

const features: Feature[] = [
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="3" />
        <path d="M12 2v3M12 19v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M2 12h3M19 12h3M4.22 19.78l2.12-2.12M17.66 6.34l2.12-2.12" />
      </svg>
    ),
    label: "Smart Segmentation",
    desc: "Cluster your customers by behaviour, value, and lifecycle stage — automatically, without writing a single query.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
      </svg>
    ),
    label: "Churn Prediction",
    desc: "Machine-learning scores that flag at-risk customers weeks before they disengage — giving your team time to act.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18M9 21V9" />
      </svg>
    ),
    label: "Business Intelligence",
    desc: "Live dashboards with KPIs, cohort analysis, revenue attribution, and trend detection across all your imports.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />
      </svg>
    ),
    label: "AI Recommendations",
    desc: "Personalised next-best-action suggestions powered entirely by your own customer data — no generic advice.",
  },
];

interface FileFormat {
  ext: string;
  note: string;
  tip: string;
}

const formats: FileFormat[] = [
  {
    ext: "CSV",
    note: "UTF-8 or ISO-8859-1 encoding",
    tip: "Comma or semicolon delimited. Include a header row.",
  },
  {
    ext: "XLSX",
    note: "Excel 2007 and later",
    tip: "First sheet is used by default. Remove merged cells before uploading.",
  },
  {
    ext: "XLS",
    note: "Legacy Excel format",
    tip: "Automatically converted on import. Max 25 MB still applies.",
  },
];

/* ── Component ─────────────────────────────────────────────────────── */

export function Home() {
  const upload = environment.workspaceId
    ? (file: File) =>
        uploadDataset(file, environment.workspaceId as string).then(() => undefined)
    : undefined;

  return (
    <div className="home-page">

      {/* ── Hero ────────────────────────────────────────────────── */}
      <section className="home-hero">
        <span className="home-eyebrow-badge">Customer intelligence workspace</span>
        <h2>Turn customer data into<br />your next best decision.</h2>
        <p className="home-description">
          Import your customer dataset and move from raw records to clear segments,
          churn signals and actionable business intelligence — in minutes, not months.
        </p>
      </section>

      {/* ── Dataset upload ──────────────────────────────────────── */}
      <DatasetUpload onUpload={upload} />

      {/* ── CubixStudio attribution ─────────────────────────────── */}
      <div className="cubix-attribution" aria-label="Brand attribution">
        <span className="cubix-rule" aria-hidden="true" />
        <span className="cubix-inner">
          <span className="cubix-label">A product by</span>
          <span className="cubix-brand">CubixStudio</span>
        </span>
        <span className="cubix-rule" aria-hidden="true" />
      </div>

      {/* ── Getting started — independent section ───────────────────── */}
      <section className="home-panel-grid home-panel-grid--single" aria-label="Onboarding steps">
        <div className="home-panel">
          <div className="panel-header">
            <div className="panel-header-text">
              <p className="eyebrow">A simple path</p>
              <h3>Getting started</h3>
            </div>
          </div>
          <ol className="gs-timeline" aria-label="Onboarding steps">
            {steps.map((s, i) => (
              <li key={s.num} className={`gs-step${i === steps.length - 1 ? " gs-step--last" : ""}`}>
                <div className="gs-marker">
                  <span className="gs-badge">{s.num}</span>
                  <span className="gs-connector" aria-hidden="true" />
                </div>
                <div className="gs-body">
                  <strong>{s.title}</strong>
                  <p>{s.description}</p>
                  <span className="gs-detail">{s.detail}</span>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Glassmorphism panels ────────────────────────────────── */}
      <section className="home-panel-grid home-panel-grid--single" aria-label="Workspace overview">

        {/* Recent imports panel */}
        <div className="home-panel">
          <div className="panel-header">
            <div className="panel-header-text">
              <p className="eyebrow">Your activity</p>
              <h3>Recent imports</h3>
            </div>
            <span className="panel-live-badge">
              <span className="panel-live-dot" aria-hidden="true" />
              Live
            </span>
          </div>
          <div className="imports-empty">
            <div className="imports-empty-visual">
              <div className="imports-glow" aria-hidden="true" />
              <div className="imports-empty-icon">
                <svg viewBox="0 0 48 48" fill="none">
                  <rect x="8" y="6" width="32" height="36" rx="4" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M16 16h16M16 22h16M16 28h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  <circle cx="38" cy="38" r="8" fill="#eef2ff" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M38 34v4l2.5 2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
            <div className="imports-empty-text">
              <strong>No imports yet</strong>
              <p>
                Once you upload a dataset, each import appears here as a card showing its
                status, row count, validation score, and links to its analysis.
              </p>
            </div>
            <ul className="imports-hints">
              <li><span className="hint-dot" aria-hidden="true" />Each import is versioned and timestamped</li>
              <li><span className="hint-dot" aria-hidden="true" />Re-run analysis any time without re-uploading</li>
              <li><span className="hint-dot" aria-hidden="true" />Archive or delete imports from this panel</li>
              <li><span className="hint-dot" aria-hidden="true" />Compare two imports side-by-side to track change</li>
            </ul>
          </div>
        </div>

      </section>

      {/* ── Feature highlights — dark section ───────────────────── */}
      <section className="home-features" aria-label="Platform capabilities">
        <div className="home-features-header">
          <p className="eyebrow eyebrow--light">What you'll unlock</p>
          <h3>Everything your team needs<br />to understand customers</h3>
          <p className="home-features-sub">
            Nextlytics runs your data through a fully automated intelligence pipeline —
            no SQL, no data-science degree required.
          </p>
        </div>
        <div className="feature-grid">
          {features.map((f) => (
            <div key={f.label} className="feature-card">
              <div className="feature-icon" aria-hidden="true">{f.icon}</div>
              <strong>{f.label}</strong>
              <p>{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── File format guide ───────────────────────────────────── */}
      <section className="home-format-guide" aria-label="Supported file formats">
        <div className="format-guide-header">
          <p className="eyebrow">File formats</p>
          <h3>What files can I import?</h3>
          <p className="format-guide-sub">
            Three formats accepted, validated client-side before any upload begins.
            Maximum&nbsp;25&nbsp;MB.
          </p>
        </div>
        <div className="format-list">
          {formats.map((f) => (
            <div key={f.ext} className="format-item">
              <span className="format-badge">.{f.ext}</span>
              <div className="format-meta">
                <span className="format-note">{f.note}</span>
                <span className="format-tip">{f.tip}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

    </div>
  );
}
