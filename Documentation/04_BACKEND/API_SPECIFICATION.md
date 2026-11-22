# Spécification API

Toutes les routes métier sont exposées sous `/api/v1`.

## Authentification

| Méthode | Endpoint | Objet |
|---|---|---|
| POST | `/auth/register` | Créer un utilisateur |
| POST | `/auth/login` | Obtenir un JWT |
| GET | `/auth/me` | Lire l’utilisateur courant |

## Workspaces

- `GET /workspaces`
- `POST /workspaces`
- `GET /workspaces/{workspace_id}`

## Imports

- `POST /imports`
- `GET /imports/{id}`
- `GET /imports/{id}/profile`
- `GET /imports/{id}/mapping`
- `PUT /imports/{id}/mapping`
- `POST /imports/{id}/validate`
- `POST /imports/{id}/clean`
- `GET /imports/{id}/quality`

## Analyses

- `POST /analytics/runs`
- `GET /analytics/runs/{id}`
- `GET /analytics/dashboard`
- `GET /analytics/segments`
- `GET /analytics/churn`
- `GET /analytics/churn/{prediction_id}/explanation`

## Recommandations

- `GET /recommendations`
- `PATCH /recommendations/{id}`

Les réponses d’erreur doivent être homogènes et les opérations longues doivent retourner un identifiant de tâche avec son état.
