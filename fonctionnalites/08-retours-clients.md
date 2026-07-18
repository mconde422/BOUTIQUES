# Retours clients

## Fonctionnalité

Permettre à un client de retourner un produit acheté, sous réserve d'un délai de garantie configuré sur le produit. Remboursement en espèces uniquement ; remise en stock optionnelle si le produit est encore revendable. Accessible à **EMPLOYE** et **ADMIN**.

## Fonctionnement

- Page `frontend/pages/retours.html` : liste des ventes récentes (triée du plus récent au plus ancien, `GET /api/ventes/transactions`), filtrable par date et par numéro de ticket. Clic sur "Voir" → modal listant les lignes du ticket avec, pour chacune, la quantité déjà retournée et l'éligibilité de garantie. Bouton "Retourner" tant qu'il reste une quantité retournable.
- **Important** : le bouton "Retourner" reste visible même si la garantie affichée est "Expirée" ou "—" (inconnue) — c'est volontaire (voir §Algorithme et `CLAUDE.md` §6 pour l'incident déjà survenu). C'est le **backend** qui refuse avec un message explicite si la règle n'est pas respectée.
- `POST /api/retours` crée le retour ; `GET /api/retours` liste les retours déjà enregistrés (filtré par utilisateur si non-admin).

## Algorithme

**`createRetour(userId, {vente_id, quantite, motif, remis_en_stock})`** (`backend/services/retourService.js`) — transaction atomique :

```
conn.beginTransaction()

ligne = verrouiller la ligne de vente FOR UPDATE (ventes.id = vente_id)
  si absente → NOT_FOUND

produit = verrouiller le produit FOR UPDATE
  si absent → NOT_FOUND

si produit.duree_garantie_jours == null → INVALID
  ("Ce produit n'a pas de garantie configurée.")

joursEcoules = joursEntre(ligne.date_vente, aujourd'hui)
si joursEcoules > produit.duree_garantie_jours → EXPIRED
  ("Délai de garantie dépassé.")
  // la garantie est évaluée À LA DATE DU RETOUR, pas figée à la date de vente :
  // si l'admin modifie duree_garantie_jours après coup, l'éligibilité des retours
  // non encore traités change en conséquence (hypothèse assumée, documentée)

dejaRetourne = SUM(quantite) des retours déjà faits sur cette ligne de vente
si quantite + dejaRetourne > ligne.quantite → INVALID
  ("Quantité de retour supérieure à la quantité vendue restante.")

prixUnitaire = ligne.prix_total / ligne.quantite
montant_rembourse = round(prixUnitaire * quantite, 2)

si remis_en_stock:
  adjustStock(produit_id, +quantite)
  insertMovement({type: 'RETOUR', delta: +quantite, motif, user_id})
  // réutilise le mécanisme de mouvements de stock (voir 04-stock-et-mouvements.md)

insertRetour({vente_id, produit_id, quantite, montant_rembourse, motif, remis_en_stock, user_id})
commit
```

Le verrou `FOR UPDATE` sur la ligne de vente **sérialise** deux retours concurrents sur la même vente (empêche un sur-retour si deux requêtes arrivent en même temps).

**Pourquoi le bouton "Retourner" n'est jamais masqué côté frontend** : une première version cachait le bouton dès que `garantie_eligible` était faux, ce qui masquait le bouton pour **tous** les produits n'ayant pas encore de garantie configurée (cas très fréquent avant que la fonctionnalité ne soit généralisée) — rendant les retours impossibles à utiliser en pratique alors que le backend fonctionnait. Correction : le bouton reste visible tant qu'il reste une quantité retournable ; seul le backend tranche l'éligibilité réelle, avec un message d'erreur clair.

## Fichiers concernés

- Backend : `backend/models/retourModel.js`, `backend/services/retourService.js`, `backend/controllers/retourController.js`, `backend/routes/retourRoutes.js`. Dépend aussi de `venteModel.lockVenteLigne` et `venteService.getTransaction` (enrichi avec `garantie_eligible`, `quantite_deja_retournee`).
- Frontend : `frontend/pages/retours.html`.
- Table : `retours` (`id`, `vente_id`, `produit_id`, `quantite`, `montant_rembourse`, `motif`, `remis_en_stock`, `user_id`, `created_at`). Réutilise `mouvements_stock` (type `RETOUR`).
