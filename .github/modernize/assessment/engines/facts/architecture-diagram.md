# Architecture Diagram

This view reflects the current Nextlytics prototype. The import ETL runs synchronously in the FastAPI process; Redis, Celery, and object storage are not part of the implemented runtime.

## Application Architecture

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart TD
    subgraph Client["Client Layer"]
        Browser["Web Browser"]
    end
    subgraph Frontend["Frontend Layer"]
        React["React 19 and React Router"]
        Vite["Vite 6 build tooling"]
    end
    subgraph Backend["Backend Layer"]
        API["FastAPI REST API"]
        Auth["JWT and workspace access"]
        ImportFlow["Import API and services"]
        ETL["Synchronous ETL lifecycle"]
        Analytics["RFM and analytics services"]
        ML["Scikit-learn and SHAP"]
    end
    subgraph Persistence["Persistence Layer"]
        SQLAlchemy["SQLAlchemy ORM"]
        Postgres[("PostgreSQL")]
        FileStore[("Local file storage")]
    end

    Browser -->|"uses"| React
    Vite -.->|"builds frontend assets"| React
    React -->|"HTTPS or HTTP JSON and multipart"| API
    API -->|"authenticates and scopes"| Auth
    API -->|"dispatches import operations"| ImportFlow
    ImportFlow -->|"runs in request process"| ETL
    API -->|"runs analytics operations"| Analytics
    ETL -->|"reads and writes Parquet artifacts"| FileStore
    ETL -->|"loads canonical records"| SQLAlchemy
    Analytics -->|"reads and writes analysis data"| SQLAlchemy
    SQLAlchemy -->|"SQL transactions"| Postgres
    Analytics -->|"computes features and predictions"| ML
```

### Technology Stack Summary

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| Frontend | React, React DOM | 19.x | User interface and import workspace |
| Frontend | TypeScript | 5.7.x range | Typed frontend implementation |
| Frontend tooling | Vite, React Router | 6.x, 7.x | Development/build and client navigation |
| API | FastAPI, Pydantic | FastAPI 0.115+ range | Versioned REST API and request validation |
| Processing | Polars, DuckDB, OpenPyXL | Polars 1.x, DuckDB 1.x, OpenPyXL 3.x | CSV/XLSX extraction, Parquet staging, profiling and validation |
| Data access | SQLAlchemy, Alembic | SQLAlchemy 2.x, Alembic 1.x | ORM persistence and database migrations |
| Database | PostgreSQL | Not pinned in application configuration | Workspace, import, canonical and analysis data |
| Analytics | NumPy, scikit-learn, SHAP, joblib | Version ranges in `backend/requirements.txt` | RFM, clustering, experimental churn and explanations |

### Data Storage & External Services

PostgreSQL stores users, workspaces, import lifecycle metadata, canonical CRM entities, and analysis results. Original uploads and derived Parquet/model artifacts use a configurable local filesystem directory. Redis, Celery, and external object storage are described as future infrastructure rather than current runtime dependencies; the import pipeline is synchronous.

### Key Architectural Decisions

- The backend is a modular monolith with FastAPI adapters and a synchronous ETL lifecycle kernel.
- Imports are workspace-scoped; persistence is gated by a confirmed mapping and a current successful validation report.
- Canonical customer and order entities are separated from source file formats; analytics are marked experimental and unvalidated.

## Component Relationships

<!-- mermaid-checked: no \n, no em-dash/en-dash, no {} in labels, subgraphs are id["label"], arrows are -->|"label"|, all subgraphs closed by end, ids unique -->
```mermaid
flowchart LR
    subgraph Presentation["Presentation"]
        cpBrowser["Browser"]
        cpImportUI["React import workspace"]
    end
    subgraph HTTP["HTTP and access"]
        cpImportsAPI["FastAPI imports routes"]
        cpAnalyticsAPI["FastAPI analytics routes"]
        cpAuth["JWT and workspace dependencies"]
    end
    subgraph Workflow["Workflow and processing"]
        cpImportService["Import service"]
        cpFileService["File validation and storage"]
        cpETL["ETL pipeline kernel"]
        cpIngestion["Ingestion module adapters"]
        cpTransform["Extract transform and load"]
        cpAnalytics["Analytics service"]
        cpRecommendations["Recommendation rules"]
    end
    subgraph DataLayer["Persistence"]
        cpModels["SQLAlchemy models"]
        cpDatabase[("PostgreSQL")]
        cpArtifacts[("Local artifacts")]
    end

    cpBrowser -->|"renders"| cpImportUI
    cpImportUI -->|"REST requests"| cpImportsAPI
    cpImportsAPI -->|"checks roles and workspace"| cpAuth
    cpAnalyticsAPI -->|"checks roles and workspace"| cpAuth
    cpImportsAPI -->|"uploads file"| cpImportService
    cpImportService -->|"validates and stores raw bytes"| cpFileService
    cpImportService -->|"creates import records"| cpModels
    cpImportsAPI -->|"runs stages synchronously"| cpETL
    cpAnalyticsAPI -->|"runs analysis requests"| cpAnalytics
    cpETL -->|"delegates extraction and profiling"| cpIngestion
    cpETL -->|"prepares and persists data"| cpTransform
    cpETL -->|"reads and writes stage artifacts"| cpArtifacts
    cpTransform -->|"uses canonical entities"| cpModels
    cpAnalytics -->|"loads canonical and analysis records"| cpModels
    cpAnalytics -->|"generates business actions"| cpRecommendations
    cpRecommendations -->|"stores recommendation records"| cpModels
    cpModels -->|"ORM transactions"| cpDatabase
```

### Component Inventory

| Component | Layer | Type | Responsibility |
|---|---|---|---|
| React import workspace | Presentation | React page | Uploads datasets and guides mapping, validation, and persistence |
| FastAPI imports routes | HTTP and access | API router | Exposes workspace-scoped import operations |
| FastAPI analytics routes | HTTP and access | API router | Exposes workspace-scoped analysis and results endpoints |
| JWT and workspace dependencies | HTTP and access | Dependencies | Authenticates users and enforces workspace roles |
| Import service | Workflow | Service | Creates import batch and source file records |
| File validation and storage | Workflow | Service | Enforces upload policy and stores original file bytes |
| ETL pipeline kernel | Workflow | Orchestrator | Tracks states, stages, reports, retries, and validation gates |
| Ingestion module adapters | Workflow | Module services | Exposes extraction, profiling, mapping, and validation functions |
| Extract transform and load | Workflow | ETL stages | Reads CSV/XLSX, stages Parquet, prepares data, and persists canonical records |
| Analytics service | Workflow | Service | Builds RFM features, segments customers, and creates experimental churn predictions |
| Recommendation rules | Workflow | Domain service | Generates deterministic recommendations from features and risk |
| SQLAlchemy models | Persistence | ORM | Maps workspace, import, canonical, and analytics data |
| PostgreSQL | Persistence | Relational database | Stores durable application and business records |
| Local artifacts | Persistence | Filesystem | Stores raw uploads and derived Parquet/model files |
