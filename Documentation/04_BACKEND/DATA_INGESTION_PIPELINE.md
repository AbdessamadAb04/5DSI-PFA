# Pipeline d’ingestion

1. Réception du fichier.
2. Validation de l’extension, du MIME, de la taille et du contenu.
3. Création d’un ImportBatch.
4. Stockage sécurisé du fichier original.
5. Détection des feuilles Excel.
6. Lecture dans des structures tabulaires.
7. Génération du profil de colonnes.
8. Retour d’un statut et d’un identifiant d’opération.

## États

`UPLOADED → PROFILING → MAPPING_REQUIRED → VALIDATING → CLEANING → READY → COMPLETED`

Les états alternatifs sont `FAILED` et `CANCELLED`.

## Garanties

- le fichier brut n’est jamais modifié;
- les transformations produisent des données dérivées;
- les gros fichiers sont lus efficacement;
- les erreurs de lecture sont explicites;
- chaque feuille peut posséder sa propre configuration de mapping.
