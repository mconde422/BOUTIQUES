/**
 * utils.js — Utilitaires partagés entre toutes les pages
 */

import api from './api.js';
import './pwa.js'; // enregistrement du service worker (import pour effet de bord)

// ── Protection XSS ────────────────────────────────────────────
export function escapeHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#039;');
}

// ── Toast Notifications ───────────────────────────────────────
const TOAST_ICONS = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };

export function toast(message, type = 'success', duration = 3500) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id        = 'toast-container';
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `
    <span class="toast__icon">${TOAST_ICONS[type] || '•'}</span>
    <span class="toast__text">${escapeHtml(message)}</span>
  `;
  el.addEventListener('click', () => el.remove());
  container.appendChild(el);

  setTimeout(() => el.remove(), duration);
}

// ── Guard d'authentification (session serveur, plus de token local) ───
export async function requireAuth(requiredRole = null) {
  const user = await api.get('/auth/me').catch(() => null);

  if (!user) {
    window.location.href = '/pages/login.html';
    return null;
  }

  if (requiredRole && user.role !== requiredRole) {
    window.location.href = '/pages/dashboard.html';
    return null;
  }

  return user;
}

// ── Filtrage sidebar par rôle ─────────────────────────────────
export function initSidebar(user) {
  // Afficher le nom et le rôle
  const usernameEl = document.getElementById('sidebarUsername');
  const roleEl     = document.getElementById('sidebarRole');
  const avatarEl   = document.getElementById('sidebarAvatar');

  if (usernameEl) usernameEl.textContent = user.username;
  if (roleEl)     roleEl.textContent     = user.role;
  if (avatarEl)   avatarEl.textContent   = user.username[0].toUpperCase();

  // Masquer les liens admin pour les employés
  document.querySelectorAll('[data-admin-only]').forEach(el => {
    if (user.role !== 'ADMIN') el.style.display = 'none';
  });

  // Mettre en surbrillance le lien actif
  const currentPage = window.location.pathname.split('/').pop();
  document.querySelectorAll('.sidebar__link').forEach(link => {
    const href = link.getAttribute('href');
    if (href && href.includes(currentPage)) {
      link.classList.add('active');
    }
  });

  // Déconnexion
  document.getElementById('logoutBtn')?.addEventListener('click', async () => {
    await api.post('/auth/logout').catch(() => {});
    window.location.href = '/pages/login.html';
  });
}

// ── Branding dynamique (nom et couleurs de la boutique) ───────
let _shopName = 'Ma Boutique';

export function getShopName() {
  return _shopName;
}

export async function applyBranding() {
  try {
    const res = await fetch('/api/config');
    if (!res.ok) return;
    const config = await res.json();

    if (config.nom) {
      _shopName = config.nom;
      document.title = document.title.replace(/Ma Boutique/i, config.nom);
      document.querySelectorAll('[data-brand-name]').forEach(el => {
        el.textContent = config.nom;
      });
    }
    if (config.couleurPrincipale) {
      document.documentElement.style.setProperty('--color-primary', config.couleurPrincipale);
    }
    if (config.couleurSecondaire) {
      document.documentElement.style.setProperty('--color-primary-dark', config.couleurSecondaire);
    }
  } catch (_) {
    // Branding non critique : on continue avec les valeurs par défaut si l'API est indisponible
  }
}

// ── Dark mode ────────────────────────────────────────────────
export function initDarkMode() {
  const saved = localStorage.getItem('darkMode') === 'true';
  const btn   = document.getElementById('darkToggle');

  if (saved) {
    document.documentElement.classList.add('dark');
    if (btn) btn.classList.add('on');
  }

  btn?.addEventListener('click', () => {
    const isDark = document.documentElement.classList.toggle('dark');
    localStorage.setItem('darkMode', isDark);
    if (isDark) btn.classList.add('on');
    else        btn.classList.remove('on');
  });
}

// ── Debounce ─────────────────────────────────────────────────
export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

// ── Formatage prix en GNF (Franc Guinéen) ────────────────────
export function formatPrice(val) {
  const n = Math.round(parseFloat(val));
  if (isNaN(n)) return '—';
  return new Intl.NumberFormat('fr-FR', {
    style: 'decimal',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(n) + ' GNF';
}

// ── Formatage date ───────────────────────────────────────────
export function formatDate(str) {
  if (!str) return '—';
  const d = new Date(str);
  if (isNaN(d)) return str;
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function formatDateTime(str) {
  if (!str) return '—';
  const d = new Date(str);
  if (isNaN(d)) return str;
  return d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ── Vérification expiration ───────────────────────────────────
export function isExpired(dateStr) {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date();
}

export function isExpiringSoon(dateStr, joursAvant = 30) {
  if (!dateStr) return false;
  const exp   = new Date(dateStr);
  const limit = new Date();
  limit.setDate(limit.getDate() + joursAvant);
  return exp <= limit && exp >= new Date();
}

// ── Pagination ───────────────────────────────────────────────
export function renderPagination(containerId, { page, total, limit }, onPageChange) {
  const container  = document.getElementById(containerId);
  if (!container) return;

  const totalPages = Math.ceil(total / limit);
  container.innerHTML = '';

  if (totalPages <= 1) {
    const info = document.createElement('span');
    info.className   = 'page-info';
    info.textContent = `${total} résultat${total !== 1 ? 's' : ''}`;
    container.appendChild(info);
    return;
  }

  const makeBtn = (label, targetPage, disabled = false, active = false) => {
    const btn = document.createElement('button');
    btn.className   = `page-btn${active ? ' active' : ''}`;
    btn.textContent = label;
    btn.disabled    = disabled;
    btn.onclick     = () => onPageChange(targetPage);
    return btn;
  };

  container.appendChild(makeBtn('«', 1,        page <= 1));
  container.appendChild(makeBtn('‹', page - 1, page <= 1));

  // Fenêtre de pages visible
  const start = Math.max(1, page - 2);
  const end   = Math.min(totalPages, page + 2);

  for (let i = start; i <= end; i++) {
    container.appendChild(makeBtn(i, i, false, i === page));
  }

  container.appendChild(makeBtn('›', page + 1, page >= totalPages));
  container.appendChild(makeBtn('»', totalPages, page >= totalPages));

  const info = document.createElement('span');
  info.className   = 'page-info';
  info.textContent = `${total} résultat${total !== 1 ? 's' : ''}`;
  container.appendChild(info);
}

// ── Confirmation modal simple ────────────────────────────────
export function confirmAction(message) {
  return window.confirm(message);
}

// ── Setvalues dans un formulaire ─────────────────────────────
export function fillForm(form, data) {
  Object.entries(data).forEach(([key, val]) => {
    const el = form.elements[key];
    if (!el) return;
    if (el.type === 'checkbox') {
      el.checked = Boolean(val);
    } else if (el.type === 'date' && val) {
      el.value = String(val).slice(0, 10);
    } else {
      el.value = val ?? '';
    }
  });
}

// ── Sérialiser formulaire → objet ────────────────────────────
export function serializeForm(form) {
  const data = {};
  new FormData(form).forEach((val, key) => {
    data[key] = val === '' ? null : val;
  });
  return data;
}
