# Parcours utilisateurs

## Importer des données

1. L’utilisateur sélectionne un espace de travail.
2. Il téléverse un fichier CSV ou Excel.
3. Le système crée un batch d’import et conserve le fichier source.
4. Le profilage propose les types et champs candidats.
5. L’utilisateur confirme ou corrige le mapping.
6. Le système valide les données et produit un rapport de qualité.
7. Après nettoyage, les entités sont persistées dans PostgreSQL.

## Analyser les clients

1. L’utilisateur lance une analyse depuis un workspace.
2. Le backend extrait les transactions normalisées.
3. Les features RFM sont calculées.
4. La segmentation et/ou la prédiction de churn sont exécutées.
5. Les résultats sont associés à une exécution identifiable.
6. Le dashboard et les recommandations deviennent disponibles.

## Piloter les actions

1. L’utilisateur filtre les KPI par période ou segment.
2. Il consulte les clients à risque et les segments concernés.
3. Chaque recommandation présente les indicateurs qui la justifient.
4. L’utilisateur accepte, ignore ou termine la recommandation.
