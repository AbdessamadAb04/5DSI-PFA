# Segmentation client

## Algorithme

La segmentation principale utilise K-Means.

Étapes:

1. chargement des feature snapshots;
2. sélection des variables;
3. traitement des valeurs manquantes;
4. normalisation;
5. recherche d’un nombre pertinent de clusters;
6. entraînement;
7. calcul des métriques;
8. profilage des clusters;
9. attribution de labels métier.

## Métriques

- Inertia;
- Elbow analysis;
- Silhouette Score.

## Labels possibles

Champions, Loyal Customers, Potential Loyalists, New Customers, At Risk et Hibernating.

Les labels doivent être dérivés du profil des clusters, pas du numéro arbitraire du cluster.
