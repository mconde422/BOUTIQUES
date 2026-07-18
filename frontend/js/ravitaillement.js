/**
 * ravitaillement.js — Transfert de stock (panier) boutique principale -> magasin
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDateTime, debounce, renderPagination, applyBranding, confirmAction,
} from './utils.js';

applyBranding();
const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let magasins    = [];
let produits    = [];
let cart        = []; // { id, nom, prix, prix_achat, quantite }
let selectedMagasin = null;
let selectedProduit = null;
let state       = { page: 1, limit: 20, magasin_id: '', statut: '' };
let historyOpen = false;

function init() {
  loadMagasins();
  loadProduits();

  document.getElementById('magasinSelect')?.addEventListener('change', (e) => {
    const id = parseInt(e.target.value, 10) || null;
    selectedMagasin = magasins.find(m => m.id === id) || null;
    loadDemandesPourMagasin(id);
    renderCart();
  });

  const searchEl = document.getElementById('searchProduit');
  searchEl?.addEventListener('input', debounce(() => {
    const term = searchEl.value.trim().toLowerCase();
    if (!term) { hideDropdown(); selectedProduit = null; syncAddBtn(); return; }
    // Le ravitaillement peut puiser dans le stock gros (cartons) ou le stock détail selon
    // le mode choisi : un produit n'ayant que l'un des deux doit quand même apparaître.
    renderDropdown(produits.filter(p => p.nom.toLowerCase().includes(term) && (p.stock_gros > 0 || p.stock > 0)));
  }, 150));

  document.getElementById('quantite')?.addEventListener('input', () => {});
  document.getElementById('modeVente')?.addEventListener('change', updateStockDisponibleDisplay);
  document.getElementById('btnAjouter')?.addEventListener('click', addToCart);
  document.getElementById('btnVider')?.addEventListener('click', clearCart);
  document.getElementById('btnValider')?.addEventListener('click', validerRavitaillement);
  document.getElementById('fraisTransport')?.addEventListener('input', renderCart);

  document.getElementById('historyToggle')?.addEventListener('click', toggleHistory);
  document.getElementById('filterMagasin')?.addEventListener('change', (e) => {
    state.magasin_id = e.target.value; state.page = 1; loadRavitaillements();
  });
  document.getElementById('filterStatut')?.addEventListener('change', (e) => {
    state.statut = e.target.value; state.page = 1; loadRavitaillements();
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#searchProduit') && !e.target.closest('#produitDropdown')) {
      hideDropdown();
    }
  });
}

async function loadMagasins() {
  try {
    const rows = await api.get('/magasins?actif=1');
    magasins = rows.filter(m => !m.est_principale);
    const select = document.getElementById('magasinSelect');
    const filterSelect = document.getElementById('filterMagasin');
    const options = magasins.map(m => `<option value="${m.id}">${escapeHtml(m.nom)}</option>`).join('');
    if (select) select.innerHTML = '<option value="">Choisir un magasin...</option>' + options;
    if (filterSelect) filterSelect.innerHTML = '<option value="">Tous les magasins</option>' + options;
  } catch (err) {
    toast(err.message, 'error');
  }
}

async function loadProduits() {
  try {
    const { rows } = await api.get('/produits?limit=500');
    produits = rows;
  } catch (_) {}
}

async function loadDemandesPourMagasin(magasinId) {
  const group  = document.getElementById('demandeGroup');
  const select = document.getElementById('demandeSelect');
  if (!magasinId) { group.style.display = 'none'; select.innerHTML = '<option value="">Aucune (ravitaillement libre)</option>'; return; }

  try {
    const { rows } = await api.get(`/demandes-ravitaillement?magasin_id=${magasinId}&statut=EN_ATTENTE&limit=100`);
    select.innerHTML = '<option value="">Aucune (ravitaillement libre)</option>'
      + rows.map(d => `<option value="${d.id}">${escapeHtml(d.description.slice(0, 60))}</option>`).join('');
    group.style.display = '';
  } catch (_) {
    group.style.display = 'none';
  }
}

// ── Dropdown produit ─────────────────────────────────────────────

function renderDropdown(items) {
  const dd = document.getElementById('produitDropdown');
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
      <div style="text-align:right;font-size:.75rem;color:var(--text-muted)">Stock gros : ${p.stock_gros}</div>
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
  const dd = document.getElementById('produitDropdown');
  if (dd) dd.style.display = 'none';
}

function stockDisponiblePourMode(prod) {
  const mode = document.getElementById('modeVente')?.value === 'DETAIL' ? 'DETAIL' : 'GROS';
  return mode === 'GROS' ? prod.stock_gros : prod.stock;
}

function updateStockDisponibleDisplay() {
  if (!selectedProduit) return;
  const mode = document.getElementById('modeVente')?.value === 'DETAIL' ? 'DETAIL' : 'GROS';
  const dispo = stockDisponiblePourMode(selectedProduit);
  document.getElementById('stockDisponible').textContent = mode === 'GROS'
    ? `Stock gros disponible (boutique principale) : ${dispo} carton(s)`
    : `Stock détail disponible (boutique principale) : ${dispo} unité(s)`;
  document.getElementById('quantite').max = dispo;
}

function selectProduit(prod) {
  selectedProduit = prod;
  document.getElementById('searchProduit').value = prod.nom;
  updateStockDisponibleDisplay();
  document.getElementById('quantite').value = 1;
  hideDropdown();
  syncAddBtn();
}

function syncAddBtn() {
  const btn = document.getElementById('btnAjouter');
  if (btn) btn.disabled = !selectedProduit;
}

// ── Panier ──────────────────────────────────────────────────────

function addToCart() {
  if (!selectedProduit) return;
  const qty  = parseInt(document.getElementById('quantite').value, 10) || 1;
  const mode = document.getElementById('modeVente')?.value === 'DETAIL' ? 'DETAIL' : 'GROS';
  const dispo = stockDisponiblePourMode(selectedProduit);
  const unite = mode === 'GROS' ? 'carton(s)' : 'unité(s)';

  if (qty < 1) { toast('Quantité invalide.', 'warning'); return; }
  if (qty > dispo) {
    toast(`Stock ${mode === 'GROS' ? 'gros' : 'détail'} insuffisant. Max : ${dispo} ${unite}`, 'warning');
    return;
  }

  const existing = cart.find(i => i.id === selectedProduit.id && i.mode_vente === mode);
  if (existing) {
    const newQty = existing.quantite + qty;
    if (newQty > dispo) {
      toast(`Stock ${mode === 'GROS' ? 'gros' : 'détail'} insuffisant. Max : ${dispo} ${unite}`, 'warning');
      return;
    }
    existing.quantite = newQty;
  } else {
    cart.push({
      id: selectedProduit.id, nom: selectedProduit.nom, mode_vente: mode,
      prix: mode === 'GROS' ? selectedProduit.prix_vente_gros : selectedProduit.prix_vente_detail,
      prix_achat: selectedProduit.prix_achat,
      quantite: qty,
    });
  }

  selectedProduit = null;
  document.getElementById('searchProduit').value = '';
  document.getElementById('stockDisponible').textContent = '';
  document.getElementById('quantite').value = 1;
  syncAddBtn();

  renderCart();
}

function removeFromCart(id, mode) {
  cart = cart.filter(i => !(i.id === id && i.mode_vente === mode));
  renderCart();
}

function clearCart() {
  cart = [];
  const el = document.getElementById('fraisTransport');
  if (el) el.value = '';
  renderCart();
}

function renderCart() {
  const container  = document.getElementById('cartItems');
  const totalEl    = document.getElementById('cartTotal');
  const countEl    = document.getElementById('cartCount');
  const btnVider   = document.getElementById('btnVider');
  const btnValider = document.getElementById('btnValider');

  if (!cart.length) {
    container.innerHTML = '<div class="cart-empty">Le panier est vide</div>';
    totalEl.textContent = '0 GNF';
    countEl.textContent = '0 article';
    btnVider.disabled   = true;
    btnValider.disabled = true;
    return;
  }

  let totalValeur = 0;

  container.innerHTML = cart.map(item => {
    const valeurLigne = Math.round(item.prix * item.quantite);
    totalValeur += valeurLigne;
    const uniteLabel = item.mode_vente === 'GROS' ? 'carton(s)' : 'unité(s)';

    return `
    <div class="cart-item">
      <div style="flex:1">
        <div class="cart-item__name">${escapeHtml(item.nom)} <span class="badge badge-neutral" style="font-size:.7rem">${item.mode_vente === 'GROS' ? 'Gros' : 'Détail'}</span></div>
        <div class="cart-item__detail">${item.quantite} ${uniteLabel} — valeur : ${formatPrice(valeurLigne)}</div>
      </div>
      <button type="button" class="btn btn-sm btn-danger" onclick="removeItem(${item.id}, '${item.mode_vente}')"
              style="padding:.2rem .5rem;font-size:.75rem">X</button>
    </div>`;
  }).join('');

  const frais = Math.max(0, parseFloat(document.getElementById('fraisTransport')?.value) || 0);

  totalEl.textContent = selectedMagasin
    ? `${formatPrice(totalValeur)}${frais > 0 ? ` + ${formatPrice(frais)} transport` : ''}`
    : 'Choisir un magasin';
  countEl.textContent = `${cart.length} article${cart.length > 1 ? 's' : ''}`;
  btnVider.disabled   = false;
  btnValider.disabled = !selectedMagasin;
}

window.removeItem = (id, mode) => removeFromCart(id, mode);

async function validerRavitaillement() {
  if (!cart.length || !selectedMagasin) return;

  const btn = document.getElementById('btnValider');
  btn.disabled = true;
  btn.textContent = '...';

  try {
    const items = cart.map(i => ({ produit_id: i.id, quantite: i.quantite, mode_vente: i.mode_vente }));
    const frais_transport = Math.max(0, parseFloat(document.getElementById('fraisTransport')?.value) || 0);
    const notes = document.getElementById('notes')?.value.trim() || null;

    const demande_id = parseInt(document.getElementById('demandeSelect')?.value, 10) || null;

    const body = { magasin_id: selectedMagasin.id, items, notes };
    if (frais_transport > 0) body.frais_transport = frais_transport;
    if (demande_id) body.demande_id = demande_id;

    const result = await api.post('/ravitaillements', body);
    toast(result.message, 'success');

    cart = [];
    document.getElementById('fraisTransport').value = '';
    document.getElementById('notes').value = '';
    renderCart();
    loadProduits(); // Rafraîchir les stocks
    loadDemandesPourMagasin(selectedMagasin.id); // La demande satisfaite disparaît de la liste
    if (historyOpen) loadRavitaillements();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Valider le ravitaillement';
  }
}

// ── Historique ─────────────────────────────────────────────────

function toggleHistory() {
  historyOpen = !historyOpen;
  const content = document.getElementById('historyContent');
  const chevron = document.getElementById('historyChevron');
  content.style.display = historyOpen ? 'block' : 'none';
  chevron.textContent   = historyOpen ? 'Masquer' : 'Afficher';
  if (historyOpen) loadRavitaillements();
}

async function loadRavitaillements() {
  const params = new URLSearchParams({
    page: state.page, limit: state.limit, magasin_id: state.magasin_id, statut: state.statut,
  });
  try {
    const { rows, total } = await api.get(`/ravitaillements?${params}`);
    renderTable(rows);
    renderPagination('pagination', { page: state.page, total, limit: state.limit }, (p) => {
      state.page = p;
      loadRavitaillements();
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderTable(rows) {
  const tbody = document.querySelector('#ravitaillementsTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="table-empty">Aucun ravitaillement trouvé</div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(r => `
    <tr>
      <td>${escapeHtml(r.magasin_nom)}</td>
      <td>${r.nb_lignes} produit${r.nb_lignes > 1 ? 's' : ''}</td>
      <td>${formatPrice(r.montant_total)}</td>
      <td>${r.frais_transport > 0 ? formatPrice(r.frais_transport) : '—'}</td>
      <td><span class="badge ${r.statut === 'VALIDE' ? 'badge-success' : 'badge-danger'}">${r.statut}</span></td>
      <td>${formatDateTime(r.created_at)}</td>
      <td>
        ${r.statut === 'VALIDE'
          ? `<button class="btn btn-sm btn-danger" type="button" onclick="annulerRavitaillement(${r.id})">Annuler</button>`
          : '—'}
      </td>
    </tr>
  `).join('');
}

window.annulerRavitaillement = async (id) => {
  if (!confirmAction('Annuler ce ravitaillement ? Le stock et la valeur du magasin seront reversés.')) return;
  const motif = window.prompt('Motif d\'annulation :');
  if (!motif || !motif.trim()) { toast('Motif requis pour annuler.', 'warning'); return; }

  try {
    await api.post(`/ravitaillements/${id}/annuler`, { motif: motif.trim() });
    toast('Ravitaillement annulé.', 'success');
    loadRavitaillements();
    loadProduits();
  } catch (err) {
    toast(err.message, 'error');
  }
};
