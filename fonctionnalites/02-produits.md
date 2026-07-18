# Produits

## Fonctionnalité

Catalogue des produits vendus par la boutique : nom, catégorie, prix de vente, prix d'achat (coût), stock, date d'expiration optionnelle, durée de garantie optionnelle. Consultable par tous les utilisateurs connectés ; création/modification/suppression réservées à l'**ADMIN**.

## Fonctionnement

- Page `frontend/pages/produits.html` : liste paginée avec recherche par nom, filtre catégorie, case "Inclure supprimés" (admin), modal de création/édition, modal de gestion des catégories.
- `GET /api/produits?page&limit&search&categorie_id&include_deleted` → `{data, total, page, totalPages}`.
- `POST /api/produits` / `PUT /api/produits/:id` (ADMIN) : création/modification, valide le corps avec Zod (`produitCreateSchema`).
- `DELETE /api/produits/:id` (ADMIN) : **soft delete** — ne supprime jamais la ligne physiquement (l'historique des ventes/mouvements de stock référence `produit_id` en FK `RESTRICT`, une suppression physique casserait ces références).
- `GET /api/produits/:id/stock-detail` : fiche détail agrégée (ventes totales, ventes par vendeur, historique, mouvements de stock, suggestion de réapprovisionnement) — voir [04-stock-et-mouvements.md](04-stock-et-mouvements.md).

**Champs obligatoires** (depuis l'évolution du projet vers la gestion du bénéfice) : `nom`, `categorie_id`, `prix` (vente), `prix_achat` (coût), `stock`. **Optionnels** : `date_expiration`, `duree_garantie_jours`.

## Algorithme

**Création/modification (`backend/services/produitService.js`)**
1. Validation Zod : `prix` et `prix_achat` doivent être des nombres positifs ; `duree_garantie_jours` un entier ≥ 0 ou vide ; `date_expiration` au format `YYYY-MM-DD` ou vide.
2. Modification : vérifie que le produit existe et n'est pas déjà supprimé (`err.code='NOT_FOUND'` sinon), puis `UPDATE ... WHERE id = ? AND is_deleted = 0`.
3. Le `prix_achat` saisi ici sert de valeur initiale ; il est ensuite **écrasé automatiquement** à chaque réception d'achat fournisseur (voir [09-achats-fournisseurs.md](09-achats-fournisseurs.md)) — c'est le coût du dernier achat qui fait foi, pas de moyenne pondérée (choix délibéré pour rester simple).

**Suppression (soft delete)**
```
softDelete(id):
  vérifier produit existe et non déjà supprimé → sinon NOT_FOUND
  UPDATE produits SET is_deleted = 1 WHERE id = ?
```
Le produit disparaît des listes/ventes par défaut mais reste consultable par un admin (`include_deleted=1`) et reste référencé par l'historique.

**Liste paginée**
```
listProduits(query, {includeDeleted}):
  page = max(1, query.page||1) ; limit = clamp(query.limit||20, 1, 100)
  WHERE (is_deleted=0 sauf includeDeleted) AND (nom LIKE %search%) AND (categorie_id = ? si fourni)
  COUNT(*) puis SELECT ... LIMIT limit OFFSET (page-1)*limit
```

## Fichiers concernés

- Backend : `backend/models/produitModel.js`, `backend/services/produitService.js`, `backend/controllers/produitController.js`, `backend/routes/produitRoutes.js`.
- Frontend : `frontend/pages/produits.html`.
- Table : `produits` (`id`, `nom`, `categorie_id` FK, `prix`, `prix_achat`, `stock`, `date_expiration`, `duree_garantie_jours`, `is_deleted`, `created_at`).
