/**
 * statsService.js — Statistiques avancées (ADMIN)
 */

const venteModel        = require('../models/venteModel');
const produitModel      = require('../models/produitModel');
const empruntModel      = require('../models/empruntModel');
const stockMagasinModel = require('../models/stockMagasinModel');
const magasinModel      = require('../models/magasinModel');

// Fusionne un CA de ventes avec la contribution des emprunts remboursés (uniquement
// au moment de leur remboursement intégral — voir empruntModel.getCa*).
function mergeCa(ventes, emprunts) {
  return {
    count: ventes.count,
    revenue: parseFloat(ventes.revenue) + parseFloat(emprunts.revenue),
    revenueVentes: parseFloat(ventes.revenue),
    revenueEmprunts: parseFloat(emprunts.revenue),
  };
}

// DATE(...) revient un objet Date (mysql2) tandis que DATE_FORMAT(...) revient une chaîne :
// on normalise en 'YYYY-MM' ou 'YYYY-MM-DD' pour pouvoir fusionner les deux séries par clé.
function normalizeKey(val) {
  return val instanceof Date ? val.toISOString().slice(0, 10) : String(val).slice(0, 10);
}

// Fusion par union des dates : un jour où seul un emprunt a été remboursé (sans vente)
// doit quand même apparaître dans la série, pas seulement les jours ayant une vente.
function mergeEvolution(evolutionVentes, evolutionEmprunts, jourKey) {
  const merged = new Map();

  evolutionVentes.forEach(v => {
    merged.set(normalizeKey(v[jourKey]), { [jourKey]: v[jourKey], nb_ventes: v.nb_ventes, revenue: parseFloat(v.revenue) });
  });
  evolutionEmprunts.forEach(e => {
    const key = normalizeKey(e[jourKey]);
    if (merged.has(key)) {
      merged.get(key).revenue += parseFloat(e.revenue);
    } else {
      merged.set(key, { [jourKey]: e[jourKey], nb_ventes: 0, revenue: parseFloat(e.revenue) });
    }
  });

  return Array.from(merged.values()).sort((a, b) => normalizeKey(a[jourKey]).localeCompare(normalizeKey(b[jourKey])));
}

exports.getDashboard = async () => {
  const [
    statsJourVentes, statsMoisVentes, statsTotalVentes, topProduits, stockAlertes, expirationAlertes,
    meilleurVendeur, evolutionVentes, beneficeJourVentes, beneficeMoisVentes,
    caJourEmprunts, caMoisEmprunts, caTotalEmprunts, beneficeJourEmprunts, beneficeMoisEmprunts, evolutionEmprunts,
    stockBasMagasins, magasinsValeurBasse,
  ] = await Promise.all([
    venteModel.getStatsJour(),
    venteModel.getStatsMois(),
    venteModel.getStatsTotal(),
    venteModel.getTopProduits(5),
    produitModel.getStockAlertes(),
    produitModel.getExpirationAlertes(30),
    venteModel.getMeilleurVendeur(),
    venteModel.getEvolutionVentes(30),
    venteModel.getBeneficeJour(),
    venteModel.getBeneficeMois(),
    empruntModel.getCaJour(),
    empruntModel.getCaMois(),
    empruntModel.getCaTotal(),
    empruntModel.getBeneficeJour(),
    empruntModel.getBeneficeMois(),
    empruntModel.getEvolutionRembourse(30),
    stockMagasinModel.getMagasinsStockBas(),
    magasinModel.getMagasinsValeurBasse(),
  ]);

  return {
    statsJour:  mergeCa(statsJourVentes, caJourEmprunts),
    statsMois:  mergeCa(statsMoisVentes, caMoisEmprunts),
    statsTotal: mergeCa(statsTotalVentes, caTotalEmprunts),
    topProduits, stockAlertes, expirationAlertes, meilleurVendeur,
    evolutionVentes: mergeEvolution(evolutionVentes, evolutionEmprunts, 'jour'),
    beneficeJour: parseFloat(beneficeJourVentes) + parseFloat(beneficeJourEmprunts),
    beneficeMois: parseFloat(beneficeMoisVentes) + parseFloat(beneficeMoisEmprunts),
    stockBasMagasins,
    magasinsValeurBasse,
  };
};

// granularity = 'day' (14 derniers jours) ou 'month' (12 derniers mois)
exports.getSalesSeries = async (granularity) => {
  if (granularity === 'month') {
    const [ventes, emprunts] = await Promise.all([
      venteModel.getEvolutionVentesParMois(12),
      empruntModel.getEvolutionRembourseParMois(12),
    ]);
    return mergeEvolution(ventes, emprunts, 'mois');
  }
  const [ventes, emprunts] = await Promise.all([
    venteModel.getEvolutionVentes(14),
    empruntModel.getEvolutionRembourse(14),
  ]);
  return mergeEvolution(ventes, emprunts, 'jour');
};
