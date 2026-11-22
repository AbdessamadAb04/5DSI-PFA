import { DatasetUpload } from "@/modules/data-import/components/DatasetUpload";
import { uploadDataset } from "@/modules/data-import/services/import-service";
import { environment } from "@/app/config/environment";

export function HomePage() {
  const upload = environment.workspaceId
    ? (file: File) => uploadDataset(file, environment.workspaceId as string).then(() => undefined)
    : undefined;

  return (
    <div className="home-page">
      <section className="home-hero">
        <p className="eyebrow">Customer intelligence workspace</p>
        <h2>Turn customer data into your next best decision.</h2>
        <p className="home-description">
          Import your customer dataset and move from raw records to clear segments,
          churn signals and actionable business intelligence.
        </p>
      </section>

      <DatasetUpload onUpload={upload} />

      <section className="home-secondary-grid" aria-label="Workspace activity">
        <div className="secondary-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Your activity</p>
              <h3>Recent imports</h3>
            </div>
          </div>
          <div className="empty-state">
            <strong>No imports yet</strong>
            <p>Your processed datasets will appear here.</p>
          </div>
        </div>
        <div className="secondary-section">
          <div className="section-heading">
            <div>
              <p className="eyebrow">A simple path</p>
              <h3>Getting started</h3>
            </div>
          </div>
          <ol className="getting-started-list">
            <li>Import a customer dataset.</li>
            <li>Map and validate its columns.</li>
            <li>Explore customer analytics.</li>
            <li>Generate segments and churn predictions.</li>
          </ol>
        </div>
      </section>
    </div>
  );
}
