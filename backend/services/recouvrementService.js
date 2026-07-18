/**
 * recouvrementService.js — Recouvrement : encaissement en tournée pour un
 * magasin satellite. Seule source de vente pour ces magasins (aucune caisse
 * temps réel côté satellite). Panier multi-produits ; par ligne, l'admin saisit
 * un montant encaissé + un mode de vente (gros/détail) : le système en déduit
 * la quantité vendue (arrondie au plus proche) et la retire du stock du
 * magasin SANS aucune vérification de stock suffisant (stock historique non
 * inventorié — un recouvrement peut légitimement dépasser le stock enregistré,
 * qui peut devenir négatif). Réduit magasins.valeur_actuelle du montant total.
 */

const db                  = require('../models/db');
const recouvrementModel   = require('../models/recouvrementModel');
const stockMagasinModel   = require('../models/stockMagasinModel');
const stockMovementModel  = require('../models/stockMovementModel');
const magasinModel        = require('../models/magasinModel');
const magasinService      = require('./magasinService');

const PRINCIPALE_ID = magasinService.getPrincipaleId();

exports.createRecouvrement = async (userId, { magasin_id, lignes, notes }) => {
  if (!Array.isArray(lignes) || !lignes.length) {
    const err = new Error('Le recouvrement doit porter sur au moins un produit.');
    err.code = 'INVALID';
    throw err;
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [[magasin]] = await conn.execute(
      'SELECT id, nom, est_principale, is_active FROM magasins WHERE id = ? FOR UPDATE',
      [magasin_id]
    );
    if (!magasin) {
      const err = new Error('Magasin introuvable.');
      err.code = 'NOT_FOUND';
      throw err;
    }
    if (magasin.est_principale || magasin_id === PRINCIPALE_ID) {
      const err = new Error('La boutique principale n\'a pas de recouvrement (caisse en temps réel).');
      err.code = 'INVALID';
      throw err;
    }
    if (!magasin.is_active) {
      const err = new Error('Ce magasin est désactivé.');
      err.code = 'INVALID';
      throw err;
    }

    // 1. Valider chaque ligne, figer le prix et déduire la quantité vendue
    const lignesCalculees = [];
    for (const item of lignes) {
      const produit_id       = parseInt(item.produit_id, 10);
      const montant_recouvre = Math.round(parseFloat(item.montant_recouvre));
      const mode_vente       = item.mode_vente === 'GROS' ? 'GROS' : 'DETAIL';

      if (!produit_id || isNaN(montant_recouvre) || montant_recouvre <= 0) {
        const err = new Error('Ligne de recouvrement invalide.');
        err.code = 'INVALID';
        throw err;
      }

      const [[prod]] = await conn.execute(
        'SELECT id, nom, prix_vente_gros, prix_vente_detail, prix_achat, unites_par_gros FROM produits WHERE id = ? AND is_deleted = FALSE',
        [produit_id]
      );
      if (!prod) {
        const err = new Error(`Produit #${produit_id} introuvable.`);
        err.code = 'NOT_FOUND';
        throw err;
      }

      const prix_unitaire_fige = parseFloat(mode_vente === 'GROS' ? prod.prix_vente_gros : prod.prix_vente_detail);
      if (!prix_unitaire_fige || prix_unitaire_fige <= 0) {
        const err = new Error(`Prix ${mode_vente === 'GROS' ? 'de gros' : 'de détail'} invalide pour "${prod.nom}".`);
        err.code = 'INVALID';
        throw err;
      }
      const prix_achat_fige = prod.prix_achat !== null ? parseFloat(prod.prix_achat) : null;
      const unites_par_gros_fige = parseInt(prod.unites_par_gros, 10) || 1;
      const quantite_deduite = Math.round(montant_recouvre / prix_unitaire_fige);
      // Le stock du magasin satellite est en unités détail-équivalentes (converties au
      // ravitaillement) : une ligne gros doit donc aussi convertir sa quantité déduite
      // (nombre de cartons) avant de réduire ce même stock, par cohérence.
      const impactStock = mode_vente === 'GROS' ? quantite_deduite * unites_par_gros_fige : quantite_deduite;

      lignesCalculees.push({
        produit_id, nom: prod.nom, montant_recouvre, mode_vente,
        prix_unitaire_fige, prix_achat_fige, unites_par_gros_fige, quantite_deduite, impactStock,
      });
    }

    // 2. En-tête du recouvrement
    const recouvrementId = await recouvrementModel.insertRecouvrement(conn, { magasin_id, notes, created_by: userId });

    // 3. Lignes : déduction de stock sans garde + réduction de la valeur du magasin
    const resultats = [];
    let montantTotal = 0;
    for (const ligne of lignesCalculees) {
      await recouvrementModel.insertLigne(conn, {
        recouvrement_id: recouvrementId, produit_id: ligne.produit_id,
        montant_recouvre: ligne.montant_recouvre, mode_vente: ligne.mode_vente,
        prix_unitaire_fige: ligne.prix_unitaire_fige, prix_achat_fige: ligne.prix_achat_fige,
        unites_par_gros_fige: ligne.unites_par_gros_fige, quantite_deduite: ligne.quantite_deduite,
      });

      await stockMagasinModel.adjustAllowNegative(conn, magasin_id, ligne.produit_id, -ligne.impactStock);

      await stockMovementModel.insertMovement(conn, {
        produit_id: ligne.produit_id, magasin_id, type: 'RECOUVREMENT', delta: -ligne.impactStock,
        motif: `Recouvrement #${recouvrementId} (${ligne.mode_vente.toLowerCase()})`, user_id: userId,
      });

      montantTotal += ligne.montant_recouvre;
      resultats.push({
        produit_id: ligne.produit_id, nom: ligne.nom, montant_recouvre: ligne.montant_recouvre,
        mode_vente: ligne.mode_vente, quantite_deduite: ligne.quantite_deduite,
      });
    }

    await magasinModel.adjustValeurActuelle(conn, magasin_id, -montantTotal);

    await conn.commit();
    return { id: recouvrementId, message: 'Recouvrement enregistré.', resultats };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

exports.getAll = (filters) => recouvrementModel.getAll(filters);
exports.getById = (id) => recouvrementModel.getById(id);
