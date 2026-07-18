/**
 * achats.js — Achats fournisseurs (commandes)
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, debounce, renderPagination, confirmAction, applyBranding,
} from './utils.js';

applyBranding();
const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let state = { page: 1, limit: 20, search: '', statut: '' };
let fournisseurs = [];
let produits = [];
let ligneCount = 0;

function init() {
  loadFournisseurs();
  loadProduits();
  loadAchats();

  document.getElementById('searchInput')?.addEventListener('input',
    debounce((e) => { state.search = e.target.value.trim(); state.page = 1; loadAchats(); }, 300)
  );
  document.getElementById('filterStatut')?.addEventListener('change', (e) => {
    state.statut = e.target.value; state.page = 1; loadAchats();
  });

  document.getElementById('addBtn')?.addEventListener('click', openAchatModal);
  document.getElementById('modalClose')?.addEventListener('click', closeAchatModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeAchatModal);
  document.getElementById('achatModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeAchatModal();
  });
  document.getElementById('achatForm')?.addEventListener('submit', handleSubmit);
  document.getElementById('addLigneBtn')?.addEventListener('click', () => addLigne());

  document.getElementById('detailModalClose')?.addEventListener('click', closeDetailModal);
  document.getElementById('detailModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeDetailModal();
  });
}

async function loadFournisseurs() {
  try {
    fournisseurs = await api.get('/fournisseurs?search=&actif=1');
    const sel = document.getElementById('fournisseur_id');
    fournisseurs.forEach(f => {
      const opt = document.createElement('option');
      opt.value = f.id; opt.textContent = f.nom;
      sel.appendChild(opt);
    });
  } catch (err) { toast(err.message, 'error'); }
}

async function loadProduits() {
  try {
    const { rows } = await api.get('/produits?limit=500');
    produits = rows;
  } catch (err) { toast(err.message, 'error'); }
}

async function loadAchats() {
  const params = new URLSearchParams({ page: state.page, limit: state.limit, search: state.search, statut: state.statut });
  try {
    const { rows, total } = await api.get(`/commandes?${params}`);
    renderTable(rows);
    renderPagination('pagination', { page: state.page, total, limit: state.limit }, (p) => {
      state.page = p; loadAchats();
    });
  } catch (err) { toast(err.message, 'error'); }
}

function statutBadge(statut) {
  const cls = statut === 'RECUE' ? 'badge-success' : statut === 'ANNULEE' ? 'badge-danger' : 'badge-warning';
  return `<span class="badge ${cls}">${statut}</span>`;
}
function paiementBadge(statut) {
  const cls = statut === 'PAYE' ? 'badge-success' : statut === 'PARTIEL' ? 'badge-warning' : 'badge-danger';
  return `<span class="badge ${cls}">${statut}</span>`;
}

function renderTable(rows) {
  const tbody = document.querySelector('#achatsTable tbody');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="8"><div class="table-empty">Aucun achat trouvé</div></td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(c => `
    <tr style="cursor:pointer" onclick="viewAchat(${c.id})">
      <td><strong>${escapeHtml(c.reference || '—')}</strong></td>
      <td>${escapeHtml(c.fournisseur_nom)}</td>
      <td>${c.nb_lignes}</td>
      <td>${formatPrice(c.montant_total)}</td>
      <td>${statutBadge(c.statut)}</td>
      <td>${paiementBadge(c.statut_paiement)}</td>
      <td>${formatDate(c.date_commande)}</td>
      <td onclick="event.stopPropagation()">
        <button class="btn btn-sm btn-outline" onclick="viewAchat(${c.id})">Détail</button>
      </td>
    </tr>
  `).join('');
}

// ── Modal nouvel achat ─────────────────────────────────────────

function openAchatModal() {
  document.getElementById('achatForm').reset();
  document.getElementById('lignesContainer').innerHTML = '';
  ligneCount = 0;
  addLigne();
  document.getElementById('achatModal').classList.add('open');
}
function closeAchatModal() {
  document.getElementById('achatModal').classList.remove('open');
}

function addLigne() {
  const id = ligneCount++;
  const container = document.getElementById('lignesContainer');
  const row = document.createElement('div');
  row.className = 'ligne-achat';
  row.dataset.id = id;
  row.style.cssText = 'display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:.5rem;margin-bottom:.5rem;align-items:center';
  row.innerHTML = `
    <select class="form-control form-select ligne-produit" required>
      <option value="">— Produit —</option>
      ${produits.map(p => `<option value="${p.id}" data-prix-achat="${p.prix_achat || ''}">${escapeHtml(p.nom)}</option>`).join('')}
    </select>
    <input class="form-control ligne-qte" type="number" min="1" value="1" placeholder="Qté" required>
    <input class="form-control ligne-prix" type="number" min="0" step="1" placeholder="Prix achat" required>
    <button class="btn btn-sm btn-danger" type="button" title="Retirer">✕</button>
  `;
  container.appendChild(row);

  const select = row.querySelector('.ligne-produit');
  const prixInput = row.querySelector('.ligne-prix');
  select.addEventListener('change', () => {
    const opt = select.selectedOptions[0];
    const prixAchat = opt?.dataset.prixAchat;
    if (prixAchat) prixInput.value = prixAchat;
    updateTotalPreview();
  });
  row.querySelector('.ligne-qte').addEventListener('input', updateTotalPreview);
  prixInput.addEventListener('input', updateTotalPreview);
  row.querySelector('button').addEventListener('click', () => {
    row.remove();
    updateTotalPreview();
  });
  updateTotalPreview();
}

function updateTotalPreview() {
  let total = 0;
  document.querySelectorAll('.ligne-achat').forEach(row => {
    const qte  = parseFloat(row.querySelector('.ligne-qte').value) || 0;
    const prix = parseFloat(row.querySelector('.ligne-prix').value) || 0;
    total += qte * prix;
  });
  document.getElementById('montantTotalPreview').textContent = formatPrice(total);
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn = document.querySelector('button[form="achatForm"]');

  const details = [];
  let valid = true;
  document.querySelectorAll('.ligne-achat').forEach(row => {
    const produit_id = parseInt(row.querySelector('.ligne-produit').value, 10);
    const quantite_commandee = parseInt(row.querySelector('.ligne-qte').value, 10);
    const prix_unitaire = parseFloat(row.querySelector('.ligne-prix').value);
    if (!produit_id || !quantite_commandee || isNaN(prix_unitaire)) { valid = false; return; }
    details.push({ produit_id, quantite_commandee, prix_unitaire });
  });

  if (!valid || !details.length) {
    toast('Vérifiez les lignes de produits (produit, quantité et prix requis).', 'warning');
    return;
  }

  const data = {
    fournisseur_id: parseInt(document.getElementById('fournisseur_id').value, 10),
    date_livraison_prevue: document.getElementById('date_livraison_prevue').value || null,
    notes: document.getElementById('notes').value.trim() || null,
    details,
  };

  btn.disabled = true;
  try {
    await api.post('/commandes', data);
    toast('Achat créé avec succès.', 'success');
    closeAchatModal();
    loadAchats();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// ── Détail / réception ───────────────────────────────────────

window.viewAchat = async (id) => {
  const body  = document.getElementById('detailModalBody');
  const title = document.getElementById('detailModalTitle');
  body.innerHTML = '<div style="text-align:center;padding:2rem"><div class="spinner spinner-dark" style="width:36px;height:36px;margin:auto"></div></div>';
  document.getElementById('detailModal').classList.add('open');

  try {
    const c = await api.get(`/commandes/${id}`);
    title.textContent = `Achat ${c.reference || '#' + c.id}`;

    body.innerHTML = `
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-bottom:1rem">
        ${statutBadge(c.statut)} ${paiementBadge(c.statut_paiement)}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:.75rem;margin-bottom:1.25rem">
        <div class="card card-body" style="padding:.75rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Fournisseur</div>
          <div style="font-weight:700">${escapeHtml(c.fournisseur_nom)}</div>
        </div>
        <div class="card card-body" style="padding:.75rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Montant total</div>
          <div style="font-weight:700">${formatPrice(c.montant_total)}</div>
        </div>
      </div>
      <div class="table-wrap" style="margin-bottom:1.25rem">
        <table class="table">
          <thead><tr><th>Produit</th><th>Qté commandée</th><th>Qté reçue</th><th>Prix unitaire</th></tr></thead>
          <tbody>
            ${c.details.map(d => `
              <tr>
                <td>${escapeHtml(d.produit_nom)}</td>
                <td>${d.quantite_commandee}</td>
                <td>${d.quantite_recue}</td>
                <td>${formatPrice(d.prix_unitaire)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap">
        ${c.statut === 'EN_ATTENTE' ? `
          <button class="btn btn-success" onclick="recevoirAchat(${c.id})">Marquer reçue</button>
          <button class="btn btn-danger" onclick="annulerAchat(${c.id})">Annuler l'achat</button>
        ` : ''}
        ${c.statut_paiement !== 'PAYE' ? `
          <button class="btn btn-outline" onclick="payerAchat(${c.id}, ${c.montant_total})">Marquer payé</button>
        ` : ''}
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};

function closeDetailModal() {
  document.getElementById('detailModal').classList.remove('open');
}

window.recevoirAchat = async (id) => {
  if (!confirmAction('Confirmer la réception de cet achat ? Le stock et le prix d\'achat des produits seront mis à jour.')) return;
  try {
    await api.post(`/commandes/${id}/recevoir`);
    toast('Achat reçu. Stock mis à jour.', 'success');
    closeDetailModal();
    loadAchats();
  } catch (err) { toast(err.message, 'error'); }
};

window.annulerAchat = async (id) => {
  if (!confirmAction('Annuler cet achat ?')) return;
  try {
    await api.patch(`/commandes/${id}`, { statut: 'ANNULEE' });
    toast('Achat annulé.', 'success');
    closeDetailModal();
    loadAchats();
  } catch (err) { toast(err.message, 'error'); }
};

window.payerAchat = async (id, montantTotal) => {
  if (!confirmAction('Marquer cet achat comme entièrement payé ?')) return;
  try {
    await api.patch(`/commandes/${id}`, { statut_paiement: 'PAYE', montant_paye: montantTotal });
    toast('Paiement enregistré.', 'success');
    closeDetailModal();
    loadAchats();
  } catch (err) { toast(err.message, 'error'); }
};
