# Stack technologique

| Domaine | Technologie |
|---|---|
| Frontend | React, TypeScript, Recharts |
| API | FastAPI |
| Validation | Pydantic v2 |
| ORM | SQLAlchemy 2 |
| Migrations | Alembic |
| Base de données | PostgreSQL |
| Traitement | Pandas, NumPy |
| ML | Scikit-learn |
| Modèle avancé | XGBoost |
| Explicabilité | SHAP |
| Artefacts | Joblib |
| Tâches longues | Celery |
| Broker | Redis |
| Tests | Pytest |
| API interactive | Swagger/OpenAPI |
| Conteneurisation | Docker |

## Décision architecturale

Dans la première version, les moteurs analytiques restent intégrés au backend FastAPI. Un microservice ML indépendant serait prématuré et augmenterait la complexité opérationnelle sans bénéfice proportionné.
