# Requirements

This file is maintained only by the AI agents.

Agents derive requirements from `INPUT.md` and the facts found in the sibling `Documentation/` folder. They replace placeholders, break work into atomic tasks and record acceptance criteria here.

Before implementation, every active task must contain a stable task ID, owning agent, source evidence, bounded deliverable, measurable acceptance criteria, verification method, dependencies and blockers.

## Verification Record Format

```text
Requirement: [ID]
Evidence: [test, build, inspection or artifact]
Result: [Pass | Fail | Not verifiable]
Reason: [concise explanation]
```

## Active Goal

Create the `/frontend` folder with the requested module structure and API integration documentation, as specified in `INPUT.md`. Backend feature development is explicitly deferred: `backend/` is maintained as a structural vessel, and only low-cost hygiene fixes are in scope.

## Active Tasks

| ID | Task | Agent | Status | Priority | Evidence |
|----|------|-------|--------|----------|----------|
| FE-001 | Create React/TypeScript frontend shell and business-module structure | A5 | Done | High | `frontend/package.json`, `frontend/src/app/`, `frontend/src/modules/`, `frontend/src/shared/` |
| BE-001 | Restructure backend into core, shared and domain module boundaries | A3/A4 | Done | High | `backend/app/modules/`, `backend/app/shared/`, `backend/app/core/exceptions.py`, `backend/README.md` |
| BE-002 | Remove redundant backend folders and generated files outside the module boundaries | A4/A7 | Done | High | `backend/app/ml/` removed; no legacy imports; `pytest -q` |
| BE-003 | Align backend domains with the five Nextlytics workflow phases | A3/A4 | Done | High | `backend/app/modules/data_ingestion/`, `backend/app/modules/data_engineering/`, `backend/app/modules/ai_prediction/`, `backend/app/modules/business_intelligence/`, `backend/app/modules/business_intelligence/recommendations/` |
| BE-004 | Place the ordered workflow phases under a single workflow container | A3/A4 | Done | High | `backend/app/modules/README.md`, `backend/app/modules/` |
| FE-002 | Replace the dashboard landing route with a Home Page and dataset upload interaction | A5/A7 | Done | High | `frontend/src/modules/dashboard/pages/HomePage.tsx`, `frontend/src/modules/data-import/components/DatasetUpload.tsx`, frontend tests |
| FE-003 | Update shell branding, center Home Page controls and add a bottom-aligned dark footer | A5/A7 | Done | Medium | `frontend/src/app/layouts/AppLayout.tsx`, `frontend/src/styles/globals.css` |
| HYG-001 | Restore backend importability by correcting the recommendation module import paths | A4 | Done | High | `python -c "import app.main"` passes; `backend/app/modules/__init__.py:11`, `backend/app/api/v1/analytics.py:17`, `backend/app/modules/business_intelligence/recommendations/recommendations/service.py:4` |
| HYG-002 | Isolate backend tests from the working SQLite database | A4/A7 | Done | High | `backend/tests/conftest.py`, `backend/.gitignore:5`; `pytest -q` passes with 2 tests; `nextlytics.db` length and timestamp unchanged |
| HYG-003 | Make the frontend typecheck script effective and unify the Vite/Vitest alias | A5/A7 | Done | Medium | `frontend/package.json:10`, `frontend/tsconfig.node.json:14`, `frontend/vite.config.ts`; `npm run typecheck`, `npm test` (3 passed), `npm run build` pass |
| HYG-004 | Record the backend deferral and refresh agent state and documentation | A6/A7 | Done | Medium | `.agents/REQUIREMENTS.md`, `.agents/MEMORY.md`, `Documentation/README.md`, `backend/README.md` |

Status legend: Todo, In Progress, Blocked, Review, Done.

## Detailed Specifications

Add one section per task. Every section must include:

- objective;
- source evidence;
- dependencies;
- acceptance criteria;
- verification method;
- unresolved questions.

## Blockers

| Blocker | Blocking Task | Owner | Resolution |
|---------|---------------|-------|------------|

## Deferred

Backend feature development is intentionally deferred; `backend/` is kept as a structural vessel.

| ID | Work | Reason | Revisit When |
|----|------|--------|--------------|
| DEF-001 | Backend feature work: Alembic migrations, Celery/Redis workers, ML model persistence, API-spec completion, security hardening | Not part of the current request; the backend is a scaffold only | Explicitly requested in a future `INPUT.md` |
| DEF-002 | Frontend API integration documentation and module implementation beyond the shell | Current frontend scope is limited to script/config hygiene | Explicitly requested in a future `INPUT.md` |

## Completed

| ID | Completed | Result |
|----|-----------|--------|
| FE-001 | 2026-11-19 | React/Vite shell, typed API client, route placeholders and documented module structure implemented; `npm test` and `npm run build` pass. |
| BE-001 | 2026-11-19 | Existing backend modules moved into the proposed domain structure, imports updated, package boundaries added, and `pytest -q` passed with 2 tests. |
| BE-002 | 2026-11-19 | Removed empty `app/ml/`, removed generated `__pycache__` directories, confirmed no stale module references, and verified 2 backend tests pass. |
| BE-003 | 2026-11-19 | Grouped implementation under the five workflow phases, moved recommendation generation into its own phase, and verified compilation plus 2 backend tests. |
| BE-004 | 2026-11-19 | Documented the canonical execution order for the phase packages and updated imports; the workspace uses `app/modules`, not `app/workflow`. |
| FE-002 | 2026-11-19 | Replaced the dashboard landing page with a Home Page, added CSV/Excel drag-and-drop validation and API integration seam, updated transparent navigation, and verified 3 frontend tests plus production build. |
| FE-003 | 2026-11-19 | Replaced the shell title with Nextlytics, centered upload content, added a responsive dark footer with platform/workspace details, and verified 3 frontend tests plus production build. |
| HYG-001 | 2026-11-22 | Corrected three recommendation import paths; `import app.main` succeeds and the backend scaffold is importable. |
| HYG-002 | 2026-11-22 | Added a test-only SQLite URL in `tests/conftest.py` and ignored the test DB; 2 tests pass and `nextlytics.db` is unchanged. |
| HYG-003 | 2026-11-22 | Switched `typecheck` to `tsc -b`, included `vitest.config.ts` in typechecking, and unified the `@` alias; typecheck, 3 tests and production build pass. |
| HYG-004 | 2026-11-22 | Recorded the backend-vessel scope decision in requirements, memory and documentation. |
