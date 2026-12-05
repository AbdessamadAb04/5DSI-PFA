import { formatValue, readPreparation } from "@/modules/data-import/preparation";
import type { ExecutionResult } from "@/modules/data-import/types/import";

type DataPreparationPanelProps = {
  execution: ExecutionResult | null;
};

function percent(value: number): string {
  return `${Math.round(value)}%`;
}

export function DataPreparationPanel({ execution }: DataPreparationPanelProps) {
  const summary = readPreparation(execution?.reports);

  return (
    <section className="import-panel" aria-labelledby="preparation-heading">
      <header className="import-panel-header">
        <div>
          <h2 id="preparation-heading">Data preparation</h2>
          <p>See how your data was cleaned, normalized and deduplicated before saving.</p>
        </div>
      </header>

      {!summary ? (
        <p className="import-empty">
          Preparation details appear here after the import runs.
        </p>
      ) : (
        <>
          {summary.steps.map((step) => (
            <div
              key={step.key}
              className="persist-summary preparation-step"
              role="group"
              aria-label={step.title}
            >
              <h3>{step.title}</h3>
              <dl>
                {step.counts.map((count) => (
                  <div key={count.label}>
                    <dt>{count.label}</dt>
                    <dd>{count.value.toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
              {step.details.length > 0 ? (
                <ul className="issue-list preparation-details">
                  {step.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}

          {summary.quality.length > 0 ? (
            <div
              className="persist-summary preparation-step"
              role="group"
              aria-label="Quality after preparation"
            >
              <h3>Quality after preparation</h3>
              <dl>
                {summary.quality.map((dimension) => (
                  <div key={dimension.label}>
                    <dt>{dimension.label}</dt>
                    <dd>
                      {dimension.before === null
                        ? percent(dimension.after)
                        : `${percent(dimension.before)} → ${percent(dimension.after)}`}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ) : null}

          {summary.conflicts.length > 0 ? (
            <div className="import-alert import-alert--warning" role="region" aria-label="Conflicting duplicates">
              <strong>Duplicate lines with different values</strong>
              <p>
                Only the most complete line was kept for each key below. The removed lines had
                other values, which were not saved.
              </p>
              <ul>
                {summary.conflicts.map((conflict) => (
                  <li key={`${conflict.sheet}-${conflict.key.join("|")}`}>
                    {conflict.key.join(" / ")} ({conflict.sheet}):{" "}
                    {conflict.fields
                      .map(
                        (field) =>
                          `${field} kept ${formatValue(conflict.kept[field])}, removed ${conflict.removed
                            .map((row) => formatValue(row[field]))
                            .join(", ")}`
                      )
                      .join("; ")}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {summary.crossSheetDuplicates.length > 0 ? (
            <div className="import-alert import-alert--warning" role="region" aria-label="Keys repeated across sheets">
              <strong>Same line in several sheets</strong>
              <p>
                These keys appear in more than one sheet. Nothing was removed; check whether the
                sheets overlap.
              </p>
              <ul>
                {summary.crossSheetDuplicates.map((duplicate) => (
                  <li key={`${duplicate.values.join("|")}-${duplicate.sheets.join("|")}`}>
                    {duplicate.values.join(" / ")} · {duplicate.sheets.join(", ")}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {summary.flaggedCustomers.length > 0 ? (
            <div className="import-alert import-alert--warning" role="region" aria-label="Flagged customers">
              <strong>Possible duplicate customers</strong>
              <p>
                These customers share an email but have different customer IDs. They were saved
                separately and not merged. Check them in your source data.
              </p>
              <ul>
                {summary.flaggedCustomers.map((customer) => (
                  <li key={`${customer.email}-${customer.sheets.join("|")}`}>
                    {customer.email} · customer IDs {customer.customerIds.join(", ")}
                    {customer.sheets.length > 0 ? (
                      <small> ({customer.sheets.join(", ")})</small>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
