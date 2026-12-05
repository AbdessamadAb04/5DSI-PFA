// Reads the data-preparation reports the backend stores on the execution
// (reports.cleaning, reports.normalization, reports.deduplication, reports.quality_prepared).
// Reports are untyped JSON and may be missing on older imports, so every field is checked.

export type PreparationCount = {
  label: string;
  value: number;
};

export type PreparationStep = {
  key: "cleaning" | "normalization" | "deduplication";
  title: string;
  counts: PreparationCount[];
  details: string[];
};

export type FlaggedCustomer = {
  sheets: string[];
  email: string;
  customerIds: string[];
};

export type ConflictSample = {
  sheet: string;
  key: string[];
  fields: string[];
  kept: Record<string, unknown>;
  removed: Record<string, unknown>[];
};

export type CrossSheetDuplicate = {
  values: string[];
  sheets: string[];
};

export type QualityComparison = {
  label: string;
  before: number | null;
  after: number;
};

export type PreparationSummary = {
  steps: PreparationStep[];
  flaggedCustomers: FlaggedCustomer[];
  conflicts: ConflictSample[];
  crossSheetDuplicates: CrossSheetDuplicate[];
  quality: QualityComparison[];
};

const CLEANING_COUNTS = [
  ["rows_in", "Rows in"],
  ["rows_out", "Rows out"],
  ["duplicates_removed", "Duplicates removed"],
  ["trimmed", "Values trimmed"],
  ["blank_to_null", "Blank values cleared"],
  ["invalid_to_null", "Invalid values cleared"]
] as const;

const DEDUPLICATION_COUNTS = [
  ["rows_in", "Rows in"],
  ["kept", "Rows out"],
  ["removed", "Duplicates removed"],
  ["unkeyed", "Rows without a full key"],
  ["conflicts", "Conflicting duplicates"],
  ["flagged", "Flagged customers"]
] as const;

const QUALITY_DIMENSIONS = [
  ["score", "Overall score"],
  ["completeness", "Completeness"],
  ["uniqueness", "Uniqueness"],
  ["validity", "Validity"],
  ["consistency", "Consistency"]
] as const;

const RULE_LABELS: Record<string, string> = {
  email: "Emails",
  phone: "Phones",
  status: "Statuses",
  name: "Names",
  date: "Dates"
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asStrings(value: unknown): string[] | null {
  return Array.isArray(value) ? value.map(String) : null;
}

function totalsOf(report: unknown): Record<string, unknown> | null {
  return asRecord(asRecord(report)?.totals);
}

function sheetsOf(report: unknown): [string, Record<string, unknown>][] {
  const sheets = asRecord(asRecord(report)?.sheets);
  if (!sheets) return [];
  return Object.entries(sheets).flatMap(([name, value]) => {
    const sheet = asRecord(value);
    return sheet ? [[name, sheet] as [string, Record<string, unknown>]] : [];
  });
}

function workbookOf(report: unknown): Record<string, unknown> | null {
  return asRecord(asRecord(report)?.workbook);
}

function pickCounts(
  totals: Record<string, unknown>,
  fields: ReadonlyArray<readonly [string, string]>
): PreparationCount[] {
  return fields.flatMap(([field, label]) => {
    const value = asCount(totals[field]);
    return value === null ? [] : [{ label, value }];
  });
}

function cleaningStep(report: unknown): PreparationStep | null {
  const totals = totalsOf(report);
  if (!totals) return null;
  const counts = pickCounts(totals, CLEANING_COUNTS);
  return counts.length > 0
    ? { key: "cleaning", title: "Cleaning", counts, details: [] }
    : null;
}

function normalizationStep(report: unknown): PreparationStep | null {
  const totals = totalsOf(report);
  if (!totals) return null;
  let changed = 0;
  let failed = 0;
  let found = false;
  const details: string[] = [];
  for (const [rule, value] of Object.entries(totals)) {
    const counts = asRecord(value);
    const ruleChanged = asCount(counts?.changed);
    const ruleFailed = asCount(counts?.failed);
    if (ruleChanged === null || ruleFailed === null) continue;
    found = true;
    changed += ruleChanged;
    failed += ruleFailed;
    if (ruleChanged > 0 || ruleFailed > 0) {
      details.push(
        `${RULE_LABELS[rule] ?? rule}: ${ruleChanged.toLocaleString()} changed, ${ruleFailed.toLocaleString()} failed`
      );
    }
  }
  if (!found) return null;
  return {
    key: "normalization",
    title: "Normalization",
    counts: [
      { label: "Values changed", value: changed },
      { label: "Values failed", value: failed }
    ],
    details
  };
}

function deduplicationStep(report: unknown): PreparationStep | null {
  const totals = totalsOf(report);
  if (!totals) return null;
  const counts = pickCounts(totals, DEDUPLICATION_COUNTS);
  if (counts.length === 0) return null;
  const workbook = workbookOf(report);
  // The workbook count also covers customers whose shared email spans several sheets.
  const workbookFlagged = asCount(workbook?.flagged);
  const flagged = counts.find((count) => count.label === "Flagged customers");
  if (flagged && workbookFlagged !== null) flagged.value = workbookFlagged;
  const crossSheet = asCount(workbook?.cross_sheet_duplicates);
  if (crossSheet !== null) counts.push({ label: "Keys repeated across sheets", value: crossSheet });
  return { key: "deduplication", title: "Deduplication", counts, details: [] };
}

function flaggedCustomers(report: unknown): FlaggedCustomer[] {
  const workbookGroups = workbookOf(report)?.flagged_groups;
  if (Array.isArray(workbookGroups)) {
    return workbookGroups.flatMap((group) => {
      const entry = asRecord(group);
      const ids = asStrings(entry?.customer_external_ids);
      const sheets = asStrings(entry?.sheets) ?? [];
      if (typeof entry?.email !== "string" || !ids) return [];
      return [{ sheets, email: entry.email, customerIds: ids }];
    });
  }
  // Older reports: flagged groups were only computed per sheet.
  return sheetsOf(report).flatMap(([sheet, value]) => {
    const groups = value.flagged_groups;
    if (!Array.isArray(groups)) return [];
    return groups.flatMap((group) => {
      const entry = asRecord(group);
      const ids = asStrings(entry?.customer_external_ids);
      if (typeof entry?.email !== "string" || !ids) return [];
      return [{ sheets: [sheet], email: entry.email, customerIds: ids }];
    });
  });
}

function conflicts(report: unknown): ConflictSample[] {
  return sheetsOf(report).flatMap(([sheet, value]) => {
    const samples = value.conflict_samples;
    if (!Array.isArray(samples)) return [];
    return samples.flatMap((sample) => {
      const entry = asRecord(sample);
      const key = asStrings(entry?.key);
      const fields = asStrings(entry?.fields);
      const kept = asRecord(entry?.kept);
      const removed = Array.isArray(entry?.removed)
        ? entry.removed.flatMap((row) => {
            const record = asRecord(row);
            return record ? [record] : [];
          })
        : null;
      if (!key || !fields || !kept || !removed) return [];
      return [{ sheet, key, fields, kept, removed }];
    });
  });
}

function crossSheetDuplicates(report: unknown): CrossSheetDuplicate[] {
  const samples = workbookOf(report)?.cross_sheet_samples;
  if (!Array.isArray(samples)) return [];
  return samples.flatMap((sample) => {
    const entry = asRecord(sample);
    const values = asStrings(entry?.values);
    const sheets = asStrings(entry?.sheets);
    return values && sheets ? [{ values, sheets }] : [];
  });
}

function qualityComparison(
  raw: unknown,
  prepared: unknown
): QualityComparison[] {
  const after = asRecord(prepared);
  if (!after) return [];
  const before = asRecord(raw);
  return QUALITY_DIMENSIONS.flatMap(([field, label]) => {
    const afterValue = asCount(after[field]);
    if (afterValue === null) return [];
    return [{ label, before: asCount(before?.[field]), after: afterValue }];
  });
}

export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") return value.toLocaleString();
  return String(value);
}

export function readPreparation(
  reports: Record<string, unknown> | null | undefined
): PreparationSummary | null {
  if (!reports) return null;
  const steps = [
    cleaningStep(reports.cleaning),
    normalizationStep(reports.normalization),
    deduplicationStep(reports.deduplication)
  ].filter((step): step is PreparationStep => step !== null);
  if (steps.length === 0) return null;
  return {
    steps,
    flaggedCustomers: flaggedCustomers(reports.deduplication),
    conflicts: conflicts(reports.deduplication),
    crossSheetDuplicates: crossSheetDuplicates(reports.deduplication),
    quality: qualityComparison(reports.quality, reports.quality_prepared)
  };
}
