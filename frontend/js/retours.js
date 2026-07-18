/**
 * retours.js — Retours clients sous garantie
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, formatDateTime, debounce, renderPagination, applyBranding,
} from './utils.js';

applyBranding();
const user = await requireAuth();
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let state = { page: 1, limit: 20, search: '', dateDebut: '', dateFin: '' };
let currentLignes = [];
let currentLigneChoisie = null;

function init() {
  loadVentes();
  loadRetours();

  document.getElementById('searchInput')?.addEventListener('input',
    debounce((e) => { state.search = e.target.value.trim(); state.page = 1; loadVentes(); }, 300)
  );
  document.getElementById('filterDateDebut')?.addEventListener('change', (e) => {
    state.dateDebut = e.target.value; state.page = 1; loadVentes();
  });
  document.getElementById('filterDateFin')?.addEventListener('change', (e) => {
    state.dateFin = e.target.value; state.page = 1; loadVentes();
  });

  document.getElementById('ticketModalClose')?.addEventListener('click', closeTicketModal);
  document.getElementById('ticketModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeTicketModal();
  });

  document.getElementById('retourModalClose')?.addEventListener('click', closeRetourModal);
  document.getElementById('retourModalCancel')?.addEventListener('click', closeRetourModal);
  document.getElementById('retourModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeRetourModal();
  });
  document.getElementById('retourForm')?.addEventListener('submit', handleRetourSubmit);
}

async function loadVentes() {
  const params = new URLSearchParams({
    page: state.page, limit: state.limit, search: state.search,
    dateDebut: state.dateDebut, dateFin: state.dateFin,
  });
  try {
    const { rows, total } = await api.get(`/ventes/transactions?${params}`);
    renderVentesTable(rows);
    renderPagination('pagination', { page: state.page, total, limit: state.limit }, (p) => {
      state.page = p;
      loadVentes();
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderVentesTable(rows) {
  const tbody = document.querySelector('#ventesTable tbody');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="4"><div class="table-empty">Aucune vente trouvée</div></td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(t => `
    <tr style="cursor:pointer" onclick="openTicket(${t.id})">
      <td><strong>${escapeHtml(t.numero_ticket || '—')}</strong></td>
      <td>${escapeHtml(t.vendeur)}</td>
      <td>${formatPrice(t.total)}</td>
      <td>${formatDateTime(t.created_at)}</td>
    </tr>
  `).join('');
}

window.openTicket = async (transactionId) => {
  const body  = document.getElementById('ticketModalBody');
  const title = document.getElementById('ticketModalTitle');
  body.innerHTML = '<div style="text-align:center;padding:2rem"><div class="spinner spinner-dark" style="width:36px;height:36px;margin:auto"></div></div>';
  document.getElementById('ticketModal').classList.add('open');

  try {
    const t = await api.get(`/ventes/transactions/${transactionId}`);
    title.textContent = `Ticket ${t.numero_ticket || '—'}`;
    currentLignes = t.lignes;
    renderTicketBody(t.lignes, transactionId);
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};

function renderTicketBody(lignes, transactionId) {
  const body = document.getElementById('ticketModalBody');
  body.innerHTML = `
    <div style="text-align:right;margin-bottom:.75rem">
      <button class="btn btn-sm btn-outline" onclick="window.open('recu.html?id=${transactionId}', '_blank')">🖨️ Imprimer le reçu</button>
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Produit</th><th>Qté vendue</th><th>Déjà retourné</th><th>Reste</th><th></th></tr></thead>
        <tbody>
          ${lignes.map(l => {
            const reste = l.quantite - l.quantite_deja_retournee;
            return `
            <tr>
              <td>${escapeHtml(l.produit_nom)}</td>
              <td>${l.quantite}</td>
              <td>${l.quantite_deja_retournee}</td>
              <td>${reste}</td>
              <td>${reste > 0
                ? `<button class="btn btn-sm btn-primary" onclick="openRetourForm(${l.id})">Retourner</button>`
                : '<span style="color:var(--text-muted);font-size:.8rem">—</span>'}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
    <p style="font-size:.8rem;color:var(--text-muted);margin-top:.75rem">
      L'éligibilité à la garantie est vérifiée par le serveur au moment du retour.
    </p>
  `;
}

window.openRetourForm = (venteId) => {
  currentLigneChoisie = currentLignes.find(l => l.id === venteId);
  if (!currentLigneChoisie) return;
  const reste = currentLigneChoisie.quantite - currentLigneChoisie.quantite_deja_retournee;
  document.getElementById('retourQuantite').value = 1;
  document.getElementById('retourQuantite').max   = reste;
  document.getElementById('retourMontant').value  = '';
  document.getElementById('retourMotif').value    = '';
  document.getElementById('retourRemisEnStock').checked = true;
  document.getElementById('retourModal').classList.add('open');
};

function closeTicketModal() {
  document.getElementById('ticketModal').classList.remove('open');
}
function closeRetourModal() {
  document.getElementById('retourModal').classList.remove('open');
  currentLigneChoisie = null;
}

async function handleRetourSubmit(e) {
  e.preventDefault();
  if (!currentLigneChoisie) return;
  const btn = document.querySelector('button[form="retourForm"]');
  const data = {
    vente_id:          currentLigneChoisie.id,
    quantite:          parseInt(document.getElementById('retourQuantite').value, 10) || 0,
    montant_rembourse: parseFloat(document.getElementById('retourMontant').value) || 0,
    motif:             document.getElementById('retourMotif').value.trim() || null,
    remis_en_stock:    document.getElementById('retourRemisEnStock').checked,
  };

  btn.disabled = true;
  try {
    await api.post('/retours', data);
    toast('Retour enregistré avec succès.', 'success');
    closeRetourModal();
    closeTicketModal();
    loadVentes();
    loadRetours();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

async function loadRetours() {
  try {
    const { rows } = await api.get('/retours?limit=20');
    renderRetoursTable(rows);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderRetoursTable(rows) {
  const tbody = document.querySelector('#retoursTable tbody');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="8"><div class="table-empty">Aucun retour enregistré</div></td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${escapeHtml(r.numero_ticket || '—')}</td>
      <td>${escapeHtml(r.produit_nom)}</td>
      <td>${r.quantite}</td>
      <td>${formatPrice(r.montant_rembourse)}</td>
      <td>${escapeHtml(r.motif || '—')}</td>
      <td>${r.remis_en_stock ? '<span class="badge badge-success">Oui</span>' : '<span class="badge badge-neutral">Non</span>'}</td>
      <td>${escapeHtml(r.created_by_name)}</td>
      <td>${formatDateTime(r.created_at)}</td>
    </tr>
  `).join('');
}
