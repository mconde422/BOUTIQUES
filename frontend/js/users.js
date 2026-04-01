/**
 * users.js — Gestion des utilisateurs (ADMIN uniquement)
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, formatDateTime, fillForm, confirmAction,
} from './utils.js';

const user = requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let editingId = null;

function init() {
  loadUsers();

  document.getElementById('addBtn')?.addEventListener('click', () => openModal());
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('userModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('userForm')?.addEventListener('submit', handleSubmit);

  // Afficher/masquer champ mot de passe optionnel en mode édition
  document.getElementById('showPassword')?.addEventListener('change', (e) => {
    document.getElementById('passwordGroup').style.display = e.target.checked ? 'block' : 'none';
  });
}

async function loadUsers() {
  try {
    const users = await api.get('/users');
    renderTable(users);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderTable(users) {
  const tbody = document.querySelector('#usersTable tbody');
  if (!tbody) return;

  if (!users.length) {
    tbody.innerHTML = `<tr><td colspan="4"><div class="table-empty">Aucun utilisateur</div></td></tr>`;
    return;
  }

  const currentUser = JSON.parse(localStorage.getItem('user') || '{}');

  tbody.innerHTML = users.map(u => {
    const isSelf    = u.id === currentUser.id;
    const roleBadge = u.role === 'ADMIN'
      ? `<span class="badge badge-primary">ADMIN</span>`
      : `<span class="badge badge-neutral">EMPLOYÉ</span>`;

    return `
      <tr style="cursor:pointer" onclick="viewUserProfile(${u.id})" title="Voir le profil complet">
        <td>
          <div style="display:flex;align-items:center;gap:.75rem">
            <div class="sidebar__avatar" style="width:28px;height:28px;font-size:.75rem">${escapeHtml(u.username[0].toUpperCase())}</div>
            <div>
              <div style="font-weight:600">${escapeHtml(u.username)}</div>
              ${isSelf ? '<div style="font-size:.75rem;color:var(--text-muted)">(vous)</div>' : ''}
            </div>
          </div>
        </td>
        <td>${roleBadge}</td>
        <td>${formatDateTime(u.created_at)}</td>
        <td onclick="event.stopPropagation()">
          <div class="table-actions">
            <button class="btn btn-sm btn-outline" onclick="viewUserProfile(${u.id})">👁 Profil</button>
            <button class="btn btn-sm btn-primary" onclick="editUser(${u.id})">✏️</button>
            ${!isSelf ? `<button class="btn btn-sm btn-danger" onclick="deleteUser(${u.id}, '${escapeHtml(u.username)}')">🗑️</button>` : ''}
          </div>
        </td>
      </tr>`;
  }).join('');
}

function openModal(u = null) {
  editingId = u?.id || null;
  const form  = document.getElementById('userForm');
  const title = document.getElementById('modalTitle');

  form.reset();
  document.getElementById('passwordGroup').style.display    = 'block';
  document.getElementById('showPasswordRow').style.display  = 'none';
  document.getElementById('password').required              = true;

  if (u) {
    title.textContent = 'Modifier l\'utilisateur';
    fillForm(form, u);
    // En édition : mot de passe optionnel
    document.getElementById('password').required             = false;
    document.getElementById('passwordGroup').style.display   = 'none';
    document.getElementById('showPasswordRow').style.display = 'flex';
    document.getElementById('showPassword').checked          = false;
  } else {
    title.textContent = 'Nouvel utilisateur';
  }

  document.getElementById('userModal').classList.add('open');
}

function closeModal() {
  document.getElementById('userModal').classList.remove('open');
  editingId = null;
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn  = document.querySelector('button[form="userForm"]');
  const data = {
    username: document.getElementById('username').value.trim(),
    role:     document.getElementById('role').value,
    password: document.getElementById('password').value || undefined,
  };

  // En mode édition, n'envoyer password que si renseigné
  if (editingId && !data.password) delete data.password;

  btn.disabled = true;
  try {
    if (editingId) {
      await api.put(`/users/${editingId}`, data);
      toast('Utilisateur mis à jour.', 'success');
    } else {
      await api.post('/users', data);
      toast('Utilisateur créé.', 'success');
    }
    closeModal();
    loadUsers();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

window.editUser = async (id) => {
  try {
    const u = await api.get(`/users/${id}`);
    openModal(u);
  } catch (err) {
    toast(err.message, 'error');
  }
};

// ── Profil complet utilisateur ────────────────────────────────
window.viewUserProfile = async (id) => {
  const overlay = document.getElementById('profileModal');
  const body    = document.getElementById('profileBody');
  if (!overlay) return;

  body.innerHTML = '<div style="text-align:center;padding:2rem"><div class="spinner spinner-dark" style="width:36px;height:36px;margin:auto"></div></div>';
  overlay.classList.add('open');

  try {
    const d = await api.get(`/users/${id}/stats`);
    const { user: u, statsVentes, ventesParMois, topProduits, dernieresVentes, connexions, nbConnexions, derniereConnexion } = d;

    const roleBadge = u.role === 'ADMIN'
      ? '<span class="badge badge-primary">ADMIN</span>'
      : '<span class="badge badge-neutral">EMPLOYÉ</span>';

    body.innerHTML = `
      <!-- En-tête utilisateur -->
      <div style="display:flex;align-items:center;gap:1.25rem;margin-bottom:1.5rem">
        <div class="sidebar__avatar" style="width:60px;height:60px;font-size:1.5rem;flex-shrink:0">${escapeHtml(u.username[0].toUpperCase())}</div>
        <div>
          <div style="font-size:1.3rem;font-weight:800">${escapeHtml(u.username)}</div>
          <div style="margin:.25rem 0">${roleBadge}</div>
          <div style="font-size:.8rem;color:var(--text-muted)">
            Créé le ${formatDate(u.created_at)}
            ${derniereConnexion ? ` · Dernière connexion : ${formatDateTime(derniereConnexion.created_at)}` : ''}
          </div>
        </div>
      </div>

      <!-- KPIs ventes -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:.75rem;margin-bottom:1.5rem">
        <div class="card card-body stat-card stat-card--primary" style="padding:.875rem">
          <div class="stat-card__label">Nb ventes</div>
          <div class="stat-card__value" style="font-size:1.4rem">${statsVentes.nb_ventes}</div>
        </div>
        <div class="card card-body stat-card stat-card--success" style="padding:.875rem">
          <div class="stat-card__label">Chiffre d'affaires</div>
          <div class="stat-card__value" style="font-size:1rem">${formatPrice(statsVentes.chiffre_affaires)}</div>
        </div>
        <div class="card card-body stat-card stat-card--primary" style="padding:.875rem">
          <div class="stat-card__label">Unités vendues</div>
          <div class="stat-card__value" style="font-size:1.4rem">${statsVentes.unites_vendues}</div>
        </div>
        <div class="card card-body stat-card stat-card--warning" style="padding:.875rem">
          <div class="stat-card__label">Panier moyen</div>
          <div class="stat-card__value" style="font-size:1rem">${formatPrice(statsVentes.panier_moyen)}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div class="stat-card__label" style="font-size:.7rem;color:var(--text-muted);font-weight:700;text-transform:uppercase">Connexions</div>
          <div style="font-size:1.4rem;font-weight:800">${nbConnexions}</div>
        </div>
      </div>

      <!-- Top produits -->
      ${topProduits.length ? `
      <div class="card" style="margin-bottom:1.25rem">
        <div class="card-header"><span class="card-title">🏆 Top produits vendus</span></div>
        <div class="card-body">
          ${(() => {
            const max = Math.max(...topProduits.map(p => p.qt_vendue));
            return topProduits.map(p => `
              <div style="margin:.5rem 0">
                <div style="display:flex;justify-content:space-between;font-size:.8rem;margin-bottom:3px">
                  <span>${escapeHtml(p.nom)}</span>
                  <span style="font-weight:700">${p.qt_vendue} unités · ${formatPrice(p.ca)}</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width:${Math.round(p.qt_vendue/max*100)}%"></div></div>
              </div>`).join('');
          })()}
        </div>
      </div>` : ''}

      <!-- Ventes récentes -->
      ${dernieresVentes.length ? `
      <div class="card" style="margin-bottom:1.25rem">
        <div class="card-header"><span class="card-title">🧾 20 dernières ventes</span></div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Date</th><th>Médicament</th><th>Quantité</th><th>Total</th></tr></thead>
            <tbody>
              ${dernieresVentes.map(v => `
                <tr>
                  <td>${formatDateTime(v.date_vente)}</td>
                  <td>${escapeHtml(v.medicament)}</td>
                  <td>${v.quantite}</td>
                  <td><strong>${formatPrice(v.prix_total)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>` : '<div class="table-empty" style="margin-bottom:1rem">Aucune vente enregistrée</div>'}

      <!-- Historique de connexions -->
      ${connexions.length ? `
      <div class="card">
        <div class="card-header"><span class="card-title">🔐 Historique de connexion</span><span style="font-size:.8rem;color:var(--text-muted)">${nbConnexions} total</span></div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Date & heure</th><th>Adresse IP</th><th>Navigateur</th></tr></thead>
            <tbody>
              ${connexions.map(c => `
                <tr>
                  <td>${formatDateTime(c.created_at)}</td>
                  <td>${escapeHtml(c.ip_address || '—')}</td>
                  <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.75rem;color:var(--text-muted)"
                      title="${escapeHtml(c.user_agent || '')}">${escapeHtml((c.user_agent || '—').split(' ').slice(0,3).join(' '))}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>` : ''}
    `;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};

document.getElementById('profileModalClose')?.addEventListener('click', () => {
  document.getElementById('profileModal')?.classList.remove('open');
});
document.getElementById('profileModal')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) e.currentTarget.classList.remove('open');
});

window.deleteUser = async (id, nom) => {
  if (!confirmAction(`Supprimer l'utilisateur "${nom}" ?`)) return;
  try {
    await api.delete(`/users/${id}`);
    toast(`"${nom}" supprimé.`, 'success');
    loadUsers();
  } catch (err) {
    toast(err.message, 'error');
  }
};
