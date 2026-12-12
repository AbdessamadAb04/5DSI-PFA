import type { QualityResult } from "@/modules/data-import/types/import";
import { WorkflowSection, WorkflowStepBody } from "@/modules/data-import/components/WorkflowStepBody";

type QualityPanelProps = {
  quality: QualityResult | null;
  busy?: boolean;
  disabled?: boolean;
  onCompute: () => void;
};

const DIMENSIONS = [
  ["completeness", "Completeness"],
  ["uniqueness", "Uniqueness"],
  ["validity", "Validity"],
  ["consistency", "Consistency"]
] as const;

function percent(value: number): string {
  return `${Math.round(value)}%`;
}

export function QualityPanel({ quality, busy, disabled, onCompute }: QualityPanelProps) {
  const available = quality && !quality.not_available;

  return (
    <WorkflowStepBody>
      <WorkflowSection
        title="Quality"
        description="See how complete, unique, valid and consistent your data is."
        action={
          <button
            type="button"
            className="button button--secondary"
            onClick={onCompute}
            disabled={disabled || busy}
          >
            {busy ? "Checking…" : available ? "Recheck quality" : "Check quality"}
          </button>
        }
      >
        {!available ? (
          <p className="import-empty">Quality has not been checked yet.</p>
        ) : (
          <>
            <div className="quality-score">
              <span>Overall score</span>
              <strong>{percent(quality.score)}</strong>
            </div>
            <dl className="quality-grid">
              {DIMENSIONS.map(([key, label]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{percent(quality[key])}</dd>
                  <div
                    className="quality-bar"
                    role="meter"
                    aria-label={label}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(quality[key])}
                  >
                    <span style={{ width: percent(quality[key]) }} />
                  </div>
                </div>
              ))}
            </dl>
          </>
        )}
      </WorkflowSection>

      {available ? (
        <WorkflowSection title="Quality issues">
          {quality.issues.length > 0 ? (
            <ul className="issue-list">
              {quality.issues.map((issue, index) => (
                <li key={`${issue.dimension}-${issue.description}-${index}`}>
                  <span className={`issue-severity issue-severity--${issue.severity}`}>
                    {issue.severity}
                  </span>
                  <span>
                    <strong>{issue.dimension}</strong> · {issue.description} (
                    {issue.count.toLocaleString()})
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="import-empty">No quality issues detected.</p>
          )}
        </WorkflowSection>
      ) : null}
    </WorkflowStepBody>
  );
}
