/**
 * controlePhysiqueService.js — Contrôle physique de stock (comptage), réservé au
 * propriétaire (ADMIN), pour un magasin satellite. Immuable une fois soumis :
 * ce service n'expose volontairement aucune fonction de modification/suppression.
 *
 * Purement informatif : compare le stock théorique (stock_magasin au moment du
 * contrôle) au stock physiquement constaté, sans jamais modifier le stock ni le
 * CA — les ventes sont exclusivement déduites des recouvrements (recouvrementService).
 */

const db                     = require('../models/db');
const controlePhysiqueModel = require('../models/controlePhysiqueModel');
const stockMagasinModel     = require('../models/stockMagasinModel');

exports.createControle = async (userId, { magasin_id, libelle, date_controle, lignes }) => {
  if (!Array.isArray(lignes) || !lignes.length) {
    const err = new Error('Le contrôle doit porter sur au moins un produit.');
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
    if (magasin.est_principale) {
      const err = new Error('La boutique principale n\'est pas soumise au contrôle physique (stock suivi en temps réel).');
      err.code = 'INVALID';
      throw err;
    }
    if (!magasin.is_active) {
      const err = new Error('Ce magasin est désactivé.');
      err.code = 'INVALID';
      throw err;
    }

    // 1. Valider chaque ligne (aucun effet sur le stock — comparaison seulement)
    const lignesCalculees = [];
    for (const item of lignes) {
      const produit_id         = parseInt(item.produit_id, 10);
      const quantite_constatee = parseInt(item.quantite_constatee, 10);
      const quantite_perte     = parseInt(item.quantite_perte, 10) || 0;

      if (!produit_id || isNaN(quantite_constatee) || quantite_constatee < 0) {
        const err = new Error('Ligne de contrôle invalide.');
        err.code = 'INVALID';
        throw err;
      }
      if (quantite_perte < 0) {
        const err = new Error('La quantité de perte ne peut pas être négative.');
        err.code = 'INVALID';
        throw err;
      }

      const [[prod]] = await conn.execute(
        'SELECT id, nom FROM produits WHERE id = ? AND is_deleted = FALSE',
        [produit_id]
      );
      if (!prod) {
        const err = new Error(`Produit #${produit_id} introuvable.`);
        err.code = 'NOT_FOUND';
        throw err;
      }

      // Lecture seule : quantite_theorique n'est qu'une photo à titre informatif,
      // aucun verrou nécessaire puisque rien n'est modifié ensuite.
      const quantite_theorique = await stockMagasinModel.getQuantite(magasin_id, produit_id);

      lignesCalculees.push({
        produit_id, nom: prod.nom,
        quantite_theorique, quantite_constatee, quantite_perte,
        motif_perte: quantite_perte > 0 ? (item.motif_perte || null) : null,
      });
    }

    // 2. En-tête du contrôle
    const controleId = await controlePhysiqueModel.insertControle(conn, {
      magasin_id, libelle, date_controle, created_by: userId,
    });

    // 3. Lignes — purement informatif, aucune écriture sur stock_magasin/mouvements_stock
    const resultats = [];
    for (const ligne of lignesCalculees) {
      await controlePhysiqueModel.insertLigne(conn, {
        controle_id: controleId,
        produit_id: ligne.produit_id,
        quantite_theorique: ligne.quantite_theorique,
        quantite_constatee: ligne.quantite_constatee,
        quantite_perte: ligne.quantite_perte,
        motif_perte: ligne.motif_perte,
      });

      resultats.push({
        produit_id: ligne.produit_id, nom: ligne.nom,
        quantite_theorique: ligne.quantite_theorique, quantite_constatee: ligne.quantite_constatee,
        ecart: ligne.quantite_constatee - ligne.quantite_theorique,
        quantite_perte: ligne.quantite_perte,
      });
    }

    await conn.commit();
    return { id: controleId, message: 'Contrôle physique enregistré.', resultats };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

exports.getAll = (filters) => controlePhysiqueModel.getAll(filters);
exports.getById = (id) => controlePhysiqueModel.getById(id);
