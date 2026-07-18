/**
 * magasins.js — Gestion des magasins (boutique principale + satellites)
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatDateTime, formatPrice, debounce, fillForm, confirmAction, applyBranding,
} from './utils.js';

applyBranding();
let editingId     = null;
let selectedId    = null;
let allRows       = [];
let stockDuMagasinOuvert = [];
let produits      = [];
let categories    = [];

const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

function init() {
  loadMagasins();
  loadProduitsEtCategories();

  document.getElementById('searchInput')?.addEventListener('input',
    debounce(() => loadMagasins(), 250)
  );
  document.getElementById('filterActif')?.addEventListener('change', () => loadMagasins());

  document.getElementById('addBtn')?.addEventListener('click', () => openModal());
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('magasinModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('magasinForm')?.addEventListener('submit', handleSubmit);

  document.getElementById('detailClose')?.addEventListener('click', closeDetail);

  document.getElementById('retourModalClose')?.addEventListener('click', closeRetourModal);
  document.getElementById('retourModalCancel')?.addEventListener('click', closeRetourModal);
  document.getElementById('retourModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeRetourModal();
  });
  document.getElementById('retourAjouter')?.addEventListener('click', addToRetourCart);
  document.getElementById('retourValider')?.addEventListener('click', soumettreRetour);

  document.getElementById('recouvrementModalClose')?.addEventListener('click', closeRecouvrementModal);
  document.getElementById('recouvrementModalCancel')?.addEventListener('click', closeRecouvrementModal);
  document.getElementById('recouvrementModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeRecouvrementModal();
  });
  const rSearchEl = document.getElementById('recouvrementSearchProduit');
  rSearchEl?.addEventListener('input', debounce(() => {
    const term = rSearchEl.value.trim().toLowerCase();
    if (!term) { hideRecouvrementDropdown(); recouvrementSelectedProduit = null; syncRecouvrementAddBtn(); return; }
    renderRecouvrementDropdown(produits.filter(p => p.nom.toLowerCase().includes(term)));
  }, 150));
  document.addEventListener('click', e => {
    if (!e.target.closest('#recouvrementSearchProduit') && !e.target.closest('#recouvrementDropdown')) {
      hideRecouvrementDropdown();
    }
  });
  document.getElementById('recouvrementAjouter')?.addEventListener('click', addToRecouvrementCart);
  document.getElementById('recouvrementMode')?.addEventListener('change', updateRecouvrementFacteurInfo);
  document.getElementById('recouvrementValider')?.addEventListener('click', soumettreRecouvrement);

  document.getElementById('btnProduitNonInventorie')?.addEventListener('click', openPniForm);
  document.getElementById('btnPniAnnuler')?.addEventListener('click', closePniForm);
  document.getElementById('btnPniCreer')?.addEventListener('click', creerProduitNonInventorie);
}

// ── Chargement ───────────────────────────────────────────────

async function loadMagasins() {
  const search = document.getElementById('searchInput')?.value.trim() || '';
  const actif  = document.getElementById('filterActif')?.value || '';
  try {
    const params = new URLSearchParams({ search });
    if (actif === '1') params.append('actif', '1');
    allRows = await api.get(`/magasins?${params}`);
    renderTable(allRows);
  } catch (err) {
    toast(err.message, 'error');
  }
}

// ── Table ────────────────────────────────────────────────────

function renderTable(rows) {
  const tbody = document.querySelector('#magasinsTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="5"><div class="table-empty">Aucun magasin trouvé</div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(m => {
    const isSelected = m.id === selectedId;
    return `
    <tr style="cursor:pointer${isSelected ? ';background:var(--color-primary-light)' : ''}"
        onclick="viewMagasin(${m.id})">
      <td>
        <div style="font-weight:700">
          ${escapeHtml(m.nom)}
          ${m.est_principale ? '<span class="badge badge-primary" style="margin-left:.4rem">Principale</span>' : ''}
        </div>
        <div style="font-size:.75rem;color:var(--text-muted)">${escapeHtml(m.adresse || '')}</div>
      </td>
      <td>
        <div>${escapeHtml(m.responsable_nom || '—')}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">${escapeHtml(m.responsable_telephone || '')}</div>
      </td>
      <td>${m.is_active
        ? '<span class="badge badge-success">Actif</span>'
        : '<span class="badge badge-danger">Inactif</span>'}</td>
      <td onclick="event.stopPropagation()">
        <div class="table-actions">
          <button class="btn btn-sm btn-outline" type="button" onclick="editMagasin(${m.id})">Modifier</button>
          ${!m.est_principale
            ? (m.is_active
                ? `<button class="btn btn-sm btn-danger" type="button" onclick="desactiverMagasin(${m.id},'${escapeHtml(m.nom)}')">Désactiver</button>`
                : `<button class="btn btn-sm btn-success" type="button" onclick="reactiverMagasin(${m.id})">Réactiver</button>`)
            : ''}
        </div>
      </td>
    </tr>`;
  }).join('');
}

// ── Panneau détail ───────────────────────────────────────────

window.viewMagasin = async (id) => {
  selectedId = id;
  renderTable(allRows); // Highlight la ligne

  const panel = document.getElementById('detailPanel');
  const body  = document.getElementById('detailBody');
  panel.classList.add('open');
  body.innerHTML = '<div style="padding:2rem;text-align:center;color:var(--text-muted)">Chargement...</div>';

  try {
    const m = await api.get(`/magasins/${id}`);

    const statutBadge = m.is_active
      ? '<span class="badge badge-success">Actif</span>'
      : '<span class="badge badge-danger">Inactif</span>';

    body.innerHTML = `
      <div style="margin-bottom:1.25rem">
        <div style="display:flex;justify-content:space-between;align-items:start;gap:.5rem">
          <div>
            <div style="font-size:1.15rem;font-weight:800;margin-bottom:.3rem">
              ${escapeHtml(m.nom)}
              ${m.est_principale ? '<span class="badge badge-primary" style="margin-left:.4rem">Principale</span>' : ''}
            </div>
            <div style="display:flex;gap:.4rem;align-items:center;flex-wrap:wrap">${statutBadge}</div>
          </div>
          <button class="btn btn-primary btn-sm" type="button" onclick="editMagasin(${m.id})">Modifier</button>
        </div>
      </div>

      <div class="card" style="margin-bottom:1rem">
        <div class="card-header"><span class="card-title">Coordonnées</span></div>
        <div class="card-body" style="font-size:.875rem;display:grid;gap:.4rem">
          ${m.adresse   ? `<div><strong>Adresse :</strong> ${escapeHtml(m.adresse)}</div>` : ''}
          ${m.telephone ? `<div><strong>Téléphone :</strong> ${escapeHtml(m.telephone)}</div>` : ''}
          ${m.responsable_nom ? `<div><strong>Responsable :</strong> ${escapeHtml(m.responsable_nom)}</div>` : ''}
          ${m.responsable_telephone ? `<div><strong>Téléphone responsable :</strong> ${escapeHtml(m.responsable_telephone)}</div>` : ''}
          ${!m.adresse && !m.telephone && !m.responsable_nom ? '<div style="color:var(--text-muted)">Aucune coordonnée renseignée</div>' : ''}
        </div>
      </div>

      <div class="card" style="margin-bottom:1rem">
        <div class="card-header"><span class="card-title">Informations</span></div>
        <div class="card-body" style="font-size:.82rem;color:var(--text-muted)">
          Créé le ${formatDateTime(m.created_at)}
        </div>
      </div>

      <div class="card" style="margin-bottom:1rem">
        <div class="card-header"><span class="card-title">Historique des responsables</span></div>
        <div class="card-body" id="responsableHistoriqueBody" style="font-size:.82rem;color:var(--text-muted)">Chargement...</div>
      </div>

      ${!m.est_principale ? `
      <div class="card" id="valeurMagasinCard" style="margin-bottom:1rem">
        <div class="card-header"><span class="card-title">Valeur</span></div>
        <div class="card-body" style="font-size:.875rem;display:grid;gap:.4rem">
          <div><strong>Valeur initiale :</strong> ${formatPrice(m.valeur_initiale)}</div>
          <div><strong>Valeur actuelle :</strong> <span style="${parseFloat(m.valeur_actuelle) < 0 ? 'color:var(--color-danger);font-weight:700' : ''}">${formatPrice(m.valeur_actuelle)}</span></div>
        </div>
      </div>

      <div class="card" id="stockMagasinCard" style="margin-bottom:1rem">
        <div class="card-header">
          <span class="card-title">Stock</span>
          <div style="display:flex;gap:.4rem">
            <button class="btn btn-sm btn-outline" type="button" onclick="openRetourModal(${m.id})">Retour vers principale</button>
          </div>
        </div>
        <div class="card-body" id="stockMagasinBody" style="font-size:.82rem;color:var(--text-muted)">Chargement...</div>
      </div>

      <div class="card" id="recouvrementMagasinCard">
        <div class="card-header">
          <span class="card-title">Recouvrement</span>
          <button class="btn btn-sm btn-primary" type="button" onclick="openRecouvrementModal(${m.id})">Nouveau recouvrement</button>
        </div>
        <div class="card-body" id="recouvrementMagasinBody" style="font-size:.82rem;color:var(--text-muted)">Chargement...</div>
      </div>` : ''}
    `;

    loadResponsableHistorique(m.id);
    if (!m.est_principale) { loadStockMagasin(m.id); loadRecouvrementsMagasin(m.id); }
  } catch (err) {
    body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
};

async function loadResponsableHistorique(magasinId) {
  const el = document.getElementById('responsableHistoriqueBody');
  if (!el) return;
  try {
    const historique = await api.get(`/magasins/${magasinId}/responsables-historique`);
    if (!historique.length) {
      el.innerHTML = '<div style="color:var(--text-muted)">Aucun responsable enregistré.</div>';
      return;
    }
    el.innerHTML = historique.map(h => `
      <div style="padding:.4rem 0;border-bottom:1px solid var(--border-color)">
        <div style="font-weight:600;color:var(--text-primary)">
          ${escapeHtml(h.responsable_nom)}
          ${!h.date_fin ? '<span class="badge badge-success" style="margin-left:.4rem;font-size:.65rem">Actuel</span>' : ''}
        </div>
        <div style="font-size:.75rem">
          ${formatDateTime(h.date_debut)} → ${h.date_fin ? formatDateTime(h.date_fin) : 'aujourd\'hui'}
        </div>
      </div>
    `).join('');
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

async function loadRecouvrementsMagasin(magasinId) {
  const el = document.getElementById('recouvrementMagasinBody');
  if (!el) return;
  try {
    const { rows } = await api.get(`/recouvrements?magasin_id=${magasinId}&limit=10`);
    if (!rows.length) {
      el.innerHTML = '<div class="table-empty">Aucun recouvrement enregistré.</div>';
      return;
    }
    el.innerHTML = `
      <div class="table-wrap" style="max-height:220px;overflow-y:auto">
        <table class="table" style="font-size:.8rem">
          <thead><tr><th>Date</th><th>Produits</th><th>Montant</th></tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td>${formatDateTime(r.created_at)}</td>
                <td>${r.nb_lignes}</td>
                <td><strong>${formatPrice(r.montant_total)}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

async function loadStockMagasin(magasinId) {
  const el = document.getElementById('stockMagasinBody');
  if (!el) return;
  try {
    const stock = await api.get(`/magasins/${magasinId}/stock`);
    stockDuMagasinOuvert = stock;
    if (!stock.length) {
      el.innerHTML = '<div class="table-empty">Ce magasin n\'a encore reçu aucun produit.</div>';
      return;
    }
    el.innerHTML = `
      <div class="table-wrap" style="max-height:240px;overflow-y:auto">
        <table class="table" style="font-size:.8rem">
          <thead><tr><th>Produit</th><th>Quantité</th></tr></thead>
          <tbody>
            ${stock.map(s => `<tr><td>${escapeHtml(s.produit_nom)}</td><td><strong>${s.quantite}</strong></td></tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    el.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

function closeDetail() {
  selectedId = null;
  document.getElementById('detailPanel')?.classList.remove('open');
  renderTable(allRows);
}

// ── Modal création / modification ────────────────────────────

function openModal(m = null) {
  editingId = m?.id || null;
  const form = document.getElementById('magasinForm');
  const valeurGroup = document.getElementById('valeurInitialeGroup');
  document.getElementById('modalTitle').textContent = m ? 'Modifier le magasin' : 'Nouveau magasin';
  form.reset();
  if (m) fillForm(form, m);

  // La valeur initiale est figée à la création : masquée en modification.
  valeurGroup.style.display = m ? 'none' : '';

  document.getElementById('magasinModal').classList.add('open');
}

function closeModal() {
  document.getElementById('magasinModal').classList.remove('open');
  editingId = null;
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn = document.querySelector('button[form="magasinForm"]');
  const data = {
    nom:                    document.getElementById('nom').value.trim(),
    adresse:                document.getElementById('adresse').value.trim() || null,
    telephone:              document.getElementById('telephone').value.trim() || null,
    responsable_nom:        document.getElementById('responsable_nom').value.trim() || null,
    responsable_telephone:  document.getElementById('responsable_telephone').value.trim() || null,
  };
  if (!editingId) {
    data.valeur_initiale = parseFloat(document.getElementById('valeur_initiale').value) || 0;
  }

  if (btn) btn.disabled = true;
  try {
    if (editingId) {
      await api.put(`/magasins/${editingId}`, data);
      toast('Magasin mis à jour.', 'success');
      if (selectedId === editingId) window.viewMagasin(editingId);
    } else {
      await api.post('/magasins', data);
      toast('Magasin créé.', 'success');
    }
    closeModal();
    loadMagasins();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
}

// ── Actions globales ─────────────────────────────────────────

window.editMagasin = async (id) => {
  try {
    const m = await api.get(`/magasins/${id}`);
    openModal(m);
  } catch (err) { toast(err.message, 'error'); }
};

window.desactiverMagasin = async (id, nom) => {
  if (!confirmAction(`Désactiver "${nom}" ? Il ne sera plus visible dans les listes actives.`)) return;
  try {
    await api.delete(`/magasins/${id}`);
    toast('Magasin désactivé.', 'success');
    if (selectedId === id) closeDetail();
    loadMagasins();
  } catch (err) { toast(err.message, 'error'); }
};

window.reactiverMagasin = async (id) => {
  try {
    const m = await api.get(`/magasins/${id}`);
    await api.put(`/magasins/${id}`, { ...m, is_active: true });
    toast('Magasin réactivé.', 'success');
    loadMagasins();
  } catch (err) { toast(err.message, 'error'); }
};

// ── Retour vers boutique principale ───────────────────────────

let retourMagasinId = null;
let retourCart = [];

window.openRetourModal = (magasinId) => {
  retourMagasinId = magasinId;
  retourCart = [];
  document.getElementById('retourMotif').value = '';

  const select = document.getElementById('retourProduit');
  select.innerHTML = '<option value="">Choisir un produit...</option>'
    + stockDuMagasinOuvert.filter(s => s.quantite > 0)
        .map(s => `<option value="${s.produit_id}" data-max="${s.quantite}">${escapeHtml(s.produit_nom)} (stock: ${s.quantite})</option>`).join('');

  renderRetourCart();
  document.getElementById('retourModal').classList.add('open');
};

function closeRetourModal() {
  document.getElementById('retourModal').classList.remove('open');
  retourMagasinId = null;
  retourCart = [];
}

function addToRetourCart() {
  const select = document.getElementById('retourProduit');
  const produitId = parseInt(select.value, 10);
  if (!produitId) return;

  const option = select.selectedOptions[0];
  const max = parseInt(option.dataset.max, 10);
  const qty = parseInt(document.getElementById('retourQuantite').value, 10) || 1;

  if (qty < 1 || qty > max) {
    toast(`Quantité invalide. Maximum : ${max}`, 'warning');
    return;
  }

  const existing = retourCart.find(i => i.produit_id === produitId);
  if (existing) {
    if (existing.quantite + qty > max) {
      toast(`Quantité invalide. Maximum : ${max}`, 'warning');
      return;
    }
    existing.quantite += qty;
  } else {
    retourCart.push({ produit_id: produitId, nom: option.textContent, quantite: qty });
  }

  select.value = '';
  document.getElementById('retourQuantite').value = 1;
  renderRetourCart();
}

function renderRetourCart() {
  const container = document.getElementById('retourCartItems');
  const btn = document.getElementById('retourValider');

  if (!retourCart.length) {
    container.innerHTML = '<div class="cart-empty" style="text-align:center;padding:1rem;color:var(--text-muted);font-size:.85rem">Aucun produit ajouté</div>';
    btn.disabled = true;
    return;
  }

  container.innerHTML = retourCart.map(item => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:.4rem 0;border-bottom:1px solid var(--border-color);font-size:.85rem">
      <span>${escapeHtml(item.nom)}</span>
      <div style="display:flex;align-items:center;gap:.5rem">
        <strong>${item.quantite}</strong>
        <button class="btn btn-sm btn-danger" type="button" onclick="removeRetourItem(${item.produit_id})" style="padding:.15rem .4rem">X</button>
      </div>
    </div>
  `).join('');
  btn.disabled = false;
}

window.removeRetourItem = (produitId) => {
  retourCart = retourCart.filter(i => i.produit_id !== produitId);
  renderRetourCart();
};

async function soumettreRetour() {
  if (!retourCart.length || !retourMagasinId) return;
  const magasinId = retourMagasinId;
  const btn = document.getElementById('retourValider');
  btn.disabled = true;

  try {
    const items = retourCart.map(i => ({ produit_id: i.produit_id, quantite: i.quantite }));
    const motif = document.getElementById('retourMotif').value.trim() || null;
    const result = await api.post('/retours-magasin', { magasin_id: magasinId, items, motif });
    toast(result.message, 'success');
    closeRetourModal();
    loadStockMagasin(magasinId);
  } catch (err) {
    toast(err.message, 'error');
    btn.disabled = false;
  }
}

// ── Recouvrement (nouvelle fonctionnalité) ────────────────────

async function loadProduitsEtCategories() {
  try {
    const { rows } = await api.get('/produits?limit=500');
    produits = rows;
  } catch (_) {}
  try {
    const { data } = await api.get('/categories');
    categories = data;
  } catch (_) {}
}

let recouvrementMagasinId = null;
let recouvrementSelectedProduit = null;
let recouvrementCart = []; // { produit_id, nom, montant_recouvre, mode_vente }

window.openRecouvrementModal = (magasinId) => {
  recouvrementMagasinId = magasinId;
  recouvrementCart = [];
  recouvrementSelectedProduit = null;
  document.getElementById('recouvrementSearchProduit').value = '';
  document.getElementById('recouvrementMontant').value = '';
  document.getElementById('recouvrementNotes').value = '';
  closePniForm();
  updateRecouvrementFacteurInfo();
  renderRecouvrementCart();
  document.getElementById('recouvrementModal').classList.add('open');
};

function closeRecouvrementModal() {
  document.getElementById('recouvrementModal').classList.remove('open');
  recouvrementMagasinId = null;
  recouvrementCart = [];
}

function renderRecouvrementDropdown(items) {
  const dd = document.getElementById('recouvrementDropdown');
  if (!dd) return;
  if (!items.length) {
    dd.innerHTML = '<div style="padding:.5rem 1rem;color:var(--text-muted);font-size:.85rem">Aucun résultat</div>';
    dd.style.display = 'block';
    return;
  }
  dd.innerHTML = items.slice(0, 8).map(p => `
    <div class="dropdown-item" data-id="${p.id}"
         style="padding:.6rem 1rem;cursor:pointer;font-size:.875rem;border-bottom:1px solid var(--border-color)">
      <div style="font-weight:600">${escapeHtml(p.nom)}</div>
      <div style="font-size:.75rem;color:var(--text-muted)">Gros: ${formatPrice(p.prix_vente_gros)} / Détail: ${formatPrice(p.prix_vente_detail)}</div>
    </div>
  `).join('');
  dd.querySelectorAll('.dropdown-item').forEach(el => {
    el.addEventListener('click', () => {
      const prod = items.find(p => p.id === parseInt(el.dataset.id, 10));
      if (prod) selectRecouvrementProduit(prod);
    });
  });
  dd.style.display = 'block';
}

function hideRecouvrementDropdown() {
  const dd = document.getElementById('recouvrementDropdown');
  if (dd) dd.style.display = 'none';
}

function selectRecouvrementProduit(prod) {
  recouvrementSelectedProduit = prod;
  document.getElementById('recouvrementSearchProduit').value = prod.nom;
  hideRecouvrementDropdown();
  syncRecouvrementAddBtn();
  updateRecouvrementFacteurInfo();
}

// Info purement indicative : rappelle le conditionnement du produit choisi quand le
// mode gros est sélectionné (ex: "1 carton = 12 unités").
function updateRecouvrementFacteurInfo() {
  const el = document.getElementById('recouvrementFacteurInfo');
  if (!el) return;
  const mode = document.getElementById('recouvrementMode')?.value;
  if (recouvrementSelectedProduit && mode === 'GROS' && recouvrementSelectedProduit.unites_par_gros > 1) {
    el.textContent = `1 carton = ${recouvrementSelectedProduit.unites_par_gros} unités`;
  } else {
    el.textContent = '';
  }
}

function syncRecouvrementAddBtn() {
  const btn = document.getElementById('recouvrementAjouter');
  if (btn) btn.disabled = !recouvrementSelectedProduit;
}

function addToRecouvrementCart() {
  if (!recouvrementSelectedProduit) return;
  const montant = parseFloat(document.getElementById('recouvrementMontant').value);
  const mode_vente = document.getElementById('recouvrementMode').value === 'GROS' ? 'GROS' : 'DETAIL';

  if (!montant || montant <= 0) { toast('Montant invalide.', 'warning'); return; }

  recouvrementCart.push({
    produit_id: recouvrementSelectedProduit.id, nom: recouvrementSelectedProduit.nom,
    montant_recouvre: montant, mode_vente,
  });

  recouvrementSelectedProduit = null;
  document.getElementById('recouvrementSearchProduit').value = '';
  document.getElementById('recouvrementMontant').value = '';
  syncRecouvrementAddBtn();
  updateRecouvrementFacteurInfo();
  renderRecouvrementCart();
}

function renderRecouvrementCart() {
  const container = document.getElementById('recouvrementCartItems');
  const totalEl    = document.getElementById('recouvrementTotal');
  const btnValider = document.getElementById('recouvrementValider');

  if (!recouvrementCart.length) {
    container.innerHTML = '<div class="cart-empty" style="text-align:center;padding:1rem;color:var(--text-muted);font-size:.85rem">Aucune ligne ajoutée</div>';
    totalEl.textContent = '';
    btnValider.disabled = true;
    return;
  }

  container.innerHTML = recouvrementCart.map((item, idx) => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:.4rem 0;border-bottom:1px solid var(--border-color);font-size:.85rem">
      <span>${escapeHtml(item.nom)} <span class="badge badge-neutral" style="font-size:.65rem">${item.mode_vente === 'GROS' ? 'Gros' : 'Détail'}</span></span>
      <div style="display:flex;align-items:center;gap:.5rem">
        <strong>${formatPrice(item.montant_recouvre)}</strong>
        <button class="btn btn-sm btn-danger" type="button" onclick="removeRecouvrementItem(${idx})" style="padding:.15rem .4rem">X</button>
      </div>
    </div>
  `).join('');

  const total = recouvrementCart.reduce((s, i) => s + i.montant_recouvre, 0);
  totalEl.textContent = `Total : ${formatPrice(total)}`;
  btnValider.disabled = false;
}

window.removeRecouvrementItem = (idx) => {
  recouvrementCart.splice(idx, 1);
  renderRecouvrementCart();
};

async function soumettreRecouvrement() {
  if (!recouvrementCart.length || !recouvrementMagasinId) return;
  const magasinId = recouvrementMagasinId;
  const btn = document.getElementById('recouvrementValider');
  btn.disabled = true;

  try {
    const lignes = recouvrementCart.map(i => ({
      produit_id: i.produit_id, montant_recouvre: i.montant_recouvre, mode_vente: i.mode_vente,
    }));
    const notes = document.getElementById('recouvrementNotes').value.trim() || null;
    const result = await api.post('/recouvrements', { magasin_id: magasinId, lignes, notes });
    toast(result.message, 'success');
    closeRecouvrementModal();
    loadStockMagasin(magasinId);
    loadRecouvrementsMagasin(magasinId);
    if (selectedId === magasinId) window.viewMagasin(magasinId);
  } catch (err) {
    toast(err.message, 'error');
    btn.disabled = false;
  }
}

// ── Produit non inventorié (création rapide pendant un recouvrement) ──

function openPniForm() {
  const form = document.getElementById('produitNonInventorieForm');
  document.getElementById('pniNom').value = '';
  document.getElementById('pniPrixAchat').value = '';
  document.getElementById('pniPrixGros').value = '';
  document.getElementById('pniPrixDetail').value = '';
  document.getElementById('pniStock').value = 0;

  const catSelect = document.getElementById('pniCategorie');
  catSelect.innerHTML = '<option value="">— Choisir —</option>'
    + categories.map(c => `<option value="${c.id}">${escapeHtml(c.nom)}</option>`).join('');

  form.style.display = '';
}

function closePniForm() {
  const form = document.getElementById('produitNonInventorieForm');
  if (form) form.style.display = 'none';
}

async function creerProduitNonInventorie() {
  const btn = document.getElementById('btnPniCreer');
  const prixAchatVal = document.getElementById('pniPrixAchat').value;
  const data = {
    nom: document.getElementById('pniNom').value.trim(),
    categorie_id: parseInt(document.getElementById('pniCategorie').value, 10) || null,
    // Optionnel : sans coût connu, le recouvrement de ce produit sera compté comme
    // bénéfice intégral (voir recouvrementModel.getCaBeneficeByMagasin).
    prix_achat: prixAchatVal ? parseFloat(prixAchatVal) : null,
    prix_vente_gros: parseFloat(document.getElementById('pniPrixGros').value) || 0,
    prix_vente_detail: parseFloat(document.getElementById('pniPrixDetail').value) || 0,
    stock_gros: parseInt(document.getElementById('pniStock').value, 10) || 0,
  };

  if (!data.nom || !data.categorie_id || !data.prix_vente_gros || !data.prix_vente_detail) {
    toast('Tous les champs marqués * sont requis.', 'warning');
    return;
  }

  btn.disabled = true;
  try {
    const result = await api.post('/produits', data);
    toast('Produit créé avec succès.', 'success');
    await loadProduitsEtCategories();
    const nouveauProduit = produits.find(p => p.id === result.id);
    closePniForm();
    if (nouveauProduit) selectRecouvrementProduit(nouveauProduit);
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}
