# Architecture Machine Learning

Les moteurs ML sont des modules Python internes au backend.

```mermaid
flowchart LR
    O[(Données normalisées)] --> FE[Feature Engineering]
    FE --> RFM[RFM]
    RFM --> SEG[Segmentation K-Means]
    FE --> CH[Churn]
    CH --> EV[Évaluation]
    EV --> SH[SHAP]
    SEG --> REC[Règles métier]
    SH --> REC
```

## Séparation des responsabilités

- segmentation et churn utilisent des pipelines distincts;
- les features ne sont pas confondues avec les objectifs analytiques;
- chaque exécution conserve sa date de référence et sa configuration;
- les modèles sont versionnés;
- les résultats restent reproductibles.
