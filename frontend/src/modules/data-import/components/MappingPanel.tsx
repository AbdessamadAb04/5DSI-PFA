import {
  CANONICAL_TARGETS,
  REQUIRED_TARGETS,
  type ProfileColumn,
  type ProfileResult
} from "@/modules/data-import/types/import";
import type { ColumnInfo, MappingDraft, MappingTab } from "@/modules/data-import/mapping";
import { WorkflowSection, WorkflowStepBody } from "@/modules/data-import/components/WorkflowStepBody";

type MappingPanelProps = {
  profile: ProfileResult;
  tabs: MappingTab[];
  activeTab: string;
  mapping: MappingDraft;
  columnsByName: ColumnInfo;
  disabled?: boolean;
  onTabChange: (tab: string) => void;
  onChange: (sheet: string, column: string, target: string) => void;
};

function formatConfidence(column: ProfileColumn): string | null {
  const entries = Object.entries(column.suggestion_confidences ?? {});
  if (entries.length === 0) return null;
  const [target, confidence] = entries.sort((left, right) => right[1] - left[1])[0];
  const percent = Math.round(confidence * 100);
  return `Suggested ${target} · ${percent}%`;
}

export function MappingPanel({
  profile,
  tabs,
  activeTab,
  mapping,
  columnsByName,
  disabled,
  onTabChange,
  onChange
}: MappingPanelProps) {
  const tab = tabs.find((item) => item.key === activeTab) ?? tabs[0];
  const sheetMapping = tab ? mapping[tab.key] ?? {} : {};

  return (
    <WorkflowStepBody>
      {tabs.length > 1 ? (
        <WorkflowSection
          title="Sheets"
          description="Choose the sheet to map. Each sheet keeps its own field mapping."
        >
          <div className="import-tabs" role="tablist" aria-label="Sheets">
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={item.key === tab?.key}
                className={`import-tab ${item.key === tab?.key ? "is-active" : ""}`}
                onClick={() => onTabChange(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </WorkflowSection>
      ) : null}

      <WorkflowSection
        title="Map fields"
        description={
          <>
            {profile.rows.toLocaleString()} rows · {profile.columns.length} columns ·{" "}
            {profile.dataset_structure.grain}-level records
          </>
        }
        action={
          <span className={`import-pill import-pill--${profile.dataset_structure.confidence}`}>
            {profile.dataset_structure.confidence} confidence
          </span>
        }
      >
        <div className="mapping-table-wrap">
          <table className="mapping-table">
            <caption className="visually-hidden">
              Field mapping for {tab?.label ?? "dataset"}
            </caption>
            <thead>
              <tr>
                <th scope="col">Source column</th>
                <th scope="col">Type</th>
                <th scope="col">Suggestion</th>
                <th scope="col">Canonical field</th>
              </tr>
            </thead>
            <tbody>
              {tab?.columns.map((name) => {
                const column = columnsByName[name];
                if (!column) return null;
                const value = sheetMapping[name] ?? "";
                const suggestion = formatConfidence(column);
                return (
                  <tr key={name}>
                    <th scope="row">
                      <span className="mapping-source">{name}</span>
                      <small>
                        {Math.round((1 - column.null_percentage) * 100)}% populated
                      </small>
                    </th>
                    <td>{column.inferred_type}</td>
                    <td className="mapping-suggestion">{suggestion ?? "No suggestion"}</td>
                    <td>
                      <select
                        aria-label={`Canonical field for ${name}`}
                        value={value}
                        disabled={disabled}
                        onChange={(event) => onChange(tab.key, name, event.target.value)}
                      >
                        <option value="">Not mapped</option>
                        {CANONICAL_TARGETS.map((target) => (
                          <option key={target} value={target}>
                            {target}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <footer className="import-panel-footer">
          <p>
            Required fields: <strong>{REQUIRED_TARGETS.join(", ")}</strong>
          </p>
          <p>Map each Nextlytics field once per sheet.</p>
        </footer>
      </WorkflowSection>
    </WorkflowStepBody>
  );
}
