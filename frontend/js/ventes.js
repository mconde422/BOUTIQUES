/**
 * ventes.js — Gestion des ventes
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDateTime, debounce, renderPagination,
} from './utils.js';

const user = requireAuth();
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

const isAdmin = user?.role === 'ADMIN';
let state = { page: 1, limit: 20, search: '', dateDebut: '', dateFin: '' };
let medicaments = [];

function init() {
  loadMedicaments();

  // Recherche médicament dans le formulaire de vente
  const searchMed = document.getElementById('searchMedicament');
  searchMed?.addEventListener('input', debounce(() => {
    const term = searchMed.value.trim().toLowerCase();
    renderDropdown(medicaments.filter(m =>
      m.nom.toLowerCase().includes(term) && m.stock > 0
    ));
  }, 200));

  // Formulaire vente
  document.getElementById('venteForm')?.addEventListener('submit', handleVente);

  // Fermer modal
  document.getElementById('modalClose')?.addEventListener('click', closeVenteModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeVenteModal);
  document.getElementById('venteModal')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeVenteModal();
  });

  document.getElementById('newVenteBtn')?.addEventListener('click', openVenteModal);

  // Filtres (admin)
  if (isAdmin) {
    loadVentes();

    document.getElementById('searchInput')?.addEventListener('input',
      debounce((e) => { state.search = e.target.value.trim(); state.page = 1; loadVentes(); }, 300)
    );
    document.getElementById('filterDateDebut')?.addEventListener('change', (e) => {
      state.dateDebut = e.target.value; state.page = 1; loadVentes();
    });
    document.getElementById('filterDateFin')?.addEventListener('change', (e) => {
      state.dateFin = e.target.value; state.page = 1; loadVentes();
    });
  } else {
    document.getElementById('ventesListSection').style.display = 'none';
  }
}

async function loadMedicaments() {
  try {
    const { rows } = await api.get('/medicaments?limit=500');
    medicaments = rows;
  } catch (err) { /* silencieux */ }
}

function renderDropdown(items) {
  const dd = document.getElementById('medDropdown');
  if (!dd) return;

  if (!items.length) {
    dd.innerHTML = '<div style="padding:.5rem 1rem;color:var(--text-muted);font-size:.85rem">Aucun résultat</div>';
    dd.style.display = 'block';
    return;
  }

  dd.innerHTML = items.slice(0, 8).map(m => `
    <div class="dropdown-item" onclick="selectMed(${m.id}, '${escapeHtml(m.nom)}', ${m.prix}, ${m.stock})"
         style="padding:.6rem 1rem;cursor:pointer;font-size:.875rem;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;transition:background var(--transition);"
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
  dd.style.display = 'block';
}

window.selectMed = (id, nom, prix, stock) => {
  document.getElementById('selectedMedId').value   = id;
  document.getElementById('selectedMedNom').value  = nom;
  document.getElementById('selectedMedPrix').value = prix;
  document.getElementById('searchMedicament').value = nom;
  document.getElementById('medDropdown').style.display = 'none';
  document.getElementById('stockDisponible').textContent = `Stock disponible : ${stock}`;
  document.getElementById('quantite').max = stock;
  updateTotal();
};

document.getElementById('quantite')?.addEventListener('input', updateTotal);

function updateTotal() {
  const prix    = parseFloat(document.getElementById('selectedMedPrix')?.value || 0);
  const quantite = parseInt(document.getElementById('quantite')?.value || 0);
  const total   = isNaN(prix * quantite) ? 0 : prix * quantite;
  const el      = document.getElementById('totalPreview');
  if (el) el.textContent = formatPrice(total);
}

function openVenteModal() {
  document.getElementById('venteForm')?.reset();
  document.getElementById('selectedMedId').value   = '';
  document.getElementById('selectedMedPrix').value = '';
  document.getElementById('stockDisponible').textContent = '';
  document.getElementById('totalPreview').textContent    = '—';
  document.getElementById('medDropdown').style.display   = 'none';
  document.getElementById('venteModal').classList.add('open');
}

function closeVenteModal() {
  document.getElementById('venteModal').classList.remove('open');
}

async function handleVente(e) {
  e.preventDefault();
  const btn           = e.target.querySelector('button[type=submit]');
  const medicament_id = parseInt(document.getElementById('selectedMedId').value);
  const quantite      = parseInt(document.getElementById('quantite').value);

  if (!medicament_id) {
    toast('Veuillez sélectionner un médicament.', 'warning');
    return;
  }
  if (!quantite || quantite < 1) {
    toast('La quantité doit être au moins 1.', 'warning');
    return;
  }

  btn.disabled = true;
  try {
    const { prix_total, message } = await api.post('/ventes', { medicament_id, quantite });
    toast(message || `Vente enregistrée : ${formatPrice(prix_total)}`, 'success');
    closeVenteModal();
    // Rafraîchir le stock local
    loadMedicaments();
    if (isAdmin) loadVentes();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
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
    tbody.innerHTML = `<tr><td colspan="6"><div class="table-empty"><div class="table-empty-icon">🧾</div>Aucune vente trouvée</div></td></tr>`;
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

// Fermer dropdown si clic extérieur
document.addEventListener('click', (e) => {
  if (!e.target.closest('#searchMedicament') && !e.target.closest('#medDropdown')) {
    const dd = document.getElementById('medDropdown');
    if (dd) dd.style.display = 'none';
  }
});
