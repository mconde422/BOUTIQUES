/**
 * pwa.js — Enregistrement du service worker (installation PWA)
 * Importé une seule fois par utils.js, chargé par toutes les pages.
 */

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch(() => {
      // Non bloquant : l'application fonctionne normalement sans service worker.
    });
  });
}
