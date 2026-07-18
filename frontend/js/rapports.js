/**
 * rapports.js — Rapports boutique
 */

import api from './api.js';
import {
  requireAuth, initSidebar, initDarkMode, escapeHtml,
  formatPrice, formatDate, formatDateTime, applyBranding, getShopName,
} from './utils.js';

applyBranding();

// ── TDZ fix : tout déclaré AVANT le if(user) ─────────────────

const RAPPORTS = {
  ventes:       { label: 'Ventes',                hasDates: true,  hasVendeur: true,  hasJours: false },
  produits:     { label: 'Produits & Catégories', hasDates: true,  hasVendeur: false, hasJours: false },
  stock:        { label: 'Stock & Inventaire',    hasDates: false, hasVendeur: false, hasJours: false },
  expirations:  { label: 'Expirations',           hasDates: false, hasVendeur: false, hasJours: true  },
  financier:    { label: 'Financier',             hasDates: true,  hasVendeur: false, hasJours: false },
  vendeurs:     { label: 'Employés & Vendeurs',   hasDates: true,  hasVendeur: false, hasJours: false },
  fournisseurs: { label: 'Fournisseurs',          hasDates: false, hasVendeur: false, hasJours: false },
};

let currentType = 'ventes';
let vendeursList = [];

const user = await requireAuth('ADMIN');
if (user) {
  initSidebar(user);
  initDarkMode();
  init();
}

async function init() {
  // Remplir le sélecteur de type
  const sel = document.getElementById('rapportType');
  Object.entries(RAPPORTS).forEach(([key, r]) => {
    const opt = document.createElement('option');
    opt.value       = key;
    opt.textContent = r.label;
    sel.appendChild(opt);
  });

  sel.addEventListener('change', (e) => {
    currentType = e.target.value;
    updateControls();
  });

  document.getElementById('btnGenerer')?.addEventListener('click', genererRapport);
  document.getElementById('btnImprimer')?.addEventListener('click', () => window.print());

  // Charger la liste des vendeurs pour le filtre
  try {
    vendeursList = await api.get('/users');
    const sel2 = document.getElementById('vendeurFilter');
    if (sel2) {
      sel2.innerHTML = '<option value="">Tous les vendeurs</option>';
      vendeursList.forEach(u => {
        const opt = document.createElement('option');
        opt.value       = u.id;
        opt.textContent = `${u.username} (${u.role})`;
        sel2.appendChild(opt);
      });
    }
  } catch (_) {}

  updateControls();
  genererRapport();
}

function updateControls() {
  const r = RAPPORTS[currentType];
  document.getElementById('dateGroup').style.display    = r.hasDates    ? 'flex' : 'none';
  document.getElementById('vendeurGroup').style.display = r.hasVendeur  ? 'flex' : 'none';
  document.getElementById('joursGroup').style.display   = r.hasJours    ? 'flex' : 'none';
}

async function genererRapport() {
  const dateDebut  = document.getElementById('dateDebut')?.value  || '';
  const dateFin    = document.getElementById('dateFin')?.value    || '';
  const vendeur_id = document.getElementById('vendeurFilter')?.value || '';
  const jours      = document.getElementById('joursExpir')?.value  || 90;

  const content = document.getElementById('rapportContent');
  content.innerHTML = '<div style="text-align:center;padding:3rem;color:var(--text-muted)">Génération en cours...</div>';
  document.getElementById('btnImprimer').style.display = 'none';

  try {
    const params = new URLSearchParams();
    if (dateDebut)  params.append('dateDebut',  dateDebut);
    if (dateFin)    params.append('dateFin',    dateFin);
    if (vendeur_id) params.append('vendeur_id', vendeur_id);
    if (currentType === 'expirations') params.append('jours', jours);

    const data = await api.get(`/rapports/${currentType}?${params}`);
    const r    = RAPPORTS[currentType];

    const periode = (dateDebut || dateFin)
      ? `Période : ${dateDebut || 'début'} → ${dateFin || "aujourd'hui"}`
      : 'Toutes périodes confondues';

    const entete = `
      <div style="margin-bottom:1.5rem;padding-bottom:1rem;border-bottom:2px solid var(--border-color)">
        <div style="display:flex;justify-content:space-between;align-items:start">
          <div>
            <div style="font-size:1.4rem;font-weight:800;margin-bottom:.25rem">${escapeHtml(r.label)}</div>
            <div style="color:var(--text-muted);font-size:.85rem">
              ${periode} · Généré le ${formatDateTime(new Date())}
            </div>
          </div>
          <div style="text-align:right;font-size:.8rem;color:var(--text-muted);font-weight:600">${escapeHtml(getShopName())}</div>
        </div>
      </div>`;

    content.innerHTML = entete + renderRapport(currentType, data);
    document.getElementById('btnImprimer').style.display = 'inline-flex';
  } catch (err) {
    content.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

function renderRapport(type, data) {
  switch (type) {
    case 'ventes':       return renderVentes(data);
    case 'produits':     return renderProduits(data);
    case 'stock':        return renderStock(data);
    case 'expirations':  return renderExpirations(data);
    case 'financier':    return renderFinancier(data);
    case 'vendeurs':     return renderVendeurs(data);
    case 'fournisseurs': return renderFournisseurs(data);
    default: return '<div>Rapport inconnu</div>';
  }
}

// ── Rapport Ventes ───────────────────────────────────────────
function renderVentes({ lignes, totaux, parVendeur, parProduit }) {
  const tauxMoyen = totaux.nb_ventes > 0
    ? formatPrice(totaux.chiffre_affaires / totaux.nb_ventes)
    : '—';

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${kpi('Transactions', totaux.nb_ventes, 'primary')}
      ${kpi('Chiffre d\'affaires', formatPrice(totaux.chiffre_affaires), 'success')}
      ${kpi('Unités vendues', totaux.nb_unites, 'primary')}
      ${kpi('Panier moyen', tauxMoyen, 'success')}
    </div>

    ${parVendeur.length ? section('Performances par vendeur',
      table(['Vendeur','Nb ventes','Unités','Chiffre d\'affaires'],
        parVendeur.map(v => [escapeHtml(v.vendeur), v.nb_ventes, v.nb_unites ?? '—', formatPrice(v.chiffre_affaires)])
      )
    ) : ''}

    ${parProduit.length ? section('Top produits vendus',
      table(['Produit','Catégorie','Qté vendue','CA généré'],
        parProduit.slice(0,20).map(p => [escapeHtml(p.produit), escapeHtml(p.categorie||'—'), p.qt_vendue, formatPrice(p.chiffre_affaires)])
      )
    ) : ''}

    ${section(`Détail des ${lignes.length} ventes`,
      lignes.length
        ? table(['Date','Produit','Catégorie','Qté','Prix unit.','Total','Vendeur'],
            lignes.map(v => [
              formatDateTime(v.date_vente), escapeHtml(v.produit), escapeHtml(v.categorie||'—'),
              v.quantite, formatPrice(v.prix_unitaire), formatPrice(v.prix_total), escapeHtml(v.vendeur)
            ])
          )
        : '<div class="table-empty">Aucune vente sur cette période</div>'
    )}`;
}

// ── Rapport Produits ─────────────────────────────────────────
function renderProduits({ topVentes, parCategorie, totaux }) {
  const nonVendus = topVentes.filter(p => p.qt_vendue === 0).length;
  const vendus    = topVentes.filter(p => p.qt_vendue > 0).length;

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${kpi('Total produits', totaux.nb_produits, 'primary')}
      ${kpi('Catégories', totaux.nb_categories, 'primary')}
      ${kpi('Produits vendus', vendus, 'success')}
      ${kpi('Jamais vendus', nonVendus, nonVendus > 0 ? 'warning' : 'success')}
      ${kpi('Valeur du stock', formatPrice(totaux.valeur_stock), 'success')}
    </div>

    ${parCategorie.length ? section('Ventes par catégorie',
      table(['Catégorie','Nb produits','Unités vendues','Chiffre d\'affaires'],
        parCategorie.map(c => [
          escapeHtml(c.categorie||'—'), c.nb_produits, c.qt_vendue, formatPrice(c.ca)
        ])
      )
    ) : ''}

    ${section('Performance produit par produit',
      table(['Produit','Catégorie','Prix unit.','Unités vendues','CA généré','Statut'],
        topVentes.map(p => [
          escapeHtml(p.nom), escapeHtml(p.categorie||'—'), formatPrice(p.prix_vente_gros),
          p.qt_vendue,
          formatPrice(p.ca),
          p.qt_vendue > 0
            ? `<span class="badge badge-success">Actif</span>`
            : `<span class="badge badge-neutral">Inactif</span>`
        ])
      )
    )}`;
}

// ── Rapport Stock ────────────────────────────────────────────
function renderStock({ produits, stats }) {
  const rupture = produits.filter(m => m.statut_stock === 'RUPTURE');
  const faible  = produits.filter(m => m.statut_stock === 'FAIBLE');
  const ok      = produits.filter(m => m.statut_stock === 'OK');

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${kpi('Total produits', stats.total_produits, 'primary')}
      ${kpi('En rupture', stats.en_rupture, stats.en_rupture > 0 ? 'danger' : 'success')}
      ${kpi('Stock faible', stats.stock_faible, stats.stock_faible > 0 ? 'warning' : 'success')}
      ${kpi('Stock OK', stats.stock_ok, 'success')}
      ${kpi('Valeur totale stock', formatPrice(stats.valeur_totale_stock), 'success')}
    </div>

    ${rupture.length ? section(`Ruptures de stock (${rupture.length} produits)`,
      table(['Produit','Catégorie','Fournisseur','Seuil min','Expiration'],
        rupture.map(m => [
          escapeHtml(m.nom), escapeHtml(m.categorie||'—'), escapeHtml(m.fournisseur_nom||'—'),
          m.stock_minimum, formatDate(m.date_expiration)
        ])
      )
    ) : alerteOk('Aucune rupture de stock')}

    ${faible.length ? section(`Stocks faibles (${faible.length} produits)`,
      table(['Produit','Catégorie','Stock actuel','Seuil min','Écart'],
        faible.map(m => [
          escapeHtml(m.nom), escapeHtml(m.categorie||'—'),
          `<strong style="color:var(--color-warning)">${m.stock}</strong>`,
          m.stock_minimum, m.stock_minimum - m.stock
        ])
      )
    ) : ''}

    ${ok.length ? section(`Stocks normaux (${ok.length} produits)`,
      table(['Produit','Catégorie','Fournisseur','Stock','Seuil min','Expiration'],
        ok.map(m => [
          escapeHtml(m.nom), escapeHtml(m.categorie||'—'), escapeHtml(m.fournisseur_nom||'—'),
          m.stock, m.stock_minimum, formatDate(m.date_expiration)
        ])
      )
    ) : ''}`;
}

// ── Rapport Expirations ──────────────────────────────────────
function renderExpirations({ expires_passees, expires_proches }) {
  return `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem;margin-bottom:1.5rem">
      ${kpi('Déjà expirés', expires_passees.length, expires_passees.length > 0 ? 'danger' : 'success')}
      ${kpi('Expirent bientôt', expires_proches.length, expires_proches.length > 0 ? 'warning' : 'success')}
    </div>

    ${expires_passees.length
      ? section('Produits expirés — à retirer immédiatement',
          table(['Produit','Catégorie','Date expiration','Jours dépassés','Stock restant'],
            expires_passees.map(m => [
              escapeHtml(m.nom), escapeHtml(m.categorie||'—'),
              `<span style="color:var(--color-danger);font-weight:700">${formatDate(m.date_expiration)}</span>`,
              Math.abs(m.jours_restants) + ' j', m.stock
            ])
          )
        )
      : alerteOk('Aucun produit expiré')}

    ${expires_proches.length
      ? section('Produits expirant bientôt',
          table(['Produit','Catégorie','Date expiration','Jours restants','Stock'],
            expires_proches.map(m => [
              escapeHtml(m.nom), escapeHtml(m.categorie||'—'),
              formatDate(m.date_expiration),
              `<strong style="color:var(--color-warning)">${m.jours_restants} j</strong>`,
              m.stock
            ])
          )
        )
      : alerteOk('Aucune expiration proche')}`;
}

// ── Rapport Financier ────────────────────────────────────────
function renderFinancier({ parJour, parMois, totaux, dettes }) {
  const caParJour = parJour.length > 0
    ? formatPrice(totaux.ca_total / parJour.length)
    : '—';

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${kpi('CA Total', formatPrice(totaux.ca_total), 'success')}
      ${kpi('Nb transactions', totaux.nb_ventes, 'primary')}
      ${kpi('Panier moyen', formatPrice(totaux.panier_moyen), 'primary')}
      ${kpi('Plus grande vente', formatPrice(totaux.max_vente), 'primary')}
      ${kpi('CA moyen / jour actif', caParJour, 'success')}
      ${kpi('Dettes fournisseurs', formatPrice(dettes.total_du), dettes.total_du > 0 ? 'danger' : 'success')}
    </div>

    ${parMois.length ? section('Chiffre d\'affaires mensuel',
      table(['Mois','Nb transactions','CA'],
        parMois.map(m => [m.mois, m.nb_ventes, formatPrice(m.ca)])
      )
    ) : ''}

    ${parJour.length ? section('Chiffre d\'affaires par jour',
      table(['Date','Nb transactions','Unités vendues','CA'],
        parJour.map(j => [formatDate(j.jour), j.nb_ventes, j.unites, formatPrice(j.ca)])
      )
    ) : '<div class="table-empty">Aucune donnée sur cette période</div>'}`;
}

// ── Rapport Employés / Vendeurs ──────────────────────────────
function renderVendeurs({ vendeurs }) {
  const total_ca = vendeurs.reduce((s, v) => s + parseFloat(v.chiffre_affaires || 0), 0);

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${kpi('Nb employés actifs', vendeurs.filter(v => v.nb_ventes > 0).length, 'primary')}
      ${kpi('Total transactions', vendeurs.reduce((s,v) => s + v.nb_ventes, 0), 'primary')}
      ${kpi('CA total équipe', formatPrice(total_ca), 'success')}
    </div>

    ${section('Performance par employé',
      table(['Employé','Rôle','Nb ventes','Unités','CA','Panier moyen','Dernière vente'],
        vendeurs.map(v => [
          escapeHtml(v.username),
          `<span class="badge ${v.role === 'ADMIN' ? 'badge-primary' : 'badge-neutral'}">${v.role}</span>`,
          v.nb_ventes,
          v.unites_vendues,
          formatPrice(v.chiffre_affaires),
          formatPrice(v.panier_moyen),
          v.derniere_vente ? formatDate(v.derniere_vente) : '—'
        ])
      )
    )}`;
}

// ── Rapport Fournisseurs ─────────────────────────────────────
function renderFournisseurs({ fournisseurs }) {
  const totalAchats = fournisseurs.reduce((s, f) => s + parseFloat(f.total_achats || 0), 0);
  const totalDu     = fournisseurs.reduce((s, f) => s + parseFloat(f.montant_du  || 0), 0);

  return `
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:1rem;margin-bottom:1.5rem">
      ${kpi('Nb fournisseurs', fournisseurs.length, 'primary')}
      ${kpi('Total achats', formatPrice(totalAchats), 'success')}
      ${kpi('Total dû', formatPrice(totalDu), totalDu > 0 ? 'danger' : 'success')}
    </div>

    ${section('Détail fournisseurs',
      table(['Fournisseur','Ville','Nb produits','Nb commandes','Total achats','Payé','Montant dû'],
        fournisseurs.map(f => [
          escapeHtml(f.nom), escapeHtml(f.ville||'—'),
          f.nb_produits, f.nb_commandes,
          formatPrice(f.total_achats), formatPrice(f.total_paye),
          f.montant_du > 0
            ? `<strong style="color:var(--color-danger)">${formatPrice(f.montant_du)}</strong>`
            : '<span style="color:var(--color-success)">Soldé</span>'
        ])
      )
    )}`;
}

// ── Helpers ──────────────────────────────────────────────────

function kpi(label, value, color) {
  return `
    <div class="card card-body stat-card stat-card--${color}" style="padding:.875rem">
      <div class="stat-card__label">${label}</div>
      <div class="stat-card__value" style="font-size:1.1rem">${value}</div>
    </div>`;
}

function section(title, content) {
  return `
    <div style="margin-bottom:1.5rem">
      <h3 style="font-size:.95rem;font-weight:700;margin-bottom:.75rem;padding-bottom:.4rem;border-bottom:1px solid var(--border-color)">${title}</h3>
      ${content}
    </div>`;
}

function alerteOk(msg) {
  return `<div style="color:var(--color-success);font-weight:600;margin-bottom:1rem;padding:.75rem;background:var(--color-success-light, #f0fdf4);border-radius:var(--radius)">${msg}</div>`;
}

function table(headers, rows) {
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
