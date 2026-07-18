/**
 * venteService.js — Logique métier de la caisse : constitution du panier,
 * rabais (par ligne ou global), génération du numéro de ticket, écriture
 * atomique de la transaction et de ses lignes.
 */

const db                = require('../models/db');
const venteModel        = require('../models/venteModel');
const stockMagasinModel = require('../models/stockMagasinModel');
const magasinService    = require('./magasinService');

const PRINCIPALE_ID = magasinService.getPrincipaleId();

const JOURS = ['D', 'L', 'Ma', 'Me', 'J', 'V', 'S'];       // Dimanche .. Samedi
const MOIS  = ['Ja', 'F', 'Mr', 'Av', 'Mai', 'Jn', 'J', 'Ao', 'Sp', 'O', 'N', 'De']; // Janvier .. Décembre

function buildTicketPrefix(date) {
  const jour  = JOURS[date.getDay()];
  const mois  = MOIS[date.getMonth()];
  const annee = String(date.getFullYear()).slice(-2);
  return `${jour}${mois}${annee}`;
}

async function generateNumeroTicket(conn, date) {
  const prefix = buildTicketPrefix(date);
  const count  = await venteModel.countTransactionsByPrefixWithConn(conn, prefix);
  const seq    = String(count + 1).padStart(2, '0');
  return `${prefix}-${seq}`;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function resolvePrix(produit, mode) {
  return parseFloat(mode === 'GROS' ? produit.prix_vente_gros : produit.prix_vente_detail);
}

// prix_achat est toujours un coût par unité gros (carton) — converti par le facteur
// pour une vente au détail, pour rester cohérent avec le calcul du bénéfice.
function resolveCoutUnitaire(produit, mode) {
  if (produit.prix_achat === null) return null;
  const facteur = parseInt(produit.unites_par_gros, 10) || 1;
  return mode === 'GROS' ? parseFloat(produit.prix_achat) : parseFloat(produit.prix_achat) / facteur;
}

exports.createVenteBatch = async (vendeurId, items, rabaisTotal) => {
  if (!Array.isArray(items) || !items.length) {
    const err = new Error('Le panier est vide.');
    err.code = 'INVALID';
    throw err;
  }

  const hasLigneOverride = items.some(i => i.prix_unitaire !== undefined && i.prix_unitaire !== null && i.prix_unitaire !== '');
  const hasRabaisGlobal  = rabaisTotal !== undefined && rabaisTotal !== null && rabaisTotal !== '';

  if (hasLigneOverride && hasRabaisGlobal) {
    const err = new Error('Un rabais par ligne et un rabais global ne peuvent pas être combinés.');
    err.code = 'INVALID';
    throw err;
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    // 1. Verrouiller et valider chaque produit du panier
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
        'SELECT id, prix_vente_gros, prix_vente_detail, prix_achat, unites_par_gros, nom FROM produits WHERE id = ? AND is_deleted = FALSE FOR UPDATE',
        [produit_id]
      );

      if (!prod) {
        const err = new Error(`Produit #${produit_id} introuvable.`);
        err.code = 'NOT_FOUND';
        throw err;
      }

      const mode_vente = item.mode_vente === 'GROS' ? 'GROS' : 'DETAIL';
      const facteur = parseInt(prod.unites_par_gros, 10) || 1;
      // Le stock gros (cartons pleins) est la seule donnée saisie/ajustée à la boutique
      // principale ; le stock détail en est toujours dérivé (voir stockMagasinModel).
      // Une ligne gros vérifie/décrémente les cartons entiers, une ligne détail puise
      // dans le total détail-équivalent (carton entamé compris).
      const stockDisponible = mode_vente === 'GROS'
        ? await stockMagasinModel.getQuantiteGrosForUpdate(conn, PRINCIPALE_ID, produit_id)
        : await stockMagasinModel.getTotalDetailForUpdate(conn, PRINCIPALE_ID, produit_id, facteur);
      if (stockDisponible < qty) {
        const err = new Error(`Stock ${mode_vente === 'GROS' ? 'gros' : 'détail'} insuffisant pour "${prod.nom}". Disponible : ${stockDisponible} unité(s).`);
        err.code = 'STOCK';
        throw err;
      }

      lignes.push({ produit: prod, qty, mode_vente, facteur, prixUnitaireDemande: item.prix_unitaire });
    }

    // 2. Déterminer le prix unitaire final de chaque ligne
    if (hasLigneOverride) {
      for (const ligne of lignes) {
        if (ligne.prixUnitaireDemande === undefined || ligne.prixUnitaireDemande === null || ligne.prixUnitaireDemande === '') {
          ligne.prixFinal = resolvePrix(ligne.produit, ligne.mode_vente);
          continue;
        }
        const prixDemande = parseFloat(ligne.prixUnitaireDemande);
        if (isNaN(prixDemande) || prixDemande <= 0) {
          const err = new Error(`Prix de vente invalide pour "${ligne.produit.nom}".`);
          err.code = 'INVALID';
          throw err;
        }
        const coutUnitaire = resolveCoutUnitaire(ligne.produit, ligne.mode_vente);
        if (coutUnitaire === null) {
          const err = new Error(`Rabais impossible sur "${ligne.produit.nom}" : coût d'achat inconnu.`);
          err.code = 'INVALID';
          throw err;
        }
        if (prixDemande < coutUnitaire) {
          const err = new Error(`Le prix de vente de "${ligne.produit.nom}" ne peut pas être inférieur à son coût d'achat.`);
          err.code = 'INVALID';
          throw err;
        }
        ligne.prixFinal = prixDemande;
      }
    } else if (hasRabaisGlobal) {
      const rabais = parseFloat(rabaisTotal);
      if (isNaN(rabais) || rabais < 0) {
        const err = new Error('Rabais global invalide.');
        err.code = 'INVALID';
        throw err;
      }

      const totalBase = lignes.reduce((s, l) => s + resolvePrix(l.produit, l.mode_vente) * l.qty, 0);
      if (rabais > totalBase) {
        const err = new Error('Le rabais ne peut pas dépasser le total du panier.');
        err.code = 'INVALID';
        throw err;
      }

      let rabaisReparti = 0;
      lignes.forEach((ligne, idx) => {
        const totalLigneBase = resolvePrix(ligne.produit, ligne.mode_vente) * ligne.qty;
        let rabaisLigne;
        if (idx === lignes.length - 1) {
          rabaisLigne = round2(rabais - rabaisReparti);
        } else {
          rabaisLigne = round2(rabais * (totalLigneBase / (totalBase || 1)));
          rabaisReparti += rabaisLigne;
        }
        ligne.prixFinal = round2((totalLigneBase - rabaisLigne) / ligne.qty);
      });

      for (const ligne of lignes) {
        const coutUnitaire = resolveCoutUnitaire(ligne.produit, ligne.mode_vente);
        if (coutUnitaire === null) {
          const err = new Error(`Rabais impossible : coût d'achat inconnu pour "${ligne.produit.nom}".`);
          err.code = 'INVALID';
          throw err;
        }
        if (ligne.prixFinal < coutUnitaire) {
          const err = new Error(`Le rabais global ferait vendre "${ligne.produit.nom}" sous son coût d'achat.`);
          err.code = 'INVALID';
          throw err;
        }
      }
    } else {
      for (const ligne of lignes) {
        ligne.prixFinal = resolvePrix(ligne.produit, ligne.mode_vente);
      }
    }

    // 3. Générer le numéro de ticket (une fois pour tout le panier)
    const numeroTicket = await generateNumeroTicket(conn, new Date());

    // 4. Décrémenter le stock et préparer les lignes à insérer
    let total_global = 0;
    const lignesPourInsertion = [];

    for (const ligne of lignes) {
      const ok = ligne.mode_vente === 'GROS'
        ? await stockMagasinModel.consumeGros(conn, PRINCIPALE_ID, ligne.produit.id, ligne.qty, ligne.facteur)
        : await stockMagasinModel.consumeDetail(conn, PRINCIPALE_ID, ligne.produit.id, ligne.qty, ligne.facteur);
      if (!ok) {
        const err = new Error(`Stock ${ligne.mode_vente === 'GROS' ? 'gros' : 'détail'} insuffisant pour "${ligne.produit.nom}".`);
        err.code = 'STOCK';
        throw err;
      }

      const prix_unitaire = round2(ligne.prixFinal);
      const prix_total    = round2(prix_unitaire * ligne.qty);
      total_global += prix_total;

      lignesPourInsertion.push({
        produit_id: ligne.produit.id, nom: ligne.produit.nom,
        quantite: ligne.qty, mode_vente: ligne.mode_vente, prix_unitaire, prix_total,
      });
    }
    total_global = round2(total_global);

    // 5. Écrire l'en-tête (transactions) puis chaque ligne (ventes)
    const transactionId = await venteModel.insertTransaction(conn, {
      numero_ticket: numeroTicket, total: total_global, vendeur_id: vendeurId,
    });

    const resultats = [];
    for (const ligne of lignesPourInsertion) {
      const venteId = await venteModel.insertLigne(conn, {
        transaction_id: transactionId, produit_id: ligne.produit_id,
        quantite: ligne.quantite, mode_vente: ligne.mode_vente,
        prix_unitaire: ligne.prix_unitaire, prix_total: ligne.prix_total,
      });
      resultats.push({ id: venteId, nom: ligne.nom, quantite: ligne.quantite, prix_total: ligne.prix_total });
    }

    await conn.commit();
    return {
      message: `Vente enregistrée (ticket ${numeroTicket}).`,
      total: total_global,
      numero_ticket: numeroTicket,
      transaction_id: transactionId,
      resultats,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

exports.getTransactions = (filters) => venteModel.getTransactions(filters);
exports.getTransaction   = (id, vendeurId) => venteModel.getTransactionById(id, vendeurId);
