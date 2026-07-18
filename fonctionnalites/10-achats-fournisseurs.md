# Achats fournisseurs

## Fonctionnalité

Enregistrer ce que la boutique achète auprès de ses fournisseurs pour réapprovisionner le stock, et connaître le **coût réel d'acquisition** de chaque produit — indispensable pour calculer le bénéfice par produit/catégorie (voir [11-recettes-et-benefice.md](11-recettes-et-benefice.md)). Entièrement réservé à l'**ADMIN** (le prix d'achat est une donnée sensible).

Nommé "**Achats**" dans l'interface (`frontend/pages/achats.html`) — volontairement pas "Commandes" : une première version avait un workflow de commande fournisseur classique (Brouillon → Envoyée → Reçue → Annulée), simplifié à la demande de l'utilisateur qui voulait suivre le coût d'acquisition, pas gérer un processus de commande.

## Fonctionnement

- Fournisseurs : CRUD simple (nom, contact, téléphone), même pattern que les catégories (voir [03-categories.md](03-categories.md)), suppression bloquée si des achats y sont liés.
- Un achat = un en-tête (fournisseur, coût de transport, date) + des lignes (produit, quantité, prix d'achat unitaire), créés **en une seule requête** (comme une vente — pas d'édition ligne par ligne après coup).
- **Statuts** : `EN_ATTENTE` → `RECUE` (réception confirmée) ou `ANNULEE`. Pas d'étape "Envoyer" ni de brouillon éditable.
- Actions disponibles selon le statut : "Marquer reçu", "Annuler", "Supprimer" (uniquement si `EN_ATTENTE`).

## Algorithme

**Création (`createCommande`)** : transaction simple — insère l'en-tête (statut `EN_ATTENTE` par défaut) puis chaque ligne, dans une seule transaction.

**Réception (`recevoir`, `backend/services/commandeService.js`)** — l'étape la plus importante, transaction atomique, tout-ou-rien :
```
si statut != EN_ATTENTE → CONFLICT

conn.beginTransaction()
lignes = verrouiller toutes les lignes de l'achat (FOR UPDATE)
pour chaque ligne:
  produit = verrouiller le produit (FOR UPDATE)
  si absent ou supprimé → CONFLICT → rollback total (réception tout-ou-rien,
    pas de réception partielle, choix délibéré pour rester simple)
  adjustStock(produit_id, +quantite_commandee)
  setPrixAchat(produit_id, prix_unitaire_achat)
    // le prix_achat du produit est ÉCRASÉ par le prix de CET achat
    // (coût = dernier achat reçu, pas de moyenne pondérée — choix explicite
    // pour la simplicité, assumé même si moins précis qu'un CUMP)
  insertMovement({type: 'RECEPTION', delta: +quantite_commandee, motif: 'Achat #id', user_id})
  markLigneReceived(ligne.id, quantite_commandee)
updateStatut(RECUE, date_reception = aujourd'hui)
commit
```

**Annulation** : `EN_ATTENTE → ANNULEE`, aucun effet sur le stock (l'achat n'a jamais été reçu).

**Suppression** : uniquement si `EN_ATTENTE`, supprime les lignes puis l'en-tête dans une transaction (pas de `ON DELETE CASCADE` SQL, cohérent avec la convention `RESTRICT` du schéma).

## Fichiers concernés

- Backend : `backend/models/fournisseurModel.js`, `backend/models/commandeModel.js`, `backend/services/fournisseurService.js`, `backend/services/commandeService.js`, `backend/controllers/fournisseurController.js`, `backend/controllers/commandeController.js`, `backend/routes/fournisseurRoutes.js`, `backend/routes/commandeRoutes.js`.
- Frontend : `frontend/pages/achats.html` (les noms de fichiers backend restent `commande*` en interne, seul le libellé utilisateur est "Achats").
- Tables : `fournisseurs`, `commandes_fournisseur` (en-tête, statut `EN_ATTENTE`/`RECUE`/`ANNULEE`), `commande_lignes` (produit, quantité commandée/reçue, prix d'achat unitaire).
