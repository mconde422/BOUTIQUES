# Ventes et rabais

## Fonctionnalité

La caisse : constituer un panier multi-produits, valider la vente en une transaction atomique, avec possibilité d'appliquer un **rabais** — soit sur un produit précis du panier, soit sur le total global — sans jamais vendre sous le prix d'achat. Accessible à **EMPLOYE** et **ADMIN**.

## Fonctionnement

- Page `frontend/pages/ventes.html` : recherche produit → ajout au panier (mémoire JS, `cart[]`) → case à cocher rabais par ligne ou rabais global → "Valider la vente" → `POST /api/ventes`.
- Un employé ne voit que ses propres ventes dans l'historique ; un admin voit tout (colonne "Vendeur" visible uniquement pour l'admin).
- Chaque vente réussie propose un lien vers le **reçu imprimable** (voir [07-recu-imprimable.md](07-recu-imprimable.md)).

## Algorithme

**`createVenteBatch(vendeurId, items, rabaisTotal)`** (`backend/services/venteService.js`) — la fonction la plus dense du projet, entièrement dans une transaction SQL :

```
si rabaisTotal fourni ET qu'une ligne a déjà un prix_unitaire personnalisé → INVALID
  (rabais par ligne et rabais global sont mutuellement exclusifs)

conn.beginTransaction()
total = 0 ; lines = []

pour chaque item du panier:
  verrouiller le produit (FOR UPDATE)
  vérifier: existe, non supprimé, date d'expiration valide, stock suffisant
  prix_catalogue = produit.prix
  si item.prix_unitaire fourni (rabais ligne):
    si produit.prix_achat inconnu → INVALID ("coût inconnu, rabais impossible")
    si prix_unitaire < prix_achat → INVALID ("rabais sous le prix d'achat")
    si prix_unitaire > prix_catalogue → INVALID ("rabais ne peut pas dépasser le prix catalogue")
    prix_unit = prix_unitaire
  sinon:
    prix_unit = prix_catalogue
  prix_total_ligne = round(prix_unit * quantite, 2)
  total += prix_total_ligne
  décrémenter le stock (conditionnel, échoue si stock insuffisant entre-temps)
  mémoriser la ligne (produit, quantité, prix_total, prix_achat)

si rabaisTotal fourni (rabais global):
  nouveauTotal = round(rabaisTotal, 2)
  si nouveauTotal <= 0 OU nouveauTotal >= total → INVALID
  si une ligne a un prix_achat inconnu → INVALID
  ratio = nouveauTotal / total
  pour chaque ligne (la dernière absorbe l'écart d'arrondi):
    ligne_ajustée = round(ligne.prix_total * ratio, 2)  [dernière ligne = nouveauTotal - somme des précédentes]
    si ligne_ajustée < quantite * prix_achat → INVALID ("vendrait sous le prix d'achat")
    ligne.prix_total = ligne_ajustée
  total = nouveauTotal

générer le numéro de ticket (voir 06-numero-ticket.md)
insérer 1 ligne dans `transactions` (total, numero_ticket, vendeur_id)
insérer N lignes dans `ventes` (une par produit du panier)
commit
```

Toute erreur à n'importe quelle étape déclenche un **rollback complet** : soit toutes les lignes du panier sont vendues, soit aucune (ni décrément de stock, ni écriture en base).

## Fichiers concernés

- Backend : `backend/services/venteService.js` (`createVenteBatch`, `listVentes`, `getTransaction`), `backend/models/venteModel.js`, `backend/controllers/venteController.js`, `backend/routes/venteRoutes.js`, `backend/validators/schemas.js` (`venteCreateSchema`, `venteItemSchema`).
- Frontend : `frontend/pages/ventes.html`.
- Tables : `transactions` (panier/ticket), `ventes` (lignes de vente, une par produit).
