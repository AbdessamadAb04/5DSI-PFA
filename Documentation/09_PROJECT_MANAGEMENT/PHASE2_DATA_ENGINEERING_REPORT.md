# Phase 2 — Data engineering: work report

Branch: `Bakhou-Omar` · Last updated: 2026-12-04 · Status: uncommitted working-tree changes, not yet reviewed or merged.

## Summary

Phase 2 adds the data-engineering steps between validation and loading. Every imported sheet is now **cleaned**, then **normalized**, then **deduplicated** before it is written as the `prepared` dataset and loaded into the canonical tables. Each step records what it changed in the import's execution reports, and the import wizard now shows those reports. The quality score's uniqueness dimension was corrected and is also measured after preparation. Conflicting duplicate lines are reported instead of being dropped silently, and CSV phone numbers keep their leading zero. Duplicates and shared-email customers are checked across the sheets of a workbook. Rule settings are saved per workspace and editable through the API.

Test results:

- Backend (`backend/.venv`): **130 passed, 0 failed**.
- Frontend: typecheck passes, **32 tests passed**, production build succeeds.
- Sample files and a browser check of the panel: see section 9.

## 1. Starting point

- `origin/Abdessamad` (67208ef) was already included in `Bakhou-Omar`; no merge was needed.
- The planned `phase2-data-cleaning.patch` file could not be found, so it was not applied. The cleaning and quality changes it was meant to contain were written directly from their description instead (section 2).

## 2. Cleaning and quality score

**Cleaning module** — `app/modules/data_engineering/data_cleaning/service.py`

- Polars only, no database access.
- Trims text, turns empty or whitespace-only cells into null, converts numeric fields, and removes exact duplicate rows while keeping row order.
- Returns a per-sheet report: `rows_in`, `rows_out`, `duplicates_removed`, `trimmed`, `blank_to_null`, `invalid_to_null`.
- Imports nothing from `app.etl`, so it cannot cause an import cycle.

**Uniqueness score in `compute_quality`** — `app/etl/transform.py`

- Before: any repeated value in any column lowered the score, so a customer with several orders was penalised.
- Now: the score counts duplicate **business keys**: `order_external_id`, plus `product_external_id` when mapped, otherwise `sku`. Rows with an empty key part are excluded (they already count against completeness).
- A clean file still scores 100 on every dimension.

**Supporting changes**

- `prepare_dataset_with_report` added; `prepare_dataset` keeps its previous behaviour.
- `app/modules/data_engineering/data_quality/service.py`: thin wrapper over `compute_quality`, in the same style as the `data_ingestion` services.

## 3. Normalization, deduplication and preparation

The project documentation (`04_BACKEND/BUSINESS_LOGIC.md`, `09_PROJECT_MANAGEMENT/PROGRESS.md`) adds two requirements, both followed:

- cleaning rules must be **configurable and traceable**, with counts of rows corrected, removed, ignored or kept;
- customers must **never be merged automatically**.

| Component | What it does |
|---|---|
| `app/etl/canonical.py` (new) | Single home for the canonical field lists, accepted date formats, the business-key rule and the per-sheet mapping helper. Prevents an import cycle and keeps each rule in one place. `transform` re-exports the same names, so existing imports keep working. |
| `data_normalization/service.py` | `normalize_frame(frame, mapping)` returns the frame and a report:<ul><li>emails trimmed and lowercased;</li><li>phone numbers reduced to digits, keeping a leading `+`;</li><li>order statuses unified to `PENDING`, `PROCESSING`, `SHIPPED`, `COMPLETED`, `CANCELLED`, `REFUNDED`, `RETURNED`, with English and French synonyms;</li><li>names title-cased;</li><li>dates accepted as `YYYY-MM-DD`, `DD/MM/YYYY` or `DD-MM-YYYY`.</li></ul>Rules are configurable through `NormalizationConfig`. Each rule reports `changed` and `failed` counts. |
| `data_deduplication/service.py` | `deduplicate(frame, mapping)` keeps one row per business key, choosing the most complete row. Rows without a complete key are left untouched and counted as `unkeyed`. Customers sharing an email under different `customer_external_id` values are flagged, never merged (up to 20 groups listed). Conflicting duplicates are counted (section 4). Reports `kept`, `removed`, `unkeyed`, `flagged`, `conflicts`. |
| `data_preparation/service.py` | `prepare(...)` runs clean → normalize → deduplicate on each sheet, writes the `validated` and `prepared` files, and returns them with one combined report. |
| `app/etl/transform.py` | `prepare_dataset_with_report` delegates to `prepare`, with unchanged inputs and return shape. Validation accepts the same three date formats. |
| `app/etl/pipeline.py` | Stores three reports per import: `reports.cleaning`, `reports.normalization`, `reports.deduplication`. |

## 4. Conflicting duplicate lines

Deduplication keeps the most complete row per business key. When the removed rows of a key disagree with the kept row on `quantity`, `unit_price` or `total_amount`, that key is now counted in `reports.deduplication` as a **conflict**.

- **Which row is kept does not change.** The report only makes the loss visible.
- A removed row with an **empty** value does not count as a conflict, since it adds nothing. A removed row with a value where the kept row has **none** does count, since that information is lost.
- Each sheet's report lists up to 20 sample groups: the key, the fields that differ, the kept values and the removed values. The `conflicts` count always covers every group.
- Fields that are not mapped, or that are part of the key, are not compared.

## 5. Leading zeros in CSV phone numbers

**Cause.** `pl.read_csv` infers column types. A column such as `0612345678, 0798765432` is inferred as Int64, so the leading zero is dropped at extraction, before any cleaning runs. Zip codes such as `01234` were affected the same way.

**Fix** — `app/etl/extract.py`

- The CSV is still read with type inference.
- Only columns inferred as integers are re-read as text. A column is switched to text only if at least one of its values is a zero-padded digit string (`^0\d+$`).
- Every other column keeps exactly the type it had before, including integer columns without a leading zero (`0`, `10`, `75001`).
- Profiling and type detection read the staged data, so they now report such a column as `string` instead of `number`. Tests check that the detected types of all other columns are unchanged.

**Excel.** Cells stored as **text** in Excel already kept their leading zero; a test now pins this. A phone number stored as a **number** with a zero-padding display format still loses its zero, because the file only contains the number. Recovering it would mean reading each cell's display format, which was judged too risky for this change.

## 6. Frontend: "Data preparation" panel

New panel in the import wizard (`ImportWorkspace`), between "Save to workspace" and "Run details". It reads `execution.reports.cleaning`, `.normalization` and `.deduplication` from the existing execution endpoint. No API change was needed.

- **Cleaning:** rows in, rows out, duplicates removed, values trimmed, blank values cleared, invalid values cleared.
- **Normalization:** values changed and values failed in total, plus a line per rule that changed or failed something.
- **Deduplication:** rows in, rows out, duplicates removed, rows without a full key, conflicting duplicates, flagged customers.
- **Flagged customers:** read-only warning list (email, customer IDs, sheet) stating that they were saved separately and not merged. There is no merge button.
- **Older imports:** reports are parsed defensively. A missing report hides its step, a missing count (for example `conflicts` on an earlier run) is left out, and with no report at all the panel shows "Preparation details appear here after the import runs."
- The panel follows the existing styles. The only CSS added is a warning alert style and spacing for the step blocks.

Files: `components/DataPreparationPanel.tsx`, `preparation.ts` (report parsing), `pages/ImportWorkspace.tsx`, `styles/globals.css`.

## 7. Behaviour changes to review

1. **Duplicate order lines are no longer added together.** Previously, two rows for the same order and product were summed at load time (quantity 2 + 2 = 4). Now only the most complete row is kept (quantity 2). When the removed rows had a different quantity or amount, this is now reported as a conflict, both in the report and in the panel. If some sources legitimately split one line in two, the quantity is still lost; the difference is that it is visible.
2. **Validation accepts the new date formats.** Without this, a date such as `05/01/2024` was rejected before preparation ran. Impossible dates such as `31/02/2024` or `01/13/2024` are still rejected.
3. **Date parsing moved from cleaning to normalization.** Cleaning still handles whitespace, empty values and numbers. One earlier test was updated accordingly; its invalid-date check now sits under normalization, so no assertion was dropped.
4. **Mixed-case names are left alone.** `McDonald` stays as is; only all-caps or all-lowercase names are title-cased. A setting switches to title-casing every name.
5. **Analytics bug fixed.** Analytics excludes orders whose status is exactly `"CANCELLED"`, so a raw `canceled` or `annulée` used to count as a normal order. Unified statuses fix this. Unknown statuses are kept as they are and counted as `failed`.
6. **Zero-padded CSV columns are detected as text.** A CSV column like `0612345678` is now profiled as `string` instead of `number`. This only affects columns that previously lost data; all other detected types are unchanged.
7. **Report totals gained a field.** `reports.deduplication.totals` now includes `conflicts`. Two tests that compare the totals exactly were updated to expect it, which makes them stricter.

## 8. Completion work

### 8.1 Quality after preparation

`data_quality/service.py` gained `compute_prepared(import_id, extraction, prepared_root)`. It scores the `prepared` files with the same `compute_quality` used for raw data, reading them through an identity mapping over the canonical columns. The pipeline stores the result in `reports.quality_prepared`, next to the raw score in `reports.quality`. The raw score is unchanged and still gates nothing new.

### 8.2 Checks across the sheets of a workbook

`data_deduplication.check_workbook(frames)` runs after every sheet is prepared and is stored in `reports.deduplication.workbook`:

- `cross_sheet_duplicates`: business keys found in more than one sheet, with up to 20 samples (key, values, sheets). Only sheets that use the same key columns are compared.
- `flagged` / `flagged_groups`: customers sharing an email under different `customer_external_id` values, now including pairs that sit in different sheets. Each group lists its sheets.
- `sheets_compared`.

This is a **report only**. Nothing is removed and no customer is merged, as the business rules require. Lines repeated across sheets are still added together at load time, as they were before Phase 2.

### 8.3 Rule settings per workspace

- New column `workspaces.preparation_settings` (JSONB, default `{}`), added by migration `0005_preparation_settings` (file `0005_workspace_preparation_settings.py`). The migration checks whether the column exists first, and its downgrade drops it.
- `GET /api/v1/workspaces/{workspace_id}/preparation-settings`: any member. `PUT`: workspace admins only. Unknown fields, unknown statuses and out-of-range values are rejected with 422.
- Settings: `status_synonyms` (extra synonyms, added on top of the built-in ones), `min_phone_digits` (3–15), `title_case_mixed_case_names`, `phone_country_code` (1–3 digits).
- The pipeline reads the workspace settings on every run. An empty object gives exactly the previous behaviour.
- Date formats are deliberately not a setting (section 8.5).

### 8.4 International phone numbers

With `phone_country_code` set, for example `212`:

- `0612345678` becomes `+212612345678` (the trunk zero is replaced);
- `00212612345678` becomes `+212612345678`;
- numbers already starting with `+` are kept;
- numbers without a trunk zero are left alone, since their country cannot be known.

Without a country code, phone handling is unchanged.

### 8.5 Decision: `MM/DD/YYYY` dates

Not supported. A date such as `05/01/2024` reads as 5 January in `DD/MM/YYYY` (the French and Moroccan convention) and as 1 May in `MM/DD/YYYY`, and nothing in the value tells them apart. Making the format a setting would let one workspace enable both and silently swap day and month, so date formats stay fixed in `canonical.DATE_FORMATS`.

### 8.6 Panel additions

- **Quality after preparation:** each dimension as raw → prepared, for example `95% → 100%`, or the prepared value alone on runs without a raw score.
- **Conflicting duplicates:** each sample's key, sheet, and the kept and removed values of each differing field.
- **Keys repeated across sheets:** count in the deduplication block and a list of samples.
- **Flagged customers:** now taken from the workbook check, with the sheets of each group. Older reports fall back to the per-sheet groups.
- Still read-only, with no merge or edit buttons.

### 8.7 Stale reports

Changing the mapping already cleared the previous run's quality report. It now also clears `cleaning`, `normalization`, `deduplication` and `quality_prepared`, so the panel never shows figures from an older mapping.

## 9. Real-data run and browser check

**Sample files** (`samples/`, full API run on the test database):

| File | Result |
|---|---|
| `crm_clean.csv`, `crm_clean.xlsx` | Completed: 60 orders, 24 customers, 15 products, 60 order items; quality 100 raw and prepared |
| `crm_dirty.csv`, `crm_dirty.xlsx` | Blocked at validation, as `samples/README.md` expects |
| `nextlytics_crm_sample.csv` | Completed; 60 statuses unified |

Preparation run directly on `crm_dirty.csv` (bypassing the validation block): cleaning removed 4 exact duplicates, trimmed 3 values and cleared 2 invalid values; normalization reported 4 invalid emails, 3 unreadable dates and 3 unified statuses; deduplication removed nothing more; quality went from 95.07 to 99.52.

**Browser check.** A 6-line demo CSV (mixed date formats, French statuses, local and international phones, one conflicting duplicate, two customer IDs sharing an email) was imported through the API with `phone_country_code` `212`, and the import page was opened in Chrome against the local backend. Every block rendered with the expected figures: 6 rows in, 5 out, 1 conflict (`O1 / SKU1: quantity kept 2, removed 3; total_amount kept 20, removed 30`), the flagged pair `youssef@example.com · C2, C3`, and quality `96% → 100%`. The console showed no errors.

## 10. Tests

Backend:

| File | Tests | Covers |
|---|---|---|
| `tests/test_data_cleaning.py` | 10 | Cleaning counters, key-based uniqueness, import-cycle check, full API run |
| `tests/test_data_normalization.py` | 15 | Each rule, mixed date formats, uppercase emails, configuration, empty sheet, international phones, workspace settings |
| `tests/test_data_deduplication.py` | 15 | Most-complete row, ties, key precedence, incomplete keys, customer flagging, conflicts (amounts, missing values, 20-sample cap), empty sheet, workbook checks |
| `tests/test_data_preparation.py` | 10 | Full chain, written files, multiple sheets, validation dates, full API run checking saved database values, `quality_prepared`, workbook report, settings passed through |
| `tests/test_preparation_settings.py` | 10 | Defaults and round trip, invalid payloads (422), member cannot write (403), other workspace (404), pipeline applies settings, mapping change clears stale reports |
| `tests/test_etl_extract.py` | +3 | Leading-zero phones in CSV and XLSX; integer columns without leading zeros stay numeric; detected types of other columns unchanged |

Frontend:

| File | Tests | Covers |
|---|---|---|
| `src/test/DataPreparationPanel.test.tsx` | 11 | Report parsing, missing or partial reports, per-step counts, flagged list with no buttons, quality comparison, conflict samples, workbook results |
| `src/test/ImportWorkspace.test.tsx` | +2 | Panel shown from execution reports; placeholder when reports are missing |

Results:

- Backend, before Phase 2: 65 passed, 2 failed (`test_etl_extract.py`, missing `pyarrow`).
- Backend, now: **130 passed, 0 failed**. The 3 warnings are FastAPI `on_event` deprecation notices.
- Frontend: `npm run typecheck` passes; `npm test`: **32 passed** (5 files); `npm run build` succeeds. `package.json` defines no lint script, so no lint was run.

## 11. Environment

- `backend/.venv` previously contained only pip. Everything in `requirements.txt` was installed into it, plus `pyarrow` 26.0.1.
- `pyarrow>=15.0,<27.0` was added to `backend/requirements.txt`. Only 26.0.1 has been tested; the 15.0 lower bound is an estimate.
- Tested backend versions: polars 1.44.2, duckdb 1.5.6, pandas 2.3.3, pytest 8.4.2.
- `frontend/node_modules` was missing and was installed with `npm ci` from the lockfile (Node 24.18, npm 11.16). npm skipped esbuild's install scripts; the build works without them.

## 12. Files changed

Modified:

- `backend/app/etl/extract.py`
- `backend/app/etl/transform.py`
- `backend/app/etl/pipeline.py`
- `backend/app/api/v1/workspaces.py`
- `backend/app/modules/platform/identity/models/application.py`
- `backend/app/shared/schemas/workspace.py`
- `backend/requirements.txt`
- `backend/tests/test_etl_extract.py`
- `frontend/src/modules/data-import/pages/ImportWorkspace.tsx`
- `frontend/src/styles/globals.css`
- `frontend/src/test/ImportWorkspace.test.tsx`
- `Documentation/09_PROJECT_MANAGEMENT/PROGRESS.md`

New:

- `backend/app/etl/canonical.py`
- `backend/app/modules/data_engineering/data_cleaning/service.py`
- `backend/app/modules/data_engineering/data_normalization/service.py`
- `backend/app/modules/data_engineering/data_deduplication/service.py`
- `backend/app/modules/data_engineering/data_preparation/service.py`
- `backend/app/modules/data_engineering/data_quality/service.py`
- `backend/tests/test_data_cleaning.py`
- `backend/tests/test_data_normalization.py`
- `backend/tests/test_data_deduplication.py`
- `backend/tests/test_data_preparation.py`
- `backend/tests/test_preparation_settings.py`
- `backend/migrations/versions/0005_workspace_preparation_settings.py`
- `frontend/src/modules/data-import/components/DataPreparationPanel.tsx`
- `frontend/src/modules/data-import/preparation.ts`
- `frontend/src/test/DataPreparationPanel.test.tsx`
- `Documentation/09_PROJECT_MANAGEMENT/PHASE2_DATA_ENGINEERING_REPORT.md` (this file)

## 13. Known limits

- `MM/DD/YYYY` dates are not supported (section 8.5), and text dates that include a time are not recognised.
- Lines repeated across sheets are reported but still added together at load time.
- Flagged customers and conflicts can only be read. There is no merge or correction workflow.
- Preparation settings have no screen in the frontend yet; they are set through the API.
- Excel phone numbers stored as numbers still lose their leading zero (section 5).
- Unknown order statuses are kept as they are and counted as `failed`.
- Commit, review and merge are left to the branch owner; nothing was committed.

## 14. Not yet verified

- Migration `0005` was not run against the development database. It ran only through the test suite, which creates tables from the models. Run `alembic upgrade head` before starting the backend on an existing database.
- Real customer files beyond the repository samples, and real Excel date cells (expected to pass through unchanged).
- The browser check used one small demo import, one browser and one window size.
- A backend linter pass: pyflakes and ruff are not installed; only a manual review and a fresh-import check of every module were done.
- The French wording of the `PROGRESS.md` section.
