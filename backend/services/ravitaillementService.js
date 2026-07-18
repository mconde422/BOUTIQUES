/**
 * ravitaillementService.js — Transfert de stock boutique principale -> magasin.
 * Panier multi-produits, prix figés (achat + vente gros), valorise le magasin
 * (magasins.valeur_actuelle += prix_vente_gros * quantite), frais de transport
 * optionnels (dépense boutique principale). Annulation : reverse stock + valeur.
 */

const db                    = require('../models/db');
const ravitaillementModel   = require('../models/ravitaillementModel');
const stockMagasinModel     = require('../models/stockMagasinModel');
const stockMovementModel    = require('../models/stockMovementModel');
const magasinModel          = require('../models/magasinModel');
const demandeModel          = require('../models/demandeRavitaillementModel');
const magasinService        = require('./magasinService');

const PRINCIPALE_ID = magasinService.getPrincipaleId();

function round(n) {
  return Math.round(n);
}

exports.createRavitaillement = async (userId, { magasin_id, items, frais_transport, notes, demande_id }) => {
  if (!Array.isArray(items) || !items.length) {
    const err = new Error('Le panier de ravitaillement est vide.');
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
      const err = new Error('Impossible de ravitailler la boutique principale elle-même.');
      err.code = 'INVALID';
      throw err;
    }
    if (!magasin.is_active) {
      const err = new Error('Ce magasin est désactivé.');
      err.code = 'INVALID';
      throw err;
    }

    let demande = null;
    if (demande_id) {
      demande = await demandeModel.getByIdForUpdate(conn, demande_id);
      if (!demande) {
        const err = new Error('Demande de ravitaillement introuvable.');
        err.code = 'NOT_FOUND';
        throw err;
      }
      if (demande.statut !== 'EN_ATTENTE') {
        const err = new Error('Cette demande de ravitaillement n\'est plus en attente.');
        err.code = 'CONFLICT';
        throw err;
      }
      if (demande.magasin_id !== magasin_id) {
        const err = new Error('Cette demande concerne un autre magasin.');
        err.code = 'INVALID';
        throw err;
      }
    }

    // 1. Valider chaque ligne du panier et figer les prix (gros ou détail selon mode_vente)
    const lignes = [];
    for (const item of items) {
      const produit_id = parseInt(item.produit_id, 10);
      const qty        = parseInt(item.quantite, 10);
      const mode_vente  = item.mode_vente === 'DETAIL' ? 'DETAIL' : 'GROS';
      if (!produit_id || !qty || qty < 1) {
        const err = new Error('Article invalide dans le panier de ravitaillement.');
        err.code = 'INVALID';
        throw err;
      }

      const [[prod]] = await conn.execute(
        'SELECT id, nom, prix_vente_gros, prix_vente_detail, prix_achat, date_expiration, unites_par_gros FROM produits WHERE id = ? AND is_deleted = FALSE FOR UPDATE',
        [produit_id]
      );
      if (!prod) {
        const err = new Error(`Produit #${produit_id} introuvable.`);
        err.code = 'NOT_FOUND';
        throw err;
      }

      const unitesParGrosFige = parseInt(prod.unites_par_gros, 10) || 1;

      // GROS puise dans le stock gros (cartons) de la boutique principale ; DETAIL puise
      // dans le stock détail dérivé (mêmes règles que venteService/empruntService).
      const stockDisponible = mode_vente === 'GROS'
        ? await stockMagasinModel.getQuantiteGrosForUpdate(conn, PRINCIPALE_ID, produit_id)
        : await stockMagasinModel.getTotalDetailForUpdate(conn, PRINCIPALE_ID, produit_id, unitesParGrosFige);
      if (stockDisponible < qty) {
        const err = new Error(`Stock ${mode_vente === 'GROS' ? 'gros' : 'détail'} insuffisant pour "${prod.nom}". Disponible : ${stockDisponible} ${mode_vente === 'GROS' ? 'carton(s)' : 'unité(s)'}.`);
        err.code = 'STOCK';
        throw err;
      }

      const prixVenteFige = parseFloat(mode_vente === 'GROS' ? prod.prix_vente_gros : prod.prix_vente_detail);
      const prixAchatFige = prod.prix_achat !== null ? parseFloat(prod.prix_achat) : null;

      lignes.push({
        produit_id, nom: prod.nom, quantite: qty, mode_vente,
        prix_achat_fige: prixAchatFige,
        prix_vente_fige: prixVenteFige,
        unites_par_gros_fige: unitesParGrosFige,
        date_expiration_lot: prod.date_expiration,
        montant_valeur_ligne: round(prixVenteFige * qty),
      });
    }

    // 2. Frais de transport optionnels : dépense de la boutique principale
    let depenseId = null;
    const fraisTransport = round(parseFloat(frais_transport) || 0);
    if (fraisTransport > 0) {
      const [[categorie]] = await conn.execute(
        `SELECT id FROM categories_depenses WHERE nom = 'Transport' LIMIT 1`
      );
      if (!categorie) {
        const err = new Error('Catégorie de dépense "Transport" introuvable.');
        err.code = 'INVALID';
        throw err;
      }
      const [depResult] = await conn.execute(
        `INSERT INTO depenses (categorie_id, magasin_id, montant, description, date_depense, created_by)
         VALUES (?, ?, ?, ?, CURDATE(), ?)`,
        [categorie.id, PRINCIPALE_ID, fraisTransport, `Transport ravitaillement vers ${magasin.nom}`, userId]
      );
      depenseId = depResult.insertId;
    }

    // 3. En-tête du ravitaillement
    const ravitaillementId = await ravitaillementModel.insertRavitaillement(conn, {
      magasin_id, frais_transport: fraisTransport,
      depense_id: depenseId, notes, created_by: userId,
    });

    if (demande) {
      await demandeModel.marquerValidee(conn, demande.id, ravitaillementId, userId);
    }

    // 4. Lignes : stock (sortie principale / entrée magasin) + valeur du magasin
    const resultats = [];
    for (const ligne of lignes) {
      await ravitaillementModel.insertLigne(conn, {
        ravitaillement_id: ravitaillementId,
        produit_id: ligne.produit_id,
        quantite: ligne.quantite,
        prix_achat_fige: ligne.prix_achat_fige,
        prix_vente_fige: ligne.prix_vente_fige,
        unites_par_gros_fige: ligne.unites_par_gros_fige,
        date_expiration_lot: ligne.date_expiration_lot,
        montant_valeur_ligne: ligne.montant_valeur_ligne,
        mode_vente: ligne.mode_vente,
      });

      // Sortie du stock de la boutique principale (gros ou détail dérivé selon le mode) ;
      // entrée dans le stock unique du magasin satellite (toujours en unités détail-
      // équivalentes) — en GROS, converti par le facteur ; en DETAIL, déjà dans la bonne unité.
      const okSortie = ligne.mode_vente === 'GROS'
        ? await stockMagasinModel.consumeGros(conn, PRINCIPALE_ID, ligne.produit_id, ligne.quantite, ligne.unites_par_gros_fige)
        : await stockMagasinModel.consumeDetail(conn, PRINCIPALE_ID, ligne.produit_id, ligne.quantite, ligne.unites_par_gros_fige);
      if (!okSortie) {
        const err = new Error(`Stock ${ligne.mode_vente === 'GROS' ? 'gros' : 'détail'} insuffisant pour "${ligne.nom}".`);
        err.code = 'STOCK';
        throw err;
      }
      const quantiteSatellite = ligne.mode_vente === 'GROS' ? ligne.quantite * ligne.unites_par_gros_fige : ligne.quantite;
      await stockMagasinModel.incrementOrCreate(conn, magasin_id, ligne.produit_id, quantiteSatellite);

      await stockMovementModel.insertMovement(conn, {
        produit_id: ligne.produit_id, magasin_id: PRINCIPALE_ID, type: 'TRANSFERT_SORTIE',
        delta: -ligne.quantite, motif: `Ravitaillement #${ravitaillementId} vers ${magasin.nom}`, user_id: userId,
      });
      await stockMovementModel.insertMovement(conn, {
        produit_id: ligne.produit_id, magasin_id, type: 'TRANSFERT_ENTREE',
        delta: quantiteSatellite, motif: `Ravitaillement #${ravitaillementId} depuis la boutique principale`, user_id: userId,
      });

      await magasinModel.adjustValeurActuelle(conn, magasin_id, ligne.montant_valeur_ligne);

      resultats.push({
        produit_id: ligne.produit_id, nom: ligne.nom, quantite: ligne.quantite,
        montant_valeur_ligne: ligne.montant_valeur_ligne,
      });
    }

    await conn.commit();
    return { id: ravitaillementId, message: 'Ravitaillement enregistré.', resultats };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

exports.getAll = (filters) => ravitaillementModel.getAll(filters);
exports.getById = (id) => ravitaillementModel.getById(id);

exports.annulerRavitaillement = async (id, userId, motif) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const ravitaillement = await ravitaillementModel.getByIdForUpdate(conn, id);
    if (!ravitaillement) {
      const err = new Error('Ravitaillement introuvable.');
      err.code = 'NOT_FOUND';
      throw err;
    }
    if (ravitaillement.statut === 'ANNULE') {
      const err = new Error('Ce ravitaillement est déjà annulé.');
      err.code = 'CONFLICT';
      throw err;
    }

    for (const ligne of ravitaillement.lignes) {
      const montantValeur = parseFloat(ligne.montant_valeur_ligne);
      const unitesParGrosFige = parseInt(ligne.unites_par_gros_fige, 10) || 1;
      const quantiteSatellite = ligne.mode_vente === 'GROS' ? ligne.quantite * unitesParGrosFige : ligne.quantite;

      // Le magasin destination doit encore disposer du stock transféré (converti en unités
      // détail-équivalentes) : rien d'autre ne peut l'avoir consommé à ce stade (pas de
      // vente/contrôle physique satellite).
      const affectedDest = await stockMagasinModel.adjust(conn, ravitaillement.magasin_id, ligne.produit_id, -quantiteSatellite);
      if (affectedDest === 0) {
        const err = new Error(`Stock insuffisant au magasin pour annuler ce ravitaillement (produit #${ligne.produit_id}).`);
        err.code = 'CONFLICT';
        throw err;
      }
      if (ligne.mode_vente === 'GROS') {
        await stockMagasinModel.restoreGros(conn, PRINCIPALE_ID, ligne.produit_id, ligne.quantite, unitesParGrosFige);
      } else {
        await stockMagasinModel.restoreDetail(conn, PRINCIPALE_ID, ligne.produit_id, ligne.quantite, unitesParGrosFige);
      }

      await stockMovementModel.insertMovement(conn, {
        produit_id: ligne.produit_id, magasin_id: ravitaillement.magasin_id, type: 'TRANSFERT_SORTIE',
        delta: -quantiteSatellite, motif: `Annulation ravitaillement #${id}`, user_id: userId,
      });
      await stockMovementModel.insertMovement(conn, {
        produit_id: ligne.produit_id, magasin_id: PRINCIPALE_ID, type: 'TRANSFERT_ENTREE',
        delta: ligne.quantite, motif: `Annulation ravitaillement #${id}`, user_id: userId,
      });

      await magasinModel.adjustValeurActuelle(conn, ravitaillement.magasin_id, -montantValeur);
    }

    await ravitaillementModel.annuler(conn, id, { annule_par: userId, motif_annulation: motif });

    await conn.commit();
    return true;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
