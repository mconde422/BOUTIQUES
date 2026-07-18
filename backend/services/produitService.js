/**
 * produitService.js — Logique métier des produits : mouvements de stock,
 * fiche détail agrégée, suggestion de réapprovisionnement.
 */

const db                = require('../models/db');
const produitModel      = require('../models/produitModel');
const stockMagasinModel = require('../models/stockMagasinModel');
const stockMovementModel = require('../models/stockMovementModel');
const inventoryModel    = require('../models/inventoryModel');
const magasinService    = require('./magasinService');

const PRINCIPALE_ID = magasinService.getPrincipaleId();

// ── Mouvement de stock manuel (RECEPTION / AJUSTEMENT / PERTE) ──────────
// Toujours scopé à la boutique principale : la caisse et les mouvements manuels
// sont des opérations propres à la boutique principale (les magasins satellites
// n'ont jamais de mouvement de stock temps réel — voir contrôle physique).
exports.addStockMovement = async (produitId, { type, delta, motif }, userId) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [[produit]] = await conn.execute(
      'SELECT id, unites_par_gros FROM produits WHERE id = ? AND is_deleted = FALSE FOR UPDATE',
      [produitId]
    );
    if (!produit) {
      await conn.rollback();
      const err = new Error('Produit introuvable.');
      err.code = 'NOT_FOUND';
      throw err;
    }

    const facteur = parseInt(produit.unites_par_gros, 10) || 1;
    let ok = true;
    if (delta >= 0) {
      await stockMagasinModel.restoreDetail(conn, PRINCIPALE_ID, produitId, delta, facteur);
    } else {
      ok = await stockMagasinModel.consumeDetail(conn, PRINCIPALE_ID, produitId, -delta, facteur);
    }
    if (!ok) {
      await conn.rollback();
      const err = new Error('Stock insuffisant pour ce mouvement.');
      err.code = 'STOCK';
      throw err;
    }

    const movementId = await stockMovementModel.insertMovement(conn, {
      produit_id: produitId, magasin_id: PRINCIPALE_ID, type, delta, motif, user_id: userId,
    });

    await conn.commit();
    return movementId;
  } catch (err) {
    if (conn) { try { await conn.rollback(); } catch (_) {} }
    throw err;
  } finally {
    conn.release();
  }
};

// ── Suggestion de réapprovisionnement (purement indicative) ────────────
function buildCommandeSuggeree(produit) {
  if (produit.is_deleted) {
    return { suggestion: 0, message: 'Produit supprimé : réapprovisionnement impossible.' };
  }
  if (produit.date_expiration && new Date(produit.date_expiration) < new Date()) {
    return { suggestion: 0, message: 'Produit expiré : réapprovisionnement impossible.' };
  }

  const seuil = produit.stock_minimum || 10;

  if (produit.stock <= 0) {
    return { suggestion: Math.max(seuil * 4, 20), message: 'Rupture de stock.' };
  }
  if (produit.stock <= seuil) {
    return { suggestion: Math.max(seuil * 3 - produit.stock, 10), message: 'Stock bas.' };
  }
  if (produit.date_expiration) {
    const joursRestants = Math.ceil((new Date(produit.date_expiration) - new Date()) / 86400000);
    if (joursRestants >= 0 && joursRestants <= 30) {
      return { suggestion: 0, message: 'Expiration proche : privilégier la vente du stock actuel.' };
    }
  }
  return { suggestion: 0, message: 'Stock suffisant.' };
}
exports.buildCommandeSuggeree = buildCommandeSuggeree;

// ── Fiche détail agrégée (stock, ventes, mouvements, fournisseur) ──────
exports.getStockDetail = async (produitId) => {
  const produit = await produitModel.getById(produitId);
  if (!produit) return null;

  const [fournisseur, statsVentes, ventesParUser, historiqueVentes, evolutionMensuelle, mouvements, commandesFourn] =
    await Promise.all([
      produit.fournisseur_id
        ? db.execute(
            'SELECT id, nom, telephone, email, contact_principal FROM fournisseurs WHERE id = ? LIMIT 1',
            [produit.fournisseur_id]
          ).then(([rows]) => rows[0] || null)
        : Promise.resolve(null),
      inventoryModel.getStatsVentes(produitId),
      inventoryModel.getVentesParVendeur(produitId),
      inventoryModel.getHistoriqueVentes(produitId, 50),
      inventoryModel.getEvolutionMensuelle(produitId),
      stockMovementModel.getRecentByProduit(produitId, 20),
      db.execute(
        `SELECT c.reference, c.date_commande, c.statut, c.statut_paiement,
                cd.quantite_commandee, cd.quantite_recue, cd.prix_unitaire,
                f.nom AS fournisseur_nom
         FROM commande_lignes cd
         JOIN commandes_fournisseur c ON cd.commande_id = c.id
         JOIN fournisseurs f ON c.fournisseur_id = f.id
         WHERE cd.produit_id = ?
         ORDER BY c.date_commande DESC LIMIT 10`,
        [produitId]
      ).then(([rows]) => rows),
    ]);

  return {
    produit,
    fournisseur,
    statsVentes,
    ventesParUser,
    historiqueVentes,
    evolutionMensuelle,
    mouvements,
    commandesFourn,
    commandeSuggeree: buildCommandeSuggeree(produit),
  };
};
