/**
 * ventes.js — Caisse avec panier multi-produits
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDateTime, debounce, renderPagination, applyBranding,
} from './utils.js';

applyBranding();
const user    = await requireAuth();
const isAdmin = user?.role === 'ADMIN';

if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let produits    = [];
let cart        = []; // { id, nom, prix, mode_vente, quantite }
let selectedProduit = null;
let state       = { page: 1, limit: 20, search: '', dateDebut: '', dateFin: '' };
let historyOpen = false;
let lastTransactionId = null;

function init() {
  loadProduits();

  // Recherche produit
  const searchEl = document.getElementById('searchProduit');
  searchEl?.addEventListener('input', debounce(() => {
    const term = searchEl.value.trim().toLowerCase();
    if (!term) { hideDropdown(); selectedProduit = null; syncAddBtn(); return; }
    renderDropdown(produits.filter(m => m.nom.toLowerCase().includes(term) && (m.stock > 0 || m.stock_gros > 0)));
  }, 150));

  searchEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { hideDropdown(); }
  });

  document.getElementById('quantite')?.addEventListener('input', updatePreview);
  document.getElementById('modeVente')?.addEventListener('change', updateStockDisponibleDisplay);
  document.getElementById('btnAjouter')?.addEventListener('click', addToCart);
  document.getElementById('btnVider')?.addEventListener('click', clearCart);
  document.getElementById('btnValider')?.addEventListener('click', validerVente);
  document.getElementById('rabaisTotal')?.addEventListener('input', renderCart);
  document.getElementById('btnVoirRecu')?.addEventListener('click', () => {
    if (lastTransactionId) window.open(`recu.html?id=${lastTransactionId}`, '_blank');
  });

  // Historique (admin uniquement)
  const histSection = document.getElementById('ventesListSection');
  if (!isAdmin) {
    if (histSection) histSection.style.display = 'none';
  } else {
    document.getElementById('historyToggle')?.addEventListener('click', toggleHistory);

    document.getElementById('searchInput')?.addEventListener('input',
      debounce((e) => { state.search = e.target.value.trim(); state.page = 1; loadVentes(); }, 300)
    );
    document.getElementById('filterDateDebut')?.addEventListener('change', (e) => {
      state.dateDebut = e.target.value; state.page = 1; loadVentes();
    });
    document.getElementById('filterDateFin')?.addEventListener('change', (e) => {
      state.dateFin = e.target.value; state.page = 1; loadVentes();
    });
  }

  // Fermer dropdown si clic extérieur
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#searchProduit') && !e.target.closest('#medDropdown')) {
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

// ── Dropdown ────────────────────────────────────────────────────

function renderDropdown(items) {
  const dd = document.getElementById('medDropdown');
  if (!dd) return;

  if (!items.length) {
    dd.innerHTML = '<div style="padding:.5rem 1rem;color:var(--text-muted);font-size:.85rem">Aucun résultat</div>';
    dd.style.display = 'block';
    return;
  }

  dd.innerHTML = items.slice(0, 8).map(m => `
    <div class="dropdown-item" data-id="${m.id}"
         style="padding:.6rem 1rem;cursor:pointer;font-size:.875rem;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center"
         onmouseover="this.style.background='var(--bg-hover)'" onmouseout="this.style.background=''">
      <div>
        <div style="font-weight:600">${escapeHtml(m.nom)}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">${escapeHtml(m.categorie || '')}</div>
      </div>
      <div style="text-align:right">
        <div style="font-weight:700;color:var(--color-primary)">${formatPrice(m.prix_vente_detail)} <span style="font-weight:400;color:var(--text-muted)">/ ${formatPrice(m.prix_vente_gros)} gros</span></div>
        <div style="font-size:.75rem;color:var(--text-muted)">Stock: ${m.stock}</div>
      </div>
    </div>
  `).join('');

  dd.querySelectorAll('.dropdown-item').forEach(el => {
    el.addEventListener('click', () => {
      const prod = items.find(m => m.id === parseInt(el.dataset.id, 10));
      if (prod) selectProduit(prod);
    });
  });

  dd.style.display = 'block';
}

function hideDropdown() {
  const dd = document.getElementById('medDropdown');
  if (dd) dd.style.display = 'none';
}

function selectProduit(prod) {
  selectedProduit = prod;
  document.getElementById('searchProduit').value = prod.nom;
  document.getElementById('quantite').value = 1;
  hideDropdown();
  syncAddBtn();
  updateStockDisponibleDisplay();
  updatePreview();
}

// Le stock disponible affiché/validé dépend du mode choisi : gros (cartons) ou détail (unités)
// sont deux compteurs séparés à la boutique principale.
function stockDisponiblePourMode(prod) {
  const mode = document.getElementById('modeVente')?.value === 'GROS' ? 'GROS' : 'DETAIL';
  return mode === 'GROS' ? prod.stock_gros : prod.stock;
}

function updateStockDisponibleDisplay() {
  if (!selectedProduit) return;
  const dispo = stockDisponiblePourMode(selectedProduit);
  const mode = document.getElementById('modeVente')?.value === 'GROS' ? 'GROS' : 'DETAIL';
  document.getElementById('stockDisponible').textContent =
    `Stock ${mode === 'GROS' ? 'gros' : 'détail'} disponible : ${dispo}`;
  document.getElementById('quantite').max = dispo;
}

function syncAddBtn() {
  const btn = document.getElementById('btnAjouter');
  if (btn) btn.disabled = !selectedProduit;
}

function updatePreview() {
  if (!selectedProduit) return;
  const qty = parseInt(document.getElementById('quantite')?.value, 10) || 0;
}

// ── Panier ──────────────────────────────────────────────────────

function addToCart() {
  if (!selectedProduit) return;
  const qty = parseInt(document.getElementById('quantite').value, 10) || 1;
  const mode_vente = document.getElementById('modeVente')?.value === 'GROS' ? 'GROS' : 'DETAIL';
  const stockDispo = stockDisponiblePourMode(selectedProduit);

  if (qty < 1) { toast('Quantité invalide.', 'warning'); return; }
  if (qty > stockDispo) {
    toast(`Stock ${mode_vente === 'GROS' ? 'gros' : 'détail'} insuffisant. Max : ${stockDispo}`, 'warning');
    return;
  }

  const existing = cart.find(i => i.id === selectedProduit.id && i.mode_vente === mode_vente);
  if (existing) {
    const newQty = existing.quantite + qty;
    if (newQty > stockDispo) {
      toast(`Stock ${mode_vente === 'GROS' ? 'gros' : 'détail'} insuffisant. Max : ${stockDispo}`, 'warning');
      return;
    }
    existing.quantite = newQty;
  } else {
    const prix = mode_vente === 'GROS' ? selectedProduit.prix_vente_gros : selectedProduit.prix_vente_detail;
    cart.push({ id: selectedProduit.id, nom: selectedProduit.nom, prix, mode_vente, quantite: qty });
  }

  // Réinitialiser la sélection
  selectedProduit = null;
  document.getElementById('searchProduit').value = '';
  document.getElementById('stockDisponible').textContent = '';
  document.getElementById('quantite').value = 1;
  syncAddBtn();

  renderCart();
}

function removeFromCart(id, mode_vente) {
  cart = cart.filter(i => !(i.id === id && i.mode_vente === mode_vente));
  renderCart();
}

function clearCart() {
  cart = [];
  const rabaisEl = document.getElementById('rabaisTotal');
  if (rabaisEl) rabaisEl.value = '';
  renderCart();
}

function renderCart() {
  const container = document.getElementById('cartItems');
  const totalEl   = document.getElementById('cartTotal');
  const countEl   = document.getElementById('cartCount');
  const btnVider  = document.getElementById('btnVider');
  const btnValider= document.getElementById('btnValider');
  const btnVoirRecu = document.getElementById('btnVoirRecu');

  if (!cart.length) {
    container.innerHTML = '<div class="cart-empty">Le panier est vide</div>';
    totalEl.textContent = '0 GNF';
    countEl.textContent = '0 article';
    btnVider.disabled   = true;
    btnValider.disabled = true;
    if (btnVoirRecu) btnVoirRecu.style.display = lastTransactionId ? '' : 'none';
    return;
  }

  // Une nouvelle vente commence : le reçu affiché ne correspondrait plus au panier en cours.
  if (btnVoirRecu) btnVoirRecu.style.display = 'none';

  const totalBrut = cart.reduce((s, i) => s + i.prix * i.quantite, 0);
  const rabais    = Math.max(0, parseFloat(document.getElementById('rabaisTotal')?.value) || 0);
  const total     = Math.max(0, totalBrut - rabais);

  container.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div style="flex:1">
        <div class="cart-item__name">${escapeHtml(item.nom)} <span class="badge badge-neutral" style="font-size:.65rem">${item.mode_vente === 'GROS' ? 'Gros' : 'Détail'}</span></div>
        <div class="cart-item__detail">${item.quantite} x ${formatPrice(item.prix)}</div>
      </div>
      <div class="cart-item__price">${formatPrice(item.prix * item.quantite)}</div>
      <button type="button" class="btn btn-sm btn-danger" onclick="removeItem(${item.id},'${item.mode_vente}')"
              style="padding:.2rem .5rem;font-size:.75rem">X</button>
    </div>
  `).join('');

  totalEl.textContent = formatPrice(total) + (rabais > 0 ? ` (rabais ${formatPrice(rabais)})` : '');
  countEl.textContent = `${cart.length} article${cart.length > 1 ? 's' : ''}`;
  btnVider.disabled   = false;
  btnValider.disabled = false;
}

window.removeItem = (id, mode_vente) => removeFromCart(id, mode_vente);

async function validerVente() {
  if (!cart.length) return;

  const btn = document.getElementById('btnValider');
  btn.disabled = true;
  btn.textContent = '...';

  try {
    const rabais_total = Math.max(0, parseFloat(document.getElementById('rabaisTotal')?.value) || 0);
    const items = cart.map(i => ({ produit_id: i.id, quantite: i.quantite, mode_vente: i.mode_vente }));
    const body  = rabais_total > 0 ? { items, rabais_total } : { items };
    const venteResult = await api.post('/ventes/batch', body);
    const { message, total, transaction_id } = venteResult;
    toast(`${message} — Total : ${formatPrice(total)}`, 'success');

    // Le reçu ne s'ouvre plus automatiquement : le bouton "Voir le reçu" permet
    // de le consulter puis de l'imprimer manuellement si besoin.
    lastTransactionId = transaction_id;

    cart = [];
    const rabaisEl = document.getElementById('rabaisTotal');
    if (rabaisEl) rabaisEl.value = '';
    renderCart();
    loadProduits(); // Rafraîchir les stocks
    if (isAdmin && historyOpen) loadVentes();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Valider';
  }
}

// ── Reçu / ticket de caisse (page dédiée frontend/pages/recu.html) ──

window.viewTransaction = (id) => {
  window.open(`recu.html?id=${id}`, '_blank');
};

// ── Historique ─────────────────────────────────────────────────

function toggleHistory() {
  historyOpen = !historyOpen;
  const content  = document.getElementById('historyContent');
  const chevron  = document.getElementById('historyChevron');
  content.style.display = historyOpen ? 'block' : 'none';
  chevron.textContent   = historyOpen ? 'Masquer' : 'Afficher';
  if (historyOpen && !document.querySelector('#ventesTable tbody tr td')) loadVentes();
  else if (historyOpen) loadVentes();
}

async function loadVentes() {
  if (!isAdmin) return;
  const params = new URLSearchParams({
    page:      state.page,
    limit:     state.limit,
    search:    state.search,
    dateDebut: state.dateDebut,
    dateFin:   state.dateFin,
  });

  try {
    const { rows, total } = await api.get(`/ventes/transactions?${params}`);
    renderTable(rows);
    renderPagination('pagination', { page: state.page, total, limit: state.limit }, (p) => {
      state.page = p;
      loadVentes();
    });
  } catch (err) {
    toast(err.message, 'error');
  }
}

function renderTable(rows) {
  const tbody = document.querySelector('#ventesTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="4"><div class="table-empty">Aucune vente trouvée</div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(t => `
    <tr style="cursor:pointer" onclick="viewTransaction(${t.id})">
      <td><strong>${escapeHtml(t.numero_ticket || '—')}</strong></td>
      <td>${escapeHtml(t.vendeur)}</td>
      <td><strong>${formatPrice(t.total)}</strong></td>
      <td>${formatDateTime(t.created_at)}</td>
    </tr>
  `).join('');
}
