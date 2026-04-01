/**
 * emprunts.js — Crédit médicaments pour clients
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, debounce, confirmAction, fillForm,
} from './utils.js';

let allRows   = [];
let editingId = null;

const user    = requireAuth();
const isAdmin = user?.role === 'ADMIN';

if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

function init() {
  loadStats();
  loadEmprunts();

  // Filtres
  document.getElementById('filterStatut')?.addEventListener('change', () => loadEmprunts());
  document.getElementById('searchInput')?.addEventListener('input',
    debounce(() => loadEmprunts(), 250)
  );

  // Bouton nouveau
  document.getElementById('addBtn')?.addEventListener('click', () => openModal());

  // Modal
  document.getElementById('modalClose')?.addEventListener('click', closeModal);
  document.getElementById('modalCancel')?.addEventListener('click', closeModal);
  document.getElementById('empruntModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeModal();
  });
  document.getElementById('empruntForm')?.addEventListener('submit', handleSubmit);

  // Modal encaissement
  document.getElementById('encaisserClose')?.addEventListener('click', closeEncaisserModal);
  document.getElementById('encaisserCancel')?.addEventListener('click', closeEncaisserModal);
  document.getElementById('encaisserModal')?.addEventListener('click', e => {
    if (e.target === e.currentTarget) closeEncaisserModal();
  });
  document.getElementById('encaisserForm')?.addEventListener('submit', handleEncaisser);

  // Date emprunt par défaut = aujourd'hui
  const dateEmp = document.getElementById('date_emprunt');
  if (dateEmp && !dateEmp.value) {
    dateEmp.value = new Date().toISOString().split('T')[0];
  }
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

    const retardEl = document.getElementById('kpiMontantRetard');
    if (retardEl) retardEl.textContent = formatPrice(s.montant_retard);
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

function renderTable(rows) {
  const tbody = document.querySelector('#empruntTable tbody');
  if (!tbody) return;

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="9"><div class="table-empty">Aucun emprunt trouvé</div></td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map(e => {
    const reste       = parseFloat(e.montant_total) - parseFloat(e.montant_rembourse);
    const enRetard    = e.jours_retard > 0 && ['ACTIF','PARTIEL'].includes(e.statut);
    const penalite    = enRetard && parseFloat(e.taux_penalite) > 0
      ? parseFloat(e.montant_total) * parseFloat(e.taux_penalite) / 100
      : 0;

    const statutBadge = {
      EN_ATTENTE: '<span class="badge badge-warning">En attente</span>',
      ACTIF:      '<span class="badge badge-primary">Actif</span>',
      PARTIEL:    '<span class="badge badge-warning">Partiel</span>',
      SOLDE:      '<span class="badge badge-success">Soldé</span>',
      ANNULE:     '<span class="badge badge-danger">Annulé</span>',
    }[e.statut] || `<span class="badge badge-neutral">${e.statut}</span>`;

    const retardBadge = enRetard
      ? `<br><span class="badge badge-danger" style="font-size:.65rem">${e.jours_retard}j retard${penalite > 0 ? ' +'+formatPrice(penalite) : ''}</span>`
      : '';

    const canEncaisser = ['ACTIF', 'PARTIEL'].includes(e.statut);
    const canEdit      = !['SOLDE', 'ANNULE'].includes(e.statut);
    const canValider   = isAdmin && e.statut === 'EN_ATTENTE';
    const canAnnuler   = isAdmin && !['SOLDE','ANNULE'].includes(e.statut);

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
      <td>${formatPrice(e.montant_rembourse)}</td>
      <td>${canEncaisser
        ? `<span class="badge badge-danger">${formatPrice(reste)}</span>`
        : e.statut === 'SOLDE'
          ? '<span class="badge badge-success">Soldé</span>'
          : '—'
      }</td>
      <td>${statutBadge}</td>
      <td style="font-size:.8rem;color:var(--text-muted)">${escapeHtml(e.createur)}</td>
      <td style="max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.8rem">${escapeHtml(e.description || '—')}</td>
      <td onclick="event.stopPropagation()">
        <div class="table-actions">
          ${canValider ? `<button class="btn btn-sm btn-success" type="button" onclick="validerEmprunt(${e.id})">Valider</button>` : ''}
          ${canEncaisser ? `<button class="btn btn-sm btn-primary" type="button" onclick="openEncaisser(${e.id}, ${reste})">Encaisser</button>` : ''}
          ${canEdit ? `<button class="btn btn-sm btn-outline" type="button" onclick="editEmprunt(${e.id})">Modifier</button>` : ''}
          ${canAnnuler ? `<button class="btn btn-sm btn-danger" type="button" onclick="annulerEmprunt(${e.id})">Annuler</button>` : ''}
        </div>
      </td>
    </tr>`;
  }).join('');
}

// ── Fiche détail ─────────────────────────────────────────────

window.viewEmprunt = async (id) => {
  try {
    const e = await api.get(`/emprunts/${id}`);
    const reste    = parseFloat(e.montant_total) - parseFloat(e.montant_rembourse);
    const enRetard = e.jours_retard > 0 && ['ACTIF','PARTIEL'].includes(e.statut);
    const penalite = enRetard && parseFloat(e.taux_penalite) > 0
      ? parseFloat(e.montant_total) * parseFloat(e.taux_penalite) / 100 : 0;

    const statutBadge = {
      EN_ATTENTE: '<span class="badge badge-warning">En attente de validation</span>',
      ACTIF:      '<span class="badge badge-primary">Actif</span>',
      PARTIEL:    '<span class="badge badge-warning">Partiellement remboursé</span>',
      SOLDE:      '<span class="badge badge-success">Soldé</span>',
      ANNULE:     '<span class="badge badge-danger">Annulé</span>',
    }[e.statut] || '';

    const body = document.getElementById('detailBody');
    body.innerHTML = `
      <div style="margin-bottom:1rem">
        <div style="font-size:1.15rem;font-weight:800">${escapeHtml(e.client_prenom)} ${escapeHtml(e.client_nom)}</div>
        <div style="margin-top:.3rem;display:flex;gap:.4rem;flex-wrap:wrap">${statutBadge}
          ${enRetard ? `<span class="badge badge-danger">${e.jours_retard} jours de retard</span>` : ''}
        </div>
      </div>

      <div class="card card-body" style="margin-bottom:1rem;font-size:.875rem;display:grid;gap:.35rem">
        ${e.client_telephone  ? `<div><strong>Téléphone :</strong> ${escapeHtml(e.client_telephone)}</div>` : ''}
        ${e.client_age        ? `<div><strong>Âge :</strong> ${e.client_age} ans</div>` : ''}
        ${e.client_profession ? `<div><strong>Profession :</strong> ${escapeHtml(e.client_profession)}</div>` : ''}
        ${e.client_adresse    ? `<div><strong>Adresse :</strong> ${escapeHtml(e.client_adresse)}</div>` : ''}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:.5rem;margin-bottom:1rem">
        <div class="card card-body" style="padding:.75rem">
          <div style="font-size:.7rem;color:var(--text-muted);font-weight:700;text-transform:uppercase">Montant total</div>
          <div style="font-size:1.15rem;font-weight:800">${formatPrice(e.montant_total)}</div>
        </div>
        <div class="card card-body" style="padding:.75rem">
          <div style="font-size:.7rem;color:var(--text-muted);font-weight:700;text-transform:uppercase">Remboursé</div>
          <div style="font-size:1.15rem;font-weight:800;color:var(--color-success)">${formatPrice(e.montant_rembourse)}</div>
        </div>
        <div class="card card-body ${reste > 0 ? 'stat-card--danger' : 'stat-card--success'}" style="padding:.75rem">
          <div style="font-size:.7rem;color:var(--text-muted);font-weight:700;text-transform:uppercase">Reste dû</div>
          <div style="font-size:1.15rem;font-weight:800">${formatPrice(Math.max(0, reste))}</div>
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
        ${e.taux_penalite > 0 ? `<div><strong>Taux pénalité :</strong> ${e.taux_penalite}%</div>` : ''}
        <div><strong>Créé par :</strong> ${escapeHtml(e.createur)}</div>
        ${e.validateur ? `<div><strong>Validé par :</strong> ${escapeHtml(e.validateur)}</div>` : ''}
      </div>

      ${e.description ? `<div class="card card-body" style="margin-bottom:1rem;font-size:.875rem;font-style:italic;color:var(--text-secondary)">${escapeHtml(e.description)}</div>` : ''}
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

// ── Modal création / modification ────────────────────────────

function openModal(emp = null) {
  editingId = emp?.id || null;
  const form = document.getElementById('empruntForm');
  form.reset();

  document.getElementById('modalTitle').textContent = emp
    ? `Modifier — ${emp.client_prenom} ${emp.client_nom}`
    : 'Nouvel emprunt client';

  // Date emprunt par défaut
  const dateEmp = document.getElementById('date_emprunt');
  if (dateEmp) dateEmp.value = new Date().toISOString().split('T')[0];

  if (emp) {
    fillForm(form, emp);
    // Forcer les valeurs numériques
    if (document.getElementById('taux_penalite'))
      document.getElementById('taux_penalite').value = emp.taux_penalite || 0;
  }

  // Note admin : si admin, montrer le statut immédiat
  const noteAdmin = document.getElementById('noteStatutAdmin');
  if (noteAdmin) {
    noteAdmin.style.display = isAdmin ? 'block' : 'none';
  }

  document.getElementById('empruntModal').classList.add('open');
}

function closeModal() {
  document.getElementById('empruntModal').classList.remove('open');
  editingId = null;
}

async function handleSubmit(e) {
  e.preventDefault();
  const btn = document.querySelector('button[form="empruntForm"]');
  const data = {
    client_prenom:    document.getElementById('client_prenom').value.trim(),
    client_nom:       document.getElementById('client_nom').value.trim(),
    client_age:       document.getElementById('client_age').value || null,
    client_profession:document.getElementById('client_profession').value.trim() || null,
    client_adresse:   document.getElementById('client_adresse').value.trim() || null,
    client_telephone: document.getElementById('client_telephone').value.trim() || null,
    description:      document.getElementById('description').value.trim() || null,
    montant_total:    parseFloat(document.getElementById('montant_total').value),
    date_emprunt:     document.getElementById('date_emprunt').value,
    date_echeance:    document.getElementById('date_echeance').value,
    taux_penalite:    parseFloat(document.getElementById('taux_penalite').value) || 0,
    notes:            document.getElementById('notes').value.trim() || null,
  };

  if (!data.client_prenom || !data.client_nom) { toast('Prénom et nom requis.', 'error'); return; }
  if (!data.montant_total || data.montant_total <= 0) { toast('Montant invalide.', 'error'); return; }
  if (!data.date_echeance) { toast('Date d\'échéance requise.', 'error'); return; }

  btn.disabled = true;
  try {
    if (editingId) {
      await api.put(`/emprunts/${editingId}`, data);
      toast('Emprunt mis à jour.', 'success');
    } else {
      await api.post('/emprunts', data);
      toast(isAdmin ? 'Emprunt créé et activé.' : 'Demande envoyée — en attente de validation admin.', 'success');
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

window.annulerEmprunt = async (id) => {
  if (!confirmAction('Annuler cet emprunt ? Cette action est irréversible.')) return;
  try {
    await api.put(`/emprunts/${id}/annuler`, {});
    toast('Emprunt annulé.', 'success');
    loadEmprunts(); loadStats();
  } catch (err) { toast(err.message, 'error'); }
};

// ── Modal encaissement ───────────────────────────────────────

let encaisserCurrentId   = null;
let encaisserCurrentMax  = 0;

window.openEncaisser = (id, reste) => {
  encaisserCurrentId  = id;
  encaisserCurrentMax = reste;
  document.getElementById('encaisserReste').textContent = formatPrice(reste);
  document.getElementById('encaisserMontant').value = '';
  document.getElementById('encaisserMontant').max   = reste;
  document.getElementById('encaisserModal').classList.add('open');
};

function closeEncaisserModal() {
  document.getElementById('encaisserModal').classList.remove('open');
  encaisserCurrentId = null;
}

async function handleEncaisser(e) {
  e.preventDefault();
  const btn     = document.querySelector('button[form="encaisserForm"]');
  const montant = parseFloat(document.getElementById('encaisserMontant').value);

  if (!montant || montant <= 0) { toast('Montant invalide.', 'error'); return; }
  if (montant > encaisserCurrentMax) {
    toast(`Le versement ne peut pas dépasser ${formatPrice(encaisserCurrentMax)}.`, 'error');
    return;
  }

  btn.disabled = true;
  try {
    await api.put(`/emprunts/${encaisserCurrentId}/encaisser`, { montant_versement: montant });
    toast('Versement enregistré.', 'success');
    closeEncaisserModal();
    loadEmprunts();
    loadStats();
    // Rafraîchir le panneau détail si ouvert
    if (document.getElementById('detailPanel')?.classList.contains('open')) {
      window.viewEmprunt(encaisserCurrentId);
    }
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    btn.disabled = false;
  }
}
