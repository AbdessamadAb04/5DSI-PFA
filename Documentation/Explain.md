# Phase 1 — Comprendre l’ingestion des données

## Objectif

La Phase 1 transforme un fichier CSV ou Excel en données CRM normalisées et fiables.

```text
CSV / Excel
  -> import
  -> profilage
  -> mapping
  -> validation
  -> nettoyage
  -> PostgreSQL
```

Elle est la base de tout le reste du projet. Les résultats ML ne sont fiables que si les données sources ont été comprises et validées.

## Résultat attendu

À la fin de cette phase, Nextlytics doit connaître:

- quels clients existent;
- quelles commandes ont été réalisées;
- quels produits ont été achetés;
- les montants et dates associés;
- la qualité et les problèmes des données.

Les noms arbitraires du fichier source sont convertis vers le modèle canonique:

```text
Customer
Order
OrderItem
Product
```

## Les quatre étapes

### 1. Data Import

Le backend reçoit le fichier via FastAPI.

Il vérifie:

- l’extension `.csv`, `.xlsx` ou `.xls`;
- la taille;
- le contenu lisible;
- l’utilisateur et le workspace.

Le fichier original est conservé sans modification dans le stockage.

Technologies:

- FastAPI pour l’upload;
- Pandas/OpenPyXL pour lire les fichiers;
- PostgreSQL pour conserver les métadonnées.

### 2. Data Profiling

Le backend examine chaque colonne:

- type détecté;
- valeurs manquantes;
- nombre de valeurs uniques;
- exemples de valeurs;
- correspondance métier suggérée.

Exemple:

```text
Invoice Date -> date -> Order.order_date
Total TTC    -> montant -> Order.total_amount
Client ID    -> identifiant -> Customer.external_id
SKU          -> chaîne -> Product.sku
```

Technologies:

- Pandas;
- NumPy;
- règles déterministes Python.

Le profiling propose une réponse, mais ne confirme pas définitivement les données.

### 3. Column Mapping

Le backend associe les colonnes du fichier aux champs du modèle Nextlytics.

Exemple:

| Source | Champ Nextlytics |
|---|---|
| Client ID | customer_external_id |
| Nom Client | name |
| Date Facture | order_date |
| Montant TTC | total_amount |
| Code Article | sku |

Le mapping peut être automatique, mais l’utilisateur doit pouvoir:

- accepter une suggestion;
- modifier une correspondance;
- ignorer une colonne;
- résoudre une ambiguïté.

La configuration validée est conservée dans `MappingConfig`.

### 4. Data Validation

Le backend vérifie les données avant leur insertion.

Exemples d’erreurs:

- identifiant client absent;
- date invalide;
- montant invalide;
- commande liée à un client inconnu;
- doublons.

Les problèmes peuvent être:

- **ERROR**: bloquant;
- **WARNING**: autorisé avec avertissement;
- **INFO**: informatif.

## Cycle de vie d’un import

```text
UPLOADED
  -> PROFILING
  -> MAPPING_REQUIRED
  -> VALIDATING
  -> CLEANING
  -> READY
  -> COMPLETED
```

Alternatives:

```text
FAILED
CANCELLED
```

Chaque import possède donc un statut que le frontend peut afficher.

## Architecture backend

```text
Route FastAPI
    -> Service métier
    -> Data Processing
    -> Repository
    -> PostgreSQL
```

### Route

Recevoir la requête HTTP et retourner une réponse.

### Service

Orchestrer l’import, le mapping, la validation et les états.

### Data Processing

Lire les fichiers, profiler les colonnes et transformer les valeurs.

### Repository

Exécuter les opérations SQLAlchemy et appliquer l’isolation par workspace.

## Technologies principales

| Technologie | Rôle |
|---|---|
| React | Interface d’import et mapping |
| FastAPI | API REST |
| Pydantic | Validation des entrées/sorties |
| Pandas | Lecture et transformation des données |
| OpenPyXL | Lecture des fichiers Excel |
| SQLAlchemy | Accès à PostgreSQL |
| PostgreSQL | Stockage persistant |
| Alembic | Gestion des migrations |
| Redis/Celery | Traitements longs |
| Pytest | Tests |

## Isolation des données

Tous les imports, clients, commandes et produits appartiennent à un workspace.

Chaque requête doit vérifier:

```text
utilisateur
  -> membre du workspace
  -> accès autorisé
  -> données filtrées par workspace_id
```

Les identifiants externes ne sont uniques que dans leur workspace.

## Exemple concret

Fichier reçu:

```text
Client ID | Nom | Date Facture | Montant
C100      | Alice | 2025-10-12 | 250
```

Résultat:

```text
Customer.external_id = C100
Customer.name = Alice
Order.order_date = 2025-10-12
Order.total_amount = 250
```

Le système conserve aussi:

- le fichier original;
- le mapping utilisé;
- les anomalies;
- les étapes réalisées;
- l’import final.

## Persistance sécurisée

La Phase 1 insère les données dans une transaction:

```text
Client
  -> Commande
  -> Produit
  -> Ligne de commande
```

En cas d’erreur bloquante:

```text
ROLLBACK
  -> aucune donnée partielle
  -> ImportBatch.status = FAILED
```

## Décisions humaines importantes

L’agent ne doit pas deviner automatiquement:

- quelle colonne représente un client;
- si une valeur doit être supprimée;
- si deux noms représentent le même client;
- si une relation est valide;
- si deux fichiers sont compatibles.

Principe:

```text
Proposer -> Expliquer -> Confirmer -> Persister
```

## Critères de fin

La Phase 1 est terminée lorsque:

1. un CSV ou Excel peut être envoyé;
2. le fichier brut reste intact;
3. les colonnes sont profilées;
4. le mapping est proposé;
5. l’utilisateur peut corriger le mapping;
6. les erreurs bloquantes sont détectées;
7. les données valides sont persistées;
8. chaque import possède un état;
9. les données restent isolées par workspace;
10. les fonctions peuvent être testées séparément.

## Architecture des dossiers du backend

```text
backend/
├── app/
│   ├── main.py
│   ├── core/
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── dependencies.py
│   │   ├── exceptions.py
│   │   └── security.py
│   ├── api/
│   │   ├── router.py
│   │   └── v1/
│   │       ├── auth.py
│   │       ├── workspaces.py
│   │       ├── imports.py
│   │       ├── analytics.py
│   │       └── recommendations.py
│   ├── modules/
│   │   ├── platform/
│   │   │   ├── identity/
│   │   │   │   ├── models/
│   │   │   │   ├── schemas/
│   │   │   │   └── services/
│   │   │   └── workspaces/
│   │   │       ├── models/
│   │   │       ├── repositories/
│   │   │       ├── schemas/
│   │   │       └── services/
│   │   ├── data_ingestion/
│   │   │   ├── data_import/
│   │   │   ├── data_profiling/
│   │   │   ├── schema_detection/
│   │   │   ├── column_mapping/
│   │   │   ├── import_validation/
│   │   │   └── file_management/
│   │   ├── data_engineering/
│   │   │   ├── data_preparation/
│   │   │   ├── data_cleaning/
│   │   │   ├── data_normalization/
│   │   │   ├── data_deduplication/
│   │   │   ├── data_quality/
│   │   │   └── canonical_data/
│   │   │       ├── entities/
│   │   │       ├── models/
│   │   │       ├── schemas/
│   │   │       ├── repositories/
│   │   │       └── services/
│   │   ├── ai_prediction/
│   │   │   ├── customer_intelligence/
│   │   │   │   ├── aggregation/
│   │   │   │   ├── feature_engineering/
│   │   │   │   ├── rfm/
│   │   │   │   └── services/
│   │   │   └── machine_learning/
│   │   │       ├── churn_prediction/
│   │   │       ├── segmentation/
│   │   │       ├── explainability/
│   │   │       ├── model_evaluation/
│   │   │       └── model_registry/
│   │   ├── business_intelligence/
│   │   │   ├── analytics/
│   │   │   ├── dashboards/
│   │   │   ├── kpis/
│   │   │   └── recommendations/
│   │   └── recommendations/
│   ├── shared/
│   │   ├── schemas/
│   │   ├── enums/
│   │   ├── services/
│   │   └── utils/
│   └── workers/
├── tests/
├── storage/
├── requirements.txt
├── .env.example
├── pytest.ini
├── Dockerfile
└── docker-compose.yml
```

### Rôle des dossiers

| Dossier | Rôle |
|---|---|
| `app/core/` | Configuration, base de données, sécurité et dépendances partagées |
| `app/api/v1/` | Adaptateurs HTTP versionnés (auth, workspaces, imports, analytics, recommandations) |
| `app/modules/platform/` | Identité, workspaces et frontières d’accès |
| `app/modules/data_ingestion/` | Import, profilage, détection de schéma, mapping, validation et gestion de fichiers |
| `app/modules/data_engineering/` | Préparation, nettoyage, normalisation, déduplication, qualité et modèle canonique |
| `app/modules/ai_prediction/` | RFM, segmentation, churn, explicabilité et registre des modèles |
| `app/modules/business_intelligence/` | KPI, analytics et dashboards |
| `app/modules/recommendations/` | Règles d’action, priorités et statuts |
| `app/shared/` | Schémas Pydantic et utilitaires transverses |
| `app/workers/` | Frontière des tâches asynchrones |
| `tests/` | Tests du backend |
| `storage/` | Fichiers originaux importés |
