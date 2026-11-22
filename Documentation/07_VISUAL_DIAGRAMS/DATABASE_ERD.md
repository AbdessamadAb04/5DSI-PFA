# ERD simplifié

Voir [Entity Relationship Diagram](../03_DATABASE/ENTITY_RELATIONSHIP_DIAGRAM.md) pour le détail.

```mermaid
erDiagram
    WORKSPACE ||--o{ CUSTOMER : owns
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--o{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : referenced_by
    WORKSPACE ||--o{ ANALYSIS_RUN : owns
    ANALYSIS_RUN ||--o{ CUSTOMER_FEATURE_SNAPSHOT : generates
    ANALYSIS_RUN ||--o{ CUSTOMER_SEGMENT : generates
    ANALYSIS_RUN ||--o{ CUSTOMER_PREDICTION : generates
```
