# Pipeline ML

```mermaid
flowchart LR
    DB[(Données normalisées)] --> FE[Feature engineering]
    FE --> RFM[RFM snapshot]
    RFM --> SEG[K-Means]
    FE --> TRAIN[Churn training]
    TRAIN --> MODELS[Random Forest / XGBoost]
    MODELS --> PRED[Probabilités]
    PRED --> SHAP[SHAP]
    SEG --> REC[Règles métier]
    SHAP --> REC
```
