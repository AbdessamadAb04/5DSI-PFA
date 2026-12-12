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

- `POST /workspaces/{workspace_id}/imports`
- `GET /workspaces/{workspace_id}/imports`
- `GET /workspaces/{workspace_id}/imports/{import_id}`
- `DELETE /workspaces/{workspace_id}/imports/{import_id}`
- `GET|POST /workspaces/{workspace_id}/imports/{import_id}/profile`
- `GET|PUT /workspaces/{workspace_id}/imports/{import_id}/mapping`
- `GET|POST /workspaces/{workspace_id}/imports/{import_id}/quality`
- `POST /workspaces/{workspace_id}/imports/{import_id}/validate`
- `POST /workspaces/{workspace_id}/imports/{import_id}/clean`
- `GET /workspaces/{workspace_id}/imports/{import_id}/execution`
- `POST /workspaces/{workspace_id}/imports/{import_id}/run`

La liste des imports retourne leur statut et leur phase de reprise (`map`, `validate`,
`quality`, `save` ou `done`) afin de permettre de reprendre un workflow interrompu.
Dans l’interface, le bouton de sortie retourne à cette liste sans supprimer l’import ni
son fichier source; le workflow peut être repris à la phase enregistrée.

Les anciennes routes `/imports...` restent temporairement disponibles avec un paramètre
`workspace_id` obligatoire et sont dépréciées. Elles appliquent les mêmes contrôles
d'appartenance et de rôle que les routes imbriquées.

La suppression d'un import retire son fichier source, ses artefacts de traitement et
son historique d'import. Les données canoniques déjà enregistrées dans le workspace
ne sont pas supprimées.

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
