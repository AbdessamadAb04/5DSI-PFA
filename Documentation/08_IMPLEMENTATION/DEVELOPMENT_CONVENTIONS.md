# Conventions de développement

- Python 3.11+;
- annotations de types;
- schémas Pydantic séparés des modèles SQLAlchemy;
- noms cohérents pour les modules et entités;
- injections de dépendances FastAPI;
- logging structuré;
- gestion centralisée des exceptions;
- aucune logique métier dans les routes;
- aucune duplication de règles entre services;
- migrations Alembic pour toute évolution du schéma;
- variables d’environnement externalisées.
