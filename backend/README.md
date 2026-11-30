# Nextlytics backend

## Status

The backend is a stabilized modular monolith, not a production-ready deployment. It has a working synchronous ETL engine, PostgreSQL persistence, workspace-scoped APIs, bounded upload validation, analytics lineage, and Alembic-managed schema changes.

The broader documentation under `../BlitzForce/documentation/` contains the target architecture. Celery, Redis, object storage, XGBoost, a full model registry, per-sheet mapping and microservices remain deferred.

## Run locally

```bash
cd backend
python -m pip install -r requirements.txt
copy .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

Swagger: `http://localhost:8000/docs`

Application startup does not create tables automatically. Set `CREATE_TABLES_ON_STARTUP=true` only for an isolated development convenience; the default is disabled. Tests create their own schema.

## Structure

- `app/core/`: configuration, database session and workspace role dependencies;
- `app/shared/`: reusable schemas and enums;
- `app/etl/`: the synchronous ETL lifecycle kernel and stage implementations;
- `app/modules/`: workflow modules and persistence services;
- `app/api/v1/`: versioned HTTP adapters;
- `migrations/`: authoritative Alembic schema history;
- `tests/`: backend test suite.

## API contract notes

### Import workflow

- `POST /api/v1/imports`: upload a `.csv` or `.xlsx` file. Requires `ADMIN` or `OWNER`.
- `GET /api/v1/imports/{id}`: read import metadata. Read-only.
- `GET /api/v1/imports/{id}/profile`: read the persisted profile snapshot. Read-only.
- `POST /api/v1/imports/{id}/profile`: compute the profile. Requires `ADMIN` or `OWNER`.
- `GET /api/v1/imports/{id}/mapping`: read mapping suggestions and the active confirmed mapping. Read-only.
- `PUT /api/v1/imports/{id}/mapping`: confirm a mapping while remaining in `AWAITING_MAPPING`. Requires `ADMIN` or `OWNER`.
- `GET /api/v1/imports/{id}/quality`: read the persisted quality snapshot. Read-only.
- `POST /api/v1/imports/{id}/quality`: compute quality. Requires `ADMIN` or `OWNER`.
- `POST /api/v1/imports/{id}/validate`: validate against the confirmed mapping fingerprint. Requires `ADMIN` or `OWNER`.
- `POST /api/v1/imports/{id}/clean`: persist canonical rows only after current successful validation. Requires `ADMIN` or `OWNER`.
- `GET /api/v1/imports/{id}/execution`: read the persisted lifecycle execution. Returns `404` if none exists. Read-only.
- `POST /api/v1/imports/{id}/run`: claim and run/resume the pipeline. Requires `ADMIN` or `OWNER`.

`MEMBER` can call GET endpoints but cannot mutate workspace data. All endpoints are workspace-scoped.

`ETLExecution.state` is authoritative; `ImportBatch.status` is derived from it. `READY_FOR_PERSISTENCE` is legacy-only and is no longer written. Canonical persistence requires a confirmed mapping and a validation report whose fingerprint still matches the active mapping.

### Analytics

- `POST /api/v1/analytics/runs`: create an analysis run. Requires `ADMIN` or `OWNER`.
- `GET /api/v1/analytics/churn`: list churn predictions with additive `experimental`, `calibrated` and `evaluation_status` metadata.
- `GET /api/v1/analytics/churn/{id}/explanation`: explain a prediction using the persisted fitted model and the run's configured `inactivity_days`.

Churn explanations are experimental and unvalidated. No performance metric is reported unless it was computed. SHAP does not retrain a model.

## Test

```bash
python -m pytest -q
```

## Docker

```bash
docker compose up --build
```

The Docker command runs `alembic upgrade head` before starting Uvicorn. Downgrade beyond `0002_etl_executions` is supported structurally but is not a safe rollback of normalized legacy status data.
