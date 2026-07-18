/**
 * depenses.js — Gestion des dépenses de la boutique (ADMIN)
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, debounce, renderPagination, fillForm, confirmAction, applyBranding,
} from './utils.js';

applyBranding();
const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let state = { page: 1, limit: 20, categorie_id: '', magasin_id: '', dateDebut: '', dateFin: '' };
let editingId = null;
let categories = [];
let magasins = [];
let depensesCache = [];

function init() {
  loadCategories();
  loadMagasins();
  loadDepenses();

  document.getElementById('filterCategorie')?.addEventListener('change', (e) => {
    state.categorie_id = e.target.value; state.page = 1; loadDepenses();
  });
  document.getElementById('filterMagasin')?.addEventListener('change', (e) => {
    state.magasin_id = e.target.value; state.page = 1; loadDepenses();
  });
  document.getElementById('filterDateDebut')?.addEventListener('change', (e) => {
    state.dateDebut = e.target.value; state.page = 1; loadDepenses();
  });
  document.getElementById('filterDateFin')?.addEventListener('change', (e) => {
    state.dateFin = e.target.value; state.page = 1; loadDepenses();
  });

  document.getElementById('addBtn')?.addEventListener('click', () => openModal());
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('depenseModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('depenseForm')?.addEventListener('submit', handleSubmit);

  document.getElementById('addCategorieBtn')?.addEventListener('click', openCategorieModal);
  document.getElementById('categorieModalClose')?.addEventListener('click', closeCategorieModal);
  document.getElementById('categorieModalCloseBtn')?.addEventListener('click', closeCategorieModal);
  document.getElementById('categorieModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeCategorieModal();
  });
  document.getElementById('newCategorieForm')?.addEventListener('submit', handleNewCategorie);
}

async function loadCategories() {
  try {
    categories = await api.get('/categories-depenses');
    const filterSel = document.getElementById('filterCategorie');
    const formSel    = document.getElementById('categorie_id');
    [filterSel, formSel].forEach(sel => {
      if (!sel) return;
      const keepFirst = sel.querySelector('option');
      sel.innerHTML = '';
      if (keepFirst) sel.appendChild(keepFirst);
    });
    categories.forEach(c => {
      const opt1 = document.createElement('option');
      opt1.value = c.id; opt1.textContent = c.nom;
      filterSel?.appendChild(opt1);
      const opt2 = document.createElement('option');
      opt2.value = c.id; opt2.textContent = c.nom;
      formSel?.appendChild(opt2);
    });
    renderCategorieList();
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadMagasins() {
  try {
    magasins = await api.get('/magasins?actif=1');
    const filterSel = document.getElementById('filterMagasin');
    const formSel    = document.getElementById('magasin_id');
    [filterSel, formSel].forEach(sel => {
      if (!sel) return;
      const keepFirst = sel.querySelector('option');
      sel.innerHTML = '';
      if (keepFirst) sel.appendChild(keepFirst);
    });
    magasins.forEach(m => {
      const opt1 = document.createElement('option');
      opt1.value = m.id; opt1.textContent = m.nom;
      filterSel?.appendChild(opt1);
      const opt2 = document.createElement('option');
      opt2.value = m.id; opt2.textContent = m.nom;
      formSel?.appendChild(opt2);
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadDepenses() {
  const params = new URLSearchParams({
    page: state.page, limit: state.limit,
    categorie_id: state.categorie_id, magasin_id: state.magasin_id,
    dateDebut: state.dateDebut, dateFin: state.dateFin,
  });
  try {
    const { rows, total } = await api.get(`/depenses?${params}`);
    depensesCache = rows;
    renderTable(rows);
    renderPagination('pagination', { page: state.page, total, limit: state.limit }, (p) => {
      state.page = p;
      loadDepenses();
    });
    const totalMontant = rows.reduce((s, d) => s + parseFloat(d.montant), 0);
    document.getElementById('kpiTotal').textContent = formatPrice(totalMontant);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderTable(rows) {
  const tbody = document.querySelector('#depensesTable tbody');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="table-empty">Aucune dépense trouvée</div></td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(d => `
    <tr>
      <td>${formatDate(d.date_depense)}</td>
      <td><span class="badge badge-neutral">${escapeHtml(d.categorie_nom)}</span></td>
      <td>${escapeHtml(d.magasin_nom)}</td>
      <td>${escapeHtml(d.description || '—')}</td>
      <td><strong>${formatPrice(d.montant)}</strong></td>
      <td>${escapeHtml(d.created_by_name)}</td>
      <td>
        <div class="table-actions">
          <button class="btn btn-sm btn-outline" onclick="editDepense(${d.id})">✏️</button>
          <button class="btn btn-sm btn-danger" onclick="deleteDepense(${d.id})">🗑️</button>
        </div>
      </td>
    </tr>
  `).join('');
}

function openModal(dep = null) {
  editingId = dep?.id || null;
  const form  = document.getElementById('depenseForm');
  form.reset();
  if (dep) {
    document.getElementById('modalTitle').textContent = 'Modifier la dépense';
    fillForm(form, dep);
  } else {
    document.getElementById('modalTitle').textContent = 'Nouvelle dépense';
    document.getElementById('date_depense').value = new Date().toISOString().slice(0, 10);
    const principale = magasins.find(m => m.est_principale);
    if (principale) document.getElementById('magasin_id').value = principale.id;
  }
  document.getElementById('depenseModal').classList.add('open');
}

function closeModal() {
  document.getElementById('depenseModal').classList.remove('open');
  editingId = null;
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn  = document.querySelector('button[form="depenseForm"]');
  const data = {
    categorie_id: parseInt(document.getElementById('categorie_id').value, 10),
    magasin_id:   parseInt(document.getElementById('magasin_id').value, 10),
    montant:      parseFloat(document.getElementById('montant').value) || 0,
    date_depense: document.getElementById('date_depense').value,
    description:  document.getElementById('description').value.trim() || null,
  };

  btn.disabled = true;
  try {
    if (editingId) {
      await api.put(`/depenses/${editingId}`, data);
      toast('Dépense mise à jour.', 'success');
    } else {
      await api.post('/depenses', data);
      toast('Dépense enregistrée.', 'success');
    }
    closeModal();
    loadDepenses();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

window.editDepense = (id) => {
  const dep = depensesCache.find(d => d.id === id);
  if (dep) openModal(dep);
};

window.deleteDepense = async (id) => {
  if (!confirmAction('Supprimer cette dépense ?')) return;
  try {
    await api.delete(`/depenses/${id}`);
    toast('Dépense supprimée.', 'success');
    loadDepenses();
  } catch (err) {
    toast(err.message, 'error');
  }
};

// ── Catégories ─────────────────────────────────────────────
function openCategorieModal() {
  document.getElementById('categorieModal').classList.add('open');
}
function closeCategorieModal() {
  document.getElementById('categorieModal').classList.remove('open');
}

function renderCategorieList() {
  const el = document.getElementById('categorieList');
  if (!el) return;
  if (!categories.length) {
    el.innerHTML = '<div class="table-empty">Aucune catégorie</div>';
    return;
  }
  el.innerHTML = categories.map(c => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:.4rem 0;border-bottom:1px solid var(--border-color)">
      <span>${escapeHtml(c.nom)}</span>
      <button class="btn btn-sm btn-danger" onclick="deleteCategorie(${c.id})">🗑️</button>
    </div>
  `).join('');
}

async function handleNewCategorie(e) {
  e.preventDefault();
  const input = document.getElementById('newCategorieNom');
  const nom = input.value.trim();
  if (!nom) return;
  try {
    await api.post('/categories-depenses', { nom });
    input.value = '';
    toast('Catégorie ajoutée.', 'success');
    loadCategories();
  } catch (err) {
    toast(err.message, 'error');
  }
}

window.deleteCategorie = async (id) => {
  if (!confirmAction('Supprimer cette catégorie ?')) return;
  try {
    await api.delete(`/categories-depenses/${id}`);
    toast('Catégorie supprimée.', 'success');
    loadCategories();
  } catch (err) {
    toast(err.message, 'error');
  }
};
