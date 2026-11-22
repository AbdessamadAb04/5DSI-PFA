# Architecture backend

Le backend est une application FastAPI modulaire organisée en couches.

## Couches

1. **Core:** configuration, sécurité, base de données, exceptions et logging.
2. **API:** routes versionnées et dépendances HTTP.
3. **Schemas:** contrats Pydantic v2.
4. **Services:** orchestration métier.
5. **Repositories:** accès SQLAlchemy.
6. **Data processing:** lecture, profiling, mapping, nettoyage et qualité.
7. **ML:** features, segmentation, churn, évaluation et SHAP.
8. **Workers:** traitements asynchrones.

## Organisation physique

- `app/api/v1`
- `app/core`
- `app/models`
- `app/schemas`
- `app/repositories`
- `app/services`
- `app/data_processing`
- `app/ml`
- `app/workers`
- `app/utils`
- `alembic`
- `tests`
- `storage`

## Règles

- Une route ne contient pas de logique métier.
- Les services coordonnent les opérations.
- Les repositories isolent les requêtes SQL.
- Les modèles ORM sont distincts des schémas Pydantic.
- Les algorithmes ML ne dépendent pas de FastAPI.
- Toute ressource relève d’un workspace.
