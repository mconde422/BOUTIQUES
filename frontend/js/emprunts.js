/**
 * emprunts.js — Crédit client (emprunts) : panier de produits comme une vente,
 * montant auto-calculé, stock décrémenté à la boutique principale, remboursement
 * en un seul versement, reçu imprimable en duplicata.
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, debounce, confirmAction, applyBranding,
} from './utils.js';

applyBranding();
let allRows   = [];
let editingId = null;
let produits  = [];
let cart      = []; // { id, nom, prix, mode_vente, quantite }
let selectedProduit = null;

const user    = await requireAuth();
const isAdmin = user?.role === 'ADMIN';

if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

function init() {
  loadStats();
  loadEmprunts();
  loadProduits();

  document.getElementById('filterStatut')?.addEventListener('change', () => loadEmprunts());
  document.getElementById('searchInput')?.addEventListener('input',
    debounce(() => loadEmprunts(), 250)
  );

  document.getElementById('addBtn')?.addEventListener('click', () => openModal());

  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('empruntModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('empruntForm')?.addEventListener('submit', handleSubmit);

  // Panier
  const searchEl = document.getElementById('empruntSearchProduit');
  searchEl?.addEventListener('input', debounce(() => {
    const term = searchEl.value.trim().toLowerCase();
    if (!term) { hideDropdown(); selectedProduit = null; syncAddBtn(); return; }
    renderDropdown(produits.filter(p => p.nom.toLowerCase().includes(term) && (p.stock > 0 || p.stock_gros > 0)));
  }, 150));
  document.getElementById('empruntBtnAjouter')?.addEventListener('click', addToCart);
  document.getElementById('empruntModeVente')?.addEventListener('change', updateStockDisponibleDisplay);
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#empruntSearchProduit') && !e.target.closest('#empruntMedDropdown')) {
      hideDropdown();
    }
  });
}

async function loadProduits() {
  try {
    const { rows } = await api.get('/produits?limit=500');
    produits = rows;
  } catch (_) {}
}

// ── Stats ────────────────────────────────────────────────────

async function loadStats() {
  try {
    const s = await api.get('/emprunts/stats');
    document.getElementById('kpiEnAttente').textContent  = s.en_attente;
    document.getElementById('kpiEnCours').textContent    = s.en_cours;
    document.getElementById('kpiTotalDu').textContent    = formatPrice(s.total_du);
    document.getElementById('kpiEnRetard').textContent   = s.en_retard;
    document.getElementById('kpiEncaisse').textContent   = formatPrice(s.total_encaisse);
    document.getElementById('kpiSoldes').textContent     = s.soldes;
  } catch (_) {}
}

// ── Table ────────────────────────────────────────────────────

async function loadEmprunts() {
  const statut = document.getElementById('filterStatut')?.value || '';
  const search = document.getElementById('searchInput')?.value.trim() || '';
  try {
    allRows = await api.get(`/emprunts?statut=${encodeURIComponent(statut)}&search=${encodeURIComponent(search)}`);
    renderTable(allRows);
  } catch (err) {
    toast(err.message, 'error');
  }
}

const STATUT_BADGE = {
  EN_ATTENTE: '<span class="badge badge-warning">En attente</span>',
  ACTIF:      '<span class="badge badge-primary">Actif</span>',
  SOLDE:      '<span class="badge badge-success">Soldé</span>',
  ANNULE:     '<span class="badge badge-danger">Annulé</span>',
};

function renderTable(rows) {
  const tbody = document.querySelector('#empruntTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="6"><div class="table-empty">Aucun emprunt trouvé</div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(e => {
    const enRetard = e.jours_retard > 0 && e.statut === 'ACTIF';
    const statutBadge = STATUT_BADGE[e.statut] || `<span class="badge badge-neutral">${e.statut}</span>`;
    const retardBadge = enRetard
      ? `<br><span class="badge badge-danger" style="font-size:.65rem">${e.jours_retard}j retard</span>` : '';

    const canRembourser = e.statut === 'ACTIF';
    const canEdit       = !['SOLDE', 'ANNULE'].includes(e.statut);
    const canValider    = isAdmin && e.statut === 'EN_ATTENTE';
    const canRefuser    = isAdmin && e.statut === 'EN_ATTENTE';
    const canAnnuler    = isAdmin && !['SOLDE', 'ANNULE'].includes(e.statut);

    return `
    <tr style="cursor:pointer" onclick="viewEmprunt(${e.id})">
      <td onclick="event.stopPropagation()">
        <div style="font-weight:700">${escapeHtml(e.client_prenom)} ${escapeHtml(e.client_nom)}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">${escapeHtml(e.client_telephone || '')}${e.client_profession ? ' · '+escapeHtml(e.client_profession) : ''}</div>
      </td>
      <td>
        <div style="font-size:.82rem">${formatDate(e.date_emprunt)}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">→ ${formatDate(e.date_echeance)}${retardBadge}</div>
      </td>
      <td><strong>${formatPrice(e.montant_total)}</strong></td>
      <td>${statutBadge}</td>
      <td style="font-size:.8rem;color:var(--text-muted)">${escapeHtml(e.createur)}</td>
      <td onclick="event.stopPropagation()">
        <div class="table-actions">
          ${canValider ? `<button class="btn btn-sm btn-success" type="button" onclick="validerEmprunt(${e.id})">Valider</button>` : ''}
          ${canRembourser ? `<button class="btn btn-sm btn-primary" type="button" onclick="rembourserEmprunt(${e.id})">Rembourser</button>` : ''}
          ${canEdit ? `<button class="btn btn-sm btn-outline" type="button" onclick="editEmprunt(${e.id})">Modifier</button>` : ''}
          ${canRefuser ? `<button class="btn btn-sm btn-danger" type="button" onclick="refuserEmprunt(${e.id})">Refuser</button>` : ''}
          ${canAnnuler ? `<button class="btn btn-sm btn-danger" type="button" onclick="annulerEmprunt(${e.id})">Annuler</button>` : ''}
          <button class="btn btn-sm btn-outline" type="button" onclick="imprimerRecu(${e.id})">🖨️</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}

// ── Fiche détail ─────────────────────────────────────────────

window.viewEmprunt = async (id) => {
  try {
    const e = await api.get(`/emprunts/${id}`);
    const enRetard = e.jours_retard > 0 && e.statut === 'ACTIF';
    const penalite = enRetard && parseFloat(e.taux_penalite) > 0
      ? parseFloat(e.montant_total) * parseFloat(e.taux_penalite) / 100 : 0;

    const statutBadgeDetail = {
      EN_ATTENTE: '<span class="badge badge-warning">En attente de validation</span>',
      ACTIF:      '<span class="badge badge-primary">Actif</span>',
      SOLDE:      '<span class="badge badge-success">Soldé</span>',
      ANNULE:     '<span class="badge badge-danger">Annulé</span>',
    }[e.statut] || '';

    const body = document.getElementById('detailBody');
    body.innerHTML = `
      <div style="margin-bottom:1rem">
        <div style="display:flex;justify-content:space-between;align-items:start;gap:.5rem">
          <div style="font-size:1.15rem;font-weight:800">${escapeHtml(e.client_prenom)} ${escapeHtml(e.client_nom)}</div>
          <button class="btn btn-sm btn-outline" type="button" onclick="imprimerRecu(${e.id})">🖨️ Reçu</button>
        </div>
        <div style="margin-top:.3rem;display:flex;gap:.4rem;flex-wrap:wrap">${statutBadgeDetail}
          ${enRetard ? `<span class="badge badge-danger">${e.jours_retard} jours de retard</span>` : ''}
        </div>
      </div>

      <div class="card card-body" style="margin-bottom:1rem;font-size:.875rem;display:grid;gap:.35rem">
        ${e.client_telephone  ? `<div><strong>Téléphone :</strong> ${escapeHtml(e.client_telephone)}</div>` : ''}
        ${e.client_age        ? `<div><strong>Âge :</strong> ${e.client_age} ans</div>` : ''}
        ${e.client_profession ? `<div><strong>Profession :</strong> ${escapeHtml(e.client_profession)}</div>` : ''}
        ${e.client_adresse    ? `<div><strong>Adresse :</strong> ${escapeHtml(e.client_adresse)}</div>` : ''}
      </div>

      <div class="card" style="margin-bottom:1rem">
        <div class="card-header"><span class="card-title">Produits empruntés</span></div>
        <div class="table-wrap" style="max-height:200px;overflow-y:auto">
          <table class="table" style="font-size:.8rem">
            <thead><tr><th>Produit</th><th>Mode</th><th>Qté</th><th>Total</th></tr></thead>
            <tbody>
              ${(e.lignes || []).map(l => `
                <tr><td>${escapeHtml(l.produit_nom)}</td><td>${l.mode_vente === 'GROS' ? 'Gros' : 'Détail'}</td><td>${l.quantite}</td><td>${formatPrice(l.prix_total)}</td></tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-bottom:1rem">
        <div class="card card-body" style="padding:.75rem">
          <div style="font-size:.7rem;color:var(--text-muted);font-weight:700;text-transform:uppercase">Montant total</div>
          <div style="font-size:1.15rem;font-weight:800">${formatPrice(e.montant_total)}</div>
        </div>
        <div class="card card-body ${e.statut === 'SOLDE' ? 'stat-card--success' : 'stat-card--danger'}" style="padding:.75rem">
          <div style="font-size:.7rem;color:var(--text-muted);font-weight:700;text-transform:uppercase">Statut paiement</div>
          <div style="font-size:1.15rem;font-weight:800">${e.statut === 'SOLDE' ? 'Remboursé' : 'Dû'}</div>
        </div>
        ${penalite > 0 ? `<div class="card card-body stat-card--danger" style="padding:.75rem">
          <div style="font-size:.7rem;color:var(--text-muted);font-weight:700;text-transform:uppercase">Pénalité (${e.taux_penalite}%)</div>
          <div style="font-size:1.15rem;font-weight:800">${formatPrice(penalite)}</div>
        </div>` : ''}
      </div>

      <div class="card card-body" style="margin-bottom:1rem;font-size:.875rem;display:grid;gap:.35rem">
        <div><strong>Date d'emprunt :</strong> ${formatDate(e.date_emprunt)}</div>
        <div><strong>Date d'échéance :</strong> ${formatDate(e.date_echeance)}
          ${enRetard ? `<span class="badge badge-danger" style="margin-left:.5rem">${e.jours_retard}j de retard</span>` : ''}</div>
        ${e.date_remboursement ? `<div><strong>Remboursé le :</strong> ${formatDate(e.date_remboursement)}</div>` : ''}
        ${e.taux_penalite > 0 ? `<div><strong>Taux pénalité :</strong> ${e.taux_penalite}%</div>` : ''}
        <div><strong>Créé par :</strong> ${escapeHtml(e.createur)}</div>
        ${e.validateur ? `<div><strong>Validé par :</strong> ${escapeHtml(e.validateur)}</div>` : ''}
      </div>

      ${e.notes ? `<div class="card card-body" style="font-size:.875rem"><strong>Notes :</strong> ${escapeHtml(e.notes)}</div>` : ''}
    `;
    document.getElementById('detailPanel').classList.add('open');
    document.getElementById('mainContent').classList.add('panel-open');
  } catch (err) {
    toast(err.message, 'error');
  }
};

document.getElementById('detailClose')?.addEventListener('click', () => {
  document.getElementById('detailPanel').classList.remove('open');
  document.getElementById('mainContent').classList.remove('panel-open');
});

// ── Reçu imprimable (duplicata) ───────────────────────────────

window.imprimerRecu = (id) => {
  window.open(`recu.html?type=emprunt&id=${id}`, '_blank');
};

// ── Panier (nouvel emprunt uniquement — immuable après création) ─

function renderDropdown(items) {
  const dd = document.getElementById('empruntMedDropdown');
  if (!dd) return;
  if (!items.length) {
    dd.innerHTML = '<div style="padding:.5rem 1rem;color:var(--text-muted);font-size:.85rem">Aucun résultat</div>';
    dd.style.display = 'block';
    return;
  }
  dd.innerHTML = items.slice(0, 8).map(p => `
    <div class="dropdown-item" data-id="${p.id}"
         style="padding:.6rem 1rem;cursor:pointer;font-size:.875rem;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center">
      <div>
        <div style="font-weight:600">${escapeHtml(p.nom)}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">${escapeHtml(p.categorie || '')}</div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:700;color:var(--color-primary)">${formatPrice(p.prix_vente_detail)} <span style="font-weight:400;color:var(--text-muted)">/ ${formatPrice(p.prix_vente_gros)} gros</span></div>
        <div style="font-size:.75rem;color:var(--text-muted)">Stock : ${p.stock}</div>
      </div>
    </div>
  `).join('');
  dd.querySelectorAll('.dropdown-item').forEach(el => {
    el.addEventListener('click', () => {
      const prod = items.find(p => p.id === parseInt(el.dataset.id, 10));
      if (prod) selectProduit(prod);
    });
  });
  dd.style.display = 'block';
}

function hideDropdown() {
  const dd = document.getElementById('empruntMedDropdown');
  if (dd) dd.style.display = 'none';
}

function selectProduit(prod) {
  selectedProduit = prod;
  document.getElementById('empruntSearchProduit').value = prod.nom;
  document.getElementById('empruntQuantite').value = 1;
  hideDropdown();
  syncAddBtn();
  updateStockDisponibleDisplay();
}

// Le stock disponible dépend du mode choisi : gros (cartons) ou détail (unités) sont
// deux compteurs séparés à la boutique principale.
function stockDisponiblePourMode(prod) {
  const mode = document.getElementById('empruntModeVente')?.value === 'GROS' ? 'GROS' : 'DETAIL';
  return mode === 'GROS' ? prod.stock_gros : prod.stock;
}

function updateStockDisponibleDisplay() {
  if (!selectedProduit) return;
  document.getElementById('empruntQuantite').max = stockDisponiblePourMode(selectedProduit);
}

function syncAddBtn() {
  const btn = document.getElementById('empruntBtnAjouter');
  if (btn) btn.disabled = !selectedProduit;
}

function addToCart() {
  if (!selectedProduit) return;
  const qty = parseInt(document.getElementById('empruntQuantite').value, 10) || 1;
  const mode_vente = document.getElementById('empruntModeVente')?.value === 'GROS' ? 'GROS' : 'DETAIL';
  const stockDispo = stockDisponiblePourMode(selectedProduit);

  if (qty < 1 || qty > stockDispo) {
    toast(`Quantité invalide. Max : ${stockDispo}`, 'warning');
    return;
  }

  const existing = cart.find(i => i.id === selectedProduit.id && i.mode_vente === mode_vente);
  if (existing) {
    if (existing.quantite + qty > stockDispo) {
      toast(`Stock insuffisant. Max : ${stockDispo}`, 'warning');
      return;
    }
    existing.quantite += qty;
  } else {
    const prix = mode_vente === 'GROS' ? selectedProduit.prix_vente_gros : selectedProduit.prix_vente_detail;
    cart.push({ id: selectedProduit.id, nom: selectedProduit.nom, prix, mode_vente, quantite: qty });
  }

  selectedProduit = null;
  document.getElementById('empruntSearchProduit').value = '';
  document.getElementById('empruntQuantite').value = 1;
  syncAddBtn();
  renderCart();
}

function renderCart() {
  const container = document.getElementById('empruntCartItems');
  const totalEl    = document.getElementById('empruntCartTotal');
  const btnValider = document.getElementById('empruntBtnValider');

  if (!cart.length) {
    container.innerHTML = '<div class="cart-empty">Le panier est vide</div>';
    totalEl.textContent = '';
    if (btnValider) btnValider.disabled = true;
    return;
  }

  container.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div style="flex:1">
        <div class="cart-item__name">${escapeHtml(item.nom)} <span class="badge badge-neutral" style="font-size:.65rem">${item.mode_vente === 'GROS' ? 'Gros' : 'Détail'}</span></div>
        <div class="cart-item__detail">${item.quantite} x ${formatPrice(item.prix)}</div>
      </div>
      <div class="cart-item__price">${formatPrice(item.prix * item.quantite)}</div>
      <button type="button" class="btn btn-sm btn-danger" onclick="removeCartItem(${item.id},'${item.mode_vente}')" style="padding:.2rem .5rem;font-size:.75rem">X</button>
    </div>
  `).join('');

  const total = cart.reduce((s, i) => s + i.prix * i.quantite, 0);
  totalEl.textContent = `Total : ${formatPrice(total)}`;
  if (btnValider) btnValider.disabled = false;
}

window.removeCartItem = (id, mode_vente) => {
  cart = cart.filter(i => !(i.id === id && i.mode_vente === mode_vente));
  renderCart();
};

// ── Modal création / modification ────────────────────────────

function openModal(emp = null) {
  editingId = emp?.id || null;
  cart = [];
  const form = document.getElementById('empruntForm');
  form.reset();

  document.getElementById('modalTitle').textContent = emp
    ? `Modifier — ${emp.client_prenom} ${emp.client_nom}`
    : 'Nouvel emprunt client';

  const panierSection  = document.getElementById('empruntPanierSection');
  const panierLecture  = document.getElementById('empruntPanierLectureSeule');
  const btnValider     = document.getElementById('empruntBtnValider');

  if (emp) {
    // Panier immuable après création : lecture seule, pas de saisie.
    panierSection.style.display = 'none';
    panierLecture.style.display = '';
    panierLecture.innerHTML = (emp.lignes || [])
      .map(l => `${escapeHtml(l.produit_nom)} × ${l.quantite} (${l.mode_vente === 'GROS' ? 'gros' : 'détail'})`).join(', ') || 'Aucun produit.';
    btnValider.disabled = false;

    document.getElementById('client_prenom').value = emp.client_prenom;
    document.getElementById('client_nom').value = emp.client_nom;
    document.getElementById('client_age').value = emp.client_age || '';
    document.getElementById('client_profession').value = emp.client_profession || '';
    document.getElementById('client_adresse').value = emp.client_adresse || '';
    document.getElementById('client_telephone').value = emp.client_telephone || '';
    document.getElementById('date_emprunt').value = (emp.date_emprunt || '').slice(0, 10);
    document.getElementById('date_echeance').value = (emp.date_echeance || '').slice(0, 10);
    document.getElementById('taux_penalite').value = emp.taux_penalite || 0;
    document.getElementById('notes').value = emp.notes || '';
    document.getElementById('date_emprunt').disabled = true;
  } else {
    panierSection.style.display = '';
    panierLecture.style.display = 'none';
    document.getElementById('date_emprunt').disabled = false;
    document.getElementById('date_emprunt').value = new Date().toISOString().slice(0, 10);
    renderCart();
  }

  document.getElementById('noteStatutAdmin').style.display = (!emp && isAdmin) ? 'block' : 'none';

  document.getElementById('empruntModal').classList.add('open');
}

function closeModal() {
  document.getElementById('empruntModal').classList.remove('open');
  editingId = null;
  cart = [];
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn = document.getElementById('empruntBtnValider');

  const clientData = {
    client_prenom:     document.getElementById('client_prenom').value.trim(),
    client_nom:        document.getElementById('client_nom').value.trim(),
    client_age:        parseInt(document.getElementById('client_age').value, 10) || null,
    client_profession: document.getElementById('client_profession').value.trim() || null,
    client_adresse:    document.getElementById('client_adresse').value.trim() || null,
    client_telephone:  document.getElementById('client_telephone').value.trim() || null,
    date_echeance:     document.getElementById('date_echeance').value,
    taux_penalite:     parseFloat(document.getElementById('taux_penalite').value) || 0,
    notes:             document.getElementById('notes').value.trim() || null,
  };

  if (!clientData.client_prenom || !clientData.client_nom) { toast('Prénom et nom requis.', 'error'); return; }
  if (!clientData.date_echeance) { toast('Date d\'échéance requise.', 'error'); return; }

  btn.disabled = true;
  try {
    if (editingId) {
      await api.put(`/emprunts/${editingId}`, clientData);
      toast('Emprunt mis à jour.', 'success');
    } else {
      if (!cart.length) { toast('Le panier est vide.', 'error'); btn.disabled = false; return; }
      const items = cart.map(i => ({ produit_id: i.id, quantite: i.quantite, mode_vente: i.mode_vente }));
      const body = { ...clientData, items, date_emprunt: document.getElementById('date_emprunt').value };
      await api.post('/emprunts', body);
      toast(isAdmin ? 'Emprunt créé et activé.' : 'Demande envoyée — en attente de validation admin.', 'success');
      loadProduits(); // Rafraîchir les stocks
    }
    closeModal();
    loadEmprunts();
    loadStats();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// ── Actions globales ─────────────────────────────────────────

window.editEmprunt = async (id) => {
  try {
    const emp = await api.get(`/emprunts/${id}`);
    openModal(emp);
  } catch (err) { toast(err.message, 'error'); }
};

window.validerEmprunt = async (id) => {
  if (!confirmAction('Valider et activer cet emprunt ?')) return;
  try {
    await api.put(`/emprunts/${id}/valider`, {});
    toast('Emprunt validé et activé.', 'success');
    loadEmprunts(); loadStats();
  } catch (err) { toast(err.message, 'error'); }
};

window.refuserEmprunt = async (id) => {
  if (!confirmAction('Refuser cette demande d\'emprunt ? Le stock sera reversé.')) return;
  try {
    await api.put(`/emprunts/${id}/refuser`, {});
    toast('Emprunt refusé.', 'success');
    loadEmprunts(); loadStats(); loadProduits();
  } catch (err) { toast(err.message, 'error'); }
};

window.annulerEmprunt = async (id) => {
  if (!confirmAction('Annuler cet emprunt ? Le stock sera reversé. Cette action est irréversible.')) return;
  try {
    await api.put(`/emprunts/${id}/annuler`, {});
    toast('Emprunt annulé.', 'success');
    loadEmprunts(); loadStats(); loadProduits();
  } catch (err) { toast(err.message, 'error'); }
};

window.rembourserEmprunt = async (id) => {
  if (!confirmAction('Confirmer le remboursement intégral de cet emprunt ?')) return;
  try {
    await api.put(`/emprunts/${id}/rembourser`, {});
    toast('Emprunt remboursé.', 'success');
    loadEmprunts(); loadStats();
    if (document.getElementById('detailPanel')?.classList.contains('open')) {
      window.viewEmprunt(id);
    }
  } catch (err) { toast(err.message, 'error'); }
};
