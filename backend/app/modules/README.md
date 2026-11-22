# Nextlytics workflow phases

The backend domains are organized in this order:

1. `platform` — identity, workspaces and access boundaries;
2. `data_ingestion` — imports, file handling, profiling, schema detection, mapping and validation;
3. `data_engineering` — preparation, cleaning, normalization, deduplication and quality;
4. `canonical_data` — standardized customer, order, product and transaction entities;
5. `customer_intelligence` — aggregation, feature engineering and RFM;
6. `machine_learning` — segmentation, churn, evaluation, registry and explainability;
7. `business_intelligence` — KPIs, analytics, dashboards and recommendations.

The underscore names are intentional: they are valid Python package names corresponding to the documented hyphenated phase names.
