# Authentification et autorisations

## Authentification

- inscription avec mot de passe haché;
- connexion avec JWT;
- récupération de l’utilisateur courant;
- validation du token pour les endpoints protégés.

## Workspaces

Un workspace représente l’environnement isolé dans lequel les imports, clients, analyses et recommandations sont conservés.

## Rôles

- **OWNER:** gestion complète du workspace.
- **ADMIN:** gestion opérationnelle et configuration.
- **MEMBER:** utilisation des fonctionnalités autorisées.

## Isolation

Chaque requête doit résoudre le workspace courant et filtrer toutes les données par cet identifiant. Aucun endpoint ne doit accepter un identifiant objet permettant de contourner cette isolation.
