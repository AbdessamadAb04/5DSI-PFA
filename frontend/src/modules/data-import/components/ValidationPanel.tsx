import type { ValidationResult } from "@/modules/data-import/types/import";
import { WorkflowSection, WorkflowStepBody } from "@/modules/data-import/components/WorkflowStepBody";

type ValidationPanelProps = {
  validation: ValidationResult | null;
  clientErrors: string[];
  busy?: boolean;
  disabled?: boolean;
  onValidate: () => void;
};

export function ValidationPanel({
  validation,
  clientErrors,
  busy,
  disabled,
  onValidate
}: ValidationPanelProps) {
  return (
    <WorkflowStepBody>
      <WorkflowSection
        title="Validate"
        description="We check the confirmed mapping before anything is saved."
        action={
          <button
            type="button"
            className="button button--secondary"
            onClick={onValidate}
            disabled={disabled || busy}
          >
            {busy ? "Validating…" : validation ? "Re-validate" : "Validate mapping"}
          </button>
        }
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

      {!validation ? (
        <p className="import-empty">No validation results yet.</p>
      ) : validation.valid ? (
        <div className="import-alert import-alert--success" role="status">
          Validation passed. You can now review data quality and save to your workspace.
        </div>
      ) : (
        <div className="import-alert import-alert--error" role="alert">
          <strong>Validation failed</strong>
          <table className="issue-table">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Severity</th>
                <th scope="col">Count</th>
                <th scope="col">Issue</th>
                <th scope="col">Suggestion</th>
              </tr>
            </thead>
            <tbody>
              {validation.issues.map((issue, index) => (
                <tr key={`${issue.field}-${issue.description}-${index}`}>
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
      )}
      </WorkflowSection>
    </WorkflowStepBody>
  );
}
