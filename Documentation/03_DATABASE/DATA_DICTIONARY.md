# Dictionnaire de données

## Entités principales

### Customer

- `id`: identifiant interne
- `workspace_id`: espace propriétaire
- `external_id`: identifiant provenant du système source
- `name`: nom normalisé
- `email`: adresse normalisée
- `registration_date`: date d’origine

### Order

- `id`: identifiant interne
- `workspace_id`: espace propriétaire
- `customer_id`: relation client
- `external_id`: identifiant source
- `order_date`: date de commande
- `total_amount`: montant décimal
- `status`: état métier

### OrderItem

- `order_id`: relation commande
- `product_id`: relation produit
- `quantity`: quantité
- `unit_price`: prix unitaire
- `line_total`: montant de la ligne
