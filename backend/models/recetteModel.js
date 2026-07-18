/**
 * recetteModel.js — Agrégations CA / coût / bénéfice pour le module Recettes
 */

const db = require('./db');

function buildDateWhere(alias, dateDebut, dateFin) {
  let where = '1=1';
  const params = [];
  if (dateDebut) { where += ` AND DATE(${alias}) >= ?`; params.push(dateDebut); }
  if (dateFin)   { where += ` AND DATE(${alias}) <= ?`; params.push(dateFin); }
  return { where, params };
}

exports.getRapport = async ({ dateDebut = '', dateFin = '' } = {}) => {
  const { where: whereVentes, params: paramsVentes } = buildDateWhere('t.created_at', dateDebut, dateFin);

  // prix_achat est toujours un coût par unité gros (carton) — converti par le facteur
  // pour les lignes vendues au détail, pour rester cohérent avec statsService/venteModel.
  const coutUnitaireSql = `COALESCE(CASE WHEN v.mode_vente = 'GROS' THEN p.prix_achat ELSE p.prix_achat / p.unites_par_gros END, 0)`;

  const [parProduit] = await db.execute(
    `SELECT p.id, p.nom, c.nom AS categorie,
            SUM(v.quantite)                                        AS qt_vendue,
            SUM(v.prix_total)                                      AS ca,
            SUM(v.quantite * ${coutUnitaireSql})                   AS cout,
            SUM(v.prix_total) - SUM(v.quantite * ${coutUnitaireSql}) AS benefice,
            SUM(CASE WHEN p.prix_achat IS NULL THEN 1 ELSE 0 END) > 0 AS cout_inconnu
     FROM ventes v
     JOIN transactions t ON v.transaction_id = t.id
     JOIN produits p ON v.produit_id = p.id
     JOIN categories c ON c.id = p.categorie_id
     WHERE ${whereVentes}
     GROUP BY p.id, p.nom, c.nom
     ORDER BY benefice DESC`,
    paramsVentes
  );

  const [parCategorie] = await db.execute(
    `SELECT c.nom AS categorie,
            SUM(v.quantite)                                        AS qt_vendue,
            SUM(v.prix_total)                                      AS ca,
            SUM(v.quantite * ${coutUnitaireSql})                   AS cout,
            SUM(v.prix_total) - SUM(v.quantite * ${coutUnitaireSql}) AS benefice,
            SUM(CASE WHEN p.prix_achat IS NULL THEN 1 ELSE 0 END) > 0 AS cout_inconnu
     FROM ventes v
     JOIN transactions t ON v.transaction_id = t.id
     JOIN produits p ON v.produit_id = p.id
     JOIN categories c ON c.id = p.categorie_id
     WHERE ${whereVentes}
     GROUP BY c.id, c.nom
     ORDER BY benefice DESC`,
    paramsVentes
  );

  const [[totauxVentes]] = await db.execute(
    `SELECT COALESCE(SUM(v.prix_total), 0)                                   AS ca_total,
            COALESCE(SUM(v.quantite * ${coutUnitaireSql}), 0)                AS cout_total,
            SUM(CASE WHEN p.prix_achat IS NULL THEN 1 ELSE 0 END) > 0        AS cout_inconnu
     FROM ventes v
     JOIN transactions t ON v.transaction_id = t.id
     JOIN produits p ON v.produit_id = p.id
     WHERE ${whereVentes}`,
    paramsVentes
  );

  const { where: whereDepenses, params: paramsDepenses } = buildDateWhere('date_depense', dateDebut, dateFin);
  const [[{ depenses_total }]] = await db.execute(
    `SELECT COALESCE(SUM(montant), 0) AS depenses_total FROM depenses WHERE ${whereDepenses}`,
    paramsDepenses
  );

  const { where: whereRetours, params: paramsRetours } = buildDateWhere('created_at', dateDebut, dateFin);
  const [[{ retours_rembourse_total }]] = await db.execute(
    `SELECT COALESCE(SUM(montant_rembourse), 0) AS retours_rembourse_total FROM retours WHERE ${whereRetours}`,
    paramsRetours
  );

  const ca_total       = parseFloat(totauxVentes.ca_total);
  const cout_total      = parseFloat(totauxVentes.cout_total);
  const benefice_brut   = ca_total - cout_total;
  const marge_nette     = benefice_brut - parseFloat(depenses_total) - parseFloat(retours_rembourse_total);

  return {
    parProduit,
    parCategorie,
    totaux: {
      ca_total,
      cout_total,
      benefice_brut,
      depenses_total: parseFloat(depenses_total),
      retours_rembourse_total: parseFloat(retours_rembourse_total),
      marge_nette,
      cout_inconnu: !!totauxVentes.cout_inconnu,
    },
  };
};
