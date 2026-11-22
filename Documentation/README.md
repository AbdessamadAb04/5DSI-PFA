# Nextlytics

Nextlytics est une plateforme d’intelligence client destinée à transformer des données commerciales hétérogènes en informations exploitables pour les équipes métier.

## Finalité

Le produit couvre cinq grandes responsabilités:

1. ingérer des données CSV ou Excel;
2. les profiler, mapper, valider et normaliser;
3. conserver un modèle métier relationnel;
4. produire des analyses RFM, segmentations, prédictions de churn et explications;
5. présenter des KPI et recommandations compréhensibles.

## Navigation documentaire

- [Vue d’ensemble du projet](00_PROJECT_OVERVIEW.md)
- [Architecture fonctionnelle](01_FUNCTIONAL_ARCHITECTURE/SYSTEM_OVERVIEW.md)
- [Architecture système](02_SYSTEM_ARCHITECTURE/GLOBAL_ARCHITECTURE.md)
- [Base de données](03_DATABASE/DATABASE_DESIGN.md)
- [Backend](04_BACKEND/BACKEND_MODULES.md)
- [Machine Learning](05_MACHINE_LEARNING/ML_ARCHITECTURE.md)
- [Frontend](06_FRONTEND/FRONTEND_MODULES.md)
- [Diagrammes](07_VISUAL_DIAGRAMS/GLOBAL_SYSTEM_DIAGRAM.md)
- [Implémentation](08_IMPLEMENTATION/IMPLEMENTATION_ROADMAP.md)
- [Pilotage](09_PROJECT_MANAGEMENT/PROGRESS.md)

## Principes directeurs

- Le modèle canonique Customer / Order / OrderItem / Product reste indépendant des formats sources.
- Les fichiers originaux sont conservés sans modification.
- Les décisions humaines restent nécessaires pour la confirmation du mapping.
- Les opérations analytiques sont versionnées et reproductibles.
- Le ML reste intégré au backend FastAPI dans la première version.
- Le backend applique une isolation stricte par workspace.

## Statut d’implémentation

Le backend est volontairement maintenu comme une structure de référence: son développement fonctionnel est reporté. Les documents d’architecture décrivent la cible conceptuelle et non l’état actuel du code (SQLite et création directe des tables, analyses synchrones, aucun worker Celery actif).

Le frontend est une coquille: seule l’interface d’import de dataset est câblée; les autres modules restent des emplacements.
