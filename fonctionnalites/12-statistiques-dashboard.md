# Statistiques et tableau de bord

## Fonctionnalité

Vue d'ensemble opérationnelle pour l'**ADMIN** : KPIs du jour et du mois (ventes, CA, bénéfice), meilleurs produits (avec bénéfice), meilleur vendeur, stock bas, expirations proches, graphique d'évolution du chiffre d'affaires. Sert aussi de page d'administration système (personnalisation de la boutique, sauvegarde/restauration).

Le tableau de bord (`dashboard.html`) affiche une version condensée des mêmes KPIs pour tous les rôles ; les statistiques complètes (`statistiques.html`) sont réservées à l'admin.

## Fonctionnement

- `GET /api/stats/dashboard` (ADMIN) : agrège tout en une réponse.
- `GET /api/stats/sales-series?granularity=day|month` (ADMIN) : série temporelle du CA pour le graphique (Chart.js).
- `dashboard.html` (tous rôles, contenu conditionnel) et `statistiques.html` (admin only, redirection sinon).

## Algorithme

**`getDashboard()`** (`backend/services/statsService.js`) — agrège en série (pas de transaction requise, lectures pures) :

```
today  = COUNT(ventes) + SUM(prix_total) + SUM(quantite * COALESCE(prix_achat,0))  du jour
month  = idem, sur le mois courant
today.benefice = round(today.ca - today.cout, 2)
month.benefice = round(month.ca - month.cout, 2)

topProducts (LIMIT 10) = GROUP BY produit sur `ventes`, triés par quantité vendue décroissante,
  avec total_ca, total_benefice (= total_ca - SUM(quantite*COALESCE(prix_achat,0))),
  et cout_inconnu si prix_achat est NULL pour ce produit (affiché "≈" dans l'UI)

lowStock    = produits actifs avec stock <= STOCK_LOW_THRESHOLD (.env, défaut 5)
expiringSoon = produits actifs avec date_expiration entre aujourd'hui et +30 jours
bestSeller  = vendeur avec le plus de ventes (COUNT), tous rôles confondus
```

**`getSalesSeries(granularity)`** :
```
si granularity = 'day'   → CA/nombre de ventes par jour sur les 14 derniers jours
si granularity = 'month' → CA/nombre de ventes par mois sur les 12 derniers mois
```

Le calcul du bénéfice (`today.benefice`, `topProducts[].total_benefice`) reprend exactement la même formule que le module Recettes (`ca - quantite*prix_achat`) — voir [11-recettes-et-benefice.md](11-recettes-et-benefice.md) pour le détail complet par période personnalisée et par catégorie.

## Fichiers concernés

- Backend : `backend/models/statsModel.js`, `backend/services/statsService.js`, `backend/controllers/statsController.js`, `backend/routes/statsRoutes.js`.
- Frontend : `frontend/pages/dashboard.html`, `frontend/pages/statistiques.html` (+ Chart.js vendorisé dans `frontend/assets/vendor/chart.umd.min.js`).
