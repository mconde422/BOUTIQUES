/**
 * recu.js — Reçu de vente imprimable (page standalone, sans sidebar)
 */

import api from './api.js';
import { escapeHtml, formatPrice, formatDateTime, applyBranding, getShopName } from './utils.js';

const params = new URLSearchParams(window.location.search);
const id   = params.get('id');
const type = params.get('type') || 'vente'; // 'vente' ou 'emprunt'

const content = document.getElementById('recuContent');
const actions = document.getElementById('recuActions');

async function load() {
  await applyBranding();

  if (!id) {
    content.innerHTML = '<div class="recu-error">Aucun identifiant fourni.</div>';
    return;
  }

  try {
    if (type === 'emprunt') {
      const e = await api.get(`/emprunts/${id}`);
      renderEmprunt(e);
    } else {
      const t = await api.get(`/ventes/transactions/${id}`);
      render(t);
    }
    actions.style.display = 'flex';

    // Impression automatique juste après une vente (recu.html?id=X&print=1),
    // pas lors d'une simple consultation depuis l'historique.
    if (params.get('print') === '1') {
      setTimeout(() => window.print(), 200);
    }
  } catch (err) {
    content.innerHTML = `<div class="recu-error">${escapeHtml(err?.message || 'Reçu introuvable.')}</div>`;
  }
}

function render(t) {
  const lignes = (t.lignes || []).map((l) => {
    // Prix unitaire recalculé à partir du total de la ligne : reflète le prix réellement
    // payé (rabais éventuel déjà inclus dans prix_total), pas le prix catalogue.
    const prixUnitaireReel = l.prix_total / l.quantite;
    const garantie = l.duree_garantie_jours != null ? `${l.duree_garantie_jours} j.` : '—';
    return `
      <tr>
        <td>${escapeHtml(l.produit_nom)}</td>
        <td>${l.quantite}</td>
        <td>${formatPrice(prixUnitaireReel)}</td>
        <td>${formatPrice(l.prix_total)}</td>
        <td>${garantie}</td>
      </tr>`;
  }).join('');

  content.innerHTML = `
    <div class="recu-wrap">
      <div class="recu-brand">${escapeHtml(getShopName())}</div>
      <div class="recu-sub">Reçu de vente</div>
      <hr class="recu-sep">
      <div class="recu-meta"><span>Ticket</span><strong>${escapeHtml(t.numero_ticket || '—')}</strong></div>
      <div class="recu-meta"><span>Date</span><span>${formatDateTime(t.created_at)}</span></div>
      <div class="recu-meta"><span>Vendeur</span><span>${escapeHtml(t.vendeur)}</span></div>
      <hr class="recu-sep">
      <table>
        <thead><tr><th>Article</th><th>Qté</th><th>P.U.</th><th>Total</th><th>Garantie</th></tr></thead>
        <tbody>${lignes}</tbody>
      </table>
      <hr class="recu-sep">
      <div class="recu-total"><span>Total</span><span>${formatPrice(t.total)}</span></div>
      <div class="recu-footer">Merci de votre achat !</div>
    </div>
  `;
}

// Reçu d'emprunt — toujours imprimé comme un duplicata (l'original a été remis
// au client à la création de l'emprunt).
function renderEmprunt(e) {
  const lignes = (e.lignes || []).map((l) => `
    <tr>
      <td>${escapeHtml(l.produit_nom)}</td>
      <td>${l.quantite}</td>
      <td>${formatPrice(l.prix_unitaire)}</td>
      <td>${formatPrice(l.prix_total)}</td>
    </tr>`).join('');

  content.innerHTML = `
    <div class="recu-wrap">
      <div class="recu-brand">${escapeHtml(getShopName())}</div>
      <div class="recu-sub">Reçu d'emprunt (DUPLICATA)</div>
      <hr class="recu-sep">
      <div class="recu-meta"><span>Emprunt</span><strong>EMP-${e.id}</strong></div>
      <div class="recu-meta"><span>Date</span><span>${formatDateTime(e.date_emprunt)}</span></div>
      <div class="recu-meta"><span>Échéance</span><span>${formatDateTime(e.date_echeance)}</span></div>
      <div class="recu-meta"><span>Client</span><span>${escapeHtml(e.client_prenom)} ${escapeHtml(e.client_nom)}</span></div>
      ${e.client_telephone ? `<div class="recu-meta"><span>Téléphone</span><span>${escapeHtml(e.client_telephone)}</span></div>` : ''}
      <hr class="recu-sep">
      <table>
        <thead><tr><th>Article</th><th>Qté</th><th>P.U.</th><th>Total</th></tr></thead>
        <tbody>${lignes}</tbody>
      </table>
      <hr class="recu-sep">
      <div class="recu-total"><span>Total emprunté</span><span>${formatPrice(e.montant_total)}</span></div>
      <div class="recu-footer">${e.statut === 'SOLDE' ? 'Emprunt remboursé' : 'Montant à rembourser au plus tard le ' + new Date(e.date_echeance).toLocaleDateString('fr-FR')}</div>
    </div>
  `;
}

document.getElementById('btnImprimer')?.addEventListener('click', () => window.print());
document.getElementById('btnFermer')?.addEventListener('click', () => window.close());

load();
