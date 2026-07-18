/**
 * retourMagasinService.js — Retour de stock invendu d'un magasin satellite vers
 * la boutique principale. Réduit le stock du magasin, augmente celui de la
 * boutique principale, et réduit la valeur du magasin (prix_vente_gros × quantité,
 * symétrique à l'augmentation appliquée au ravitaillement).
 */

const db                 = require('../models/db');
const retourMagasinModel = require('../models/retourMagasinModel');
const stockMagasinModel  = require('../models/stockMagasinModel');
const stockMovementModel = require('../models/stockMovementModel');
const magasinModel       = require('../models/magasinModel');
const magasinService     = require('./magasinService');

const PRINCIPALE_ID = magasinService.getPrincipaleId();

function round(n) {
  return Math.round(n);
}

exports.createRetour = async (userId, { magasin_id, items, motif }) => {
  if (!Array.isArray(items) || !items.length) {
    const err = new Error('Le panier de retour est vide.');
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
      const err = new Error('La boutique principale ne peut pas se retourner du stock à elle-même.');
      err.code = 'INVALID';
      throw err;
    }

    // 1. Valider chaque ligne (toujours valorisée au prix de gros)
    const lignes = [];
    for (const item of items) {
      const produit_id = parseInt(item.produit_id, 10);
      const qty        = parseInt(item.quantite, 10);
      if (!produit_id || !qty || qty < 1) {
        const err = new Error('Article invalide dans le panier de retour.');
        err.code = 'INVALID';
        throw err;
      }

      const [[prod]] = await conn.execute(
        'SELECT id, nom, prix_vente_gros, unites_par_gros FROM produits WHERE id = ? AND is_deleted = FALSE',
        [produit_id]
      );
      if (!prod) {
        const err = new Error(`Produit #${produit_id} introuvable.`);
        err.code = 'NOT_FOUND';
        throw err;
      }

      // Un retour est un mouvement physique réel (contrairement au recouvrement) :
      // on ne peut pas retourner plus que ce qui est physiquement présent au magasin.
      const stockDisponible = await stockMagasinModel.getQuantiteForUpdate(conn, magasin_id, produit_id);
      if (stockDisponible < qty) {
        const err = new Error(`Stock insuffisant pour "${prod.nom}" dans ce magasin. Disponible : ${stockDisponible} unité(s).`);
        err.code = 'STOCK';
        throw err;
      }

      const montant_valeur_reduit = round(parseFloat(prod.prix_vente_gros) * qty);
      const unites_par_gros = parseInt(prod.unites_par_gros, 10) || 1;
      lignes.push({ produit_id, nom: prod.nom, quantite: qty, montant_valeur_reduit, unites_par_gros });
    }

    // 2. En-tête du retour
    const retourId = await retourMagasinModel.insertRetour(conn, { magasin_id, motif, created_by: userId });

    // 3. Lignes : stock (sortie magasin / entrée principale) + réduction de valeur du magasin
    const resultats = [];
    for (const ligne of lignes) {
      await retourMagasinModel.insertLigne(conn, {
        retour_magasin_id: retourId, produit_id: ligne.produit_id,
        quantite: ligne.quantite, montant_valeur_reduit: ligne.montant_valeur_reduit,
      });

      await stockMagasinModel.adjust(conn, magasin_id, ligne.produit_id, -ligne.quantite);
      // Le stock qui revient à la principale est détail-équivalent (comme aujourd'hui) ;
      // il est réintégré dans le stock dérivé (comble le carton entamé, puis en reforme).
      await stockMagasinModel.restoreDetail(conn, PRINCIPALE_ID, ligne.produit_id, ligne.quantite, ligne.unites_par_gros);

      await stockMovementModel.insertMovement(conn, {
        produit_id: ligne.produit_id, magasin_id, type: 'TRANSFERT_SORTIE',
        delta: -ligne.quantite, motif: `Retour #${retourId} vers la boutique principale`, user_id: userId,
      });
      await stockMovementModel.insertMovement(conn, {
        produit_id: ligne.produit_id, magasin_id: PRINCIPALE_ID, type: 'TRANSFERT_ENTREE',
        delta: ligne.quantite, motif: `Retour #${retourId} depuis ${magasin.nom}`, user_id: userId,
      });

      await magasinModel.adjustValeurActuelle(conn, magasin_id, -ligne.montant_valeur_reduit);

      resultats.push({
        produit_id: ligne.produit_id, nom: ligne.nom, quantite: ligne.quantite, montant_valeur_reduit: ligne.montant_valeur_reduit,
      });
    }

    await conn.commit();
    return { id: retourId, message: 'Retour vers la boutique principale enregistré.', resultats };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

exports.getAll = (filters) => retourMagasinModel.getAll(filters);
exports.getById = (id) => retourMagasinModel.getById(id);
