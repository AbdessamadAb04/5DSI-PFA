# Pipeline de données

```mermaid
flowchart LR
    SOURCE[CSV / Excel] --> INGEST[Ingestion]
    INGEST --> PROFILE[Profilage]
    PROFILE --> MAP[Mapping confirmé]
    MAP --> VALIDATE[Validation]
    VALIDATE --> CLEAN[Nettoyage]
    CLEAN --> QUALITY[Qualité]
    QUALITY --> PERSIST[PostgreSQL]
```
