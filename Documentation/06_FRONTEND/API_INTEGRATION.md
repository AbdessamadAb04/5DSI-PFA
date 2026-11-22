# Intégration API

Le frontend utilise des clients REST typés pour les endpoints `/api/v1`.

## Règles

- validation locale légère mais validation serveur obligatoire;
- gestion centralisée des erreurs;
- jointure par identifiants, sans reconstruction de la logique métier;
- rafraîchissement du statut pour les tâches longues;
- filtres et pagination transmis explicitement;
- aucun objet Python ou modèle interne exposé.
