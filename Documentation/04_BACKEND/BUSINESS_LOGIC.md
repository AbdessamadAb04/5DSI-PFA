# Logique métier

## Modèle canonique

Les données sources convergent vers:

- Customer;
- Order;
- OrderItem;
- Product.

## Règles critiques

- Ne pas fusionner automatiquement des clients sur simple similarité de nom.
- Utiliser les identifiants externes et les règles documentées.
- Conserver la provenance des imports.
- Ne pas insérer directement les colonnes brutes dans les tables métier.
- Appliquer les doublons et upserts par workspace.
- Rollback en cas d’échec transactionnel critique.

## Qualité et normalisation

Les règles de nettoyage doivent être configurables et traçables. Chaque modification conserve le nombre de lignes corrigées, supprimées, ignorées ou conservées.
