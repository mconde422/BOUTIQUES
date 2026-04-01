/**
 * fournisseurs.js — Gestion des fournisseurs & commandes
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, formatDateTime, debounce, fillForm, confirmAction,
} from './utils.js';

const user = requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let editingId = null;

function init() {
  loadFournisseurs();

  document.getElementById('searchInput')?.addEventListener('input',
    debounce(() => loadFournisseurs(), 300)
  );

  document.getElementById('addBtn')?.addEventListener('click', () => openModal());
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('fournModal')?.addEventListener('click', e => { if(e.target===e.currentTarget) closeModal(); });
  document.getElementById('fournForm')?.addEventListener('submit', handleSubmit);

  // Fermer detail panel
  document.getElementById('detailClose')?.addEventListener('click', () => {
    document.getElementById('detailPanel').style.display = 'none';
  });
}

async function loadFournisseurs() {
  const search = document.getElementById('searchInput')?.value.trim() || '';
  try {
    const rows = await api.get(`/fournisseurs?search=${encodeURIComponent(search)}`);
    renderTable(rows);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderTable(rows) {
  const tbody = document.querySelector('#fournTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="table-empty"><div class="table-empty-icon">🚚</div>Aucun fournisseur</div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(f => `
    <tr style="cursor:pointer" onclick="viewFournisseur(${f.id})" title="Voir le détail">
      <td>
        <div style="font-weight:700">${escapeHtml(f.nom)}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">${escapeHtml(f.ville || '')} ${f.pays ? '· '+escapeHtml(f.pays) : ''}</div>
      </td>
      <td>${escapeHtml(f.contact_principal || '—')}</td>
      <td>${escapeHtml(f.telephone || '—')}</td>
      <td><span class="badge badge-neutral">${f.nb_medicaments} produit${f.nb_medicaments!==1?'s':''}</span></td>
      <td><span class="badge badge-primary">${f.nb_commandes} cmd</span></td>
      <td>${f.montant_du > 0
        ? `<span class="badge badge-danger">${formatPrice(f.montant_du)}</span>`
        : '<span class="badge badge-success">À jour</span>'}</td>
      <td onclick="event.stopPropagation()">
        <div class="table-actions">
          <button class="btn btn-sm btn-outline" onclick="editFournisseur(${f.id})">✏️</button>
          <button class="btn btn-sm btn-danger"  onclick="deleteFournisseur(${f.id},'${escapeHtml(f.nom)}')">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');
}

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
  const btn  = e.target.querySelector('button[type=submit]');
  const data = {
    nom:               document.getElementById('nom').value.trim(),
    telephone:         document.getElementById('telephone').value.trim() || null,
    email:             document.getElementById('email').value.trim() || null,
    contact_principal: document.getElementById('contact_principal').value.trim() || null,
    adresse:           document.getElementById('adresse').value.trim() || null,
    ville:             document.getElementById('ville').value.trim() || null,
    pays:              document.getElementById('pays').value.trim() || 'Guinée',
    notes:             document.getElementById('notes').value.trim() || null,
  };
  btn.disabled = true;
  try {
    if (editingId) {
      await api.put(`/fournisseurs/${editingId}`, data);
      toast('Fournisseur mis à jour.', 'success');
    } else {
      await api.post('/fournisseurs', data);
      toast('Fournisseur créé.', 'success');
    }
    closeModal();
    loadFournisseurs();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

window.editFournisseur = async (id) => {
  try {
    const f = await api.get(`/fournisseurs/${id}`);
    openModal(f.fournisseur);
  } catch (err) { toast(err.message, 'error'); }
};

window.deleteFournisseur = async (id, nom) => {
  if (!confirmAction(`Désactiver le fournisseur "${nom}" ?`)) return;
  try {
    await api.delete(`/fournisseurs/${id}`);
    toast('Fournisseur désactivé.', 'success');
    loadFournisseurs();
  } catch (err) { toast(err.message, 'error'); }
};

window.viewFournisseur = async (id) => {
  const panel = document.getElementById('detailPanel');
  const body  = document.getElementById('detailBody');
  body.innerHTML = '<div style="text-align:center;padding:2rem"><div class="spinner spinner-dark" style="width:32px;height:32px;margin:auto"></div></div>';
  panel.style.display = 'block';

  try {
    const d = await api.get(`/fournisseurs/${id}`);
    const f = d.fournisseur;

    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:1.25rem">
        <div>
          <h3 style="font-size:1.1rem;font-weight:800">${escapeHtml(f.nom)}</h3>
          <div style="font-size:.8rem;color:var(--text-muted)">${escapeHtml(f.ville||'')} · ${escapeHtml(f.pays||'')}</div>
        </div>
        <button class="btn btn-primary btn-sm" onclick="editFournisseur(${f.id})">✏️ Modifier</button>
      </div>

      <!-- Contacts -->
      <div class="card card-body" style="margin-bottom:1rem;font-size:.875rem">
        ${f.contact_principal ? `<div><strong>Contact :</strong> ${escapeHtml(f.contact_principal)}</div>` : ''}
        ${f.telephone ? `<div><strong>Tél :</strong> ${escapeHtml(f.telephone)}</div>` : ''}
        ${f.email ? `<div><strong>Email :</strong> ${escapeHtml(f.email)}</div>` : ''}
        ${f.adresse ? `<div><strong>Adresse :</strong> ${escapeHtml(f.adresse)}</div>` : ''}
        ${f.notes ? `<div style="margin-top:.5rem;color:var(--text-muted)">${escapeHtml(f.notes)}</div>` : ''}
      </div>

      <!-- Stats financières -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-bottom:1rem">
        <div class="card card-body stat-card stat-card--primary" style="padding:.75rem">
          <div class="stat-card__label">Total achats</div>
          <div style="font-size:1rem;font-weight:800">${formatPrice(d.stats.total_commandes)}</div>
        </div>
        <div class="card card-body ${d.stats.total_du>0?'stat-card--danger':'stat-card--success'}" style="padding:.75rem">
          <div class="stat-card__label">Montant dû</div>
          <div style="font-size:1rem;font-weight:800">${formatPrice(d.stats.total_du)}</div>
        </div>
      </div>

      <!-- Médicaments fournis -->
      ${d.medicaments.length ? `
      <div class="card" style="margin-bottom:1rem">
        <div class="card-header"><span class="card-title">💊 Produits (${d.medicaments.length})</span></div>
        <div style="max-height:180px;overflow-y:auto">
          ${d.medicaments.map(m => `
            <div style="display:flex;justify-content:space-between;padding:.5rem 1rem;border-bottom:1px solid var(--border-color);font-size:.85rem">
              <span>${escapeHtml(m.nom)}</span>
              <div style="text-align:right">
                <div style="font-weight:600">${formatPrice(m.prix)}</div>
                <div style="font-size:.75rem;color:var(--text-muted)">Stock: ${m.stock}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>` : ''}

      <!-- Commandes -->
      ${d.commandes.length ? `
      <div class="card">
        <div class="card-header"><span class="card-title">📦 Commandes</span></div>
        <div style="max-height:200px;overflow-y:auto">
          ${d.commandes.map(c => `
            <div style="padding:.5rem 1rem;border-bottom:1px solid var(--border-color);font-size:.82rem">
              <div style="display:flex;justify-content:space-between">
                <span style="font-weight:600">${escapeHtml(c.reference||'—')}</span>
                <span>${formatPrice(c.montant_total)}</span>
              </div>
              <div style="display:flex;gap:.4rem;margin-top:.2rem">
                <span class="badge ${c.statut==='RECUE'?'badge-success':c.statut==='ANNULEE'?'badge-danger':'badge-warning'}" style="font-size:.7rem">${c.statut}</span>
                <span class="badge ${c.statut_paiement==='PAYE'?'badge-success':c.statut_paiement==='PARTIEL'?'badge-warning':'badge-danger'}" style="font-size:.7rem">${c.statut_paiement}</span>
                <span style="color:var(--text-muted)">${formatDate(c.date_commande)}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>` : '<div class="table-empty" style="padding:1rem">Aucune commande</div>'}
    `;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};
