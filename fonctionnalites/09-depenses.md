# Dépenses

## Fonctionnalité

Suivi des dépenses de fonctionnement de la boutique (salaires, électricité, nourriture, transport, entretien, autre) pour calculer la rentabilité réelle (voir [11-recettes-et-benefice.md](11-recettes-et-benefice.md)). Entièrement réservé à l'**ADMIN** — y compris la lecture, car c'est une donnée financière sensible (contrairement aux catégories produits, publiques en lecture).

## Fonctionnement

- Page `frontend/pages/depenses.html` : liste paginée filtrable par description, catégorie, plage de dates ; modal de création/édition ; modal de gestion des catégories de dépenses.
- `GET/POST/PUT/DELETE /api/depenses`, `GET/POST/PUT/DELETE /api/categories-depenses` — toutes les routes exigent `requireRole('ADMIN')`.
- Catégories de dépenses **dynamiques**, créées à l'identique du pattern des catégories produits (voir [03-categories.md](03-categories.md)), pré-remplies au premier déploiement : Salaire, Électricité, Nourriture, Transport, Entretien, Autre.

## Algorithme

**Création** : valide `categorie_depense_id` (doit exister, sinon `NOT_FOUND`), `montant` (positif), `date_depense` (`YYYY-MM-DD`), `description` optionnelle. Insertion simple, pas de transaction multi-tables nécessaire.

**Suppression d'une catégorie de dépense** — même garde-fou que les catégories produits :
```
deleteCategory(id):
  si !existe → NOT_FOUND
  inUse = COUNT(depenses WHERE categorie_depense_id = id)
  si inUse > 0 → CONFLICT ("Impossible de supprimer : N dépense(s) utilisent encore cette catégorie.")
  DELETE
```

**Utilisation en aval** : `depenseModel.sumForPeriod(dateFrom, dateTo)` est appelé par le module Recettes pour soustraire le total des dépenses de la période du bénéfice brut.

## Fichiers concernés

- Backend : `backend/models/depenseModel.js`, `backend/models/categorieDepenseModel.js`, `backend/services/depenseService.js`, `backend/services/categorieDepenseService.js`, `backend/controllers/depenseController.js`, `backend/controllers/categorieDepenseController.js`, `backend/routes/depenseRoutes.js`, `backend/routes/categorieDepenseRoutes.js`.
- Frontend : `frontend/pages/depenses.html`.
- Tables : `categories_depenses` (`id`, `nom` unique), `depenses` (`id`, `categorie_depense_id`, `montant`, `description`, `date_depense`, `user_id`, `created_at`).
