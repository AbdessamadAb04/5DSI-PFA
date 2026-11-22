# Architecture globale

```mermaid
flowchart TD
    FE[React + TypeScript] -->|HTTP JSON| API[FastAPI]
    API --> S[Services métier]
    S --> DP[Data processing]
    S --> ML[Moteurs ML]
    S --> R[Repositories]
    R --> DB[(PostgreSQL)]
    DP --> FS[(Stockage des fichiers)]
    ML --> MA[(Artefacts ML)]
    W[Celery workers] --> DP
    W --> ML
    REDIS[(Redis)] --> W
```

## Séparation des responsabilités

- Le frontend présente les interactions et visualisations.
- Les routes FastAPI valident les contrats HTTP.
- Les services orchestrent les opérations métier.
- Les composants data processing transforment les données.
- Les moteurs ML restent indépendants des requêtes HTTP.
- Les repositories encapsulent SQLAlchemy.
- PostgreSQL conserve les données opérationnelles et analytiques.
- Redis/Celery exécutent les traitements longs.
