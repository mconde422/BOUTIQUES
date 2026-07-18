/**
 * demandes-ravitaillement.js — Demandes de ravitaillement (CRUD + statuts)
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatDateTime, fillForm, confirmAction, applyBranding,
} from './utils.js';

applyBranding();
const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

const STATUT_BADGE = {
  EN_ATTENTE: 'badge-warning',
  VALIDEE:    'badge-success',
  REFUSEE:    'badge-danger',
  ANNULEE:    'badge-neutral',
};
const STATUT_LABEL = {
  EN_ATTENTE: 'En attente',
  VALIDEE:    'Validée',
  REFUSEE:    'Refusée',
  ANNULEE:    'Annulée',
};

let editingId = null;
let demandesCache = [];
let state = { page: 1, limit: 20, magasin_id: '', statut: '' };

function init() {
  loadMagasins();
  loadDemandes();

  document.getElementById('filterMagasin')?.addEventListener('change', (e) => {
    state.magasin_id = e.target.value; state.page = 1; loadDemandes();
  });
  document.getElementById('filterStatut')?.addEventListener('change', (e) => {
    state.statut = e.target.value; state.page = 1; loadDemandes();
  });

  document.getElementById('addBtn')?.addEventListener('click', () => openModal());
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('demandeModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('demandeForm')?.addEventListener('submit', handleSubmit);
}

async function loadMagasins() {
  try {
    const rows = await api.get('/magasins?actif=1');
    const satellites = rows.filter(m => !m.est_principale);
    const options = satellites.map(m => `<option value="${m.id}">${escapeHtml(m.nom)}</option>`).join('');
    const filterSel = document.getElementById('filterMagasin');
    const formSel    = document.getElementById('magasin_id');
    if (filterSel) filterSel.innerHTML = '<option value="">Tous les magasins</option>' + options;
    if (formSel)    formSel.innerHTML  = '<option value="">Choisir un magasin...</option>' + options;
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadDemandes() {
  const params = new URLSearchParams({
    page: state.page, limit: state.limit, magasin_id: state.magasin_id, statut: state.statut,
  });
  try {
    const { rows } = await api.get(`/demandes-ravitaillement?${params}`);
    demandesCache = rows;
    renderTable(rows);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderTable(rows) {
  const tbody = document.querySelector('#demandesTable tbody');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="table-empty">Aucune demande trouvée</div></td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(d => `
    <tr>
      <td>${escapeHtml(d.magasin_nom)}</td>
      <td>${escapeHtml(d.description)}</td>
      <td><span class="badge ${STATUT_BADGE[d.statut]}">${STATUT_LABEL[d.statut]}</span></td>
      <td>${escapeHtml(d.created_by_name)}</td>
      <td>${formatDateTime(d.created_at)}</td>
      <td>
        <div class="table-actions">
          ${d.statut === 'EN_ATTENTE' ? `
            <button class="btn btn-sm btn-outline" onclick="editDemande(${d.id})">Modifier</button>
            <button class="btn btn-sm btn-danger" onclick="refuserDemande(${d.id})">Refuser</button>
            <button class="btn btn-sm btn-outline" onclick="annulerDemande(${d.id})">Annuler</button>
          ` : '—'}
        </div>
      </td>
    </tr>
  `).join('');
}

function openModal(demande = null) {
  editingId = demande?.id || null;
  const form = document.getElementById('demandeForm');
  form.reset();
  document.getElementById('modalTitle').textContent = demande ? 'Modifier la demande' : 'Nouvelle demande';
  if (demande) fillForm(form, demande);
  document.getElementById('demandeModal').classList.add('open');
}

function closeModal() {
  document.getElementById('demandeModal').classList.remove('open');
  editingId = null;
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn = document.querySelector('button[form="demandeForm"]');
  const data = {
    magasin_id:  parseInt(document.getElementById('magasin_id').value, 10),
    description: document.getElementById('description').value.trim(),
    notes:       document.getElementById('notes').value.trim() || null,
  };

  btn.disabled = true;
  try {
    if (editingId) {
      const { magasin_id, ...updateData } = data;
      await api.put(`/demandes-ravitaillement/${editingId}`, updateData);
      toast('Demande mise à jour.', 'success');
    } else {
      await api.post('/demandes-ravitaillement', data);
      toast('Demande enregistrée.', 'success');
    }
    closeModal();
    loadDemandes();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

window.editDemande = (id) => {
  const demande = demandesCache.find(d => d.id === id);
  if (demande) openModal(demande);
};

window.refuserDemande = async (id) => {
  if (!confirmAction('Refuser cette demande ?')) return;
  try {
    await api.post(`/demandes-ravitaillement/${id}/refuser`);
    toast('Demande refusée.', 'success');
    loadDemandes();
  } catch (err) {
    toast(err.message, 'error');
  }
};

window.annulerDemande = async (id) => {
  if (!confirmAction('Annuler cette demande ?')) return;
  try {
    await api.post(`/demandes-ravitaillement/${id}/annuler`);
    toast('Demande annulée.', 'success');
    loadDemandes();
  } catch (err) {
    toast(err.message, 'error');
  }
};
