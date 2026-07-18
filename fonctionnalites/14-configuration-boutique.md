# Configuration de la boutique

## Fonctionnalité

Permettre à l'**ADMIN** de personnaliser l'identité de la boutique (nom, couleur principale, couleur secondaire) sans toucher au code ni redémarrer le serveur, avec application **automatique** sur toutes les pages et dans le manifeste PWA (icône/nom affichés si l'application est installée sur mobile).

## Fonctionnement

- Panneau "Personnalisation de la boutique" dans `frontend/pages/statistiques.html` : nom, sélecteurs de couleur (`<input type="color">`), bouton Enregistrer.
- `GET /api/config` (public) : renvoie `shopName`, `primaryColor`, `secondaryColor` (depuis la table `boutique_config`) + la devise (toujours via `.env`, non déplacée en base).
- `PUT /api/config` (ADMIN) : met à jour les trois champs.
- `GET /manifest.json` : **généré dynamiquement** par le serveur (route enregistrée avant `express.static` dans `server.js`, il n'existe plus de fichier `manifest.json` statique) — reflète `nom` (name/short_name) et les couleurs (theme_color/background_color) à chaque requête.

## Algorithme

**Chargement et application automatique** (`frontend/js/api.js::loadConfig` + `applyBranding`) — appelé sur **chaque page** via `Boutique.requireUser()` ou directement (`login.html`) :
```
loadConfig():
  si déjà en cache → applyBranding() et retourne le cache
  sinon: GET /api/config (fallback vers des valeurs par défaut codées en dur si l'appel échoue)
  applyBranding()

applyBranding():
  document.documentElement.style.setProperty('--accent', primaryColor)
  document.documentElement.style.setProperty('--accent-2', secondaryColor)
    // remplace la variable CSS aussi bien en thème clair que sombre :
    // la couleur de marque doit rester reconnaissable quel que soit le thème
  si document.title contient "Ma Boutique" → remplacer par shopName
  pour chaque élément [data-brand-name] → textContent = shopName
    // utilisé par la sidebar (frontend/js/shell.js) et le <h1> de login.html
```
Toute nouvelle page qui affiche le nom de la boutique doit utiliser l'attribut `data-brand-name` plutôt que du texte codé en dur, et ne jamais coder une couleur qui contournerait `--accent`/`--accent-2`.

**Mise à jour** (`PUT /api/config`) :
```
valider nom (1-100 car.), couleur_principale/secondaire (format hex #RRGGBB)
UPDATE boutique_config WHERE id = 1   -- table mono-ligne, id verrouillé à 1 par contrainte CHECK
```
Après un enregistrement réussi, le frontend invalide son cache local (`Boutique.config = null`) et rappelle `loadConfig()` pour réappliquer immédiatement le branding sans recharger la page.

## Fichiers concernés

- Backend : `backend/models/configModel.js`, `backend/controllers/configController.js` (`getConfig`, `updateConfig`, `getManifest`), routes déclarées directement dans `backend/server.js` (pas de fichier `routes/configRoutes.js` séparé).
- Frontend : `frontend/js/api.js` (`loadConfig`, `applyBranding`), `frontend/js/shell.js` (attribut `data-brand-name` sur la sidebar), `frontend/pages/login.html` (idem sur le `<h1>`), `frontend/pages/statistiques.html` (formulaire), `frontend/css/themes.css` (variables `--accent`/`--accent-2`).
- Table : `boutique_config` (ligne unique, `id` contraint à `1`, `nom`, `couleur_principale`, `couleur_secondaire`).
