# Architecture des composants

## Organisation recommandée

- composants de mise en page;
- composants de formulaire;
- composants de fichiers/import;
- tableaux;
- filtres;
- cartes KPI;
- graphiques Recharts;
- vues segmentation/churn;
- vues explicabilité;
- vues recommandations.

Les composants de page orchestrent les appels API et délèguent la présentation aux composants spécialisés. Les types des réponses sont alignés avec les schémas backend.
