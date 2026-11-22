# Journal des décisions

## Nextlytics

Le projet adopte le nom Nextlytics.

## Architecture

- FastAPI reste le backend principal.
- PostgreSQL conserve les données opérationnelles et analytiques.
- Les moteurs ML restent internes au backend dans la première version.
- Redis/Celery sont utilisés pour les traitements longs.
- K-Means est retenu pour la segmentation.
- Random Forest sert de baseline au churn, XGBoost comme alternative.
- SHAP fournit les explications.
- Les recommandations initiales utilisent des règles déterministes.
- L’isolation des données est garantie par workspace.
