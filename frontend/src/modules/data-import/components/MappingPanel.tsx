import {
  CANONICAL_TARGETS,
  REQUIRED_TARGETS,
  type CanonicalTarget,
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

type CanonicalFieldMeta = {
  target: CanonicalTarget;
  entity: "Customer" | "Order" | "Product" | "Order item";
  type: string;
  description: string;
};

const CANONICAL_MODEL: CanonicalFieldMeta[] = [
  { target: "customer_id", entity: "Customer", type: "text", description: "Internal/system customer reference (optional source)." },
  { target: "customer_external_id", entity: "Customer", type: "text", description: "Customer business ID from your file (required identity key)." },
  { target: "name", entity: "Customer", type: "text", description: "Customer name." },
  { target: "email", entity: "Customer", type: "text", description: "Customer email address." },
  { target: "phone", entity: "Customer", type: "text", description: "Customer phone number." },
  { target: "registration_date", entity: "Customer", type: "date", description: "Customer registration/signup date." },
  { target: "order_id", entity: "Order", type: "text", description: "Internal/system order reference (optional source)." },
  { target: "order_external_id", entity: "Order", type: "text", description: "Order business ID from your file (required)." },
  { target: "order_date", entity: "Order", type: "date", description: "Date the order happened (required)." },
  { target: "total_amount", entity: "Order", type: "decimal", description: "Order total amount." },
  { target: "status", entity: "Order", type: "text", description: "Order status/state." },
  { target: "product_id", entity: "Product", type: "text", description: "Internal/system product reference (optional source)." },
  { target: "product_external_id", entity: "Product", type: "text", description: "Product business ID from your file." },
  { target: "sku", entity: "Product", type: "text", description: "Product SKU/code." },
  { target: "category", entity: "Product", type: "text", description: "Product category." },
  { target: "unit_price", entity: "Product", type: "decimal", description: "Unit price (legacy shared target; use carefully where applicable)." },
  { target: "quantity", entity: "Order item", type: "integer", description: "Quantity ordered." }
];

function formatConfidence(column: ProfileColumn): string | null {
  const entries = Object.entries(column.suggestion_confidences ?? {});
  if (entries.length === 0) return null;
  const [target, confidence] = entries.sort((left, right) => right[1] - left[1])[0];
  const percent = Math.round(confidence * 100);
  return `Suggested ${target} · ${percent}%`;
}

function targetLabel(target: string): string {
  return target.replaceAll("_", " ");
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
  const usedTargets = new Set(Object.values(sheetMapping).filter(Boolean));
  const mappedCount = Object.values(sheetMapping).filter(Boolean).length;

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
                const mapped = Boolean(value);
                return (
                  <tr key={name} className={mapped ? "is-mapped" : undefined}>
                    <th scope="row">
                      <span className="mapping-source">
                        {name}
                        {mapped ? <span className="mapping-mapped-badge" aria-label="Mapped">Mapped</span> : null}
                      </span>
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
                        {CANONICAL_TARGETS.map((target) => {
                          const usedByOther = usedTargets.has(target) && value !== target;
                          return (
                            <option key={target} value={target} disabled={usedByOther}>
                              {targetLabel(target)}{usedByOther ? " (already mapped)" : ""}
                            </option>
                          );
                        })}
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
          <p>Map each Nextlytics field once per sheet. Already-mapped canonical fields are disabled to prevent duplicates.</p>
        </footer>
      </WorkflowSection>

      <WorkflowSection
        title="Canonical model details"
        description="Reference for the canonical fields available in this workflow step."
      >
        <div className="canonical-model-summary">
          <p>
            <strong>{mappedCount}</strong> mapped in this sheet · <strong>{usedTargets.size}</strong> canonical fields used
          </p>
          <p className="canonical-model-note">
            Required fields must be mapped before validation: {REQUIRED_TARGETS.join(", ")}.
          </p>
        </div>
        <details className="canonical-model-details">
          <summary>View canonical model fields</summary>
          <div className="canonical-erd" aria-label="Canonical model entities">
            {(["Customer", "Order", "Product", "Order item"] as const).map((entity) => {
              const fields = CANONICAL_MODEL.filter((field) => field.entity === entity);
              return (
                <section key={entity} className="canonical-erd-entity">
                  <header className="canonical-erd-entity-header">
                    <h4>{entity}</h4>
                    <span>{fields.length} fields</span>
                  </header>
                  <ul className="canonical-erd-fields">
                    {fields.map((field) => {
                      const mappedHere = usedTargets.has(field.target);
                      const required = REQUIRED_TARGETS.includes(field.target);
                      return (
                        <li
                          key={field.target}
                          className={`canonical-erd-field${mappedHere ? " is-mapped" : ""}${required ? " is-required" : ""}`}
                          title={field.description}
                        >
                          <span className="canonical-erd-key">{required ? "REQ" : mappedHere ? "MAP" : ""}</span>
                          <span className="canonical-erd-name">{field.target}</span>
                          <span className="canonical-erd-type">{field.type}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </details>
      </WorkflowSection>
    </WorkflowStepBody>
  );
}
