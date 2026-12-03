import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { DatasetUpload } from "@/modules/data-import/components/DatasetUpload";
import { uploadDataset } from "@/modules/data-import/services/import-service";
import { environment } from "@/app/config/environment";

/* â”€â”€ Static data â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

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
      "Add a CSV or XLSX file with your customer and order records. We check the file before anything is uploaded.",
    detail: "Expected fields: customer ID, purchase dates, amounts, product categories, region.",
  },
  {
    num: "02",
    title: "Map and validate fields",
    description:
      "Confirm how your columns match Nextlytics fields. We flag missing values and inconsistencies before the data moves forward.",
    detail: "Nothing is saved until validation passes.",
  },
  {
    num: "03",
    title: "Review data quality",
    description:
      "See how complete, unique and consistent your data is, and fix what needs attention before analysis.",
    detail: "Quality checks cover completeness, uniqueness, validity and consistency.",
  },
  {
    num: "04",
    title: "Act on customer insight",
    description:
      "Use RFM scores, customer segments and churn signals to focus retention, upsell and reactivation efforts.",
    detail: "Recommendations connect each insight to a practical next step.",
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
    label: "Customer segmentation",
    desc: "Group customers by behaviour, value and lifecycle stage so every team can act on a shared view.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
      </svg>
    ),
    label: "Churn signals",
    desc: "Risk scores show which customers may need attention, helping your team prioritise retention work.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18M9 21V9" />
      </svg>
    ),
    label: "Business intelligence",
    desc: "Clear views of revenue, cohorts and customer trends turn confirmed data into business context.",
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20h9M16.5 3.5a2.121 2.121 0 013 3L7 19l-4 1 1-4L16.5 3.5z" />
      </svg>
    ),
    label: "Recommended actions",
    desc: "Practical next steps based on segment, value and risk â€” grounded in your own customer data.",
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
    tip: "Each sheet can be mapped separately before validation.",
  },
];

/* â”€â”€ Component â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

export function Home() {
  const navigate = useNavigate();
  const upload = environment.workspaceId
    ? async (files: File[]) => {
        const workspaceId = environment.workspaceId as string;
        let lastImportId: string | null = null;
        for (const file of files) {
          const result = await uploadDataset(file, workspaceId);
          lastImportId = result.id;
        }
        if (lastImportId) navigate(`/imports/${lastImportId}`);
      }
    : undefined;

  return (
    <div className="home-page">

      {/* â”€â”€ Hero â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <section className="home-hero">
        <span className="home-eyebrow-badge">
          Beyond Your CRM Data
        </span>
        <h2>
          Turn Customer Data Into
          <br />
          Your <span className="home-headline-highlight">Next</span> Best Decision.
        </h2>
        <p className="home-description">
          Bring your customer and order data together, validate it with confidence and turn it
          into segments, churn signals and practical next steps.
        </p>
      </section>

      {/* â”€â”€ Dataset upload â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <DatasetUpload onUpload={upload} />


      {/* â”€â”€ CubixStudio attribution â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="cubix-attribution" aria-label="Brand attribution">
        <span className="cubix-rule" aria-hidden="true" />
        <span className="cubix-inner">
          <span className="cubix-label">A product by</span>
          <span className="cubix-brand">CubixStudio</span>
        </span>
        <span className="cubix-rule" aria-hidden="true" />
      </div>

      {/* â”€â”€ Capabilities â€” premium benefit blocks â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <section className="home-capabilities-section" aria-label="Nextlytics capabilities">
        <div className="home-capabilities-header">
          <h2 className="home-capabilities-title">Your customer data, turned into decisions.</h2>
          <p className="home-capabilities-sub">
            Import once, confirm the data, and act on clear segments and churn signals â€” without adding a data team.
          </p>
        </div>
        <div className="home-capabilities-grid">
          <article className="home-capability-card home-capability-card--pain">
            <div className="home-capability-icon home-capability-icon--pain">
              <svg viewBox="0 0 24 24" role="presentation"><path d="M13 16h-1v-4h-1v1h-5v-1h-1v4h-1v2h5v2h5v-2h5zM12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg>
            </div>
            <h3>The data challenges holding teams back</h3>
            <p>Customer data often lives across spreadsheets, exports and CRMs without a single source of truth. Churn shows up late, segments stay generic, and insight depends on technical teams.</p>
          </article>
          <article className="home-capability-card">
            <div className="home-capability-icon">
              <svg viewBox="0 0 24 24" role="presentation"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg>
            </div>
            <h3>Unified customer data</h3>
            <p>Upload a CSV or XLSX file once. We validate, map and save it to your workspace.</p>
          </article>
          <article className="home-capability-card">
            <div className="home-capability-icon">
              <svg viewBox="0 0 24 24" role="presentation"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg>
            </div>
            <h3>Early churn signals</h3>
            <p>Churn scores help you see where attention is needed, so your team can act with context.</p>
          </article>
          <article className="home-capability-card">
            <div className="home-capability-icon">
              <svg viewBox="0 0 24 24" role="presentation"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zM12 20c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg>
            </div>
            <h3>Automatic segmentation</h3>
            <p>Group customers by behaviour, value and lifecycle stage without manual analysis.</p>
          </article>
          <article className="home-capability-card">
            <div className="home-capability-icon">
              <svg viewBox="0 0 24 24" role="presentation"><path d="M9 19V6h1L12 2z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/><path d="M12 18v-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/><path d="M12 6v12M4 9h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none"/></svg>
            </div>
            <h3>Clear business view</h3>
            <p>RFM, cohort, revenue and geographic views turn confirmed data into priorities.</p>
          </article>
        </div>
      </section>

      {/* â”€â”€ Getting started â€” independent section â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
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

      {/* â”€â”€ Glassmorphism panels â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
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
              Workspace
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
                When you import a dataset, it appears here with its status, row count,
                quality score and next steps.
              </p>
            </div>
            <ul className="imports-hints">
              <li><span className="hint-dot" aria-hidden="true" />Each import keeps its validation and quality results</li>
              <li><span className="hint-dot" aria-hidden="true" />Return to an import to continue mapping or review</li>
              <li><span className="hint-dot" aria-hidden="true" />Imports stay scoped to your workspace</li>
              <li><span className="hint-dot" aria-hidden="true" />Use the latest import to keep analysis current</li>
            </ul>
          </div>
        </div>

      </section>

      {/* â”€â”€ Feature highlights â€” dark section â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <section className="home-features" aria-label="Platform capabilities">
        <div className="home-features-header">
          <p className="eyebrow eyebrow--light">What you can do</p>
          <h3>Understand customers.<br />Act sooner.</h3>
          <p className="home-features-sub">
            Nextlytics turns validated customer data into segments, churn signals and practical
            next steps â€” with a repeatable process your team can trust.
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

      {/* â”€â”€ File format guide â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <section className="home-format-guide" aria-label="Supported file formats">
        <div className="format-guide-header">
          <p className="eyebrow">File formats</p>
          <h3>What files can I import?</h3>
          <p className="format-guide-sub">
            CSV and XLSX files up to 25 MB each. Files are checked before upload and mapped
            before anything is saved.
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
