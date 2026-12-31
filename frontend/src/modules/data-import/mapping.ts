import {
  isCanonicalTarget,
  REQUIRED_TARGETS,
  type MappingPayload,
  type ProfileColumn,
  type ProfileResult
} from "@/modules/data-import/types/import";

export const SINGLE_SHEET_KEY = "__single_sheet__";

export type MappingDraft = Record<string, Record<string, string>>;

export type MappingTab = {
  key: string;
  label: string;
  columns: string[];
};

export type ColumnInfo = Record<string, ProfileColumn>;

export function indexColumns(profile: ProfileResult): ColumnInfo {
  return Object.fromEntries(profile.columns.map((column) => [column.original_name, column]));
}

export function suggestedTarget(column: ProfileColumn): string {
  if (column.suggested_field && isCanonicalTarget(column.suggested_field)) {
    return column.suggested_field;
  }
  const ranked = Object.entries(column.suggestion_confidences ?? {})
    .filter(([target]) => isCanonicalTarget(target))
    .sort((left, right) => right[1] - left[1]);
  return ranked[0]?.[0] ?? "";
}

export function defaultMappingForColumns(
  columns: string[],
  columnsByName: ColumnInfo
): Record<string, string> {
  const mapping: Record<string, string> = {};
  const usedTargets = new Set<string>();
  for (const name of columns) {
    const column = columnsByName[name];
    if (!column) continue;
    const target = suggestedTarget(column);
    if (target && !usedTargets.has(target)) {
      mapping[name] = target;
      usedTargets.add(target);
    }
  }
  return mapping;
}

export function buildTabs(profile: ProfileResult): MappingTab[] {
  const sheetColumns = profile.sheet_columns ?? {};
  const sheetNames = profile.sheets ?? [];
  if (sheetNames.length > 1 && Object.keys(sheetColumns).length > 0) {
    return sheetNames.map((name) => ({
      key: name,
      label: name,
      columns: sheetColumns[name] ?? profile.columns.map((column) => column.original_name)
    }));
  }
  return [
    {
      key: SINGLE_SHEET_KEY,
      label: "Columns",
      columns: profile.columns.map((column) => column.original_name)
    }
  ];
}

export function initialMappingDraft(
  profile: ProfileResult,
  tabs: MappingTab[],
  savedMapping: Record<string, string>,
  savedSheetMappings: Record<string, Record<string, string>> | undefined
): MappingDraft {
  const columnsByName = indexColumns(profile);
  const draft: MappingDraft = {};
  const hasSavedMapping = Object.keys(savedMapping ?? {}).length > 0;
  const hasSavedSheets = Boolean(savedSheetMappings && Object.keys(savedSheetMappings).length > 0);

  for (const tab of tabs) {
    if (hasSavedSheets) {
      draft[tab.key] = { ...(savedSheetMappings?.[tab.key] ?? {}) };
      continue;
    }
    if (hasSavedMapping) {
      const columns = new Set(tab.columns);
      const filtered: Record<string, string> = {};
      for (const [source, target] of Object.entries(savedMapping)) {
        if (columns.has(source) && target) filtered[source] = target;
      }
      draft[tab.key] = filtered;
      continue;
    }
    draft[tab.key] = defaultMappingForColumns(tab.columns, columnsByName);
  }

  return draft;
}

function compact(mapping: Record<string, string> | undefined): Record<string, string> {
  return Object.fromEntries(
    Object.entries(mapping ?? {}).filter(([, target]) => Boolean(target))
  );
}

export function buildMappingPayload(draft: MappingDraft, tabs: MappingTab[]): MappingPayload {
  if (tabs.length === 1) {
    return { mappings: compact(draft[tabs[0].key]) };
  }
  const sheetMappings: Record<string, Record<string, string>> = {};
  for (const tab of tabs) {
    sheetMappings[tab.key] = compact(draft[tab.key]);
  }
  const firstSheet = tabs[0]?.key;
  return {
    mappings: sheetMappings[firstSheet] ?? {},
    sheet_mappings: sheetMappings
  };
}

export function validateMappingDraft(draft: MappingDraft): string[] {
  const errors = new Set<string>();

  for (const [sheet, mapping] of Object.entries(draft)) {
    const targets = Object.values(mapping).filter(Boolean);
    for (const target of targets) {
      if (!isCanonicalTarget(target)) {
        errors.add(`Unknown canonical field "${target}" in ${sheet}.`);
      }
    }
    const seen = new Set<string>();
    for (const target of targets) {
      if (seen.has(target)) {
        errors.add(`"${target}" is mapped more than once in ${sheet}.`);
      }
      seen.add(target);
    }
  }

  const mapped = new Set(
    Object.values(draft)
      .flatMap((mapping) => Object.values(mapping))
      .filter(Boolean)
  );
  for (const required of REQUIRED_TARGETS) {
    if (!mapped.has(required)) {
      errors.add(`Required field "${required}" is not mapped.`);
    }
  }

  return [...errors];
}
