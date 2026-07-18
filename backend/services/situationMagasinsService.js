/**
 * situationMagasinsService.js — Indicateurs par magasin (et vue globale
 * comparative) : CA déduit, bénéfice, dépenses, valeur actuelle, rotation
 * de stock. La boutique principale utilise son CA temps réel (ventes + emprunts
 * remboursés) ; les magasins satellites utilisent le CA/bénéfice déduit des
 * recouvrements (seule source de vente pour ces magasins).
 */

const magasinModel           = require('../models/magasinModel');
const venteModel              = require('../models/venteModel');
const empruntModel            = require('../models/empruntModel');
const recouvrementModel      = require('../models/recouvrementModel');
const depenseModel            = require('../models/depenseModel');
const stockMagasinModel       = require('../models/stockMagasinModel');

function round(n) {
  return Math.round(n * 100) / 100;
}

exports.getSituationMagasin = async (magasinId, { dateDebut = '', dateFin = '' } = {}) => {
  const magasin = await magasinModel.getById(magasinId);
  if (!magasin) {
    const err = new Error('Magasin introuvable.');
    err.code = 'NOT_FOUND';
    throw err;
  }

  let caDeduit, benefice, quantiteVendue;

  if (magasin.est_principale) {
    const [ventesCa, empruntsCa, ventesBenefice, empruntsBenefice, quantiteVentes, quantiteEmprunts] = await Promise.all([
      venteModel.getCaPeriode({ dateDebut, dateFin }),
      empruntModel.getCaPeriode({ dateDebut, dateFin }),
      venteModel.getBeneficePeriode({ dateDebut, dateFin }),
      empruntModel.getBeneficePeriode({ dateDebut, dateFin }),
      venteModel.getQuantiteVenduePeriode({ dateDebut, dateFin }),
      empruntModel.getQuantitePeriode({ dateDebut, dateFin }),
    ]);
    caDeduit          = parseFloat(ventesCa.revenue) + parseFloat(empruntsCa.revenue);
    benefice          = parseFloat(ventesBenefice) + parseFloat(empruntsBenefice);
    quantiteVendue    = parseFloat(quantiteVentes) + parseFloat(quantiteEmprunts);
  } else {
    const recouvrementRow = await recouvrementModel.getCaBeneficeByMagasin(magasinId, { dateDebut, dateFin });
    caDeduit          = parseFloat(recouvrementRow.ca);
    benefice          = parseFloat(recouvrementRow.ca) - parseFloat(recouvrementRow.cout);
    quantiteVendue    = parseFloat(recouvrementRow.quantite_deduite_totale);
  }

  const [depenses, stockActuel] = await Promise.all([
    depenseModel.getTotalPeriode({ dateDebut, dateFin, magasin_id: magasinId }),
    stockMagasinModel.getTotalQuantite(magasinId),
  ]);

  const beneficeNet   = benefice - parseFloat(depenses);
  const rotationStock = stockActuel > 0 ? round(quantiteVendue / stockActuel) : null;

  return {
    magasin: { id: magasin.id, nom: magasin.nom, est_principale: magasin.est_principale },
    caDeduit: round(caDeduit),
    benefice: round(benefice),
    depenses: round(parseFloat(depenses)),
    beneficeNet: round(beneficeNet),
    valeurActuelle: magasin.est_principale ? null : round(parseFloat(magasin.valeur_actuelle)),
    rotationStock,
    quantiteVendue,
    stockActuel: parseFloat(stockActuel),
  };
};

exports.getSituationGlobale = async ({ dateDebut = '', dateFin = '' } = {}) => {
  const magasins = await magasinModel.getAll({ actifOnly: true });
  const situations = await Promise.all(
    magasins.map(m => exports.getSituationMagasin(m.id, { dateDebut, dateFin }))
  );
  // Boutique principale en premier, puis magasins satellites par ordre alphabétique (déjà trié par magasinModel.getAll).
  return situations.sort((a, b) => (b.magasin.est_principale ? 1 : 0) - (a.magasin.est_principale ? 1 : 0));
};
