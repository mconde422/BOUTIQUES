/**
 * rapports.js — Rapports dynamiques prêts à imprimer
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, toast, escapeHtml,
  formatPrice, formatDate, formatDateTime,
} from './utils.js';

const user = requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

const RAPPORTS = {
  ventes:       { label: 'Rapport de ventes',          icon: '🧾', hasDates: true,  hasVendeur: true  },
  financier:    { label: 'Rapport financier',           icon: '💰', hasDates: true,  hasVendeur: false },
  stock:        { label: 'Rapport de stock',            icon: '📦', hasDates: false, hasVendeur: false },
  expirations:  { label: 'Rapport des expirations',     icon: '📅', hasDates: false, hasVendeur: false },
  fournisseurs: { label: 'Rapport fournisseurs',        icon: '🚚', hasDates: false, hasVendeur: false },
  vendeurs:     { label: 'Rapport par vendeur',         icon: '👤', hasDates: true,  hasVendeur: false },
};

let currentType = 'ventes';

function init() {
  // Remplir le sélecteur
  const sel = document.getElementById('rapportType');
  Object.entries(RAPPORTS).forEach(([key, r]) => {
    const opt = document.createElement('option');
    opt.value       = key;
    opt.textContent = `${r.icon} ${r.label}`;
    sel.appendChild(opt);
  });

  sel.addEventListener('change', (e) => {
    currentType = e.target.value;
    updateControls();
  });

  document.getElementById('btnGenerer')?.addEventListener('click', genererRapport);
  document.getElementById('btnImprimer')?.addEventListener('click', () => window.print());

  updateControls();
  genererRapport(); // Générer le rapport de ventes par défaut
}

function updateControls() {
  const r = RAPPORTS[currentType];
  document.getElementById('dateGroup').style.display    = r.hasDates    ? 'flex' : 'none';
  document.getElementById('vendeurGroup').style.display = r.hasVendeur  ? 'flex' : 'none';
}

async function genererRapport() {
  const dateDebut   = document.getElementById('dateDebut')?.value || '';
  const dateFin     = document.getElementById('dateFin')?.value || '';
  const vendeur_id  = document.getElementById('vendeurFilter')?.value || '';
  const jours       = document.getElementById('joursExpir')?.value || 90;

  const content = document.getElementById('rapportContent');
  content.innerHTML = '<div style="text-align:center;padding:3rem"><div class="spinner spinner-dark" style="width:40px;height:40px;margin:auto"></div><div style="margin-top:1rem;color:var(--text-muted)">Génération en cours...</div></div>';

  document.getElementById('btnImprimer').style.display = 'none';

  try {
    let params = new URLSearchParams();
    if (dateDebut)  params.append('dateDebut',  dateDebut);
    if (dateFin)    params.append('dateFin',    dateFin);
    if (vendeur_id) params.append('vendeur_id', vendeur_id);
    if (currentType === 'expirations') params.append('jours', jours);

    const data = await api.get(`/rapports/${currentType}?${params}`);
    const r    = RAPPORTS[currentType];

    // En-tête commun du rapport
    const entete = `
      <div class="rapport-header no-print-hide" style="margin-bottom:1.5rem">
        <div style="display:flex;justify-content:space-between;align-items:start">
          <div>
            <div style="font-size:1.5rem;font-weight:800">${r.icon} ${r.label}</div>
            <div style="color:var(--text-muted);font-size:.875rem">
              Généré le ${formatDateTime(new Date())}
              ${dateDebut || dateFin ? ` · Période : ${dateDebut||'début'} → ${dateFin||"aujourd'hui"}` : ''}
            </div>
          </div>
          <div style="text-align:right;font-size:.8rem;color:var(--text-muted)">PharmaCie Pro</div>
        </div>
      </div>
      <hr style="margin-bottom:1.5rem;border-color:var(--border-color)">
    `;

    let html = entete;
    html += renderRapport(currentType, data);

    content.innerHTML = html;
    document.getElementById('btnImprimer').style.display = 'inline-flex';
  } catch (err) {
    content.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

function renderRapport(type, data) {
  switch (type) {
    case 'ventes':     return renderVentes(data);
    case 'financier':  return renderFinancier(data);
    case 'stock':      return renderStock(data);
    case 'expirations':return renderExpirations(data);
    case 'fournisseurs':return renderFournisseurs(data);
    case 'vendeurs':   return renderVendeurs(data);
    default:           return '<div>Rapport inconnu</div>';
  }
}

// ── Rapport ventes ───────────────────────────────────────────
function renderVentes(data) {
  const { lignes, totaux, parVendeur, parProduit } = data;
  return `
    <!-- Totaux -->
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:1rem;margin-bottom:1.5rem">
      ${kpiCard('Nombre de ventes', totaux.nb_ventes, 'primary')}
      ${kpiCard('Chiffre d\'affaires', formatPrice(totaux.chiffre_affaires), 'success')}
      ${kpiCard('Unités vendues', totaux.nb_unites, 'primary')}
    </div>

    <!-- Par vendeur -->
    ${parVendeur.length ? `
    <div style="margin-bottom:1.5rem">
      <h3 style="font-size:1rem;font-weight:700;margin-bottom:.75rem">Par vendeur</h3>
      ${tableHtml(['Vendeur','Nb ventes','Chiffre d\'affaires'],
        parVendeur.map(v => [escapeHtml(v.vendeur), v.nb_ventes, formatPrice(v.chiffre_affaires)])
      )}
    </div>` : ''}

    <!-- Par produit -->
    ${parProduit.length ? `
    <div style="margin-bottom:1.5rem">
      <h3 style="font-size:1rem;font-weight:700;margin-bottom:.75rem">Par produit</h3>
      ${tableHtml(['Médicament','Catégorie','Qté vendue','CA'],
        parProduit.map(p => [escapeHtml(p.medicament), escapeHtml(p.categorie||'—'), p.qt_vendue, formatPrice(p.chiffre_affaires)])
      )}
    </div>` : ''}

    <!-- Détail ventes -->
    ${lignes.length ? `
    <div>
      <h3 style="font-size:1rem;font-weight:700;margin-bottom:.75rem">Détail des ventes (${lignes.length})</h3>
      ${tableHtml(['Date','Médicament','Catégorie','Qté','Prix u.','Total','Vendeur'],
        lignes.map(v => [
          formatDateTime(v.date_vente), escapeHtml(v.medicament), escapeHtml(v.categorie||'—'),
          v.quantite, formatPrice(v.prix_unitaire), formatPrice(v.prix_total), escapeHtml(v.vendeur)
        ])
      )}
    </div>` : '<div class="table-empty">Aucune vente sur cette période</div>'}
  `;
}

// ── Rapport financier ────────────────────────────────────────
function renderFinancier(data) {
  const { parJour, parMois, totaux, dettes } = data;
  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${kpiCard('CA Total', formatPrice(totaux.ca_total), 'success')}
      ${kpiCard('Nb ventes', totaux.nb_ventes, 'primary')}
      ${kpiCard('Panier moyen', formatPrice(totaux.panier_moyen), 'primary')}
      ${kpiCard('Plus grande vente', formatPrice(totaux.max_vente), 'warning')}
      ${kpiCard('Dettes fournisseurs', formatPrice(dettes.total_du), dettes.total_du>0?'danger':'success')}
    </div>

    ${parMois.length ? `
    <div style="margin-bottom:1.5rem">
      <h3 style="font-size:1rem;font-weight:700;margin-bottom:.75rem">CA par mois</h3>
      ${tableHtml(['Mois','Nb ventes','Chiffre d\'affaires'],
        parMois.map(m => [m.mois, m.nb_ventes, formatPrice(m.ca)])
      )}
    </div>` : ''}

    ${parJour.length ? `
    <div>
      <h3 style="font-size:1rem;font-weight:700;margin-bottom:.75rem">CA par jour</h3>
      ${tableHtml(['Date','Nb ventes','Unités','CA'],
        parJour.map(j => [formatDate(j.jour), j.nb_ventes, j.unites, formatPrice(j.ca)])
      )}
    </div>` : ''}
  `;
}

// ── Rapport stock ────────────────────────────────────────────
function renderStock(data) {
  const { medicaments, stats } = data;
  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${kpiCard('Total produits', stats.total_produits, 'primary')}
      ${kpiCard('En rupture', stats.en_rupture, 'danger')}
      ${kpiCard('Stock faible', stats.stock_faible, 'warning')}
      ${kpiCard('Stock OK', stats.stock_ok, 'success')}
      ${kpiCard('Valeur stock', formatPrice(stats.valeur_totale_stock), 'success')}
    </div>
    ${tableHtml(['Médicament','Catégorie','Fournisseur','Stock','Seuil min','Expiration','Statut'],
      medicaments.map(m => [
        escapeHtml(m.nom), escapeHtml(m.categorie||'—'), escapeHtml(m.fournisseur_nom||'—'),
        m.stock, m.stock_minimum, formatDate(m.date_expiration),
        `<span class="badge ${m.statut_stock==='OK'?'badge-success':m.statut_stock==='FAIBLE'?'badge-warning':'badge-danger'}">${m.statut_stock}</span>`
      ])
    )}
  `;
}

// ── Rapport expirations ──────────────────────────────────────
function renderExpirations(data) {
  const { expires_passees, expires_proches } = data;
  return `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1.5rem">
      ${kpiCard('Déjà expirés', expires_passees.length, 'danger')}
      ${kpiCard('Expirent bientôt', expires_proches.length, 'warning')}
    </div>

    ${expires_passees.length ? `
    <div style="margin-bottom:1.5rem">
      <h3 style="font-size:1rem;font-weight:700;color:var(--color-danger);margin-bottom:.75rem">⛔ Médicaments expirés</h3>
      ${tableHtml(['Médicament','Catégorie','Date expiration','Jours dépassés','Stock'],
        expires_passees.map(m => [
          escapeHtml(m.nom), escapeHtml(m.categorie||'—'),
          formatDate(m.date_expiration), Math.abs(m.jours_restants)+' j', m.stock
        ])
      )}
    </div>` : '<div style="color:var(--color-success);margin-bottom:1rem">✅ Aucun médicament expiré</div>'}

    ${expires_proches.length ? `
    <div>
      <h3 style="font-size:1rem;font-weight:700;color:var(--color-warning);margin-bottom:.75rem">⚠️ Expirent bientôt</h3>
      ${tableHtml(['Médicament','Catégorie','Date expiration','Jours restants','Stock'],
        expires_proches.map(m => [
          escapeHtml(m.nom), escapeHtml(m.categorie||'—'),
          formatDate(m.date_expiration), m.jours_restants+' j', m.stock
        ])
      )}
    </div>` : '<div style="color:var(--color-success)">✅ Aucune expiration proche</div>'}
  `;
}

// ── Rapport fournisseurs ─────────────────────────────────────
function renderFournisseurs(data) {
  const { fournisseurs } = data;
  return `
    ${tableHtml(['Fournisseur','Ville','Produits','Commandes','Total achats','Payé','Montant dû'],
      fournisseurs.map(f => [
        escapeHtml(f.nom), escapeHtml(f.ville||'—'),
        f.nb_produits, f.nb_commandes,
        formatPrice(f.total_achats), formatPrice(f.total_paye),
        f.montant_du > 0
          ? `<strong style="color:var(--color-danger)">${formatPrice(f.montant_du)}</strong>`
          : '<span style="color:var(--color-success)">Soldé</span>'
      ])
    )}
  `;
}

// ── Rapport vendeurs ─────────────────────────────────────────
function renderVendeurs(data) {
  const { vendeurs } = data;
  return `
    ${tableHtml(['Utilisateur','Rôle','Nb ventes','Unités','CA','Panier moyen','Dernière vente'],
      vendeurs.map(v => [
        escapeHtml(v.username),
        `<span class="badge ${v.role==='ADMIN'?'badge-primary':'badge-neutral'}">${v.role}</span>`,
        v.nb_ventes, v.unites_vendues,
        formatPrice(v.chiffre_affaires), formatPrice(v.panier_moyen),
        v.derniere_vente ? formatDate(v.derniere_vente) : '—'
      ])
    )}
  `;
}

// ── Helpers HTML ─────────────────────────────────────────────
function kpiCard(label, value, color) {
  return `
    <div class="card card-body stat-card stat-card--${color}" style="padding:.875rem">
      <div class="stat-card__label">${label}</div>
      <div class="stat-card__value" style="font-size:1.1rem">${value}</div>
    </div>`;
}

function tableHtml(headers, rows) {
  return `
    <div class="table-wrap">
      <table class="table" style="font-size:.82rem">
        <thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead>
        <tbody>
          ${rows.length
            ? rows.map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')
            : `<tr><td colspan="${headers.length}" class="table-empty">Aucune donnée</td></tr>`
          }
        </tbody>
      </table>
    </div>`;
}
