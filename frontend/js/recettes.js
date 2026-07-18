/**
 * recettes.js — Recettes & bénéfice (ADMIN)
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml, formatPrice, applyBranding,
} from './utils.js';

applyBranding();
const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

const PALETTE = ['#2563eb', '#16a34a', '#d97706', '#dc2626', '#0891b2', '#7c3aed', '#db2777', '#65a30d'];

function init() {
  document.getElementById('btnGenerer')?.addEventListener('click', loadRapport);
  loadRapport();
}

async function loadRapport() {
  const dateDebut = document.getElementById('filterDateDebut')?.value || '';
  const dateFin   = document.getElementById('filterDateFin')?.value || '';
  const params = new URLSearchParams();
  if (dateDebut) params.append('dateDebut', dateDebut);
  if (dateFin)   params.append('dateFin', dateFin);

  try {
    const { parProduit, parCategorie, totaux } = await api.get(`/recettes?${params}`);
    renderKpis(totaux);
    renderCategorieTable(parCategorie);
    renderProduitTable(parProduit);
    renderDoughnut(parCategorie);
    document.getElementById('coutInconnuAlert').style.display = totaux.cout_inconnu ? 'block' : 'none';
  } catch (err) {
    toast(err.message, 'error');
  }
}

function set(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function renderKpis(t) {
  set('kpiCA',            formatPrice(t.ca_total));
  set('kpiCout',           (t.cout_inconnu ? '≈ ' : '') + formatPrice(t.cout_total));
  set('kpiBeneficeBrut',   (t.cout_inconnu ? '≈ ' : '') + formatPrice(t.benefice_brut));
  set('kpiDepenses',       formatPrice(t.depenses_total));
  set('kpiRetours',        formatPrice(t.retours_rembourse_total));
  set('kpiMargeNette',     (t.cout_inconnu ? '≈ ' : '') + formatPrice(t.marge_nette));
}

function renderCategorieTable(rows) {
  const tbody = document.querySelector('#categorieTable tbody');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="4"><div class="table-empty">Aucune donnée</div></td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${escapeHtml(r.categorie)}${r.cout_inconnu ? ' <span title="Coût partiellement inconnu">≈</span>' : ''}</td>
      <td>${formatPrice(r.ca)}</td>
      <td>${formatPrice(r.cout)}</td>
      <td><strong>${formatPrice(r.benefice)}</strong></td>
    </tr>
  `).join('');
}

function renderProduitTable(rows) {
  const tbody = document.querySelector('#produitTable tbody');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="table-empty">Aucune donnée</div></td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${escapeHtml(r.nom)}${r.cout_inconnu ? ' <span title="Coût d\'achat inconnu">≈</span>' : ''}</td>
      <td>${escapeHtml(r.categorie || '—')}</td>
      <td>${r.qt_vendue}</td>
      <td>${formatPrice(r.ca)}</td>
      <td>${formatPrice(r.cout)}</td>
      <td><strong>${formatPrice(r.benefice)}</strong></td>
    </tr>
  `).join('');
}

function renderDoughnut(rows) {
  const el = document.getElementById('doughnutChart');
  if (!el) return;

  const positifs = rows.filter(r => parseFloat(r.benefice) > 0);
  if (!positifs.length) {
    el.innerHTML = '<div class="table-empty">Aucun bénéfice positif à afficher</div>';
    return;
  }

  const total = positifs.reduce((s, r) => s + parseFloat(r.benefice), 0);
  const R = 40, C = 2 * Math.PI * R;
  let offset = 0;

  const arcs = positifs.map((r, i) => {
    const val = parseFloat(r.benefice);
    const len = (val / total) * C;
    const arc = `<circle cx="50" cy="50" r="${R}" fill="none" stroke="${PALETTE[i % PALETTE.length]}"
      stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-offset}"
      transform="rotate(-90 50 50)"><title>${escapeHtml(r.categorie)}: ${formatPrice(val)}</title></circle>`;
    offset += len;
    return arc;
  }).join('');

  const legende = positifs.map((r, i) => `
    <div style="display:flex;align-items:center;gap:.4rem;font-size:.8rem;margin-bottom:.25rem">
      <span style="width:10px;height:10px;border-radius:50%;background:${PALETTE[i % PALETTE.length]};display:inline-block"></span>
      <span>${escapeHtml(r.categorie)}</span>
      <span style="color:var(--text-muted)">${formatPrice(r.benefice)}</span>
    </div>
  `).join('');

  el.innerHTML = `
    <div style="display:flex;gap:1.5rem;align-items:center;flex-wrap:wrap;justify-content:center">
      <svg viewBox="0 0 100 100" style="width:160px;height:160px">${arcs}</svg>
      <div>${legende}</div>
    </div>
  `;
}
