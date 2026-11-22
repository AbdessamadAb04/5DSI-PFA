# Diagramme entité-relation

```mermaid
erDiagram
    WORKSPACE ||--o{ WORKSPACE_MEMBER : contains
    USER ||--o{ WORKSPACE_MEMBER : participates
    WORKSPACE ||--o{ IMPORT_BATCH : owns
    IMPORT_BATCH ||--o{ SOURCE_FILE : includes
    IMPORT_BATCH ||--o{ MAPPING_CONFIG : defines

    WORKSPACE ||--o{ CUSTOMER : owns
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--o{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : is_used_by

    WORKSPACE ||--o{ ANALYSIS_RUN : owns
    ANALYSIS_RUN ||--o{ CUSTOMER_FEATURE_SNAPSHOT : produces
    ANALYSIS_RUN ||--o{ CUSTOMER_SEGMENT : produces
    ANALYSIS_RUN ||--o{ CUSTOMER_PREDICTION : produces
    ML_MODEL ||--o{ MODEL_EVALUATION : has
    CUSTOMER_PREDICTION ||--o| PREDICTION_EXPLANATION : explains
    CUSTOMER ||--o{ RECOMMENDATION : receives
```
