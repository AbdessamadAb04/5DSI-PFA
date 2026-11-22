# Architecture fonctionnelle

```mermaid
flowchart LR
    ACCESS[Accès & workspaces]
    IMPORT[Import]
    MAP[Profiling & mapping]
    QUALITY[Validation & qualité]
    DATA[Données normalisées]
    ANALYSIS[RFM & ML]
    BI[Dashboard]
    ACTION[Recommandations]

    ACCESS --> IMPORT --> MAP --> QUALITY --> DATA
    DATA --> ANALYSIS --> BI
    ANALYSIS --> ACTION
    BI --> ACTION
```
