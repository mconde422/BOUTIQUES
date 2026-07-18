/**
 * controle-physique.js — Contrôle physique de stock (comptage), définitif une fois soumis
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDateTime, confirmAction, applyBranding,
} from './utils.js';

applyBranding();
const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let stockActuel = [];
let controlesCache = [];
let historyOpen = false;

function init() {
  document.getElementById('dateControle').value = new Date().toISOString().slice(0, 10);
  loadMagasins();

  document.getElementById('magasinSelect')?.addEventListener('change', (e) => {
    const id = parseInt(e.target.value, 10) || null;
    if (id) loadStock(id); else { document.getElementById('stockCard').style.display = 'none'; syncBtn(); }
  });

  document.getElementById('btnValider')?.addEventListener('click', soumettreControle);
  document.getElementById('historyToggle')?.addEventListener('click', toggleHistory);
  document.getElementById('detailModalClose')?.addEventListener('click', closeDetailModal);
  document.getElementById('detailModalCancel')?.addEventListener('click', closeDetailModal);
  document.getElementById('detailModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeDetailModal();
  });
}

async function loadMagasins() {
  try {
    const rows = await api.get('/magasins?actif=1');
    const satellites = rows.filter(m => !m.est_principale);
    const select = document.getElementById('magasinSelect');
    select.innerHTML = '<option value="">Choisir un magasin...</option>'
      + satellites.map(m => `<option value="${m.id}">${escapeHtml(m.nom)}</option>`).join('');
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadStock(magasinId) {
  try {
    stockActuel = await api.get(`/magasins/${magasinId}/stock`);
    renderStockRows();
    document.getElementById('stockCard').style.display = stockActuel.length ? '' : 'none';
    if (!stockActuel.length) toast('Ce magasin n\'a encore reçu aucun produit.', 'warning');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderStockRows() {
  const container = document.getElementById('stockRows');
  container.innerHTML = stockActuel.map(s => `
    <div class="controle-row" data-produit-id="${s.produit_id}">
      <div>${escapeHtml(s.produit_nom)}</div>
      <div>${s.quantite}</div>
      <div><input class="form-control constatee-input" type="number" min="0" placeholder="—"></div>
      <div><input class="form-control perte-input" type="number" min="0" placeholder="0" disabled></div>
      <div class="motif-cell"></div>
      <div class="ecart-cell">—</div>
    </div>
  `).join('');

  container.querySelectorAll('.controle-row').forEach(row => {
    const theorique = parseInt(row.dataset.produitId, 10) &&
      stockActuel.find(s => s.produit_id === parseInt(row.dataset.produitId, 10)).quantite;
    const constateeInput = row.querySelector('.constatee-input');
    const perteInput     = row.querySelector('.perte-input');
    const motifCell      = row.querySelector('.motif-cell');
    const ecartCell      = row.querySelector('.ecart-cell');

    constateeInput.addEventListener('input', () => {
      const constatee = constateeInput.value === '' ? null : parseInt(constateeInput.value, 10);
      perteInput.disabled = constatee === null || constatee >= theorique;
      if (perteInput.disabled) perteInput.value = '';

      motifCell.innerHTML = '';
      if (constatee !== null && constatee < theorique) {
        motifCell.innerHTML = `<input class="form-control motif-perte-input" type="text" placeholder="Motif de perte (optionnel)">`;
      }

      if (constatee === null) {
        ecartCell.textContent = '—';
        ecartCell.className = 'ecart-cell';
      } else {
        const ecart = constatee - theorique;
        ecartCell.textContent = ecart === 0 ? '0' : (ecart > 0 ? `+${ecart}` : `${ecart}`);
        ecartCell.className = 'ecart-cell ' + (ecart > 0 ? 'ecart-positive' : ecart < 0 ? 'ecart-negative' : '');
      }

      syncBtn();
    });
  });

  syncBtn();
}

function collectLignes() {
  const lignes = [];
  document.querySelectorAll('#stockRows .controle-row').forEach(row => {
    const constateeInput = row.querySelector('.constatee-input');
    if (constateeInput.value === '') return;

    const produit_id = parseInt(row.dataset.produitId, 10);
    const quantite_constatee = parseInt(constateeInput.value, 10) || 0;
    const perteInput = row.querySelector('.perte-input');
    const quantite_perte = perteInput && !perteInput.disabled && perteInput.value !== '' ? parseInt(perteInput.value, 10) : 0;
    const motifPerteEl   = row.querySelector('.motif-perte-input');

    lignes.push({
      produit_id, quantite_constatee, quantite_perte,
      motif_perte: motifPerteEl ? (motifPerteEl.value.trim() || null) : null,
    });
  });
  return lignes;
}

function syncBtn() {
  const btn = document.getElementById('btnValider');
  const lignes = collectLignes();
  const magasinSelected = document.getElementById('magasinSelect').value !== '';
  btn.disabled = !magasinSelected || !lignes.length;
}

async function soumettreControle() {
  const lignes = collectLignes();
  if (!lignes.length) return;

  if (!confirmAction(`Soumettre ce contrôle pour ${lignes.length} produit(s) ? Cette action est définitive et ne pourra pas être modifiée.`)) return;

  const btn = document.getElementById('btnValider');
  btn.disabled = true;
  try {
    const body = {
      magasin_id: parseInt(document.getElementById('magasinSelect').value, 10),
      libelle: document.getElementById('libelle').value.trim() || null,
      date_controle: document.getElementById('dateControle').value || null,
      lignes,
    };
    const result = await api.post('/controles', body);
    toast(result.message, 'success');

    document.getElementById('stockCard').style.display = 'none';
    document.getElementById('magasinSelect').value = '';
    if (historyOpen) loadControles();
  } catch (err) {
    toast(err.message, 'error');
    btn.disabled = false;
  }
}

// ── Historique ─────────────────────────────────────────────────

function toggleHistory() {
  historyOpen = !historyOpen;
  const content = document.getElementById('historyContent');
  const chevron = document.getElementById('historyChevron');
  content.style.display = historyOpen ? 'block' : 'none';
  chevron.textContent   = historyOpen ? 'Masquer' : 'Afficher';
  if (historyOpen) loadControles();
}

async function loadControles() {
  try {
    const { rows } = await api.get('/controles?limit=50');
    controlesCache = rows;
    renderControlesTable(rows);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderControlesTable(rows) {
  const tbody = document.querySelector('#controlesTable tbody');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="table-empty">Aucun contrôle enregistré</div></td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(c => `
    <tr style="cursor:pointer" onclick="viewControle(${c.id})">
      <td>${escapeHtml(c.magasin_nom)}</td>
      <td>${escapeHtml(c.libelle || '—')}</td>
      <td>${c.nb_lignes}</td>
      <td>${c.ecart_total > 0 ? `+${c.ecart_total}` : c.ecart_total}</td>
      <td>${c.nb_surplus > 0 ? `<span class="badge badge-warning">${c.nb_surplus}</span>` : '—'}</td>
      <td>${formatDateTime(c.created_at)}</td>
    </tr>
  `).join('');
}

window.viewControle = async (id) => {
  const body = document.getElementById('detailModalBody');
  body.innerHTML = '<div style="padding:1rem;text-align:center;color:var(--text-muted)">Chargement...</div>';
  document.getElementById('detailModal').classList.add('open');

  try {
    const c = await api.get(`/controles/${id}`);
    body.innerHTML = `
      <div style="margin-bottom:1rem;font-size:.85rem;color:var(--text-muted)">
        ${escapeHtml(c.magasin_nom)} — ${formatDateTime(c.created_at)}${c.libelle ? ' — ' + escapeHtml(c.libelle) : ''}
      </div>
      <div class="table-wrap">
        <table class="table" style="font-size:.82rem">
          <thead><tr><th>Produit</th><th>Théorique</th><th>Constaté</th><th>Écart</th><th>Perte</th></tr></thead>
          <tbody>
            ${c.lignes.map(l => {
              const ecart = l.quantite_constatee - l.quantite_theorique;
              return `
              <tr>
                <td>${escapeHtml(l.produit_nom)}</td>
                <td>${l.quantite_theorique}</td>
                <td>${l.quantite_constatee}</td>
                <td class="${ecart > 0 ? 'ecart-positive' : ecart < 0 ? 'ecart-negative' : ''}">${ecart > 0 ? `+${ecart}` : ecart}</td>
                <td>${l.quantite_perte}${l.motif_perte ? ` <span style="color:var(--text-muted)">(${escapeHtml(l.motif_perte)})</span>` : ''}</td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};

function closeDetailModal() {
  document.getElementById('detailModal').classList.remove('open');
}
