# Memory

This file is maintained by the AI agents and records durable, verified information across sessions.

Memory must be traceable to `INPUT.md`, the sibling `Documentation/` folder or an approved agent artifact.

Write a memory entry only for a decision that materially affects future implementation, a recurrent issue, a verified architectural fact, an explicit scope decision or a durable lesson with source evidence.

Do not store transient status, unverified assumptions, credentials, personal data or facts duplicated by `Documentation/`.

## Architecture Decisions

| Date | Decision | Reason | Evidence | Agents |
|------|----------|--------|----------|--------|
| 2026-11-19 | Use a React/Vite TypeScript shell with business modules under `frontend/src/modules` and shared infrastructure under `frontend/src/shared` | Matches the documented frontend architecture and keeps feature code isolated from cross-cutting services | `frontend/src/app/`, `frontend/src/modules/`, `frontend/src/shared/`, `Documentation/06_FRONTEND/COMPONENT_ARCHITECTURE.md` | A3+A5 |
| 2026-11-19 | Organize backend implementation by domain under `backend/app/modules` while keeping HTTP adapters under `backend/app/api/v1` | Matches the approved modular backend direction without changing public routes | `backend/app/modules/`, `backend/app/api/v1/`, `Documentation/04_BACKEND/BACKEND_MODULES.md` | A3+A4 |
| 2026-11-19 | Keep generated Python caches and unused top-level ML folders out of the backend source tree | Prevents duplicate/empty boundaries outside the workflow phases and keeps the structure intentional | `backend/app/`, `backend/app/modules/`, `backend/.gitignore` | A4+A7 |
| 2026-11-19 | Treat data ingestion, data engineering, AI prediction, business intelligence and recommendations as the primary workflow phases | Aligns the codebase with the product work ethic while preserving platform support infrastructure separately | `backend/app/modules/`, `Documentation/04_BACKEND/BACKEND_MODULES.md` | A3+A4 |
| 2026-11-19 | Nest all workflow phases below `backend/app/modules` in platform-to-recommendations order | Gives the codebase one explicit execution boundary without invalid hyphenated Python package names | `backend/app/modules/README.md` | A3+A4 |
| 2026-11-19 | Use the Home Page as the frontend entry point, with dataset upload as the primary action | Matches the product workflow and keeps upload behavior separate from API integration | `frontend/src/modules/dashboard/pages/HomePage.tsx`, `frontend/src/modules/data-import/components/DatasetUpload.tsx`, `Documentation/08_IMPLEMENTATION/FRONTEND_IMPLEMENTATION_PLAN.md` | A5+A7 |
| 2026-11-19 | Keep the frontend shell branded as Nextlytics with a flex-based bottom footer | Maintains consistent product identity and ensures short pages still fill the viewport cleanly | `frontend/src/app/layouts/AppLayout.tsx`, `frontend/src/styles/globals.css` | A5+A7 |

## Data and Domain Decisions

| Date | Decision | Reason | Evidence | Agents |
|------|----------|--------|----------|--------|

## Feature Decisions

### In Scope

- No decisions are recorded until a requirement is verified.

### Out of Scope

- No exclusions are recorded until explicitly decided.

### Deferred

- 2026-11-22: Backend feature development is deferred; `backend/` is kept as a structural vessel. Only importability and test-safety hygiene are in scope. Evidence: user scope decision, `.agents/REQUIREMENTS.md` DEF-001.
- 2026-11-22: Frontend API integration documentation and module implementation beyond the shell are deferred; current frontend scope is script/config hygiene only. Evidence: user scope decision, `.agents/REQUIREMENTS.md` DEF-002.

## Design Decisions

| Date | Decision | Reason | Evidence |
|------|----------|--------|----------|

## Known Issues

| Issue | Workaround | Status | Evidence | Owner |
|-------|------------|--------|----------|-------|
| Recommendation code is double-nested under `recommendations/recommendations/` | Imports point at the nested paths; flattening is unnecessary churn while the backend is a vessel | Importability fixed; structural cleanup deferred | `backend/app/modules/business_intelligence/recommendations/`, `backend/app/modules/__init__.py:11` | A4 |
| Architecture docs describe PostgreSQL, Alembic and Celery while the vessel uses SQLite, `create_all` and synchronous analytics | Treat docs as target design, not current implementation | Documented | `Documentation/02_SYSTEM_ARCHITECTURE/TECHNOLOGY_STACK.md`, `backend/app/main.py:22-24` | A6 |

## Learnings

- No learnings are recorded until verified in a session.

## Session Log

| Date | Agents | Work Completed | Evidence | Next Step |
|------|--------|----------------|----------|-----------|
| 2026-11-22 | A4/A5/A6/A7 | Restored backend importability, isolated tests from the working DB, made frontend typecheck effective, unified the Vite/Vitest alias, and recorded the backend deferral | `python -c "import app.main"`, `pytest -q` (2 passed), `npm run typecheck`, `npm test` (3 passed), `npm run build`, `.agents/REQUIREMENTS.md` | Await a new `INPUT.md` request for frontend feature work or backend development |
