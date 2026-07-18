/**
 * produits.js — Gestion des produits
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, formatDateTime, isExpired, isExpiringSoon,
  debounce, renderPagination, fillForm, confirmAction, applyBranding,
} from './utils.js';

applyBranding();
const user    = await requireAuth();
const isAdmin = user?.role === 'ADMIN';

let state = { page: 1, limit: 20, search: '', categorie_id: '' };
let editingId = null;
let categories = [];

if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

function init() {
  // Masquer bouton add si employé
  if (!isAdmin) {
    document.getElementById('addBtn')?.remove();
    document.querySelectorAll('.admin-action').forEach(el => el.remove());
  }

  loadCategories();
  loadFournisseursSelect();
  loadProduits();

  // Recherche avec debounce
  document.getElementById('searchInput')?.addEventListener('input',
    debounce((e) => {
      state.search = e.target.value.trim();
      state.page   = 1;
      loadProduits();
    }, 300)
  );

  // Filtre catégorie
  document.getElementById('filterCategorie')?.addEventListener('change', (e) => {
    state.categorie_id = e.target.value;
    state.page = 1;
    loadProduits();
  });

  // Bouton ajouter
  document.getElementById('addBtn')?.addEventListener('click', () => openModal());

  // Fermer modal
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('prodModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });

  // Submit formulaire
  document.getElementById('prodForm')?.addEventListener('submit', handleSubmit);

  // Prévisualisation live du stock détail (= stock gros × unités par gros)
  document.getElementById('stock_gros')?.addEventListener('input', updateStockDetailPreview);
  document.getElementById('unites_par_gros')?.addEventListener('input', updateStockDetailPreview);

  // Gestion des catégories
  document.getElementById('addCategorieBtn')?.addEventListener('click', openCategorieModal);
  document.getElementById('categorieModalClose')?.addEventListener('click', closeCategorieModal);
  document.getElementById('categorieModalCloseBtn')?.addEventListener('click', closeCategorieModal);
  document.getElementById('categorieModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeCategorieModal();
  });
  document.getElementById('newCategorieForm')?.addEventListener('submit', handleNewCategorie);
}

async function loadFournisseursSelect() {
  if (!isAdmin) return;
  try {
    const rows = await api.get('/fournisseurs?search=&actif=1');
    const sel  = document.getElementById('fournisseur_id');
    if (!sel) return;
    rows.forEach(f => {
      const opt = document.createElement('option');
      opt.value       = f.id;
      opt.textContent = f.nom;
      sel.appendChild(opt);
    });
  } catch (_) {}
}

async function loadCategories() {
  try {
    const { data } = await api.get('/categories');
    categories = data;

    const filterSel = document.getElementById('filterCategorie');
    const formSel    = document.getElementById('categorie_id');
    [filterSel, formSel].forEach(sel => {
      if (!sel) return;
      const keepFirst = sel.querySelector('option');
      sel.innerHTML = '';
      if (keepFirst) sel.appendChild(keepFirst);
    });
    categories.forEach(cat => {
      const opt1 = document.createElement('option');
      opt1.value = cat.id; opt1.textContent = cat.nom;
      filterSel?.appendChild(opt1);
      const opt2 = document.createElement('option');
      opt2.value = cat.id; opt2.textContent = cat.nom;
      formSel?.appendChild(opt2);
    });
    renderCategorieList();
  } catch (err) {
    toast(err.message, 'error');
  }
}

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
    await api.post('/categories', { nom });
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
    await api.delete(`/categories/${id}`);
    toast('Catégorie supprimée.', 'success');
    loadCategories();
  } catch (err) {
    toast(err.message, 'error');
  }
};

async function loadProduits() {
  const params = new URLSearchParams({
    search:       state.search,
    page:         state.page,
    limit:        state.limit,
    categorie_id: state.categorie_id,
  });

  setTableLoading(true);

  try {
    const { rows, total } = await api.get(`/produits?${params}`);
    renderTable(rows);
    renderPagination('pagination', { page: state.page, total, limit: state.limit }, (p) => {
      state.page = p;
      loadProduits();
    });
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    setTableLoading(false);
  }
}

function setTableLoading(on) {
  const tbody = document.querySelector('#prodTable tbody');
  if (tbody && on) tbody.innerHTML = '';
}

function renderTable(rows) {
  const tbody = document.querySelector('#prodTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `
      <tr><td colspan="7">
        <div class="table-empty">
          <div class="table-empty-icon">🛍️</div>
          Aucun produit trouvé
        </div>
      </td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(m => {
    const expired    = isExpired(m.date_expiration);
    const expirSoon  = !expired && isExpiringSoon(m.date_expiration);
    const stockLow   = m.stock <= m.stock_minimum;

    let stockBadge = `<span class="badge badge-success">${m.stock}</span>`;
    if (m.stock === 0)        stockBadge = `<span class="badge badge-danger">Rupture</span>`;
    else if (stockLow)        stockBadge = `<span class="badge badge-warning">${m.stock}</span>`;

    let expirBadge = formatDate(m.date_expiration);
    if (expired)              expirBadge = `<span class="badge badge-danger">Expiré</span>`;
    else if (expirSoon)       expirBadge = `<span class="badge badge-warning">${formatDate(m.date_expiration)}</span>`;

    const actions = isAdmin ? `
      <div class="table-actions">
        <button class="btn btn-sm btn-outline" onclick="editProd(${m.id})">✏️</button>
        <button class="btn btn-sm btn-danger"  onclick="deleteProd(${m.id}, '${escapeHtml(m.nom)}')">🗑️</button>
      </div>` : '';

    return `
      <tr style="cursor:pointer" onclick="viewDetail(${m.id})" title="Voir la fiche complète">
        <td><strong>${escapeHtml(m.nom)}</strong></td>
        <td>${m.categorie ? `<span class="badge badge-neutral">${escapeHtml(m.categorie)}</span>` : '—'}</td>
        <td style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(m.description || '—')}</td>
        <td><strong>${formatPrice(m.prix_vente_gros)}</strong></td>
        <td><strong>${formatPrice(m.prix_vente_detail)}</strong></td>
        <td>${stockBadge}${m.stock_gros > 0 ? ` <span class="badge badge-neutral" title="Stock gros (cartons pleins)">${m.stock_gros} 📦</span>` : ''}${m.unites_entamees > 0 ? ` <span class="badge badge-neutral" title="Unités dans le carton entamé">+${m.unites_entamees} entamé</span>` : ''}</td>
        <td>${expirBadge}</td>
        <td onclick="event.stopPropagation()">${actions || '<span style="color:var(--text-muted);font-size:.8rem">👁 Voir</span>'}</td>
      </tr>`;
  }).join('');
}

function updateStockDetailPreview() {
  const stockGros = parseInt(document.getElementById('stock_gros')?.value, 10) || 0;
  const facteur    = parseInt(document.getElementById('unites_par_gros')?.value, 10) || 1;
  const preview = document.getElementById('stockDetailPreview');
  if (preview) preview.textContent = `= ${stockGros * facteur} unité(s) détail`;
}

function openModal(prod = null) {
  editingId = prod?.id || null;
  const form  = document.getElementById('prodForm');
  const title = document.getElementById('modalTitle');
  const stockGrosGroup  = document.getElementById('stockGrosGroup');
  const stockActuelGroup = document.getElementById('stockActuelGroup');
  const stockActuelText  = document.getElementById('stockActuelText');

  form.reset();
  if (prod) {
    title.textContent = 'Modifier le produit';
    fillForm(form, prod);
    // Sélectionner le fournisseur dans le select
    const sel = document.getElementById('fournisseur_id');
    if (sel && prod.fournisseur_id) sel.value = prod.fournisseur_id;
  } else {
    title.textContent = 'Ajouter un produit';
  }

  // Le stock gros initial ne se saisit qu'à la création (comme la valeur initiale d'un
  // magasin) — au-delà, il évolue via les ventes/emprunts/ravitaillements en mode gros.
  // En édition, le stock détail est dérivé (voir stockMagasinModel) : on affiche l'état
  // actuel en lecture seule plutôt qu'un champ modifiable.
  if (prod) {
    stockGrosGroup.style.display = 'none';
    stockActuelGroup.style.display = '';
    const entameesTxt = prod.unites_par_gros > 1
      ? ` + ${prod.unites_entamees} unité(s) entamée(s)`
      : '';
    stockActuelText.textContent = `${prod.stock_gros} carton(s) plein(s)${entameesTxt} = ${prod.stock} unité(s) détail`;
  } else {
    stockGrosGroup.style.display = '';
    stockActuelGroup.style.display = 'none';
    updateStockDetailPreview();
  }

  document.getElementById('prodModal').classList.add('open');
}

function closeModal() {
  document.getElementById('prodModal').classList.remove('open');
  editingId = null;
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn  = document.querySelector('button[form="prodForm"]');
  const fournisseurVal = document.getElementById('fournisseur_id')?.value;
  const prixAchatVal   = document.getElementById('prix_achat')?.value;
  const dureeGarantieVal = document.getElementById('duree_garantie_jours')?.value;
  const data = {
    nom:                   document.getElementById('nom').value.trim(),
    categorie_id:           parseInt(document.getElementById('categorie_id').value, 10) || null,
    description:            document.getElementById('description').value.trim() || null,
    prix_vente_gros:        parseFloat(document.getElementById('prix_vente_gros').value) || 0,
    prix_vente_detail:      parseFloat(document.getElementById('prix_vente_detail').value) || 0,
    unites_par_gros:        parseInt(document.getElementById('unites_par_gros').value, 10) || 1,
    prix_achat:             prixAchatVal ? parseFloat(prixAchatVal) : null,
    fournisseur_id:         fournisseurVal ? parseInt(fournisseurVal, 10) : null,
    stock_minimum:          parseInt(document.getElementById('stock_minimum').value, 10) || 10,
    date_expiration:        document.getElementById('date_expiration').value || null,
    duree_garantie_jours:   dureeGarantieVal ? parseInt(dureeGarantieVal, 10) : null,
  };
  if (!editingId) {
    data.stock_gros = parseInt(document.getElementById('stock_gros').value, 10) || 0;
  }

  btn.disabled = true;
  try {
    if (editingId) {
      await api.put(`/produits/${editingId}`, data);
      toast('Produit mis à jour avec succès.', 'success');
    } else {
      await api.post('/produits', data);
      toast('Produit ajouté avec succès.', 'success');
    }
    closeModal();
    loadProduits();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// Fonctions globales (appelées depuis le HTML via onclick)
window.editProd = async (id) => {
  try {
    const prod = await api.get(`/produits/${id}`);
    openModal(prod);
  } catch (err) {
    toast(err.message, 'error');
  }
};

window.deleteProd = async (id, nom) => {
  if (!confirmAction(`Supprimer "${nom}" ? Cette action est réversible (soft delete).`)) return;
  try {
    await api.delete(`/produits/${id}`);
    toast(`"${nom}" supprimé.`, 'success');
    loadProduits();
  } catch (err) {
    toast(err.message, 'error');
  }
};

// ── Fiche détail produit ─────────────────────────────────────
window.viewDetail = async (id) => {
  const overlay = document.getElementById('detailModal');
  const body    = document.getElementById('detailBody');
  if (!overlay) return;

  body.innerHTML = '<div style="text-align:center;padding:2rem"><div class="spinner spinner-dark" style="width:36px;height:36px;margin:auto"></div></div>';
  overlay.classList.add('open');

  try {
    const d = await api.get(`/produits/${id}/stock-detail`);
    const m = d.produit;

    const expired   = isExpired(m.date_expiration);
    const expSoon   = !expired && isExpiringSoon(m.date_expiration);
    const stockBadge = m.stock === 0
      ? `<span class="badge badge-danger">Rupture de stock</span>`
      : m.stock <= m.stock_minimum
        ? `<span class="badge badge-warning">${m.stock} (stock bas)</span>`
        : `<span class="badge badge-success">${m.stock} unités</span>`;
    const stockGrosBadge = `<span class="badge badge-neutral">${m.stock_gros} carton${m.stock_gros > 1 ? 's' : ''} plein${m.stock_gros > 1 ? 's' : ''}</span>`;

    const margeGros = (m.prix_achat && m.prix_vente_gros)
      ? `<span style="color:var(--color-success)">+${formatPrice(m.prix_vente_gros - m.prix_achat)} (${Math.round((m.prix_vente_gros - m.prix_achat) / m.prix_vente_gros * 100)}%)</span>`
      : '—';

    body.innerHTML = `
      <!-- En-tête produit -->
      <div style="display:grid;grid-template-columns:1fr auto;gap:1rem;margin-bottom:1.5rem;align-items:start">
        <div>
          <h2 style="font-size:1.3rem;font-weight:800;margin-bottom:.4rem">${escapeHtml(m.nom)}</h2>
          ${m.categorie ? `<span class="badge badge-neutral" style="margin-right:.4rem">${escapeHtml(m.categorie)}</span>` : ''}
          ${expired ? '<span class="badge badge-danger">Expiré</span>' : expSoon ? '<span class="badge badge-warning">Expire bientôt</span>' : ''}
        </div>
        ${isAdmin ? `<button class="btn btn-primary btn-sm" onclick="editProd(${m.id});document.getElementById('detailModal').classList.remove('open')">✏️ Modifier</button>` : ''}
      </div>

      <!-- Grille infos principales -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:.75rem;margin-bottom:1.5rem">
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Prix gros</div>
          <div style="font-size:1.25rem;font-weight:800;color:var(--color-primary)">${formatPrice(m.prix_vente_gros)}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Prix détail</div>
          <div style="font-size:1.25rem;font-weight:800;color:var(--color-primary)">${formatPrice(m.prix_vente_detail)}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Stock gros</div>
          <div style="font-size:1.1rem;font-weight:700">${stockGrosBadge}</div>
        </div>
        ${m.unites_par_gros > 1 ? `<div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Conditionnement</div>
          <div style="font-size:1rem;font-weight:700">1 carton = ${m.unites_par_gros} unités</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Carton entamé</div>
          <div style="font-size:1.1rem;font-weight:700">${m.unites_entamees} / ${m.unites_par_gros}</div>
        </div>` : ''}
        ${m.prix_achat ? `<div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Prix achat</div>
          <div style="font-size:1.25rem;font-weight:800">${formatPrice(m.prix_achat)}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Marge (gros)</div>
          <div style="font-size:1.1rem;font-weight:700">${margeGros}</div>
        </div>` : ''}
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Stock</div>
          <div style="font-size:1.1rem;font-weight:700">${stockBadge}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Seuil min.</div>
          <div style="font-size:1.1rem;font-weight:700">${m.stock_minimum}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Expiration</div>
          <div style="font-size:.95rem;font-weight:600">${formatDate(m.date_expiration)}</div>
        </div>
        <div class="card card-body" style="padding:.875rem">
          <div style="font-size:.7rem;color:var(--text-muted);text-transform:uppercase;font-weight:700">Garantie</div>
          <div style="font-size:.95rem;font-weight:600">${m.duree_garantie_jours ? m.duree_garantie_jours + ' jours' : '—'}</div>
        </div>
      </div>

      ${m.description ? `<div class="card card-body" style="margin-bottom:1.25rem;font-size:.875rem;color:var(--text-secondary)">${escapeHtml(m.description)}</div>` : ''}

      <!-- Fournisseur -->
      ${d.fournisseur ? `
      <div class="card card-body" style="margin-bottom:1.25rem;display:flex;align-items:center;gap:1rem">
        <span style="font-size:1.5rem">🚚</span>
        <div>
          <div style="font-weight:700">${escapeHtml(d.fournisseur.nom)}</div>
          <div style="font-size:.8rem;color:var(--text-muted)">${escapeHtml(d.fournisseur.contact_principal || '')} ${d.fournisseur.telephone ? '• ' + escapeHtml(d.fournisseur.telephone) : ''}</div>
        </div>
      </div>` : ''}

      <!-- Statistiques de ventes -->
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:.75rem;margin-bottom:1.5rem">
        <div class="card card-body stat-card stat-card--primary" style="padding:.875rem">
          <div class="stat-card__label">Nb ventes</div>
          <div class="stat-card__value" style="font-size:1.3rem">${d.statsVentes.nb_ventes}</div>
        </div>
        <div class="card card-body stat-card stat-card--success" style="padding:.875rem">
          <div class="stat-card__label">Unités vendues</div>
          <div class="stat-card__value" style="font-size:1.3rem">${d.statsVentes.qt_totale_vendue}</div>
        </div>
        <div class="card card-body stat-card stat-card--success" style="padding:.875rem">
          <div class="stat-card__label">CA généré</div>
          <div class="stat-card__value" style="font-size:1rem">${formatPrice(d.statsVentes.ca_total)}</div>
        </div>
      </div>

      <!-- Ventes par utilisateur -->
      ${d.ventesParUser.length ? `
      <div class="card" style="margin-bottom:1.25rem">
        <div class="card-header"><span class="card-title">👤 Ventes par employé</span></div>
        <div class="card-body">
          ${d.ventesParUser.map(v => `
            <div style="display:flex;justify-content:space-between;align-items:center;padding:.4rem 0;border-bottom:1px solid var(--border-color)">
              <span style="font-weight:600">${escapeHtml(v.username)}</span>
              <div style="text-align:right">
                <div style="font-size:.85rem">${v.nb_ventes} ventes · ${v.qt_vendue} unités</div>
                <div style="font-size:.8rem;color:var(--color-success);font-weight:700">${formatPrice(v.ca)}</div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>` : ''}

      <!-- Historique des ventes -->
      ${d.historiqueVentes.length ? `
      <div class="card" style="margin-bottom:1.25rem">
        <div class="card-header"><span class="card-title">📋 Historique des ventes</span><span style="font-size:.8rem;color:var(--text-muted)">${d.historiqueVentes.length} dernières</span></div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Date</th><th>Quantité</th><th>Prix unitaire</th><th>Total</th><th>Vendeur</th></tr></thead>
            <tbody>
              ${d.historiqueVentes.map(v => `
                <tr>
                  <td>${formatDateTime(v.date_vente)}</td>
                  <td>${v.quantite}</td>
                  <td>${formatPrice(v.prix_unitaire)}</td>
                  <td><strong>${formatPrice(v.prix_total)}</strong></td>
                  <td>${escapeHtml(v.vendeur)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>` : '<div class="table-empty" style="margin-bottom:1rem">Aucune vente pour ce produit</div>'}

      <!-- Commandes fournisseur -->
      ${d.commandesFourn.length ? `
      <div class="card">
        <div class="card-header"><span class="card-title">📦 Commandes fournisseur</span></div>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Référence</th><th>Date</th><th>Qté commandée</th><th>Qté reçue</th><th>Statut</th><th>Paiement</th></tr></thead>
            <tbody>
              ${d.commandesFourn.map(c => `
                <tr>
                  <td>${escapeHtml(c.reference || '—')}</td>
                  <td>${formatDate(c.date_commande)}</td>
                  <td>${c.quantite_commandee}</td>
                  <td>${c.quantite_recue}</td>
                  <td><span class="badge ${c.statut==='RECUE'?'badge-success':c.statut==='ANNULEE'?'badge-danger':'badge-warning'}">${c.statut}</span></td>
                  <td><span class="badge ${c.statut_paiement==='PAYE'?'badge-success':c.statut_paiement==='PARTIEL'?'badge-warning':'badge-danger'}">${c.statut_paiement}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>` : ''}
    `;
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};

// Fermer le modal détail
document.getElementById('detailModalClose')?.addEventListener('click', () => {
  document.getElementById('detailModal')?.classList.remove('open');
});
document.getElementById('detailModal')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) e.currentTarget.classList.remove('open');
});
