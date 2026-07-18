# Reçu imprimable

## Fonctionnalité

Ticket de caisse imprimable remis (ou montré) au client après une vente : détail des produits achetés, prix unitaire, total, et — pour chaque produit qui en a une — sa durée de garantie, afin que le client connaisse ses droits de retour dès l'achat.

## Fonctionnement

- Page **standalone** `frontend/pages/recu.html` (pas de sidebar/nav, CSS dédié `frontend/css/print.css`) : accessible via `recu.html?id=<transactionId>`, depuis un bouton "Imprimer le ticket" après une vente (`ventes.html`) ou depuis le lien "Ticket" de l'historique.
- Charge les données via `GET /api/ventes/transactions/:id` (le même endpoint que celui utilisé par la page Retours pour afficher le détail d'un ticket).
- Bouton "Imprimer" déclenche `window.print()` (mise en page dédiée via `print.css`, sans la sidebar ni les éléments d'interface).

## Algorithme

Pas de calcul serveur spécifique — le reçu **réutilise** les données déjà renvoyées par `venteService.getTransaction` (voir [05-ventes-et-rabais.md](05-ventes-et-rabais.md) et [08-retours-clients.md](08-retours-clients.md)), qui incluent par ligne `produit_nom`, `quantite`, `prix_total`, et `duree_garantie_jours`.

Rendu de chaque ligne du reçu (`frontend/pages/recu.html`) :
```
pour chaque ligne de la transaction:
  prix_unitaire = prix_total / quantite     // reflète le prix réellement payé,
                                             // rabais éventuel déjà inclus dans prix_total
  garantie = duree_garantie_jours != null ? (duree_garantie_jours + " j.") : "—"
  afficher: produit | quantité | prix unitaire | total | garantie
```
L'en-tête du reçu affiche le `numero_ticket` (voir [06-numero-ticket.md](06-numero-ticket.md)), la date/heure et le nom du vendeur.

Le prix unitaire est **recalculé côté client** à partir du total de la ligne plutôt que renvoyé séparément par l'API : comme le prix peut avoir été réduit par un rabais (par ligne ou global, voir [05-ventes-et-rabais.md](05-ventes-et-rabais.md)), diviser `prix_total` par `quantite` donne toujours le prix **réellement payé**, rabais inclus — pas le prix catalogue.

## Fichiers concernés

- Frontend : `frontend/pages/recu.html`, `frontend/css/print.css`.
- Backend : réutilise `GET /api/ventes/transactions/:id` (`backend/controllers/venteController.js::getTransaction`, `backend/services/venteService.js::getTransaction`) — aucun endpoint dédié.
