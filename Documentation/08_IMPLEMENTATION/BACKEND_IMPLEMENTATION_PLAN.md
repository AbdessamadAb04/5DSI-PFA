# Plan d’implémentation backend

## Ordre architecturale

Le backend doit être construit en conservant les dépendances suivantes:

```text
Core → Database → Auth/Workspaces → Import → Mapping
→ Validation → Cleaning → Canonical persistence
→ RFM → Segmentation/Churn → SHAP
→ BI → Recommendations → Tests
```

## Conventions imposées

- Pydantic pour les contrats HTTP;
- SQLAlchemy pour l’ORM;
- repositories pour les requêtes;
- services pour l’orchestration;
- workers pour les opérations longues;
- tests unitaires, intégration et e2e.

Cette page sert de résumé documentaire. Elle ne remplace pas l’exécution de code.
