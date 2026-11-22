# Nextlytics backend

## Status

This backend is intentionally maintained as a structural scaffold. Feature development is deferred; the run and test commands below describe the intended local workflow rather than an actively developed product. The documentation under `../Documentation/` describes the target architecture, not the current implementation.

## Run locally

```bash
cd backend
python -m pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

Swagger: `http://localhost:8000/docs`

## Structure

The application is organized by responsibility:

- `app/core/`: configuration, persistence, security and shared exception types;
- `app/shared/`: reusable schemas and cross-cutting utilities;
- `app/modules/`: workflow phases for data ingestion, data engineering, AI prediction, business intelligence and recommendations;
- `app/modules/platform/`: supporting identity and workspace infrastructure;
- `app/api/v1/`: versioned HTTP adapters;
- `app/workers/`: background-task boundaries.

## Test

```bash
pytest -q
```

## Docker

```bash
docker compose up --build
```
