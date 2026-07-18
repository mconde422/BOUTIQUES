/**
 * stats.js — Statistiques avancées + Backup (ADMIN uniquement)
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, applyBranding,
} from './utils.js';

applyBranding();
const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

function init() {
  loadStats();
  loadBranding();

  // Backup
  document.getElementById('btnBackup')?.addEventListener('click', handleBackup);

  // Restore
  document.getElementById('btnRestore')?.addEventListener('click', () => {
    document.getElementById('sqlFileInput').click();
  });

  document.getElementById('sqlFileInput')?.addEventListener('change', handleRestore);

  document.getElementById('brandingForm')?.addEventListener('submit', handleBrandingSubmit);
}

// ── Personnalisation de la boutique ───────────────────────────
async function loadBranding() {
  try {
    const config = await api.get('/config');
    document.getElementById('brandingNom').value = config.nom;
    document.getElementById('brandingCouleurPrincipale').value = config.couleurPrincipale;
    document.getElementById('brandingCouleurSecondaire').value = config.couleurSecondaire;
  } catch (_) {}
}

async function handleBrandingSubmit(e) {
  e.preventDefault();
  const btn = document.querySelector('#brandingForm button[type="submit"]');
  btn.disabled = true;
  try {
    await api.put('/config', {
      nom: document.getElementById('brandingNom').value.trim(),
      couleur_principale: document.getElementById('brandingCouleurPrincipale').value,
      couleur_secondaire: document.getElementById('brandingCouleurSecondaire').value,
    });
    toast('Personnalisation enregistrée.', 'success');
    applyBranding();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

async function loadStats() {
  const loader = document.getElementById('statsLoader');
  if (loader) loader.style.display = 'flex';

  try {
    const data = await api.get('/stats/dashboard');
    if (loader) loader.style.display = 'none';
    renderAll(data);
  } catch (err) {
    if (loader) loader.style.display = 'none';
    toast(err.message, 'error');
  }
}

function renderAll(data) {
  const {
    statsJour, statsMois, statsTotal,
    topProduits, stockAlertes, expirationAlertes,
    meilleurVendeur, evolutionVentes, beneficeMois,
  } = data;

  // KPIs
  set('kpiVentesJour',    statsJour.count);
  set('kpiCAJour',        formatPrice(statsJour.revenue));
  set('kpiVentesMois',    statsMois.count);
  set('kpiCAMois',        formatPrice(statsMois.revenue));
  set('kpiBeneficeMois',  formatPrice(beneficeMois));
  set('kpiCATotal',       formatPrice(statsTotal.revenue));
  set('kpiVentesTotal',   statsTotal.count);

  // Meilleur vendeur
  const mv = document.getElementById('meilleurVendeur');
  if (mv) {
    if (meilleurVendeur) {
      mv.innerHTML = `
        <div style="font-size:1.5rem;font-weight:800">${escapeHtml(meilleurVendeur.username)}</div>
        <div style="color:var(--text-secondary);font-size:.85rem">${meilleurVendeur.nb_ventes} ventes — ${formatPrice(meilleurVendeur.chiffre_affaires)}</div>
      `;
    } else {
      mv.textContent = 'Aucune vente enregistrée';
    }
  }

  // Top produits (bar chart CSS)
  renderBarChart('topProduitsChart', topProduits, 'nom', 'total_vendu', 'unités vendues');

  // Alertes stock
  renderAlerteList('stockAlertesEl', stockAlertes, m =>
    `<span>${escapeHtml(m.nom)}</span><span class="badge ${m.stock === 0 ? 'badge-danger' : 'badge-warning'}">${m.stock} / ${m.stock_minimum}</span>`
  );

  // Alertes expiration
  renderAlerteList('expirAlertesEl', expirationAlertes, m => {
    const expired = new Date(m.date_expiration) < new Date();
    return `<span>${escapeHtml(m.nom)}</span><span class="badge ${expired ? 'badge-danger' : 'badge-warning'}">${formatDate(m.date_expiration)}</span>`;
  });

  // Évolution ventes (line chart CSS)
  renderLineChart('evolutionChart', evolutionVentes);
}

function set(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function renderBarChart(containerId, items, labelKey, valueKey, unit = '') {
  const el = document.getElementById(containerId);
  if (!el) return;

  if (!items.length) {
    el.innerHTML = '<div class="table-empty" style="padding:1rem">Aucune donnée</div>';
    return;
  }

  const max = Math.max(...items.map(i => parseFloat(i[valueKey])));

  el.innerHTML = `<div class="bar-chart">` + items.map(item => `
    <div class="bar-item">
      <div class="bar-label">
        <span>${escapeHtml(String(item[labelKey]))}</span>
        <span style="font-weight:700">
          ${item[valueKey]} ${escapeHtml(unit)}
          ${item.benefice !== undefined ? `<span style="color:var(--color-success);font-weight:600"> · ${formatPrice(item.benefice)} bénéfice</span>` : ''}
        </span>
      </div>
      <div class="bar-track">
        <div class="bar-fill" style="width:${max > 0 ? ((item[valueKey] / max) * 100).toFixed(1) : 0}%"></div>
      </div>
    </div>
  `).join('') + '</div>';
}

function renderAlerteList(containerId, items, renderRow) {
  const el = document.getElementById(containerId);
  if (!el) return;

  if (!items.length) {
    el.innerHTML = '<div class="table-empty" style="padding:1rem"><div class="table-empty-icon">✅</div>Aucune alerte</div>';
    return;
  }

  el.innerHTML = items.map(item => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:.6rem 0;border-bottom:1px solid var(--border-color)">
      ${renderRow(item)}
    </div>
  `).join('');
}

function renderLineChart(containerId, data) {
  const el = document.getElementById(containerId);
  if (!el || !data.length) return;

  const maxRevenue = Math.max(...data.map(d => parseFloat(d.revenue)));
  const labels     = data.map(d => formatDate(d.jour));
  const values     = data.map(d => parseFloat(d.revenue));

  // SVG simple line chart
  const W = 600, H = 180, PAD = 30;
  const scaleX = (i) => PAD + (i / (data.length - 1 || 1)) * (W - PAD * 2);
  const scaleY = (v) => H - PAD - ((v / (maxRevenue || 1)) * (H - PAD * 2));

  const points = values.map((v, i) => `${scaleX(i)},${scaleY(v)}`).join(' ');
  const areaPoints = `${scaleX(0)},${H - PAD} ` + points + ` ${scaleX(data.length - 1)},${H - PAD}`;

  el.innerHTML = `
    <div style="overflow-x:auto">
      <svg viewBox="0 0 ${W} ${H}" style="width:100%;min-width:300px;height:auto" xmlns="http://www.w3.org/2000/svg">
        <!-- Area -->
        <polygon points="${areaPoints}" fill="rgba(37,99,235,.1)" />
        <!-- Line -->
        <polyline points="${points}" fill="none" stroke="var(--color-primary)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
        <!-- Points -->
        ${values.map((v, i) => `
          <circle cx="${scaleX(i)}" cy="${scaleY(v)}" r="4" fill="var(--color-primary)">
            <title>${labels[i]}: ${formatPrice(v)}</title>
          </circle>
        `).join('')}
        <!-- Axe X : quelques labels -->
        ${data.filter((_, i) => i % Math.ceil(data.length / 6) === 0 || i === data.length - 1).map((d, _, arr) => {
          const idx = data.indexOf(d);
          return `<text x="${scaleX(idx)}" y="${H - 5}" text-anchor="middle" font-size="10" fill="var(--text-muted)">${formatDate(d.jour).slice(0, 5)}</text>`;
        }).join('')}
      </svg>
    </div>
    <div style="text-align:center;font-size:.75rem;color:var(--text-muted);margin-top:.5rem">
      Évolution du CA sur les 30 derniers jours
    </div>
  `;
}

// ── Backup ───────────────────────────────────────────────────
async function handleBackup() {
  const btn = document.getElementById('btnBackup');
  btn.disabled = true;
  btn.textContent = '⏳ Génération...';

  try {
    const date     = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    await api.download('/backup/download', `boutique_backup_${date}.sql`);
    toast('Sauvegarde téléchargée avec succès.', 'success');
  } catch (err) {
    toast('Erreur : ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '💾 Sauvegarder';
  }
}

async function handleRestore(e) {
  const file = e.target.files[0];
  if (!file) return;

  if (!file.name.endsWith('.sql')) {
    toast('Seuls les fichiers .sql sont acceptés.', 'error');
    e.target.value = '';
    return;
  }

  // Trois barrières successives avant d'écraser la base actuelle.
  const confirmed1 = window.confirm(
    `⚠️ ATTENTION\n\nVous allez restaurer la base de données depuis "${file.name}".\n` +
    `Toutes les données actuelles seront REMPLACÉES.\n\n` +
    `Continuer ?`
  );
  if (!confirmed1) { e.target.value = ''; return; }

  const typed = window.prompt('Pour confirmer cette action irréversible, tapez exactement : RESTORE');
  if (typed !== 'RESTORE') {
    toast('Restauration annulée : confirmation incorrecte.', 'warning');
    e.target.value = '';
    return;
  }

  const confirmed2 = window.confirm('Dernière confirmation : remplacer maintenant toutes les données actuelles ?');
  if (!confirmed2) { e.target.value = ''; return; }

  const btn = document.getElementById('btnRestore');
  btn.disabled = true;
  btn.textContent = '⏳ Restauration...';

  const formData = new FormData();
  formData.append('sqlFile', file);
  formData.append('confirm', 'RESTORE');

  try {
    await api.upload('/backup/restore', formData);
    toast('Base de données restaurée. Rechargement...', 'success');
    setTimeout(() => window.location.reload(), 2000);
  } catch (err) {
    toast('Erreur restauration : ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '📂 Restaurer';
    e.target.value = '';
  }
}
