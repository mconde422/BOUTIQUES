# Catégories

## Fonctionnalité

Classement des produits par catégorie (ex. "Général", "Boissons", "Épicerie"...). Lecture accessible à tous les utilisateurs connectés (utile pour filtrer la caisse et le stock) ; création/renommage/suppression réservés à l'**ADMIN**.

## Fonctionnement

- Gérées depuis un modal dédié sur `frontend/pages/produits.html` ("Gérer les catégories") : liste, renommage inline, suppression.
- `GET /api/categories` (tous rôles) → `{data: [...]}` (pas de pagination, liste complète triée par nom).
- `POST /api/categories` / `PUT /api/categories/:id` / `DELETE /api/categories/:id` (ADMIN).
- Chaque produit référence obligatoirement une catégorie (`produits.categorie_id`, FK `RESTRICT`).

## Algorithme

**Création / renommage**
```
createCategory(nom):
  si nomExists(nom) → CONFLICT ("Cette catégorie existe déjà.")
  INSERT

renameCategory(id, nom):
  si !findById(id) → NOT_FOUND
  si nomExistsForOther(id, nom) → CONFLICT
  UPDATE
```

**Suppression** — bloquée si des produits utilisent encore la catégorie (pas de suppression en cascade, cohérent avec la convention `ON DELETE RESTRICT` du schéma) :
```
deleteCategory(id):
  si !findById(id) → NOT_FOUND
  inUse = COUNT(produits WHERE categorie_id = id)
  si inUse > 0 → CONFLICT ("Impossible de supprimer : N produit(s) utilisent encore cette catégorie.")
  DELETE
```

Ce même pattern (catégories dynamiques + blocage de suppression si utilisées) est réutilisé à l'identique pour les **catégories de dépenses** (voir [08-depenses.md](08-depenses.md)) et les **fournisseurs** (voir [09-achats-fournisseurs.md](09-achats-fournisseurs.md)).

## Fichiers concernés

- Backend : `backend/models/categoryModel.js`, `backend/services/categoryService.js`, `backend/controllers/categoryController.js`, `backend/routes/categoryRoutes.js`.
- Frontend : modal catégories dans `frontend/pages/produits.html`.
- Table : `categories` (`id`, `nom` unique, `created_at`).
