/**
 * empruntService.js — Emprunts clients : constitution du panier (comme une
 * vente), montant auto-calculé, décrément du stock de la boutique principale,
 * remboursement en un seul versement. Un refus ou une annulation reverse
 * intégralement le stock emprunté.
 */

const db                 = require('../models/db');
const empruntModel       = require('../models/empruntModel');
const stockMagasinModel  = require('../models/stockMagasinModel');
const stockMovementModel = require('../models/stockMovementModel');
const magasinService     = require('./magasinService');

const PRINCIPALE_ID = magasinService.getPrincipaleId();

function round(n) {
  return Math.round(n);
}

exports.createEmprunt = async (userId, role, {
  client_prenom, client_nom, client_age, client_profession, client_adresse, client_telephone,
  items, date_emprunt, date_echeance, taux_penalite, notes,
}) => {
  if (!Array.isArray(items) || !items.length) {
    const err = new Error('Le panier de l\'emprunt est vide.');
    err.code = 'INVALID';
    throw err;
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Valider chaque ligne et figer le prix courant
    const lignes = [];
    for (const item of items) {
      const produit_id = parseInt(item.produit_id, 10);
      const qty        = parseInt(item.quantite, 10);
      if (!produit_id || !qty || qty < 1) {
        const err = new Error('Article invalide dans le panier.');
        err.code = 'INVALID';
        throw err;
      }

      const [[prod]] = await conn.execute(
        'SELECT id, nom, prix_vente_gros, prix_vente_detail, unites_par_gros FROM produits WHERE id = ? AND is_deleted = FALSE FOR UPDATE',
        [produit_id]
      );
      if (!prod) {
        const err = new Error(`Produit #${produit_id} introuvable.`);
        err.code = 'NOT_FOUND';
        throw err;
      }

      const mode_vente = item.mode_vente === 'GROS' ? 'GROS' : 'DETAIL';
      const facteur = parseInt(prod.unites_par_gros, 10) || 1;
      // Le stock gros est la seule donnée saisie/ajustée à la boutique principale ; le
      // stock détail en est toujours dérivé (mêmes règles que venteService).
      const stockDisponible = mode_vente === 'GROS'
        ? await stockMagasinModel.getQuantiteGrosForUpdate(conn, PRINCIPALE_ID, produit_id)
        : await stockMagasinModel.getTotalDetailForUpdate(conn, PRINCIPALE_ID, produit_id, facteur);
      if (stockDisponible < qty) {
        const err = new Error(`Stock ${mode_vente === 'GROS' ? 'gros' : 'détail'} insuffisant pour "${prod.nom}". Disponible : ${stockDisponible} unité(s).`);
        err.code = 'STOCK';
        throw err;
      }

      const prix_unitaire = parseFloat(mode_vente === 'GROS' ? prod.prix_vente_gros : prod.prix_vente_detail);
      lignes.push({ produit_id, nom: prod.nom, quantite: qty, mode_vente, facteur, prix_unitaire, prix_total: round(prix_unitaire * qty) });
    }

    const montant_total = lignes.reduce((s, l) => s + l.prix_total, 0);

    // 2. Statut : Admin → ACTIF directement (auto-validé), Employé → EN_ATTENTE
    const statut          = role === 'ADMIN' ? 'ACTIF' : 'EN_ATTENTE';
    const validated_by    = role === 'ADMIN' ? userId : null;
    const date_validation = role === 'ADMIN' ? new Date() : null;

    const empruntId = await empruntModel.insertEmprunt(conn, {
      client_prenom, client_nom, client_age, client_profession, client_adresse, client_telephone,
      montant_total, date_emprunt: date_emprunt || new Date().toISOString().slice(0, 10), date_echeance,
      taux_penalite, statut, validated_by, date_validation, notes, created_by: userId,
    });

    // 3. Lignes + décrément du stock (toujours la boutique principale)
    for (const ligne of lignes) {
      await empruntModel.insertLigne(conn, {
        emprunt_id: empruntId, produit_id: ligne.produit_id,
        quantite: ligne.quantite, mode_vente: ligne.mode_vente,
        prix_unitaire: ligne.prix_unitaire, prix_total: ligne.prix_total,
      });

      const ok = ligne.mode_vente === 'GROS'
        ? await stockMagasinModel.consumeGros(conn, PRINCIPALE_ID, ligne.produit_id, ligne.quantite, ligne.facteur)
        : await stockMagasinModel.consumeDetail(conn, PRINCIPALE_ID, ligne.produit_id, ligne.quantite, ligne.facteur);
      if (!ok) {
        const err = new Error(`Stock ${ligne.mode_vente === 'GROS' ? 'gros' : 'détail'} insuffisant pour "${ligne.nom}".`);
        err.code = 'STOCK';
        throw err;
      }
      await stockMovementModel.insertMovement(conn, {
        produit_id: ligne.produit_id, magasin_id: PRINCIPALE_ID, type: 'EMPRUNT', delta: -ligne.quantite,
        motif: `Emprunt #${empruntId} — ${client_prenom} ${client_nom}`, user_id: userId,
      });
    }

    await conn.commit();
    return empruntId;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

exports.getAll   = (filters) => empruntModel.getAll(filters);
exports.getById  = (id) => empruntModel.getById(id);
exports.getStats = () => empruntModel.getStats();
exports.update   = (id, data) => empruntModel.update(id, data);
exports.valider  = (id, userId) => empruntModel.valider(id, userId);
exports.rembourser = (id) => empruntModel.rembourser(id);

async function reverserStock(conn, emprunt, userId, motifPrefix) {
  for (const ligne of emprunt.lignes) {
    // Le facteur n'est pas figé sur emprunt_lignes (comme pour les ventes) : on relit la
    // valeur courante du produit au moment du reversement.
    const [[prod]] = await conn.execute('SELECT unites_par_gros FROM produits WHERE id = ?', [ligne.produit_id]);
    const facteur = parseInt(prod?.unites_par_gros, 10) || 1;
    // Reverse dans le même stock (gros ou détail) que celui décrémenté à la création —
    // un emprunt en gros annulé/refusé doit revenir dans le stock gros, pas s'ajouter au détail.
    if (ligne.mode_vente === 'GROS') {
      await stockMagasinModel.restoreGros(conn, PRINCIPALE_ID, ligne.produit_id, ligne.quantite, facteur);
    } else {
      await stockMagasinModel.restoreDetail(conn, PRINCIPALE_ID, ligne.produit_id, ligne.quantite, facteur);
    }
    await stockMovementModel.insertMovement(conn, {
      produit_id: ligne.produit_id, magasin_id: PRINCIPALE_ID, type: 'EMPRUNT', delta: ligne.quantite,
      motif: `${motifPrefix} emprunt #${emprunt.id}`, user_id: userId,
    });
  }
}

exports.refuser = async (id, userId, notes) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const emprunt = await empruntModel.getByIdForUpdate(conn, id);
    if (!emprunt) {
      const err = new Error('Emprunt introuvable.');
      err.code = 'NOT_FOUND';
      throw err;
    }
    if (emprunt.statut !== 'EN_ATTENTE') {
      const err = new Error('Seul un emprunt en attente peut être refusé.');
      err.code = 'CONFLICT';
      throw err;
    }

    await reverserStock(conn, emprunt, userId, 'Refus');
    await empruntModel.refuser(conn, id, { validated_by: userId, notes });

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

exports.annuler = async (id, userId) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const emprunt = await empruntModel.getByIdForUpdate(conn, id);
    if (!emprunt) {
      const err = new Error('Emprunt introuvable.');
      err.code = 'NOT_FOUND';
      throw err;
    }
    if (['SOLDE', 'ANNULE'].includes(emprunt.statut)) {
      const err = new Error('Cet emprunt est déjà clôturé.');
      err.code = 'CONFLICT';
      throw err;
    }

    await reverserStock(conn, emprunt, userId, 'Annulation');
    await empruntModel.annuler(conn, id);

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
