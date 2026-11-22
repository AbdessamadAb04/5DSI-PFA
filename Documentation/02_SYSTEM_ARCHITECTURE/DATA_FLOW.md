# Flux de données

## Flux d’import

```mermaid
sequenceDiagram
    participant U as Utilisateur
    participant API as FastAPI
    participant P as Pipeline
    participant DB as PostgreSQL
    U->>API: Téléversement CSV/Excel
    API->>P: Créer ImportBatch
    P->>P: Profiler les colonnes
    P->>U: Proposer le mapping
    U->>API: Confirmer le mapping
    API->>P: Valider, nettoyer, mesurer
    P->>DB: Persister transactionnellement
```

## Flux analytique

```mermaid
flowchart LR
    DB[(PostgreSQL)] --> EX[Extraction]
    EX --> FE[Feature engineering]
    FE --> SEG[K-Means]
    FE --> CH[Churn model]
    CH --> SH[SHAP]
    SEG --> BI[BI]
    SH --> REC[Règles métier]
    REC --> API[API REST]
```
