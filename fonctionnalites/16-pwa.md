# PWA (application installable)

## Fonctionnalité

Rendre l'application installable comme une app native (icône sur l'écran d'accueil mobile/bureau) et utilisable partiellement hors-ligne grâce à un cache applicatif.

## Fonctionnement

- `frontend/js/pwa.js` : enregistre `/service-worker.js` au chargement de chaque page.
- `GET /manifest.json` : généré dynamiquement (voir [14-configuration-boutique.md](14-configuration-boutique.md)) — nom et couleurs reflètent la configuration courante de la boutique.
- `frontend/service-worker.js` : précache un app-shell minimal (`APP_SHELL`) et applique une stratégie **cache-first** pour les autres ressources statiques ; **jamais** de cache pour `/api/*` (toujours réseau) ; **network-first avec repli offline** pour la navigation entre pages.
- `frontend/offline.html` : page affichée si une navigation échoue et qu'aucune version en cache n'est disponible.

## Algorithme

**Installation du service worker** :
```
install:  ouvre le cache CACHE_NAME, y précharge tous les fichiers de APP_SHELL, puis skipWaiting()
activate: supprime tous les caches dont le nom != CACHE_NAME (nettoyage des anciennes versions),
          puis clients.claim() (prend le contrôle des onglets déjà ouverts)
```

**Stratégie de fetch** :
```
si méthode != GET ou origine différente → laisser passer (pas de cache)
si chemin commence par /api/ → laisser passer (jamais de cache sur l'API)
si requête de navigation (changement de page) :
  réseau d'abord → si échec, chercher en cache → sinon offline.html
sinon (assets statiques : JS, CSS, images) :
  cache d'abord → si absent, réseau, puis mise en cache de la réponse pour la prochaine fois
```

**Piège connu, à retenir absolument** : le navigateur ne redétecte une mise à jour du service worker que si le **contenu binaire de `service-worker.js` lui-même** change. Modifier un fichier listé dans `APP_SHELL` (ex. `js/shell.js`, `js/api.js`, une des CSS) **sans** changer `CACHE_NAME` ne déclenche aucune réinstallation : les navigateurs ayant déjà installé la PWA continuent de servir l'ancienne version de ce fichier **indéfiniment**, en cache-first, même après un redémarrage du serveur. C'est déjà arrivé une fois (des liens de navigation ajoutés à `shell.js` restaient invisibles pour les utilisateurs déjà installés).

**Réflexe obligatoire** : à chaque modification d'un fichier listé dans `APP_SHELL`, **incrémenter `CACHE_NAME`** (ex. `ma-boutique-v3` → `ma-boutique-v4`) dans `frontend/service-worker.js`. Cela force le navigateur à détecter le changement, réinstaller, précharger les nouvelles versions, puis supprimer l'ancien cache via `activate`.

## Fichiers concernés

- Frontend : `frontend/service-worker.js` (`CACHE_NAME`, `APP_SHELL`), `frontend/js/pwa.js`, `frontend/offline.html`.
- Backend : `backend/controllers/configController.js::getManifest` (manifest dynamique, voir [14-configuration-boutique.md](14-configuration-boutique.md)).
