# Nextlytics — Vue d’ensemble

## Vision

Nextlytics transforme des données transactionnelles dispersées en intelligence client actionnable. Contrairement à un CRM transactionnel classique, l’objectif principal est analytique: comprendre les comportements d’achat, identifier les segments, anticiper le départ des clients et aider à prioriser les actions commerciales.

## Ambition produit

- Réduire le travail manuel de préparation des données.
- Fournir une structure canonique même pour des fichiers source hétérogènes.
- Mesurer la qualité des données avant toute analyse.
- Produire des segments explicables et des probabilités de churn interprétables.
- Traduire les résultats analytiques en recommandations commerciales.
- Préserver l’historique des imports, des analyses et des modèles.

## Utilisateurs

- **Owner / administrateur:** configuration du workspace, gestion des accès et pilotage global.
- **Analyste métier:** import, mapping, validation, lancement des analyses et consultation des KPI.
- **Équipe commerciale:** consultation des segments, risques de churn et recommandations.

## Résultat attendu

Un utilisateur peut authentifier son espace, importer un CSV ou un Excel, confirmer le mapping proposé, obtenir un rapport de qualité, persister les données normalisées, lancer les analyses RFM/segmentation/churn et consulter un tableau de bord.

## Périmètre

Dans le périmètre initial:

- authentification JWT et workspaces;
- import CSV/Excel et profils de colonnes;
- mapping sémantique assisté;
- nettoyage, validation et persistance transactionnelle;
- RFM, K-Means, churn et SHAP;
- KPI agrégés et moteur de recommandations déterministe.

## Hors périmètre initial

- architecture microservices;
- intégrations CRM externes systématiques;
- décisions autonomes basées sur des modèles génératifs;
- entrepôt de données distribué;
- fonctionnalités CRM sans lien avec l’intelligence client.
