# Tâches asynchrones

## Infrastructure

- Redis sert de broker.
- Celery exécute les tâches longues.
- PostgreSQL conserve les états, résultats et métadonnées.

## Traitements concernés

- profiling de fichiers volumineux;
- nettoyage;
- persistance canonique;
- feature engineering;
- K-Means;
- entraînement de churn;
- prédiction par lots;
- SHAP;
- génération des recommandations.

## Contrat des tâches

Chaque tâche expose:

- identifiant;
- statut;
- progression lorsqu’elle est mesurable;
- dates de début et fin;
- détails d’erreur en cas d’échec.

Les tâches doivent être idempotentes ou retrouver un état sûr en cas de reprise.
