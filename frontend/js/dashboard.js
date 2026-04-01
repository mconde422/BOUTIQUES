/**
 * dashboard.js — Tableau de bord (résumé pour tous + stats admin)
 */

import api from './api.js';
import { requireAuth, initSidebar, initDarkMode, formatPrice, toast, escapeHtml, formatDate } from './utils.js';

const user = requireAuth();
if (user) {
  initSidebar(user);
  initDarkMode();
  loadDashboard();
}

async function loadDashboard() {
  if (user.role !== 'ADMIN') {
    // Employé : accès limité
    document.getElementById('adminSection').style.display = 'none';
    document.getElementById('employeeWelcome').style.display = 'block';
    loadEmployeeView();
    return;
  }

  document.getElementById('adminSection').style.display = 'block';
  document.getElementById('employeeWelcome').style.display = 'none';

  try {
    const data = await api.get('/stats/dashboard');
    renderStats(data);
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderStats(data) {
  const { statsJour, statsMois, statsTotal, stockAlertes, expirationAlertes, meilleurVendeur } = data;

  // KPIs
  set('kpiVentesJour',    statsJour.count);
  set('kpiCAJour',        formatPrice(statsJour.revenue));
  set('kpiVentesMois',    statsMois.count);
  set('kpiCAMois',        formatPrice(statsMois.revenue));
  set('kpiCATotal',       formatPrice(statsTotal.revenue));
  set('kpiStockAlertes',  stockAlertes.length);
  set('kpiExpirAlertes',  expirationAlertes.length);
  set('kpiMeilleurVendeur', meilleurVendeur ? `${escapeHtml(meilleurVendeur.username)} (${meilleurVendeur.nb_ventes} ventes)` : '—');

  // Alertes stock
  renderAlerteStock(stockAlertes);

  // Alertes expiration
  renderAlerteExpiration(expirationAlertes);
}

function set(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function renderAlerteStock(items) {
  const el = document.getElementById('alerteStockList');
  if (!el) return;

  if (!items.length) {
    el.innerHTML = '<div class="table-empty"><div class="table-empty-icon">✅</div>Aucune rupture de stock</div>';
    return;
  }

  el.innerHTML = items.slice(0, 8).map(m => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:.5rem 0;border-bottom:1px solid var(--border-color)">
      <span style="font-size:.875rem">${escapeHtml(m.nom)}</span>
      <span class="badge ${m.stock === 0 ? 'badge-danger' : 'badge-warning'}">
        ${m.stock} / ${m.stock_minimum}
      </span>
    </div>
  `).join('');
}

function renderAlerteExpiration(items) {
  const el = document.getElementById('alerteExpirList');
  if (!el) return;

  if (!items.length) {
    el.innerHTML = '<div class="table-empty"><div class="table-empty-icon">✅</div>Aucune expiration proche</div>';
    return;
  }

  el.innerHTML = items.slice(0, 8).map(m => {
    const isExpired = new Date(m.date_expiration) < new Date();
    return `
      <div style="display:flex;justify-content:space-between;align-items:center;padding:.5rem 0;border-bottom:1px solid var(--border-color)">
        <span style="font-size:.875rem">${escapeHtml(m.nom)}</span>
        <span class="badge ${isExpired ? 'badge-danger' : 'badge-warning'}">
          ${formatDate(m.date_expiration)}
        </span>
      </div>
    `;
  }).join('');
}

let allMeds = [];

async function loadEmployeeView() {
  try {
    const { rows } = await api.get('/medicaments?limit=500');
    allMeds = rows;
    renderEmployeeMeds(allMeds);

    document.getElementById('empSearchInput')?.addEventListener('input', (e) => {
      const term = e.target.value.trim().toLowerCase();
      renderEmployeeMeds(
        term ? allMeds.filter(m => m.nom.toLowerCase().includes(term)) : allMeds
      );
    });
  } catch (err) { /* silencieux */ }
}

function renderEmployeeMeds(rows) {
  const el = document.getElementById('employeeMeds');
  if (!el) return;
  if (!rows.length) {
    el.innerHTML = `<tr><td colspan="4"><div class="table-empty">Aucun médicament trouvé</div></td></tr>`;
    return;
  }
  el.innerHTML = rows.map(m => `
    <tr>
      <td><strong>${escapeHtml(m.nom)}</strong></td>
      <td>${escapeHtml(m.categorie || '—')}</td>
      <td>${formatPrice(m.prix)}</td>
      <td><span class="badge ${m.stock === 0 ? 'badge-danger' : m.stock <= m.stock_minimum ? 'badge-warning' : 'badge-success'}">${m.stock}</span></td>
    </tr>
  `).join('');
}
