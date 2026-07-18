/**
 * dashboard.js — Tableau de bord (résumé pour tous + stats admin)
 */

import api from './api.js';
import { requireAuth, initSidebar, initDarkMode, formatPrice, toast, escapeHtml, formatDate, applyBranding } from './utils.js';

applyBranding();
const user = await requireAuth();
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
  const {
    statsJour, statsMois, statsTotal, stockAlertes, expirationAlertes, meilleurVendeur, beneficeMois,
    stockBasMagasins, magasinsValeurBasse,
  } = data;

  // KPIs
  set('kpiVentesJour',    statsJour.count);
  set('kpiCAJour',        formatPrice(statsJour.revenue));
  set('kpiVentesMois',    statsMois.count);
  set('kpiCAMois',        formatPrice(statsMois.revenue));
  set('kpiBeneficeMois',  formatPrice(beneficeMois));
  set('kpiCATotal',       formatPrice(statsTotal.revenue));
  set('kpiStockAlertes',  stockAlertes.length);
  set('kpiExpirAlertes',  expirationAlertes.length);
  set('kpiMeilleurVendeur', meilleurVendeur ? `${escapeHtml(meilleurVendeur.username)} (${meilleurVendeur.nb_ventes} ventes)` : '—');

  // Alertes stock
  renderAlerteStock(stockAlertes);

  // Alertes expiration
  renderAlerteExpiration(expirationAlertes);

  // Alertes magasins (stock bas satellites + magasins en déficit de valeur)
  renderAlerteStockMagasins(stockBasMagasins || []);
  renderAlerteValeurMagasins(magasinsValeurBasse || []);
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

function renderAlerteStockMagasins(items) {
  const el = document.getElementById('alerteStockMagasinsList');
  if (!el) return;

  if (!items.length) {
    el.innerHTML = '<div class="table-empty"><div class="table-empty-icon">✅</div>Aucun magasin en stock bas</div>';
    return;
  }

  el.innerHTML = items.slice(0, 8).map(m => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:.5rem 0;border-bottom:1px solid var(--border-color)">
      <span style="font-size:.875rem">${escapeHtml(m.magasin_nom)}</span>
      <span class="badge badge-warning">${m.nb_produits_bas} produit${m.nb_produits_bas > 1 ? 's' : ''}</span>
    </div>
  `).join('');
}

function renderAlerteValeurMagasins(items) {
  const el = document.getElementById('alerteCreancesList');
  if (!el) return;

  if (!items.length) {
    el.innerHTML = '<div class="table-empty"><div class="table-empty-icon">✅</div>Aucun magasin en déficit de valeur</div>';
    return;
  }

  el.innerHTML = items.slice(0, 8).map(m => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:.5rem 0;border-bottom:1px solid var(--border-color)">
      <span style="font-size:.875rem">${escapeHtml(m.nom)}</span>
      <span class="badge badge-danger">${formatPrice(m.valeur_actuelle)}</span>
    </div>
  `).join('');
}

let allProduits = [];

async function loadEmployeeView() {
  try {
    const { rows } = await api.get('/produits?limit=500');
    allProduits = rows;
    renderEmployeeProduits(allProduits);

    document.getElementById('empSearchInput')?.addEventListener('input', (e) => {
      const term = e.target.value.trim().toLowerCase();
      renderEmployeeProduits(
        term ? allProduits.filter(m => m.nom.toLowerCase().includes(term)) : allProduits
      );
    });
  } catch (err) { /* silencieux */ }
}

function renderEmployeeProduits(rows) {
  const el = document.getElementById('employeeMeds');
  if (!el) return;
  if (!rows.length) {
    el.innerHTML = `<tr><td colspan="4"><div class="table-empty">Aucun produit trouvé</div></td></tr>`;
    return;
  }
  el.innerHTML = rows.map(m => `
    <tr>
      <td><strong>${escapeHtml(m.nom)}</strong></td>
      <td>${escapeHtml(m.categorie || '—')}</td>
      <td>${formatPrice(m.prix_vente_gros)}</td>
      <td><span class="badge ${m.stock === 0 ? 'badge-danger' : m.stock <= m.stock_minimum ? 'badge-warning' : 'badge-success'}">${m.stock}</span></td>
    </tr>
  `).join('');
}
