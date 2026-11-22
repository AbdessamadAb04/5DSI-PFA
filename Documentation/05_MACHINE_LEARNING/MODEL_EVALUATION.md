# Évaluation des modèles

## Segmentation

- Inertia;
- Elbow;
- Silhouette Score;
- taille et profil des clusters.

## Churn

- Precision;
- Recall;
- F1-score;
- ROC-AUC;
- PR-AUC;
- matrice de confusion;
- calibration lorsque nécessaire.

## Principes

- ne pas utiliser l’accuracy seule dans une classe déséquilibrée;
- conserver les métriques par exécution;
- comparer les modèles sur une séparation temporelle lorsque les données le permettent;
- indiquer explicitement les données insuffisantes;
- ne jamais fabriquer de prédiction ou métrique.
