# Progrès

## Statut documentaire

- architecture modulaire définie;
- modules fonctionnels décrits;
- architecture backend définie;
- modèle de données présenté;
- pipeline ML documenté;
- parcours frontend décrit;
- diagrammes techniques disponibles.

## Statut d’exécution

L’état du code source n’est pas modifié par ce dossier documentaire. Toute progression d’implémentation doit être enregistrée après les travaux réels correspondants.

## Phase 2 — Data engineering

### Réalisé

- `data_cleaning`: suppression des espaces, valeurs vides → null, conversion des champs numériques, suppression des lignes strictement identiques. Rapport par feuille (`rows_in`, `rows_out`, `duplicates_removed`, `trimmed`, `blank_to_null`, `invalid_to_null`).
- `data_normalization`: emails en minuscules, téléphones réduits aux chiffres (avec `+` initial), statuts de commande unifiés (`PENDING`, `PROCESSING`, `SHIPPED`, `COMPLETED`, `CANCELLED`, `REFUNDED`, `RETURNED`, synonymes anglais et français), noms en casse titre, dates acceptées aux formats `YYYY-MM-DD`, `DD/MM/YYYY` et `DD-MM-YYYY`. Règles configurables via `NormalizationConfig`; rapport `changed` / `failed` par règle.
- `data_deduplication`: une ligne par clé métier (`order_external_id` + `product_external_id`, sinon `sku`), en conservant la ligne la plus complète. Les clients partageant un email avec des `customer_external_id` différents sont signalés, jamais fusionnés. Rapport `kept`, `removed`, `unkeyed`, `flagged` et `conflicts`.
- Conflits de doublons: quand une ligne supprimée diffère de la ligne conservée sur `quantity`, `unit_price` ou `total_amount`, le groupe est compté dans `conflicts` (20 exemples au plus dans le rapport). La ligne conservée reste la même; la perte n’est simplement plus silencieuse.
- `data_preparation`: enchaîne nettoyage → normalisation → dédoublonnage pour chaque feuille et écrit les artefacts `validated` et `prepared`. Les rapports sont stockés dans `execution.reports` sous `cleaning`, `normalization` et `deduplication`.
- Contrôles au niveau du classeur (`reports.deduplication.workbook`): les clés métier présentes dans plusieurs feuilles sont comptées (`cross_sheet_duplicates`, 20 exemples au plus), et les clients qui partagent un email avec des identifiants différents sont signalés même s’ils se trouvent dans des feuilles différentes. Ce contrôle produit un rapport uniquement: rien n’est supprimé ni fusionné.
- Qualité: l’unicité est mesurée sur la clé métier et non plus sur les valeurs répétées de chaque colonne. Le score est aussi recalculé sur les données préparées et stocké dans `reports.quality_prepared`, à côté du score brut `reports.quality`.
- Paramètres de préparation par workspace: colonne `workspaces.preparation_settings` (JSONB, migration `0005_workspace_preparation_settings`), lue par le pipeline à chaque import. API: `GET /workspaces/{id}/preparation-settings` (membres) et `PUT` (administrateurs). Paramètres: synonymes de statut supplémentaires, nombre minimal de chiffres d’un téléphone, casse titre pour les noms en casse mixte, indicatif pays (`phone_country_code`).
- Téléphones internationaux: avec un indicatif pays configuré (par exemple `212`), `0612345678` devient `+212612345678` et `00…` devient `+…`. Sans indicatif, le comportement reste celui d’avant.
- Un changement de mapping efface aussi les rapports de préparation de l’exécution précédente, pour ne pas afficher de chiffres obsolètes.
- La validation accepte les mêmes formats de date que la normalisation.
- Extraction CSV: une colonne de chiffres écrite avec un zéro initial (téléphones `0612345678`, codes postaux `01234`) est lue comme texte, ce qui conserve le zéro. Les autres colonnes gardent le type détecté. Les cellules texte d’un fichier Excel conservaient déjà le zéro.
- Frontend: panneau « Data preparation » dans l’assistant d’import. Il affiche les compteurs de chaque étape, la qualité avant → après préparation, les exemples de conflits (valeur conservée, valeurs supprimées), les clés répétées entre feuilles et la liste des clients signalés, en lecture seule et sans bouton de fusion. Les imports plus anciens, sans ces rapports, affichent un message d’attente.
- Exécution sur les fichiers de `samples/`: `crm_clean.csv` et `crm_clean.xlsx` sont chargés (60 commandes, 24 clients, 15 produits, qualité 100 avant et après); `crm_dirty.csv` et `crm_dirty.xlsx` sont bloqués par la validation, comme attendu. Préparation seule sur `crm_dirty.csv`: 4 doublons supprimés, 4 emails invalides et 3 dates illisibles signalés, qualité 95,07 → 99,52.
- Vérification visuelle du panneau dans un navigateur sur un import de démonstration: toutes les sections s’affichent, aucune erreur dans la console.
- Tests: `test_data_cleaning.py`, `test_data_normalization.py`, `test_data_deduplication.py`, `test_data_preparation.py`, `test_preparation_settings.py`, nouveaux cas dans `test_etl_extract.py`; côté frontend, `DataPreparationPanel.test.tsx` et nouveaux cas dans `ImportWorkspace.test.tsx`.

### Décisions

- Dates `MM/DD/YYYY`: non prises en charge. `05/01/2024` est ambigu, et la convention `DD/MM/YYYY` (France, Maroc) est conservée. Les formats de date ne sont pas paramétrables pour éviter qu’un workspace active les deux conventions à la fois.

### Non réalisé / limites connues

- Les doublons entre feuilles sont seulement signalés: le chargement additionne toujours les lignes d’une même clé présentes dans plusieurs feuilles.
- Les clients signalés et les conflits ne sont consultables qu’en lecture; aucun flux de fusion ou de correction manuelle.
- Les paramètres de préparation n’ont pas encore d’écran dans le frontend (API uniquement).
- La migration `0005` doit être appliquée à chaque base (`alembic upgrade head`).
- Les dates avec heure en texte ne sont pas reconnues.
- Dans Excel, un numéro saisi comme nombre (zéro seulement affiché par le format de cellule) perd toujours son zéro: seule la valeur numérique est stockée dans le fichier.
- Les statuts inconnus sont conservés tels quels et comptés comme `failed`.
- Changement de comportement: deux lignes ayant la même commande et le même produit dans une même feuille ne sont plus additionnées au chargement; seule la ligne la plus complète est conservée. Les écarts de quantité ou de montant sont désormais signalés dans `conflicts`.
