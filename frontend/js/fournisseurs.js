/**
 * fournisseurs.js — Gestion des fournisseurs
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, debounce, fillForm, confirmAction, applyBranding,
} from './utils.js';

applyBranding();
let editingId    = null;
let selectedId   = null;
let allRows      = [];

const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

function init() {
  loadFournisseurs();

  document.getElementById('searchInput')?.addEventListener('input',
    debounce(() => loadFournisseurs(), 250)
  );
  document.getElementById('filterActif')?.addEventListener('change', () => loadFournisseurs());

  document.getElementById('addBtn')?.addEventListener('click', () => openModal());
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('fournModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('fournForm')?.addEventListener('submit', handleSubmit);

  document.getElementById('detailClose')?.addEventListener('click', closeDetail);
}

// ── Chargement ───────────────────────────────────────────────

async function loadFournisseurs() {
  const search = document.getElementById('searchInput')?.value.trim() || '';
  const actif  = document.getElementById('filterActif')?.value || '';
  try {
    const params = new URLSearchParams({ search });
    if (actif === '1') params.append('actif', '1');
    allRows = await api.get(`/fournisseurs?${params}`);
    renderTable(allRows);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ── Table ────────────────────────────────────────────────────

function renderTable(rows) {
  const tbody = document.querySelector('#fournTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="table-empty">Aucun fournisseur trouvé</div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(f => {
    const isSelected = f.id === selectedId;
    return `
    <tr style="cursor:pointer${isSelected ? ';background:var(--color-primary-light)' : ''}"
        onclick="viewFournisseur(${f.id})">
      <td>
        <div style="font-weight:700">${escapeHtml(f.nom)}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">
          ${[f.ville, f.pays].filter(Boolean).map(escapeHtml).join(' · ')}
        </div>
      </td>
      <td>
        <div>${escapeHtml(f.contact_principal || '—')}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">${escapeHtml(f.telephone || '')}</div>
      </td>
      <td>${escapeHtml(f.email || '—')}</td>
      <td><span class="badge badge-neutral">${f.nb_produits} produit${f.nb_produits !== 1 ? 's' : ''}</span></td>
      <td><span class="badge badge-primary">${f.nb_commandes} commande${f.nb_commandes !== 1 ? 's' : ''}</span></td>
      <td>${f.montant_du > 0
        ? `<span class="badge badge-danger">${formatPrice(f.montant_du)}</span>`
        : '<span class="badge badge-success">Soldé</span>'}</td>
      <td onclick="event.stopPropagation()">
        <div class="table-actions">
          ${f.is_active
            ? `<button class="btn btn-sm btn-outline" type="button" onclick="editFournisseur(${f.id})">Modifier</button>
               <button class="btn btn-sm btn-danger"  type="button" onclick="desactiverFournisseur(${f.id},'${escapeHtml(f.nom)}')">Désactiver</button>`
            : `<button class="btn btn-sm btn-success" type="button" onclick="reactiverFournisseur(${f.id})">Réactiver</button>`
          }
        </div>
      </td>
    </tr>`;
  }).join('');
}

// ── Panneau détail ───────────────────────────────────────────

window.viewFournisseur = async (id) => {
  selectedId = id;
  renderTable(allRows); // Highlight la ligne

  const panel = document.getElementById('detailPanel');
  const body  = document.getElementById('detailBody');
  panel.classList.add('open');
  body.innerHTML = '<div style="padding:2rem;text-align:center;color:var(--text-muted)">Chargement...</div>';

  try {
    const { fournisseur: f, produits, commandes, stats } = await api.get(`/fournisseurs/${id}`);

    const statutBadge = f.is_active
      ? '<span class="badge badge-success">Actif</span>'
      : '<span class="badge badge-danger">Inactif</span>';

    body.innerHTML = `

      <!-- En-tête -->
      <div style="margin-bottom:1.25rem">
        <div style="display:flex;justify-content:space-between;align-items:start;gap:.5rem">
          <div>
            <div style="font-size:1.15rem;font-weight:800;margin-bottom:.3rem">${escapeHtml(f.nom)}</div>
            <div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap">
              ${statutBadge}
              ${f.ville ? `<span style="font-size:.8rem;color:var(--text-muted)">${escapeHtml(f.ville)}${f.pays ? ' · '+escapeHtml(f.pays) : ''}</span>` : ''}
            </div>
          </div>
          <button class="btn btn-primary btn-sm" type="button" onclick="editFournisseur(${f.id})">Modifier</button>
        </div>
      </div>

      <!-- Contacts -->
      <div class="card" style="margin-bottom:1rem">
        <div class="card-header"><span class="card-title">Coordonnées</span></div>
        <div class="card-body" style="font-size:.875rem;display:grid;gap:.4rem">
          ${f.contact_principal ? `<div><strong>Contact :</strong> ${escapeHtml(f.contact_principal)}</div>` : ''}
          ${f.telephone         ? `<div><strong>Téléphone :</strong> ${escapeHtml(f.telephone)}</div>`       : ''}
          ${f.email             ? `<div><strong>Email :</strong> ${escapeHtml(f.email)}</div>`               : ''}
          ${f.adresse           ? `<div><strong>Adresse :</strong> ${escapeHtml(f.adresse)}</div>`           : ''}
          ${f.notes             ? `<div style="margin-top:.5rem;color:var(--text-muted);font-style:italic">${escapeHtml(f.notes)}</div>` : ''}
          ${!f.contact_principal && !f.telephone && !f.email ? '<div style="color:var(--text-muted)">Aucune coordonnée renseignée</div>' : ''}
        </div>
      </div>

      <!-- KPIs financiers -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-bottom:1rem">
        <div class="card card-body stat-card stat-card--primary" style="padding:.75rem">
          <div class="stat-card__label">Commandes</div>
          <div style="font-size:1.3rem;font-weight:800">${stats.nb_commandes}</div>
        </div>
        <div class="card card-body stat-card stat-card--success" style="padding:.75rem">
          <div class="stat-card__label">Total achats</div>
          <div style="font-size:.95rem;font-weight:800">${formatPrice(stats.total_commandes)}</div>
        </div>
        <div class="card card-body stat-card stat-card--success" style="padding:.75rem">
          <div class="stat-card__label">Total payé</div>
          <div style="font-size:.95rem;font-weight:800">${formatPrice(stats.total_paye)}</div>
        </div>
        <div class="card card-body ${stats.total_du > 0 ? 'stat-card--danger' : 'stat-card--success'}" style="padding:.75rem">
          <div class="stat-card__label">Reste dû</div>
          <div style="font-size:.95rem;font-weight:800">${formatPrice(stats.total_du)}</div>
        </div>
      </div>

      <!-- Produits fournis -->
      <div class="card" style="margin-bottom:1rem">
        <div class="card-header">
          <span class="card-title">Produits fournis (${produits.length})</span>
        </div>
        ${produits.length ? `
        <div class="table-wrap" style="max-height:200px;overflow-y:auto">
          <table class="table" style="font-size:.82rem">
            <thead><tr><th>Nom</th><th>Stock</th><th>Prix gros</th><th>Prix achat</th></tr></thead>
            <tbody>
              ${produits.map(m => `
                <tr>
                  <td>${escapeHtml(m.nom)}${m.is_deleted ? ' <span class="badge badge-danger" style="font-size:.65rem">Supprimé</span>' : ''}</td>
                  <td><span class="badge ${m.stock === 0 ? 'badge-danger' : m.stock <= m.stock_minimum ? 'badge-warning' : 'badge-success'}">${m.stock}</span></td>
                  <td>${formatPrice(m.prix_vente_gros)}</td>
                  <td>${m.prix_achat ? formatPrice(m.prix_achat) : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>` : '<div class="card-body table-empty">Aucun produit lié à ce fournisseur</div>'}
      </div>

      <!-- Historique commandes -->
      <div class="card">
        <div class="card-header"><span class="card-title">Historique commandes</span></div>
        ${commandes.length ? `
        <div class="table-wrap" style="max-height:220px;overflow-y:auto">
          <table class="table" style="font-size:.82rem">
            <thead><tr><th>Réf.</th><th>Date</th><th>Montant</th><th>Payé</th><th>Statut</th><th>Paiement</th></tr></thead>
            <tbody>
              ${commandes.map(c => `
                <tr>
                  <td><strong>${escapeHtml(c.reference || '—')}</strong></td>
                  <td>${formatDate(c.date_commande)}</td>
                  <td>${formatPrice(c.montant_total)}</td>
                  <td>${formatPrice(c.montant_paye)}</td>
                  <td><span class="badge ${c.statut==='RECUE'?'badge-success':c.statut==='ANNULEE'?'badge-danger':'badge-warning'}">${c.statut}</span></td>
                  <td><span class="badge ${c.statut_paiement==='PAYE'?'badge-success':c.statut_paiement==='PARTIEL'?'badge-warning':'badge-danger'}">${c.statut_paiement}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>` : '<div class="card-body table-empty">Aucune commande enregistrée</div>'}
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};

function closeDetail() {
  selectedId = null;
  document.getElementById('detailPanel')?.classList.remove('open');
  renderTable(allRows);
}

// ── Modal création / modification ────────────────────────────

function openModal(f = null) {
  editingId = f?.id || null;
  const form = document.getElementById('fournForm');
  document.getElementById('modalTitle').textContent = f ? 'Modifier le fournisseur' : 'Nouveau fournisseur';
  form.reset();
  if (f) fillForm(form, f);
  document.getElementById('fournModal').classList.add('open');
}

function closeModal() {
  document.getElementById('fournModal').classList.remove('open');
  editingId = null;
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn  = document.querySelector('button[form="fournForm"]');
  const data = {
    nom:               document.getElementById('nom').value.trim(),
    contact_principal: document.getElementById('contact_principal').value.trim() || null,
    telephone:         document.getElementById('telephone').value.trim() || null,
    email:             document.getElementById('email').value.trim() || null,
    adresse:           document.getElementById('adresse').value.trim() || null,
    ville:             document.getElementById('ville').value.trim() || null,
    pays:              document.getElementById('pays').value.trim() || 'Guinée',
    notes:             document.getElementById('notes').value.trim() || null,
  };

  if (btn) btn.disabled = true;
  try {
    if (editingId) {
      await api.put(`/fournisseurs/${editingId}`, data);
      toast('Fournisseur mis à jour.', 'success');
      if (selectedId === editingId) window.viewFournisseur(editingId);
    } else {
      await api.post('/fournisseurs', data);
      toast('Fournisseur créé.', 'success');
    }
    closeModal();
    loadFournisseurs();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

// ── Actions globales ─────────────────────────────────────────

window.editFournisseur = async (id) => {
  try {
    const { fournisseur } = await api.get(`/fournisseurs/${id}`);
    openModal(fournisseur);
  } catch (err) { toast(err.message, 'error'); }
};

window.desactiverFournisseur = async (id, nom) => {
  if (!confirmAction(`Désactiver "${nom}" ? Il ne sera plus visible dans les listes actives.`)) return;
  try {
    await api.delete(`/fournisseurs/${id}`);
    toast('Fournisseur désactivé.', 'success');
    if (selectedId === id) closeDetail();
    loadFournisseurs();
  } catch (err) { toast(err.message, 'error'); }
};

window.reactiverFournisseur = async (id) => {
  try {
    const { fournisseur: f } = await api.get(`/fournisseurs/${id}`);
    await api.put(`/fournisseurs/${id}`, { ...f, is_active: true });
    toast('Fournisseur réactivé.', 'success');
    loadFournisseurs();
  } catch (err) { toast(err.message, 'error'); }
};
