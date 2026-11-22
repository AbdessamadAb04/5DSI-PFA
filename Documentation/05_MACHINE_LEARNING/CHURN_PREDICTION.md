# Prédiction du churn

## Définition initiale

Un client est considéré comme churned lorsqu’il n’effectue aucun achat qualifiant pendant une période configurable, initialement fixée à 90 jours après une date d’observation.

Les fenêtres temporelles doivent être construites sans utilisation d’informations futures.

## Modèles

- Random Forest comme modèle de référence;
- XGBoost comme alternative avancée.

Le modèle préféré doit être choisi sur des métriques comparables et conservé avec sa configuration.

## Sortie

Une prédiction contient au moins:

- probabilité de churn;
- niveau de risque;
- seuil utilisé;
- analyse associée;
- modèle utilisé.
