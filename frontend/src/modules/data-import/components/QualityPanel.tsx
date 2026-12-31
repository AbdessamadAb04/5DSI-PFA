import type {
  ProfileResult,
  QualityClassification,
  QualityIssue,
  QualityResult,
  QualityRowRef
} from "@/modules/data-import/types/import";
import { QualityGauge } from "@/modules/data-import/components/QualityGauge";
import { WorkflowSection, WorkflowStepBody } from "@/modules/data-import/components/WorkflowStepBody";

type QualityPanelProps = {
  quality: QualityResult | null;
  profile?: ProfileResult | null;
  busy?: boolean;
  disabled?: boolean;
  error?: string | null;
  onCompute: () => void;
};

const DIMENSIONS = [
  ["completeness", "Completeness"],
  ["uniqueness", "Uniqueness"],
  ["validity", "Validity"],
  ["consistency", "Consistency"]
] as const;

function dimensionKey(dimension: string): string {
  return dimension.trim().toLowerCase();
}

function rowRefLabel(ref: QualityRowRef): string {
  const parts: string[] = [];
  if (ref.sheet) parts.push(`sheet “${ref.sheet}”`);
  if (ref.row_number != null) parts.push(`row ${ref.row_number}`);
  if (ref.external_id) parts.push(`id ${ref.external_id}`);
  return parts.join(" · ") || "source row";
}

function isBlocking(issue: QualityIssue): boolean {
  const severity = issue.severity.toLowerCase();
  return severity === "blocker" || severity === "error";
}

function IssueDetail({ issue }: { issue: QualityIssue }) {
  const refs = issue.row_refs ?? [];
  const meta = [issue.entity, issue.field].filter(Boolean).join(" · ");
  return (
    <li>
      <span className={`issue-severity issue-severity--${issue.severity}`}>
        {issue.severity}
      </span>
      <span className="issue-body">
        <span className="issue-title">
          <strong>{issue.dimension}</strong>
          {issue.code ? <code className="issue-code">{issue.code}</code> : null}
          <span>
            {issue.description} ({issue.count.toLocaleString()})
          </span>
        </span>
        {meta ? <span className="issue-meta">{meta}</span> : null}
        {refs.length > 0 ? (
          <span className="issue-refs">
            {refs.map((ref, index) => (
              <span key={index} className="issue-ref">
                {rowRefLabel(ref)}
              </span>
            ))}
            {issue.count > refs.length ? (
              <span className="issue-ref issue-ref--more">
                +{(issue.count - refs.length).toLocaleString()} more
              </span>
            ) : null}
          </span>
        ) : null}
        {issue.suggested_correction ? (
          <span className="issue-correction">{issue.suggested_correction}</span>
        ) : null}
      </span>
    </li>
  );
}

function ClassificationCard({
  label,
  hint,
  value,
  total,
  tone
}: {
  label: string;
  hint: string;
  value: number | undefined;
  total: number;
  tone: "valid" | "warning" | "rejected" | "duplicate";
}) {
  const count = value ?? 0;
  const share = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className={`quality-class quality-class--${tone}`}>
      <span className="quality-class-label">{label}</span>
      <strong className="quality-class-value">{count.toLocaleString()}</strong>
      <span className="quality-class-meta">
        {hint} · {share}%
      </span>
    </div>
  );
}

function ClassificationStrip({ classification }: { classification: QualityClassification }) {
  const total = classification.total_rows ?? 0;
  return (
    <div className="quality-classes">
      <ClassificationCard
        label="Valid"
        hint="can be persisted"
        value={classification.valid}
        total={total}
        tone="valid"
      />
      <ClassificationCard
        label="Warning"
        hint="persisted with issues"
        value={classification.warning}
        total={total}
        tone="warning"
      />
      <ClassificationCard
        label="Rejected"
        hint="cannot be persisted"
        value={classification.rejected}
        total={total}
        tone="rejected"
      />
      <ClassificationCard
        label="Duplicates"
        hint="already processed"
        value={classification.duplicate_already_processed}
        total={total}
        tone="duplicate"
      />
    </div>
  );
}

export function QualityPanel({
  quality,
  profile,
  busy,
  disabled,
  error,
  onCompute
}: QualityPanelProps) {
  const report = quality && !quality.not_available ? quality : null;
  const available = report !== null;
  const classification = report?.classification;
  const gate = report?.gate;
  const rejected = classification?.rejected ?? 0;
  const eligible =
    (classification?.valid ?? 0) +
    (classification?.warning ?? 0) +
    (classification?.duplicate_already_processed ?? 0);
  const totalRows = classification?.total_rows;

  const issueCountByDimension = new Map<string, number>();
  const blockingIssues: QualityIssue[] = [];
  const advisoryIssues: QualityIssue[] = [];
  let affectedValues = 0;
  if (report) {
    for (const issue of report.issues) {
      const key = dimensionKey(issue.dimension);
      issueCountByDimension.set(key, (issueCountByDimension.get(key) ?? 0) + 1);
      affectedValues += Math.max(issue.count, 0);
      if (isBlocking(issue)) blockingIssues.push(issue);
      else advisoryIssues.push(issue);
    }
  }

  const gateBlocked = gate?.can_proceed === false;
  const gatePartial = !gateBlocked && rejected > 0;
  const warningsOnly =
    !gateBlocked && rejected === 0 && (classification?.warning ?? 0) > 0;

  return (
    <WorkflowStepBody>
      <WorkflowSection
        title="Quality"
        description="Records are classified before persistence: valid, warning, rejected or duplicate. Only eligible records proceed to canonical loading."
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
        {busy && !available ? (
          <p className="import-empty">Checking quality…</p>
        ) : error ? (
          <div className="import-alert import-alert--error" role="alert">
            <p>{error}</p>
          </div>
        ) : !report ? (
          <p className="import-empty">
            {quality?.error ?? "Quality has not been checked yet."}
          </p>
        ) : (
          <>
            {gateBlocked ? (
              <div className="import-alert import-alert--error quality-gate">
                <p>
                  <strong>Integration blocked.</strong> No eligible records remain after
                  quality assessment
                  {totalRows != null ? ` (${rejected.toLocaleString()} of ${totalRows.toLocaleString()} rows rejected)` : ""}.
                  Correct the source data and reassess.
                </p>
              </div>
            ) : gatePartial ? (
              <div className="import-alert import-alert--warning quality-gate">
                <p>
                  <strong>Partial acceptance.</strong> {rejected.toLocaleString()}{" "}
                  record{rejected === 1 ? "" : "s"} rejected by integrity checks;{" "}
                  {eligible.toLocaleString()} eligible record
                  {eligible === 1 ? "" : "s"} will be integrated.
                </p>
              </div>
            ) : warningsOnly ? (
              <div className="import-alert import-alert--warning quality-gate">
                <p>
                  <strong>Completed with warnings.</strong>{" "}
                  {(classification?.warning ?? 0).toLocaleString()} record
                  {(classification?.warning ?? 0) === 1 ? "" : "s"} have non-blocking
                  issues; all {eligible.toLocaleString()} eligible records will be
                  integrated.
                </p>
              </div>
            ) : null}
            {classification ? <ClassificationStrip classification={classification} /> : null}
            <div className="quality-score">
              <span>Overall score</span>
              <strong>{Math.round(report.score)}%</strong>
            </div>
            <div className="quality-gauges">
              {DIMENSIONS.map(([key, label]) => (
                <QualityGauge
                  key={key}
                  value={report[key]}
                  label={label}
                  caption={
                    (issueCountByDimension.get(key) ?? 0) > 0
                      ? `${issueCountByDimension.get(key)} issue${issueCountByDimension.get(key) === 1 ? "" : "s"}`
                      : "No issues"
                  }
                />
              ))}
            </div>
            <dl className="preparation-counts quality-stats">
              <div>
                <dt>Rows examined</dt>
                <dd>
                  {totalRows != null
                    ? totalRows.toLocaleString()
                    : profile
                      ? profile.rows.toLocaleString()
                      : "—"}
                </dd>
              </div>
              <div>
                <dt>Eligible for integration</dt>
                <dd>{eligible.toLocaleString()}</dd>
              </div>
              <div>
                <dt>Columns profiled</dt>
                <dd>{profile ? profile.columns.length.toLocaleString() : "—"}</dd>
              </div>
              <div>
                <dt>Affected values</dt>
                <dd>{affectedValues.toLocaleString()}</dd>
              </div>
            </dl>
            <p className="quality-scope">
              {report.scope ? `Scope: ${report.scope}` : "Scope: unknown"}
              {report.rule_set_version ? ` · rules ${report.rule_set_version}` : ""}
              {report.attempt != null ? ` · attempt ${report.attempt}` : ""}
              {report.dataset_version ? ` · dataset ${report.dataset_version}` : ""}
            </p>
            {report.rejection_artifact ? (
              <p className="quality-rejection">
                Rejection dataset:{" "}
                <code>{report.rejection_artifact}</code>
              </p>
            ) : null}
          </>
        )}
      </WorkflowSection>

      {report ? (
        <WorkflowSection title="Quality issues">
          {report.issues.length > 0 ? (
            <>
              {blockingIssues.length > 0 ? (
                <div className="issue-group">
                  <h4 className="issue-group-title">
                    Blocking issues ({blockingIssues.length})
                  </h4>
                  <ul className="issue-list">
                    {blockingIssues.map((issue, index) => (
                      <IssueDetail
                        key={`b-${issue.code ?? issue.dimension}-${index}`}
                        issue={issue}
                      />
                    ))}
                  </ul>
                </div>
              ) : null}
              {advisoryIssues.length > 0 ? (
                <div className="issue-group">
                  <h4 className="issue-group-title">
                    Warnings and info ({advisoryIssues.length})
                  </h4>
                  <ul className="issue-list">
                    {advisoryIssues.map((issue, index) => (
                      <IssueDetail
                        key={`a-${issue.code ?? issue.dimension}-${index}`}
                        issue={issue}
                      />
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : (
            <p className="import-empty">No quality issues detected.</p>
          )}
        </WorkflowSection>
      ) : null}
    </WorkflowStepBody>
  );
}
