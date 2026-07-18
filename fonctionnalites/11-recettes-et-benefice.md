# Recettes et bénéfice

## Fonctionnalité

Vue d'ensemble pour le gérant (**ADMIN** uniquement) : chiffre d'affaires, coût des marchandises vendues, bénéfice brut, dépenses, retours remboursés et marge nette, détaillés par produit et par catégorie sur une période choisie.

## Fonctionnement

- Page `frontend/pages/recettes.html` : sélecteur de période (défaut : mois courant), 6 cartes KPI (CA, coût, bénéfice brut, dépenses, retours remboursés, marge nette), deux tableaux détaillés (par produit, par catégorie) et un graphique en anneau (répartition du CA par catégorie).
- `GET /api/recettes/report?date_from&date_to` (ADMIN).

## Algorithme

**`getRecettesReport({date_from, date_to})`** (`backend/services/recetteService.js`) :

```
si date_from/date_to absents → défaut = du 1er jour du mois courant à aujourd'hui

en parallèle (Promise.all):
  ca_par_produit, ca_par_categorie   (GROUP BY produit / catégorie sur `ventes`)
  ca_total                            = SUM(ventes.prix_total) sur la période
  cout_marchandise_total              = SUM(ventes.quantite * COALESCE(produits.prix_achat, 0))
  depenses_total                      = SUM(depenses.montant) sur la période
  retours_rembourse_total             = SUM(retours.montant_rembourse) sur la période

benefice_brut = round(ca_total - cout_marchandise_total, 2)
marge_nette   = round(benefice_brut - depenses_total - retours_rembourse_total, 2)

pour chaque produit/catégorie:
  cout     = SUM(quantite * COALESCE(prix_achat, 0))
  benefice = round(ca - cout, 2)
  cout_inconnu = vrai si au moins un produit de l'agrégation a prix_achat NULL
                 → affiché avec un "≈" dans l'UI (bénéfice sous-estimé, pas une erreur)
```

**Sur l'utilisation de `COALESCE(prix_achat, 0)`** : comme `prix_achat` est désormais obligatoire à la création/modification d'un produit (voir [02-produits.md](02-produits.md)), le flag `cout_inconnu` ne devrait concerner que les produits créés avant l'introduction de cette contrainte et jamais modifiés depuis.

**Relation avec les autres modules** : ce module est le point de convergence de trois autres — `ventes` (CA et quantités), `depenses` (§[09-depenses.md](09-depenses.md)) et `retours` (§[08-retours-clients.md](08-retours-clients.md)). Si les deux derniers sont vides (aucune dépense/retour saisi), le rapport reste utilisable : les totaux correspondants valent simplement 0.

## Fichiers concernés

- Backend : `backend/models/recetteModel.js`, `backend/services/recetteService.js`, `backend/controllers/recetteController.js`, `backend/routes/recetteRoutes.js`.
- Frontend : `frontend/pages/recettes.html` (Chart.js pour le graphique en anneau).
- Ne touche aucune table directement — agrégations pures sur `ventes`, `produits`, `depenses`, `retours`.
