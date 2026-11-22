# Architecture frontend

Le frontend est une application React/TypeScript qui exploite les réponses REST structurées du backend.

## Zones principales

- importation et suivi des fichiers;
- assistant de mapping;
- rapports de validation et qualité;
- vue des clients et commandes;
- tableau de bord BI;
- segmentation;
- risque de churn;
- explications SHAP;
- recommandations.

## Contraintes

- les agrégations sont réalisées côté backend;
- les graphiques Recharts reçoivent des structures JSON prêtes à afficher;
- les opérations longues utilisent l’identifiant de tâche et le statut;
- les erreurs API utilisent un format uniforme;
- les filtres temporels et de segment sont transmis explicitement.
