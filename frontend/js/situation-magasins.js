/**
 * situation-magasins.js — Rapport dédié : comparatif boutique principale / magasins satellites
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

function init() {
  loadSituation();
  document.getElementById('filterDateDebut')?.addEventListener('change', loadSituation);
  document.getElementById('filterDateFin')?.addEventListener('change', loadSituation);
  document.getElementById('btnReset')?.addEventListener('click', () => {
    document.getElementById('filterDateDebut').value = '';
    document.getElementById('filterDateFin').value = '';
    loadSituation();
  });
}

async function loadSituation() {
  const dateDebut = document.getElementById('filterDateDebut')?.value || '';
  const dateFin = document.getElementById('filterDateFin')?.value || '';
  try {
    const params = new URLSearchParams({ dateDebut, dateFin });
    const { situations } = await api.get(`/rapports/situation-magasins?${params}`);
    renderCards(situations);
    renderTable(situations);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderCards(situations) {
  const container = document.getElementById('situationCards');
  if (!situations.length) {
    container.innerHTML = '<div class="table-empty">Aucun magasin actif</div>';
    return;
  }

  container.innerHTML = situations.map(s => `
    <div class="situation-card ${s.magasin.est_principale ? 'situation-card--principale' : ''}">
      <div class="situation-card__header">
        <span class="situation-card__title">${escapeHtml(s.magasin.nom)}</span>
        ${s.magasin.est_principale ? '<span class="badge badge-primary">Principale</span>' : '<span class="badge badge-neutral">Satellite</span>'}
      </div>
      <div class="situation-card__grid">
        <div>
          <div class="situation-card__metric">CA déduit</div>
          <div class="situation-card__value">${formatPrice(s.caDeduit)}</div>
        </div>
        <div>
          <div class="situation-card__metric">Bénéfice net</div>
          <div class="situation-card__value" style="color:${s.beneficeNet >= 0 ? 'var(--color-success)' : 'var(--color-danger)'}">${formatPrice(s.beneficeNet)}</div>
        </div>
        <div>
          <div class="situation-card__metric">Dépenses</div>
          <div class="situation-card__value">${formatPrice(s.depenses)}</div>
        </div>
        ${s.valeurActuelle !== null ? `<div>
          <div class="situation-card__metric">Valeur actuelle</div>
          <div class="situation-card__value" style="color:${s.valeurActuelle < 0 ? 'var(--color-danger)' : 'inherit'}">${formatPrice(s.valeurActuelle)}</div>
        </div>` : ''}
        <div>
          <div class="situation-card__metric">Rotation stock</div>
          <div class="situation-card__value">${s.rotationStock !== null ? s.rotationStock : '—'}</div>
        </div>
      </div>
    </div>
  `).join('');
}

function renderTable(situations) {
  const tbody = document.querySelector('#comparatifTable tbody');
  if (!situations.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="table-empty">Aucun magasin actif</div></td></tr>`;
    return;
  }

  tbody.innerHTML = situations.map(s => `
    <tr>
      <td>
        <strong>${escapeHtml(s.magasin.nom)}</strong>
        ${s.magasin.est_principale ? ' <span class="badge badge-primary" style="font-size:.65rem">Principale</span>' : ''}
      </td>
      <td>${formatPrice(s.caDeduit)}</td>
      <td>${formatPrice(s.benefice)}</td>
      <td>${formatPrice(s.depenses)}</td>
      <td><strong>${formatPrice(s.beneficeNet)}</strong></td>
      <td>${s.valeurActuelle !== null ? `<span class="${s.valeurActuelle < 0 ? 'badge badge-danger' : ''}">${formatPrice(s.valeurActuelle)}</span>` : '—'}</td>
      <td>${s.rotationStock !== null ? s.rotationStock : '—'}</td>
    </tr>
  `).join('');
}
