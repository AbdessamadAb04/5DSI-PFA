import type { ProfileResult, ValidationIssue, ValidationResult } from "@/modules/data-import/types/import";
import { WorkflowSection, WorkflowStepBody } from "@/modules/data-import/components/WorkflowStepBody";

type ValidationPanelProps = {
  validation: ValidationResult | null;
  clientErrors: string[];
  profile: ProfileResult | null;
  mappedFieldCount: number;
  mappingConfirmed: boolean;
};

type CheckState = "done" | "attention" | "review" | "pending";

const VALIDATION_CHECKS = [
  {
    category: "mapping_completeness",
    label: "Mapping completeness",
    description: "Required canonical fields are mapped once and source columns exist."
  },
  {
    category: "type_compatibility",
    label: "Type compatibility",
    description: "Values can be interpreted as the canonical field’s expected type."
  },
  {
    category: "structural",
    label: "Structural rules",
    description: "Identifiers and required relationships exist for canonical integration."
  },
  {
    category: "consistency",
    label: "Data consistency",
    description: "Related customer, order, product, and item values do not contradict."
  }
] as const;

function isBlocker(issue: ValidationIssue): boolean {
  return issue.severity.toUpperCase() === "BLOCKER";
}

function checkState(
  category: string,
  validation: ValidationResult | null,
  clientErrors: string[],
  mappingConfirmed: boolean
): CheckState {
  if (category === "mapping_completeness" && (!mappingConfirmed || clientErrors.length > 0)) {
    return "attention";
  }
  if (!validation) return "pending";
  const issues = validation.issues.filter((issue) => (issue.category ?? "") === category);
  if (issues.some(isBlocker)) return "attention";
  if (issues.length > 0) return "review";
  return "done";
}

function stateLabel(state: CheckState): string {
  if (state === "done") return "Passed";
  if (state === "attention") return "Needs action";
  if (state === "review") return "Review";
  return "Pending";
}

export function ValidationPanel({
  validation,
  clientErrors,
  profile,
  mappedFieldCount,
  mappingConfirmed
}: ValidationPanelProps) {
  const issues = validation?.issues ?? [];
  const affectedRows = issues.reduce((total, issue) => total + Math.max(issue.count, 0), 0);
  const statusState: CheckState = clientErrors.length > 0 || issues.some(isBlocker) || (validation && !validation.valid)
    ? "attention"
    : validation
      ? issues.length > 0
        ? "review"
        : "done"
      : "pending";
  const statusLabel = !mappingConfirmed
    ? "Confirm the mapping first"
    : clientErrors.length > 0
      ? "Mapping needs attention"
      : !validation
        ? "Needs validation"
        : validation.valid
          ? issues.length > 0
            ? "Validation passed with warnings"
            : "Validation passed"
          : "Validation found issues";
  const statusDescription = !mappingConfirmed
    ? "The confirmed mapping is required before validation can run."
    : clientErrors.length > 0
      ? "Resolve the mapping issues listed below, then run validation again."
      : !validation
        ? "Run validation to check the confirmed mapping against your data."
        : validation.valid
          ? "The mapped dataset can continue to data quality assessment."
          : "Review the reported issues and adjust the mapping or source data.";

  return (
    <WorkflowStepBody>
      <section className={`validation-status validation-status--${statusState}`} aria-label="Validation status">
        <div>
          <span className="validation-status-kicker">Current state</span>
          <strong>{statusLabel}</strong>
          <p>{statusDescription}</p>
        </div>
        <span className={`validation-state-badge validation-state-badge--${statusState}`}>
          {stateLabel(statusState)}
        </span>
      </section>

      <WorkflowSection
        title="Validate"
        description="Review the summary from the latest validation run."
      >
        <dl className="workflow-detail-grid" aria-label="Validation summary">
          <div><dt>Mapped fields</dt><dd>{mappedFieldCount.toLocaleString()}</dd></div>
          <div><dt>Rows analyzed</dt><dd>{profile ? profile.rows.toLocaleString() : "—"}</dd></div>
          <div><dt>Issue groups</dt><dd>{issues.length.toLocaleString()}</dd></div>
          <div><dt>Affected values</dt><dd>{affectedRows.toLocaleString()}</dd></div>
        </dl>
      </WorkflowSection>

      <WorkflowSection
        title="What validation checks"
        description="These four checks run together each time you validate the current mapping."
      >
        <ul className="workflow-check-list">
          {VALIDATION_CHECKS.map((check) => {
            const state = checkState(check.category, validation, clientErrors, mappingConfirmed);
            return (
              <li
                key={check.category}
                data-status={state === "done" ? "ok" : state === "attention" ? "error" : "unknown"}
              >
                <span>{check.label}</span>
                <strong>{stateLabel(state)}</strong>
              </li>
            );
          })}
        </ul>
      </WorkflowSection>

      {clientErrors.length > 0 || validation ? (
        <WorkflowSection
          title="Validation report"
          description="Result returned by the validation check for the current mapping."
        >
          {clientErrors.length > 0 ? (
            <div className="import-alert import-alert--error" role="alert">
              <strong>Resolve these mapping issues first</strong>
              <ul>
                {clientErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {validation?.valid ? (
            <div className="import-alert import-alert--success" role="status">
              Validation passed. You can now review data quality and save to your workspace.
            </div>
          ) : validation ? (
            <div className="import-alert import-alert--error" role="alert">
              <strong>Validation failed</strong>
              <div className="workflow-table-wrap">
                <table className="issue-table">
                  <thead>
                    <tr>
                      <th scope="col">Check</th>
                      <th scope="col">Field</th>
                      <th scope="col">Severity</th>
                      <th scope="col">Count</th>
                      <th scope="col">Issue</th>
                      <th scope="col">Suggestion</th>
                    </tr>
                  </thead>
                  <tbody>
                    {issues.map((issue, index) => (
                      <tr key={`${issue.field}-${issue.description}-${index}`}>
                        <td>{issue.category?.replaceAll("_", " ") ?? "validation"}</td>
                        <td>{issue.field}</td>
                        <td>
                          <span className={`issue-severity issue-severity--${issue.severity}`}>
                            {issue.severity}
                          </span>
                        </td>
                        <td>{issue.count.toLocaleString()}</td>
                        <td>{issue.description}</td>
                        <td>{issue.suggested_correction}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </WorkflowSection>
      ) : null}
    </WorkflowStepBody>
  );
}
