# Explicabilité des modèles

SHAP est utilisé pour expliquer les prédictions de churn réelles.

## Explications globales

- importance moyenne des features;
- direction générale de l’effet;
- modèle associé.

## Explications individuelles

Chaque prédiction peut contenir:

- la valeur SHAP de chaque feature;
- les facteurs qui augmentent le risque;
- les facteurs qui diminuent le risque;
- l’identifiant du client;
- la version du modèle.

Les valeurs présentées doivent provenir du modèle entraîné, pas de données simulées.
