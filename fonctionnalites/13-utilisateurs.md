# Utilisateurs

## Fonctionnalité

Gestion des comptes internes (créer, modifier, supprimer) et de leur rôle (`ADMIN` / `EMPLOYE`). Entièrement réservé à l'**ADMIN**.

## Fonctionnement

- Page `frontend/pages/users.html` : liste paginée avec recherche, modal de création/édition (mot de passe optionnel en édition — vide = inchangé), suppression.
- `GET/POST/PUT/DELETE /api/users` — toutes les routes `requireRole('ADMIN')`.

## Algorithme

**Création** :
```
si usernameExists(username) → CONFLICT ("Ce nom d'utilisateur existe déjà.")
passwordHash = bcrypt(password, 12 rounds)
INSERT
```

**Modification** — le mot de passe est **optionnel** : un champ vide dans le formulaire signifie "ne pas changer le mot de passe" :
```
si !existe → NOT_FOUND
si usernameExistsForOther(id, username) → CONFLICT
si password fourni et non vide → passwordHash = bcrypt(password)
sinon → passwordHash reste inchangé (le modèle ne touche pas la colonne password si null)
UPDATE username, role, (password si fourni)
```

**Suppression** — un admin ne peut pas se supprimer lui-même (évite de se retrouver sans accès admin) :
```
si id == currentUserId → FORBIDDEN ("Vous ne pouvez pas supprimer votre propre compte.")
si !existe → NOT_FOUND
DELETE
```
Suppression **physique** (pas de soft delete) : contrairement aux produits, un utilisateur n'est référencé qu'en lecture par l'historique (`vendeur_id`, `user_id` sur les tables de mouvements/dépenses/achats/retours) — toutes ces FK sont `ON DELETE RESTRICT`, donc la suppression échouera avec une erreur SQL si l'utilisateur a déjà une activité enregistrée (aucune règle applicative dédiée pour ce cas, comportement par défaut du moteur).

## Fichiers concernés

- Backend : `backend/models/userModel.js`, `backend/services/userService.js`, `backend/controllers/userController.js`, `backend/routes/userRoutes.js`, `backend/services/authService.js` (`hashPassword`).
- Frontend : `frontend/pages/users.html`.
- Table : `users` (`id`, `username` unique, `password` hashé bcrypt, `role` ENUM(`ADMIN`,`EMPLOYE`), `created_at`).
