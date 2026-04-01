/**
 * ventes.js — Caisse avec panier multi-produits
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDateTime, debounce, renderPagination,
} from './utils.js';

const user    = requireAuth();
const isAdmin = user?.role === 'ADMIN';

if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

let medicaments = [];
let cart        = []; // { id, nom, prix, quantite }
let selectedMed = null;
let state       = { page: 1, limit: 20, search: '', dateDebut: '', dateFin: '' };
let historyOpen = false;

function init() {
  loadMedicaments();

  // Recherche médicament
  const searchEl = document.getElementById('searchMedicament');
  searchEl?.addEventListener('input', debounce(() => {
    const term = searchEl.value.trim().toLowerCase();
    if (!term) { hideDropdown(); selectedMed = null; syncAddBtn(); return; }
    renderDropdown(medicaments.filter(m => m.nom.toLowerCase().includes(term) && m.stock > 0));
  }, 150));

  searchEl?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { hideDropdown(); }
  });

  document.getElementById('quantite')?.addEventListener('input', updatePreview);
  document.getElementById('btnAjouter')?.addEventListener('click', addToCart);
  document.getElementById('btnVider')?.addEventListener('click', clearCart);
  document.getElementById('btnValider')?.addEventListener('click', validerVente);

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
    if (!e.target.closest('#searchMedicament') && !e.target.closest('#medDropdown')) {
      hideDropdown();
    }
  });
}

async function loadMedicaments() {
  try {
    const { rows } = await api.get('/medicaments?limit=500');
    medicaments = rows;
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
        <div style="font-weight:700;color:var(--color-primary)">${formatPrice(m.prix)}</div>
        <div style="font-size:.75rem;color:var(--text-muted)">Stock: ${m.stock}</div>
      </div>
    </div>
  `).join('');

  dd.querySelectorAll('.dropdown-item').forEach(el => {
    el.addEventListener('click', () => {
      const med = items.find(m => m.id === parseInt(el.dataset.id, 10));
      if (med) selectMed(med);
    });
  });

  dd.style.display = 'block';
}

function hideDropdown() {
  const dd = document.getElementById('medDropdown');
  if (dd) dd.style.display = 'none';
}

function selectMed(med) {
  selectedMed = med;
  document.getElementById('searchMedicament').value = med.nom;
  document.getElementById('stockDisponible').textContent = `Stock disponible : ${med.stock}`;
  document.getElementById('quantite').max = med.stock;
  document.getElementById('quantite').value = 1;
  hideDropdown();
  syncAddBtn();
  updatePreview();
}

function syncAddBtn() {
  const btn = document.getElementById('btnAjouter');
  if (btn) btn.disabled = !selectedMed;
}

function updatePreview() {
  if (!selectedMed) return;
  const qty = parseInt(document.getElementById('quantite')?.value, 10) || 0;
}

// ── Panier ──────────────────────────────────────────────────────

function addToCart() {
  if (!selectedMed) return;
  const qty = parseInt(document.getElementById('quantite').value, 10) || 1;

  if (qty < 1) { toast('Quantité invalide.', 'warning'); return; }
  if (qty > selectedMed.stock) {
    toast(`Stock insuffisant. Max : ${selectedMed.stock}`, 'warning');
    return;
  }

  const existing = cart.find(i => i.id === selectedMed.id);
  if (existing) {
    const newQty = existing.quantite + qty;
    if (newQty > selectedMed.stock) {
      toast(`Stock insuffisant. Max : ${selectedMed.stock}`, 'warning');
      return;
    }
    existing.quantite = newQty;
  } else {
    cart.push({ id: selectedMed.id, nom: selectedMed.nom, prix: selectedMed.prix, quantite: qty });
  }

  // Réinitialiser la sélection
  selectedMed = null;
  document.getElementById('searchMedicament').value = '';
  document.getElementById('stockDisponible').textContent = '';
  document.getElementById('quantite').value = 1;
  syncAddBtn();

  renderCart();
}

function removeFromCart(id) {
  cart = cart.filter(i => i.id !== id);
  renderCart();
}

function clearCart() {
  cart = [];
  renderCart();
}

function renderCart() {
  const container = document.getElementById('cartItems');
  const totalEl   = document.getElementById('cartTotal');
  const countEl   = document.getElementById('cartCount');
  const btnVider  = document.getElementById('btnVider');
  const btnValider= document.getElementById('btnValider');

  if (!cart.length) {
    container.innerHTML = '<div class="cart-empty">Le panier est vide</div>';
    totalEl.textContent = '0 GNF';
    countEl.textContent = '0 article';
    btnVider.disabled   = true;
    btnValider.disabled = true;
    return;
  }

  const total = cart.reduce((s, i) => s + i.prix * i.quantite, 0);

  container.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div style="flex:1">
        <div class="cart-item__name">${escapeHtml(item.nom)}</div>
        <div class="cart-item__detail">${item.quantite} x ${formatPrice(item.prix)}</div>
      </div>
      <div class="cart-item__price">${formatPrice(item.prix * item.quantite)}</div>
      <button type="button" class="btn btn-sm btn-danger" onclick="removeItem(${item.id})"
              style="padding:.2rem .5rem;font-size:.75rem">X</button>
    </div>
  `).join('');

  totalEl.textContent = formatPrice(total);
  countEl.textContent = `${cart.length} article${cart.length > 1 ? 's' : ''}`;
  btnVider.disabled   = false;
  btnValider.disabled = false;
}

window.removeItem = (id) => removeFromCart(id);

async function validerVente() {
  if (!cart.length) return;

  const btn = document.getElementById('btnValider');
  btn.disabled = true;
  btn.textContent = '...';

  try {
    const items = cart.map(i => ({ medicament_id: i.id, quantite: i.quantite }));
    const { message, total } = await api.post('/ventes/batch', { items });
    toast(`${message} — Total : ${formatPrice(total)}`, 'success');
    cart = [];
    renderCart();
    loadMedicaments(); // Rafraîchir les stocks
    if (isAdmin && historyOpen) loadVentes();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Valider';
  }
}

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
    const { rows, total } = await api.get(`/ventes?${params}`);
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
    tbody.innerHTML = `<tr><td colspan="6"><div class="table-empty">Aucune vente trouvée</div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(v => `
    <tr>
      <td>${escapeHtml(v.medicament_nom)}</td>
      <td>${v.quantite}</td>
      <td>${formatPrice(v.prix_unitaire)}</td>
      <td><strong>${formatPrice(v.prix_total)}</strong></td>
      <td>${escapeHtml(v.vendeur)}</td>
      <td>${formatDateTime(v.date_vente)}</td>
    </tr>
  `).join('');
}
