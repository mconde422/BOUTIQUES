/**
 * medicaments.js — Gestion des médicaments
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, formatDateTime, isExpired, isExpiringSoon,
  debounce, renderPagination, fillForm, confirmAction,
} from './utils.js';

const user    = requireAuth();
const isAdmin = user?.role === 'ADMIN';

if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}
let state = { page: 1, limit: 20, search: '', categorie: '' };
let editingId = null;

function init() {
  // Masquer bouton add si employé
  if (!isAdmin) {
    document.getElementById('addBtn')?.remove();
    document.querySelectorAll('.admin-action').forEach(el => el.remove());
  }

  loadCategories();
  loadFournisseursSelect();
  loadMedicaments();

  // Recherche avec debounce
  document.getElementById('searchInput')?.addEventListener('input',
    debounce((e) => {
      state.search = e.target.value.trim();
      state.page   = 1;
      loadMedicaments();
    }, 300)
  );

  // Filtre catégorie
  document.getElementById('filterCategorie')?.addEventListener('change', (e) => {
    state.categorie = e.target.value;
    state.page = 1;
    loadMedicaments();
  });

  // Bouton ajouter
  document.getElementById('addBtn')?.addEventListener('click', () => openModal());

  // Fermer modal
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('medModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });

  // Submit formulaire
  document.getElementById('medForm')?.addEventListener('submit', handleSubmit);
}

async function loadFournisseursSelect() {
  if (!isAdmin) return;
  try {
    const rows = await api.get('/fournisseurs?search=&actif=1');
    const sel  = document.getElementById('fournisseur_id');
    if (!sel) return;
    rows.forEach(f => {
      const opt = document.createElement('option');
      opt.value       = f.id;
      opt.textContent = f.nom;
      sel.appendChild(opt);
    });
  } catch (_) {}
}

async function loadCategories() {
  try {
    const cats = await api.get('/medicaments/categories');
    const sel  = document.getElementById('filterCategorie');
    if (!sel) return;
    cats.forEach(cat => {
      const opt = document.createElement('option');
      opt.value       = cat;
      opt.textContent = cat;
      sel.appendChild(opt);
    });
  } catch (_) {}
}

async function loadMedicaments() {
  const params = new URLSearchParams({
    search:    state.search,
    page:      state.page,
    limit:     state.limit,
    categorie: state.categorie,
  });

  setTableLoading(true);

  try {
    const { rows, total } = await api.get(`/medicaments?${params}`);
    renderTable(rows);
    renderPagination('pagination', { page: state.page, total, limit: state.limit }, (p) => {
      state.page = p;
      loadMedicaments();
    });
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    setTableLoading(false);
  }
}

function setTableLoading(on) {
  const tbody = document.querySelector('#medTable tbody');
  if (tbody && on) tbody.innerHTML = '';
}

function renderTable(rows) {
  const tbody = document.querySelector('#medTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `
      <tr><td colspan="7">
        <div class="table-empty">
          <div class="table-empty-icon">💊</div>
          Aucun médicament trouvé
        </div>
      </td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(m => {
    const expired    = isExpired(m.date_expiration);
    const expirSoon  = !expired && isExpiringSoon(m.date_expiration);
    const stockLow   = m.stock <= m.stock_minimum;

    let stockBadge = `<span class="badge badge-success">${m.stock}</span>`;
    if (m.stock === 0)        stockBadge = `<span class="badge badge-danger">Rupture</span>`;
    else if (stockLow)        stockBadge = `<span class="badge badge-warning">${m.stock}</span>`;

    let expirBadge = formatDate(m.date_expiration);
    if (expired)              expirBadge = `<span class="badge badge-danger">Expiré</span>`;
    else if (expirSoon)       expirBadge = `<span class="badge badge-warning">${formatDate(m.date_expiration)}</span>`;

    const actions = isAdmin ? `
      <div class="table-actions">
        <button class="btn btn-sm btn-outline" onclick="editMed(${m.id})">✏️</button>
        <button class="btn btn-sm btn-danger"  onclick="deleteMed(${m.id}, '${escapeHtml(m.nom)}')">🗑️</button>
      </div>` : '';

    return `
      <tr style="cursor:pointer" onclick="viewDetail(${m.id})" title="Voir la fiche complète">
        <td><strong>${escapeHtml(m.nom)}</strong></td>
        <td>${m.categorie ? `<span class="badge badge-neutral">${escapeHtml(m.categorie)}</span>` : '—'}</td>
        <td style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(m.description || '—')}</td>
        <td><strong>${formatPrice(m.prix)}</strong></td>
        <td>${stockBadge}</td>
        <td>${expirBadge}</td>
        <td onclick="event.stopPropagation()">${actions || '<span style="color:var(--text-muted);font-size:.8rem">👁 Voir</span>'}</td>
      </tr>`;
  }).join('');
}

function openModal(med = null) {
  editingId = med?.id || null;
  const form  = document.getElementById('medForm');
  const title = document.getElementById('modalTitle');

  form.reset();
  if (med) {
    title.textContent = 'Modifier le médicament';
    fillForm(form, med);
    // Sélectionner le fournisseur dans le select
    const sel = document.getElementById('fournisseur_id');
    if (sel && med.fournisseur_id) sel.value = med.fournisseur_id;
  } else {
    title.textContent = 'Ajouter un médicament';
  }

  document.getElementById('medModal').classList.add('open');
}

function closeModal() {
  document.getElementById('medModal').classList.remove('open');
  editingId = null;
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn  = document.querySelector('button[form="medForm"]');
  const fournisseurVal = document.getElementById('fournisseur_id')?.value;
  const prixAchatVal   = document.getElementById('prix_achat')?.value;
  const data = {
    nom:             document.getElementById('nom').value.trim(),
    categorie:       document.getElementById('categorie').value.trim() || null,
    description:     document.getElementById('description').value.trim() || null,
    prix:            parseFloat(document.getElementById('prix').value) || 0,
    prix_achat:      prixAchatVal ? parseFloat(prixAchatVal) : null,
    fournisseur_id:  fournisseurVal ? parseInt(fournisseurVal, 10) : null,
    stock:           parseInt(document.getElementById('stock').value, 10) || 0,
    stock_minimum:   parseInt(document.getElementById('stock_minimum').value, 10) || 10,
    date_expiration: document.getElementById('date_expiration').value || null,
  };

  btn.disabled = true;
  try {
    if (editingId) {
      await api.put(`/medicaments/${editingId}`, data);
      toast('Médicament mis à jour avec succès.', 'success');
    } else {
      await api.post('/medicaments', data);
      toast('Médicament ajouté avec succès.', 'success');
    }
    closeModal();
    loadMedicaments();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// Fonctions globales (appelées depuis le HTML via onclick)
window.editMed = async (id) => {
  try {
    const med = await api.get(`/medicaments/${id}`);
    openModal(med);
  } catch (err) {
    toast(err.message, 'error');
  }
};

window.deleteMed = async (id, nom) => {
  if (!confirmAction(`Supprimer "${nom}" ? Cette action est réversible (soft delete).`)) return;
  try {
    await api.delete(`/medicaments/${id}`);
    toast(`"${nom}" supprimé.`, 'success');
    loadMedicaments();
  } catch (err) {
    toast(err.message, 'error');
  }
};

// ── Fiche détail produit ─────────────────────────────────────
window.viewDetail = async (id) => {
  const overlay = document.getElementById('detailModal');
  const body    = document.getElementById('detailBody');
  if (!overlay) return;

  body.innerHTML = '<div style="text-align:center;padding:2rem"><div class="spinner spinner-dark" style="width:36px;height:36px;margin:auto"></div></div>';
  overlay.classList.add('open');

  try {
    const d = await api.get(`/medicaments/${id}/detail`);
    const m = d.medicament;

    const expired   = isExpired(m.date_expiration);
    const expSoon   = !expired && isExpiringSoon(m.date_expiration);
    const stockBadge = m.stock === 0
      ? `<span class="badge badge-danger">Rupture de stock</span>`
      : m.stock <= m.stock_minimum
        ? `<span class="badge badge-warning">${m.stock} (stock bas)</span>`
        : `<span class="badge badge-success">${m.stock} unités</span>`;

    const marge = (m.prix_achat && m.prix)
      ? `<span style="color:var(--color-success)">+${formatPrice(m.prix - m.prix_achat)} (${Math.round((m.prix - m.prix_achat) / m.prix * 100)}%)</span>`
      : '—';

    body.innerHTML = `
      <!-- En-tête produit -->
      <div style="display:grid;grid-template-columns:1fr auto;gap:1rem;margin-bottom:1.5rem;align-items:start">
        <div>
          <h2 style="font-size:1.3rem;font-weight:800;margin-bottom:.4rem">${escapeHtml(m.nom)}</h2>
          ${m.categorie ? `<span class="badge badge-neutral" style="margin-right:.4rem">${escapeHtml(m.categorie)}</span>` : ''}
          ${expired ? '<span class="badge badge-danger">Expiré</span>' : expSoon ? '<span class="badge badge-warning">Expire bientôt</span>' : ''}
        </div>
        ${isAdmin ? `<button class="btn btn-primary btn-sm" onclick="editMed(${m.id});document.getElementById('detailModal').classList.remove('open')">✏️ Modifier</button>` : ''}
      </div>

      <!-- Grille infos principales -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.75rem;margin-bottom:1.5rem">
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Prix vente</div>
          <div style="font-size:1.25rem;font-weight:800;color:var(--color-primary)">${formatPrice(m.prix)}</div>
        </div>
        ${m.prix_achat ? `<div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Prix achat</div>
          <div style="font-size:1.25rem;font-weight:800">${formatPrice(m.prix_achat)}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Marge</div>
          <div style="font-size:1.1rem;font-weight:700">${marge}</div>
        </div>` : ''}
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Stock</div>
          <div style="font-size:1.1rem;font-weight:700">${stockBadge}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Seuil min.</div>
          <div style="font-size:1.1rem;font-weight:700">${m.stock_minimum}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Expiration</div>
          <div style="font-size:.95rem;font-weight:600">${formatDate(m.date_expiration)}</div>
        </div>
      </div>

      ${m.description ? `<div class="card card-body" style="margin-bottom:1.25rem;font-size:.875rem;color:var(--text-secondary)">${escapeHtml(m.description)}</div>` : ''}

      <!-- Fournisseur -->
      ${d.fournisseur ? `
      <div class="card card-body" style="margin-bottom:1.25rem;display:flex;align-items:center;gap:1rem">
        <span style="font-size:1.5rem">🚚</span>
        <div>
          <div style="font-weight:700">${escapeHtml(d.fournisseur.nom)}</div>
          <div style="font-size:.8rem;color:var(--text-muted)">${d.fournisseur.contact_principal || ''} ${d.fournisseur.telephone ? '• ' + escapeHtml(d.fournisseur.telephone) : ''}</div>
        </div>
      </div>` : ''}

      <!-- Statistiques de ventes -->
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:.75rem;margin-bottom:1.5rem">
        <div class="card card-body stat-card stat-card--primary" style="padding:.875rem">
          <div class="stat-card__label">Nb ventes</div>
          <div class="stat-card__value" style="font-size:1.3rem">${d.statsVentes.nb_ventes}</div>
        </div>
        <div class="card card-body stat-card stat-card--success" style="padding:.875rem">
          <div class="stat-card__label">Unités vendues</div>
          <div class="stat-card__value" style="font-size:1.3rem">${d.statsVentes.qt_totale_vendue}</div>
        </div>
        <div class="card card-body stat-card stat-card--success" style="padding:.875rem">
          <div class="stat-card__label">CA généré</div>
          <div class="stat-card__value" style="font-size:1rem">${formatPrice(d.statsVentes.ca_total)}</div>
        </div>
      </div>

      <!-- Ventes par utilisateur -->
      ${d.ventesParUser.length ? `
      <div class="card" style="margin-bottom:1.25rem">
        <div class="card-header"><span class="card-title">👤 Ventes par employé</span></div>
        <div class="card-body">
          ${d.ventesParUser.map(v => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:.4rem 0;border-bottom:1px solid var(--border-color)">
              <span style="font-weight:600">${escapeHtml(v.username)}</span>
              <div style="text-align:right">
                <div style="font-size:.85rem">${v.nb_ventes} ventes · ${v.qt_vendue} unités</div>
                <div style="font-size:.8rem;color:var(--color-success);font-weight:700">${formatPrice(v.ca)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>` : ''}

      <!-- Historique des ventes -->
      ${d.historiqueVentes.length ? `
      <div class="card" style="margin-bottom:1.25rem">
        <div class="card-header"><span class="card-title">📋 Historique des ventes</span><span style="font-size:.8rem;color:var(--text-muted)">${d.historiqueVentes.length} dernières</span></div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Date</th><th>Quantité</th><th>Prix unitaire</th><th>Total</th><th>Vendeur</th></tr></thead>
            <tbody>
              ${d.historiqueVentes.map(v => `
                <tr>
                  <td>${formatDateTime(v.date_vente)}</td>
                  <td>${v.quantite}</td>
                  <td>${formatPrice(v.prix_unitaire)}</td>
                  <td><strong>${formatPrice(v.prix_total)}</strong></td>
                  <td>${escapeHtml(v.vendeur)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>` : '<div class="table-empty" style="margin-bottom:1rem">Aucune vente pour ce produit</div>'}

      <!-- Commandes fournisseur -->
      ${d.commandesFourn.length ? `
      <div class="card">
        <div class="card-header"><span class="card-title">📦 Commandes fournisseur</span></div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Référence</th><th>Date</th><th>Qté commandée</th><th>Qté reçue</th><th>Statut</th><th>Paiement</th></tr></thead>
            <tbody>
              ${d.commandesFourn.map(c => `
                <tr>
                  <td>${escapeHtml(c.reference || '—')}</td>
                  <td>${formatDate(c.date_commande)}</td>
                  <td>${c.quantite_commandee}</td>
                  <td>${c.quantite_recue}</td>
                  <td><span class="badge ${c.statut==='RECUE'?'badge-success':c.statut==='ANNULEE'?'badge-danger':'badge-warning'}">${c.statut}</span></td>
                  <td><span class="badge ${c.statut_paiement==='PAYE'?'badge-success':c.statut_paiement==='PARTIEL'?'badge-warning':'badge-danger'}">${c.statut_paiement}</span></td>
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

// Fermer le modal détail
document.getElementById('detailModalClose')?.addEventListener('click', () => {
  document.getElementById('detailModal')?.classList.remove('open');
});
document.getElementById('detailModal')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) e.currentTarget.classList.remove('open');
});
