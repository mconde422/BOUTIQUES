# Numéro de ticket

## Fonctionnalité

Chaque vente reçoit un identifiant lisible par un humain — pratique pour retrouver un ticket au comptoir sans connaître son ID interne. Format : `[Jour][Mois][Année]-[Séquence]`, exemple **`VJ26-01`** = Vendredi, Juillet, 2026, 1ᵉʳ ticket de cette combinaison.

## Fonctionnement

- Généré automatiquement à chaque vente validée, aucune action utilisateur requise.
- Affiché sur : le reçu imprimable, l'historique des ventes (`ventes.html`), et utilisé comme filtre de recherche dans la page Retours (`retours.html`).
- Stocké dans `transactions.numero_ticket` (colonne unique).

## Algorithme

**Tables de correspondance** (`backend/services/venteService.js`) :

| Jour (`Date.getDay()` 0-6) | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|---|
| Lettre | D (Dimanche) | L (Lundi) | Ma (Mardi) | Me (Mercredi) | J (Jeudi) | V (Vendredi) | S (Samedi) |

| Mois (`Date.getMonth()` 0-11) | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Lettre | Ja | F | Mr | Av | Mai | Jn | J | Ao | Sp | O | N | De |

(Jeudi et Juillet utilisent tous deux la lettre `J` mais à des positions différentes du code — pas d'ambiguïté réelle : `JJ26-01` = Jeudi Juillet 2026.)

**Génération** :
```
buildTicketPrefix(date):
  jour = JOUR_LETTRES[date.getDay()]
  mois = MOIS_LETTRES[date.getMonth()]
  annee = 2 derniers chiffres de date.getFullYear()
  retourne jour + mois + annee            // ex: "VJ26"

generateNumeroTicket(conn, date):
  prefix = buildTicketPrefix(date)
  count = SELECT COUNT(*) FROM transactions
          WHERE numero_ticket LIKE 'prefix-%' FOR UPDATE   // verrou anti-collision
  seq = count + 1, formaté sur 2 chiffres minimum ("01", "02", ..., "10", ...)
  retourne prefix + "-" + seq             // ex: "VJ26-01"
```

Le compteur est **par préfixe**, pas par date calendaire exacte : deux vendredis différents de juillet 2026 partagent le même préfixe `VJ26` et la séquence continue d'un vendredi à l'autre (le 2ᵉ vendredi de juillet reprend la numérotation là où le 1ᵉʳ s'est arrêté, elle ne repart pas à `01`). C'est un compromis assumé pour garder le code court : le numéro identifie "le Nᵉ ticket de ce jour-de-semaine/mois/année", pas un jour calendaire précis à lui seul.

Le verrou `FOR UPDATE` sur le comptage sérialise les ventes concurrentes partageant le même préfixe, pour éviter que deux ventes simultanées reçoivent le même numéro.

**Rétro-compatibilité** : les transactions déjà existantes avant l'introduction de cette fonctionnalité ont été numérotées une fois pour toutes par une migration SQL utilisant `ROW_NUMBER() OVER (PARTITION BY prefix ORDER BY created_at, id)` (voir `database/schema.sql`, section "Backfill des tickets déjà enregistrés").

## Fichiers concernés

- Backend : `backend/services/venteService.js` (`buildTicketPrefix`, `generateNumeroTicket`, appelés dans `createVenteBatch`), `backend/models/venteModel.js` (`countByPrefix`, `insertTransaction`).
- Base de données : `database/schema.sql` (colonne `transactions.numero_ticket` + backfill).
