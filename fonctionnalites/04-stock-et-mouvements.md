# Stock et mouvements

## Fonctionnalité

Suivi du stock disponible par produit et traçabilité de chaque variation (réception, ajustement manuel, perte, retour client). Consultable par tous les rôles ; l'ajout d'un mouvement manuel est réservé à l'**ADMIN**.

## Fonctionnement

- Page `frontend/pages/stock.html` : liste des produits avec statut visuel (rupture / bas / ok selon `STOCK_LOW_THRESHOLD`, `.env`). Clic sur une ligne → modal détail (`GET /api/produits/:id/stock-detail`) : infos produit, statut d'expiration, suggestion de commande, historique des mouvements, quantités vendues par vendeur, historique paginé des ventes.
- Le stock lui-même est un compteur dénormalisé sur `produits.stock`, mis à jour par trois mécanismes distincts qui écrivent tous dans `mouvements_stock` :
  1. **Vente** (`ventes.html`) : décrément automatique, pas de ligne dans `mouvements_stock` (le détail est déjà dans `ventes`).
  2. **Mouvement manuel** (`POST /api/produits/:id/mouvements`, ADMIN) : type `RECEPTION` (delta positif), `AJUSTEMENT` (libre), `PERTE` (delta négatif).
  3. **Retour client** (type `RETOUR`, delta positif) et **réception d'achat fournisseur** (type `RECEPTION`, delta positif) — générés automatiquement par leurs services respectifs, voir [07-retours-clients.md](07-retours-clients.md) et [09-achats-fournisseurs.md](09-achats-fournisseurs.md).

## Algorithme

**Ajout d'un mouvement manuel (`backend/services/produitService.js::addStockMovement`)** — transaction atomique :
```
1. Vérifier que le produit existe et n'est pas supprimé → sinon NOT_FOUND
2. conn.beginTransaction()
3. adjustStock(conn, id, delta) → UPDATE produits SET stock = stock + delta
                                    WHERE id=? AND stock+delta >= 0 AND is_deleted=0
   si affectedRows = 0 → STOCK ("Stock insuffisant pour ce mouvement.") → rollback
4. insertMovement(conn, {produit_id, type, delta, motif, user_id})
5. commit
```
Validation Zod en amont (`stockMovementSchema`) : `RECEPTION` exige un `delta` positif, `PERTE` un `delta` négatif, `AJUSTEMENT` accepte les deux.

**Suggestion de réapprovisionnement (`buildCommandeSuggeree`)** — affichée dans la fiche détail, purement indicative (pas d'action automatique) :
```
si produit supprimé ou expiré → impossible, message d'alerte
sinon si stock <= 0 → suggestion = max(seuil*4, 20), message "Rupture"
sinon si stock <= seuil → suggestion = max(seuil*3 - stock, 10), message "Stock bas"
sinon si expiration proche (≤ 30 j) → suggestion = 0, message "Privilégier la vente du stock actuel"
sinon → stock suffisant
```

**Fiche détail** (`getStockDetail`) : agrège en parallèle (`Promise.all`) les totaux de ventes du produit, la répartition par vendeur, l'historique paginé des ventes, les 20 derniers mouvements de stock, le statut d'expiration et la suggestion ci-dessus.

## Fichiers concernés

- Backend : `backend/models/produitModel.js` (`adjustStock`, `decrementStock`), `backend/models/stockMovementModel.js`, `backend/models/inventoryModel.js` (agrégats de ventes), `backend/services/produitService.js` (`addStockMovement`, `getStockDetail`, `buildCommandeSuggeree`).
- Frontend : `frontend/pages/stock.html`.
- Table : `mouvements_stock` (`id`, `produit_id`, `type` ENUM(`RECEPTION`,`AJUSTEMENT`,`PERTE`,`RETOUR`), `delta`, `motif`, `user_id`, `created_at`).
