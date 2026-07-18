/**
 * stock.js — Suivi du stock et mouvements
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDateTime, debounce, renderPagination, applyBranding,
} from './utils.js';

applyBranding();
const user    = await requireAuth();
const isAdmin = user?.role === 'ADMIN';

if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let state = { page: 1, limit: 20, search: '', categorie_id: '', statut: '' };
let currentDetailId = null;

function init() {
  loadCategories();
  loadProduits();

  document.getElementById('searchInput')?.addEventListener('input',
    debounce((e) => { state.search = e.target.value.trim(); state.page = 1; loadProduits(); }, 300)
  );
  document.getElementById('filterCategorie')?.addEventListener('change', (e) => {
    state.categorie_id = e.target.value; state.page = 1; loadProduits();
  });
  document.getElementById('filterStatut')?.addEventListener('change', (e) => {
    state.statut = e.target.value; state.page = 1; loadProduits();
  });

  document.getElementById('detailModalClose')?.addEventListener('click', closeDetail);
  document.getElementById('detailModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeDetail();
  });
}

async function loadCategories() {
  try {
    const { data } = await api.get('/categories');
    const sel = document.getElementById('filterCategorie');
    if (!sel) return;
    data.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat.id; opt.textContent = cat.nom;
      sel.appendChild(opt);
    });
  } catch (_) {}
}

function statutOf(p) {
  if (p.stock === 0) return 'RUPTURE';
  if (p.stock <= p.stock_minimum) return 'FAIBLE';
  return 'OK';
}

function statutBadge(statut) {
  if (statut === 'RUPTURE') return '<span class="badge badge-danger">Rupture</span>';
  if (statut === 'FAIBLE')  return '<span class="badge badge-warning">Stock bas</span>';
  return '<span class="badge badge-success">OK</span>';
}

async function loadProduits() {
  const params = new URLSearchParams({
    search: state.search, page: state.page, limit: state.limit, categorie_id: state.categorie_id,
  });

  try {
    let { rows, total } = await api.get(`/produits?${params}`);
    if (state.statut) rows = rows.filter(p => statutOf(p) === state.statut);
    renderTable(rows);
    renderPagination('pagination', { page: state.page, total, limit: state.limit }, (p) => {
      state.page = p;
      loadProduits();
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderTable(rows) {
  const tbody = document.querySelector('#stockTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="table-empty">Aucun produit trouvé</div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(p => `
    <tr style="cursor:pointer" onclick="openDetail(${p.id})">
      <td><strong>${escapeHtml(p.nom)}</strong></td>
      <td>${escapeHtml(p.categorie)}</td>
      <td>${p.stock}</td>
      <td>${p.stock_minimum}</td>
      <td>${statutBadge(statutOf(p))}</td>
      <td onclick="event.stopPropagation()">
        <button class="btn btn-sm btn-outline" onclick="openDetail(${p.id})">👁 Détail</button>
      </td>
    </tr>
  `).join('');
}

window.openDetail = async (id) => {
  currentDetailId = id;
  const overlay = document.getElementById('detailModal');
  const body    = document.getElementById('detailBody');
  if (!overlay) return;

  body.innerHTML = '<div style="text-align:center;padding:2rem"><div class="spinner spinner-dark" style="width:36px;height:36px;margin:auto"></div></div>';
  overlay.classList.add('open');

  try {
    const d = renderDetailBody(await api.get(`/produits/${id}/stock-detail`));
    body.innerHTML = d;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};

function renderDetailBody(d) {
  const p = d.produit;
  const statut = statutOf(p);

  const mouvementsRows = d.mouvements.length
    ? d.mouvements.map(m => `
        <tr>
          <td>${formatDateTime(m.created_at)}</td>
          <td><span class="badge badge-neutral">${m.type}</span></td>
          <td>${m.delta > 0 ? '+' : ''}${m.delta}</td>
          <td>${escapeHtml(m.motif || '—')}</td>
          <td>${escapeHtml(m.user)}</td>
        </tr>`).join('')
    : `<tr><td colspan="5"><div class="table-empty">Aucun mouvement enregistré</div></td></tr>`;

  const ventesParVendeurRows = d.ventesParUser.length
    ? d.ventesParUser.map(v => `
        <div style="display:flex;justify-content:space-between;padding:.3rem 0;border-bottom:1px solid var(--border-color)">
          <span>${escapeHtml(v.username)}</span>
          <span>${v.qt_vendue} unités · ${formatPrice(v.ca)}</span>
        </div>`).join('')
    : '<div class="table-empty">Aucune vente</div>';

  return `
    <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:1.25rem">
      <div>
        <h2 style="font-size:1.2rem;font-weight:800;margin-bottom:.3rem">${escapeHtml(p.nom)}</h2>
        <span class="badge badge-neutral">${escapeHtml(p.categorie)}</span>
        ${statutBadge(statut)}
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.75rem;margin-bottom:1.25rem">
      <div class="card card-body" style="padding:.875rem">
        <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Stock actuel</div>
        <div style="font-size:1.25rem;font-weight:800">${p.stock}</div>
      </div>
      <div class="card card-body" style="padding:.875rem">
        <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Seuil min.</div>
        <div style="font-size:1.25rem;font-weight:800">${p.stock_minimum}</div>
      </div>
      <div class="card card-body" style="padding:.875rem">
        <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Ventes totales</div>
        <div style="font-size:1.25rem;font-weight:800">${d.statsVentes.qt_totale_vendue}</div>
      </div>
      <div class="card card-body" style="padding:.875rem">
        <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">CA généré</div>
        <div style="font-size:1rem;font-weight:800">${formatPrice(d.statsVentes.ca_total)}</div>
      </div>
    </div>

    <div class="alert alert-${statut === 'RUPTURE' ? 'danger' : statut === 'FAIBLE' ? 'warning' : 'success'}" style="margin-bottom:1.25rem">
      <strong>Suggestion :</strong> ${escapeHtml(d.commandeSuggeree.message)}
      ${d.commandeSuggeree.suggestion > 0 ? ` Commander environ <strong>${d.commandeSuggeree.suggestion}</strong> unités.` : ''}
    </div>

    ${isAdmin ? `
    <div class="card" style="margin-bottom:1.25rem">
      <div class="card-header"><span class="card-title">➕ Ajouter un mouvement</span></div>
      <div class="card-body">
        <form id="mouvementForm" style="display:grid;grid-template-columns:1fr 1fr 2fr auto;gap:.5rem;align-items:end">
          <div class="form-group" style="margin:0">
            <label class="form-label">Type</label>
            <select class="form-control form-select" id="mvType">
              <option value="RECEPTION">Réception (+)</option>
              <option value="PERTE">Perte (-)</option>
              <option value="AJUSTEMENT">Ajustement</option>
            </select>
          </div>
          <div class="form-group" style="margin:0">
            <label class="form-label">Quantité</label>
            <input class="form-control" type="number" id="mvDelta" placeholder="ex: 10" required>
          </div>
          <div class="form-group" style="margin:0">
            <label class="form-label">Motif</label>
            <input class="form-control" type="text" id="mvMotif" placeholder="Optionnel">
          </div>
          <button class="btn btn-primary" type="submit">Ajouter</button>
        </form>
      </div>
    </div>` : ''}

    <div class="card" style="margin-bottom:1.25rem">
      <div class="card-header"><span class="card-title">👤 Ventes par employé</span></div>
      <div class="card-body">${ventesParVendeurRows}</div>
    </div>

    <div class="card">
      <div class="card-header"><span class="card-title">📦 Historique des mouvements</span></div>
      <div class="table-wrap">
        <table class="table">
          <thead><tr><th>Date</th><th>Type</th><th>Delta</th><th>Motif</th><th>Par</th></tr></thead>
          <tbody>${mouvementsRows}</tbody>
        </table>
      </div>
    </div>
  ` + wireMouvementForm();
}

function wireMouvementForm() {
  // Le formulaire est injecté dans le DOM après renderDetailBody ; on attache l'écouteur au tick suivant.
  setTimeout(() => {
    document.getElementById('mouvementForm')?.addEventListener('submit', handleMouvementSubmit);
  }, 0);
  return '';
}

async function handleMouvementSubmit(e) {
  e.preventDefault();
  const type  = document.getElementById('mvType').value;
  const delta = parseInt(document.getElementById('mvDelta').value, 10);
  const motif = document.getElementById('mvMotif').value.trim() || null;

  if (!delta) { toast('Quantité invalide.', 'warning'); return; }
  const signedDelta = type === 'PERTE' ? -Math.abs(delta) : Math.abs(delta);

  try {
    await api.post(`/produits/${currentDetailId}/mouvements`, { type, delta: signedDelta, motif });
    toast('Mouvement enregistré.', 'success');
    window.openDetail(currentDetailId);
    loadProduits();
  } catch (err) {
    toast(err.message, 'error');
  }
}

function closeDetail() {
  document.getElementById('detailModal')?.classList.remove('open');
}
