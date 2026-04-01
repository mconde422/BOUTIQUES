/**
 * ventesController.js — Gestion des ventes (avec transaction atomique)
 */

const { validationResult } = require('express-validator');
const db           = require('../models/db');
const venteModel   = require('../models/venteModel');
const medicamentModel = require('../models/medicamentModel');

exports.getAll = async (req, res, next) => {
  try {
    const { page = 1, limit = 20, search = '', dateDebut = '', dateFin = '' } = req.query;
    const data = await venteModel.getAll({ page, limit, search, dateDebut, dateFin });
    res.json(data);
  } catch (err) {
    next(err);
  }
};

exports.getOne = async (req, res, next) => {
  try {
    const vente = await venteModel.getById(req.params.id);
    if (!vente) return res.status(404).json({ error: 'Vente introuvable.' });
    res.json(vente);
  } catch (err) {
    next(err);
  }
};

exports.createBatch = async (req, res, next) => {
  const { items } = req.body;
  if (!Array.isArray(items) || !items.length) {
    return res.status(422).json({ error: 'Le panier est vide.' });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    let total_global = 0;
    const resultats  = [];

    for (const item of items) {
      const medicament_id = parseInt(item.medicament_id, 10);
      const qty           = parseInt(item.quantite, 10);

      if (!medicament_id || !qty || qty < 1) {
        await conn.rollback();
        return res.status(422).json({ error: 'Article invalide dans le panier.' });
      }

      const [[med]] = await conn.execute(
        'SELECT id, stock, prix, nom FROM medicaments WHERE id = ? AND is_deleted = FALSE FOR UPDATE',
        [medicament_id]
      );

      if (!med) {
        await conn.rollback();
        return res.status(404).json({ error: `Médicament #${medicament_id} introuvable.` });
      }

      if (med.stock < qty) {
        await conn.rollback();
        return res.status(409).json({
          error: `Stock insuffisant pour "${med.nom}". Disponible : ${med.stock} unité(s).`,
        });
      }

      await conn.execute('UPDATE medicaments SET stock = stock - ? WHERE id = ?', [qty, medicament_id]);

      const prix_total = parseFloat((med.prix * qty).toFixed(2));
      const venteId    = await venteModel.createWithConn(conn, {
        medicament_id, quantite: qty, prix_unitaire: med.prix, prix_total,
        vendeur_id: req.user.id,
      });

      total_global += prix_total;
      resultats.push({ id: venteId, nom: med.nom, quantite: qty, prix_total });
    }

    await conn.commit();
    res.status(201).json({ message: 'Vente enregistrée.', total: total_global, resultats });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};

exports.create = async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ error: errors.array()[0].msg });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const { medicament_id, quantite } = req.body;
    const qty = parseInt(quantite);

    // Verrouillage de la ligne pour éviter l'overselling concurrent
    const [[med]] = await conn.execute(
      'SELECT id, stock, prix, nom FROM medicaments WHERE id = ? AND is_deleted = FALSE FOR UPDATE',
      [medicament_id]
    );

    if (!med) {
      await conn.rollback();
      return res.status(404).json({ error: 'Médicament introuvable.' });
    }

    if (med.stock < qty) {
      await conn.rollback();
      return res.status(409).json({
        error: `Stock insuffisant pour "${med.nom}". Disponible : ${med.stock} unité(s).`,
      });
    }

    // Décrémenter le stock
    await conn.execute(
      'UPDATE medicaments SET stock = stock - ? WHERE id = ?',
      [qty, medicament_id]
    );

    // Créer la vente
    const prix_total = parseFloat((med.prix * qty).toFixed(2));
    const venteId    = await venteModel.createWithConn(conn, {
      medicament_id,
      quantite: qty,
      prix_unitaire: med.prix,
      prix_total,
      vendeur_id: req.user.id,
    });

    await conn.commit();

    res.status(201).json({
      id: venteId,
      prix_total,
      message: `Vente enregistrée. ${med.nom} x${qty} = ${prix_total} €`,
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
};
