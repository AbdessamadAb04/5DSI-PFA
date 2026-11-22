# Conception de la base de données

La base de données distingue les données opérationnelles des données analytiques.

## Données opérationnelles

- users;
- workspaces;
- workspace_members;
- customers;
- orders;
- order_items;
- products;
- import_batches;
- source_files;
- mapping_configs.

## Données analytiques

- analysis_runs;
- customer_feature_snapshots;
- ml_models;
- model_evaluations;
- customer_segments;
- customer_predictions;
- prediction_explanations;
- recommendations.

## Principes

- Les identifiants métier externes sont isolés par workspace.
- Les clés primaires utilisent idéalement des UUID.
- Les montants utilisent des types décimaux.
- Les timestamps sont associés aux créations et modifications.
- Chaque entité conserve sa relation au workspace.
- Les résultats analytiques sont liés à leur exécution.
- Les transactions protègent les imports critiques.
