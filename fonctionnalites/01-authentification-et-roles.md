# Authentification et rôles

## Fonctionnalité

Connexion sécurisée par session pour tous les utilisateurs de la boutique. Deux rôles :

- **ADMIN** : accès complet (produits, stock, ventes, retours, dépenses, achats, recettes, statistiques, utilisateurs, configuration, sauvegarde).
- **EMPLOYE** : ventes, consultation des produits/stock, retours. Pas d'accès aux données financières (dépenses, achats, recettes) ni à l'administration (utilisateurs, statistiques).

## Fonctionnement

1. L'utilisateur saisit son identifiant/mot de passe sur `frontend/pages/login.html`.
2. `POST /api/auth/login` vérifie les identifiants et ouvre une **session serveur** (cookie `httpOnly`, stocké dans `sessions/` via `session-file-store` — pas de JWT).
3. Chaque page protégée appelle `Boutique.requireUser()` (`frontend/js/shell.js`) qui vérifie la session via `GET /api/auth/me` ; redirige vers `login.html` si absente.
4. L'affichage de la navigation et des boutons d'action varie selon `user.role`, mais c'est **une aide visuelle uniquement** — la vraie barrière est côté serveur.
5. `POST /api/auth/logout` détruit la session.

Toute route API mutante ou sensible est protégée par les middlewares `backend/middlewares/auth.js` :
- `requireAuth` : 401 si pas de session.
- `requireRole('ADMIN')` : 403 si le rôle de session ne correspond pas.

## Algorithme

**Connexion (`backend/services/authService.js::login`)**
1. Valider le corps de requête (`loginSchema` : username/password non vides).
2. Chercher l'utilisateur par `username`.
3. Comparer le mot de passe avec le hash stocké via `bcrypt.compare` (12 rounds).
4. Échec (utilisateur inconnu ou mot de passe invalide) → même message générique dans les deux cas (ne révèle jamais si le compte existe).
5. Succès → régénérer `req.session`, y stocker `userId`, `username`, `role`.
6. Un middleware de limitation de débit (`backend/middlewares/rateLimit.js`) plafonne les tentatives sur `/api/auth/login` (30 requêtes / 15 min) contre le brute-force.

**Vérification sur chaque requête protégée**
```
requireAuth(req,res,next):
  si !req.session.userId → 401
  sinon next()

requireRole(...roles)(req,res,next):
  si !req.session.userId → 401
  si req.session.role pas dans roles → 403
  sinon next()
```

## Fichiers concernés

- Backend : `backend/controllers/authController.js`, `backend/services/authService.js`, `backend/routes/authRoutes.js`, `backend/middlewares/auth.js`, `backend/middlewares/rateLimit.js`, `backend/config/session.js`.
- Frontend : `frontend/pages/login.html`, `frontend/js/shell.js` (`requireUser`, `mountShell`).
- Table : `users` (`id`, `username`, `password` hashé, `role` ENUM).
