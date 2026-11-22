# Modules backend

## Phases de travail

- `data_ingestion`: import, stockage, profilage, détection de schéma, mapping et validation initiale.
- `data_engineering`: préparation, nettoyage, normalisation, dédoublonnage et qualité.
- `canonical_data`: entités CRM standardisées et persistées.
- `customer_intelligence`: agrégations, features client et RFM.
- `machine_learning`: segmentation, churn, évaluation, registre et explicabilité.
- `business_intelligence`: KPI, analytics, dashboards et recommandations.

## Infrastructure de support

- `core`: configuration, sécurité, base de données, dépendances et erreurs;
- `shared`: schémas et services transverses;
- `platform`: identité et workspaces;
- `api/v1`: contrats HTTP versionnés;
- `workers`: tâches longues et pipelines.

## Responsabilités

Les modules ne doivent pas importer les routes d’autres modules. Les communications passent par les services et repositories. Les services peuvent dépendre de composants spécialisés, mais les composants data processing et ML restent indépendants du protocole HTTP.
