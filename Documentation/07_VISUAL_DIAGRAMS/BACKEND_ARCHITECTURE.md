# Diagramme backend

```mermaid
flowchart TD
    ROUTES[Routes FastAPI] --> SCHEMAS[Schémas Pydantic]
    ROUTES --> SERVICES[Services]
    SERVICES --> REPOS[Repositories]
    SERVICES --> PROCESSING[Data processing]
    SERVICES --> ML[ML engines]
    REPOS --> DB[(PostgreSQL)]
    PROCESSING --> STORAGE[(Storage)]
    ML --> ARTIFACTS[(Model artifacts)]
    WORKERS[Celery] --> PROCESSING
    WORKERS --> ML
```
