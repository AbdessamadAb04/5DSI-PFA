# Diagramme global du système

```mermaid
flowchart TB
    subgraph Experience
        UI[React / TypeScript]
    end
    subgraph Application
        API[FastAPI REST]
        SVC[Services]
        PROC[Data processing]
        ML[Moteurs ML]
    end
    subgraph Persistance
        DB[(PostgreSQL)]
        FILES[(Fichiers)]
        MODELS[(Artefacts ML)]
    end
    subgraph Asynchrone
        REDIS[(Redis)]
        CELERY[Celery workers]
    end
    UI --> API
    API --> SVC
    SVC --> PROC
    SVC --> ML
    SVC --> DB
    PROC --> FILES
    ML --> MODELS
    API --> REDIS
    REDIS --> CELERY
    CELERY --> PROC
    CELERY --> ML
```
