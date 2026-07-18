// service-worker.js — Cache de l'app shell pour l'installation PWA.
// Incrémenter CACHE_NAME à chaque modification d'un fichier listé dans APP_SHELL,
// sinon les navigateurs ayant déjà installé la PWA continueront de servir
// l'ancienne version indéfiniment (voir CLAUDE.md §5, piège n°2).
const CACHE_NAME = 'boutique-shell-v5';

const APP_SHELL = [
  '/',
  '/offline.html',
  '/pages/login.html',
  '/pages/dashboard.html',
  '/pages/produits.html',
  '/pages/stock.html',
  '/pages/ventes.html',
  '/pages/recu.html',
  '/pages/retours.html',
  '/pages/emprunts.html',
  '/pages/magasins.html',
  '/pages/ravitaillement.html',
  '/pages/demandes-ravitaillement.html',
  '/pages/controle-physique.html',
  '/pages/situation-magasins.html',
  '/pages/fournisseurs.html',
  '/pages/achats.html',
  '/pages/depenses.html',
  '/pages/recettes.html',
  '/pages/users.html',
  '/pages/stats.html',
  '/pages/rapports.html',
  '/css/main.css',
  '/css/variables.css',
  '/css/components.css',
  '/css/print.css',
  '/js/api.js',
  '/js/auth.js',
  '/js/utils.js',
  '/js/pwa.js',
  '/js/dashboard.js',
  '/js/produits.js',
  '/js/stock.js',
  '/js/ventes.js',
  '/js/recu.js',
  '/js/retours.js',
  '/js/emprunts.js',
  '/js/magasins.js',
  '/js/ravitaillement.js',
  '/js/demandes-ravitaillement.js',
  '/js/controle-physique.js',
  '/js/situation-magasins.js',
  '/js/fournisseurs.js',
  '/js/achats.js',
  '/js/depenses.js',
  '/js/recettes.js',
  '/js/users.js',
  '/js/stats.js',
  '/js/rapports.js',
  '/icons/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Jamais de cache pour l'API ni le manifest dynamique : données toujours fraîches
  // (stock, prix, ventes — une réponse périmée ici serait dangereuse pour la caisse).
  if (url.pathname.startsWith('/api/') || url.pathname === '/manifest.json') {
    return;
  }

  // Navigation entre pages : réseau d'abord (toujours la version la plus à jour si
  // le serveur répond), repli sur le cache, puis sur la page hors-ligne en dernier recours.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((response) => {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          return response;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('/offline.html'))
        )
    );
    return;
  }

  // Assets statiques (JS, CSS, icônes) : cache d'abord, avec mise à jour en arrière-plan.
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
