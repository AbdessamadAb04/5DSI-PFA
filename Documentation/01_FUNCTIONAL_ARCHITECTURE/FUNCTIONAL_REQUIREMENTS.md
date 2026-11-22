# Exigences fonctionnelles

## Gestion des accès

- L’inscription, la connexion et la récupération du profil sont obligatoires.
- Les ressources appartiennent à un workspace.
- Les rôles OWNER, ADMIN et MEMBER contrôlent les opérations autorisées.

## Importation

- Le système accepte les fichiers CSV et Excel.
- Il valide l’extension, le type MIME, la taille et la lisibilité.
- Il conserve le fichier original.
- Il prend en charge plusieurs feuilles Excel.
- Il crée une opération traçable portant un état.

## Mapping et validation

- Le système propose des correspondances entre colonnes sources et champs canoniques.
- Chaque proposition peut comporter une confiance et une justification.
- Une personne doit confirmer ou modifier le mapping lorsque nécessaire.
- Les champs obligatoires, types, identifiants et relations sont vérifiés.

## Qualité

- Les dimensions completeness, uniqueness, validity et consistency sont mesurées.
- Les problèmes contiennent une sévérité, un nombre d’enregistrements concernés et une correction suggérée.
- Le score et ses règles de calcul sont documentés.

## Analyses

- RFM est calculé avec une date de référence configurable.
- K-Means produit des métriques, des profils de clusters et des affectations.
- Le churn utilise une cible explicite, une séparation temporelle lorsque possible et plusieurs métriques.
- SHAP explique les contributions aux prédictions du modèle réellement entraîné.

## Exposition métier

- Les KPI sont calculés côté backend.
- Les réponses dashboard sont structurées pour le frontend.
- Chaque recommandation contient sa preuve métier, sa priorité et son statut.
