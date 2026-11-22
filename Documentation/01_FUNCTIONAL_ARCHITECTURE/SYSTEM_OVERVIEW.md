# Architecture fonctionnelle — Vue système

Nextlytics suit un parcours fonctionnel en quatre axes.

```mermaid
flowchart LR
    U[Utilisateur] --> I[Ingestion]
    I --> P[Profilage et mapping]
    P --> Q[Validation et qualité]
    Q --> D[Données métier normalisées]
    D --> A[RFM, segmentation, churn]
    A --> B[Dashboard et recommandations]
    B --> U
```

## Axes fonctionnels

1. **Application et accès:** utilisateurs, workspaces, membres et rôles.
2. **Préparation des données:** fichiers, mapping, validation, nettoyage et qualité.
3. **Intelligence client:** features, segments, prédictions, explications et recommandations.
4. **Pilotage:** indicateurs agrégés, filtres, tendances et actions commerciales.

## Cycle principal

L’utilisateur téléverse des données, confirme la correspondance des colonnes avec le modèle canonique, vérifie les anomalies et valide l’import. Les données normalisées alimentent ensuite les analyses. Chaque analyse conserve sa configuration, ses résultats et les modèles associés.
