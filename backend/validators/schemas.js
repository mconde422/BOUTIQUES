/**
 * schemas.js — Schémas de validation Zod, un par ressource
 * Utilisés avec le middleware générique backend/middlewares/validate.js
 */

const { z } = require('zod');

exports.loginSchema = z.object({
  username: z.string().trim().min(1, "Nom d'utilisateur requis."),
  password: z.string().min(1, 'Mot de passe requis.'),
});

exports.categoryCreateSchema = z.object({
  nom: z.string().trim().min(1, 'Le nom est requis.').max(100, 'Le nom est trop long (100 caractères max).'),
});

exports.categoryUpdateSchema = exports.categoryCreateSchema;

const usernameSchema = z.string().trim()
  .min(3, "Nom d'utilisateur : 3 à 50 caractères.")
  .max(50, "Nom d'utilisateur : 3 à 50 caractères.")
  .regex(/^[a-zA-Z0-9_]+$/, "Nom d'utilisateur : lettres, chiffres et _ uniquement.");

const roleSchema = z.enum(['ADMIN', 'EMPLOYE'], { errorMap: () => ({ message: 'Rôle invalide.' }) });

exports.userCreateSchema = z.object({
  username: usernameSchema,
  role: roleSchema,
  password: z.string().min(6, 'Mot de passe : minimum 6 caractères.'),
});

exports.userUpdateSchema = z.object({
  username: usernameSchema,
  role: roleSchema,
  password: z.union([z.string().min(6, 'Mot de passe : minimum 6 caractères.'), z.literal('')]).optional(),
});

exports.depenseCreateSchema = z.object({
  categorie_id: z.number({ invalid_type_error: 'Catégorie requise.' }).int().positive('Catégorie requise.'),
  magasin_id: z.number({ invalid_type_error: 'Magasin requis.' }).int().positive('Magasin requis.'),
  montant: z.number({ invalid_type_error: 'Le montant doit être un nombre positif.' }).positive('Le montant doit être un nombre positif.'),
  description: z.string().trim().max(500).optional().nullable(),
  date_depense: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (format YYYY-MM-DD).'),
});
exports.depenseUpdateSchema = exports.depenseCreateSchema;

exports.retourCreateSchema = z.object({
  vente_id: z.number({ invalid_type_error: 'Vente invalide.' }).int().positive('Vente invalide.'),
  quantite: z.number({ invalid_type_error: 'La quantité doit être un entier positif.' }).int().positive('La quantité doit être un entier positif.'),
  montant_rembourse: z.number({ invalid_type_error: 'Le montant remboursé doit être positif ou nul.' }).min(0, 'Le montant remboursé doit être positif ou nul.'),
  motif: z.string().trim().max(500).optional().nullable(),
  remis_en_stock: z.boolean().optional(),
});

exports.magasinCreateSchema = z.object({
  nom: z.string().trim().min(1, 'Le nom est requis.').max(150, 'Le nom est trop long (150 caractères max).'),
  adresse: z.string().trim().max(300).optional().nullable(),
  telephone: z.string().trim().max(30).optional().nullable(),
  responsable_nom: z.string().trim().max(150).optional().nullable(),
  responsable_telephone: z.string().trim().max(30).optional().nullable(),
  valeur_initiale: z.number({ invalid_type_error: 'Valeur initiale invalide.' }).min(0, 'La valeur initiale doit être positive ou nulle.').optional(),
});

exports.magasinUpdateSchema = z.object({
  nom: z.string().trim().min(1, 'Le nom est requis.').max(150, 'Le nom est trop long (150 caractères max).'),
  adresse: z.string().trim().max(300).optional().nullable(),
  telephone: z.string().trim().max(30).optional().nullable(),
  responsable_nom: z.string().trim().max(150).optional().nullable(),
  responsable_telephone: z.string().trim().max(30).optional().nullable(),
  is_active: z.boolean().optional(),
});

exports.ravitaillementCreateSchema = z.object({
  magasin_id: z.number({ invalid_type_error: 'Magasin requis.' }).int().positive('Magasin requis.'),
  items: z.array(z.object({
    produit_id: z.number({ invalid_type_error: 'Produit invalide.' }).int().positive('Produit invalide.'),
    quantite: z.number({ invalid_type_error: 'Quantité invalide.' }).int().positive('Quantité invalide.'),
    mode_vente: z.enum(['GROS', 'DETAIL']).optional(),
  })).min(1, 'Le panier de ravitaillement ne peut pas être vide.'),
  frais_transport: z.number({ invalid_type_error: 'Frais de transport invalides.' }).min(0, 'Frais de transport invalides.').optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
  demande_id: z.number().int().positive().optional().nullable(),
});

exports.ravitaillementAnnulerSchema = z.object({
  motif: z.string().trim().min(1, 'Le motif d\'annulation est requis.').max(300, 'Motif trop long (300 caractères max).'),
});

exports.demandeRavitaillementCreateSchema = z.object({
  magasin_id: z.number({ invalid_type_error: 'Magasin requis.' }).int().positive('Magasin requis.'),
  description: z.string().trim().min(1, 'La description de la demande est requise.'),
  notes: z.string().trim().max(1000).optional().nullable(),
});

exports.demandeRavitaillementUpdateSchema = z.object({
  description: z.string().trim().min(1, 'La description de la demande est requise.'),
  notes: z.string().trim().max(1000).optional().nullable(),
});

exports.controleCreateSchema = z.object({
  magasin_id: z.number({ invalid_type_error: 'Magasin requis.' }).int().positive('Magasin requis.'),
  libelle: z.string().trim().max(150).optional().nullable(),
  date_controle: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (format YYYY-MM-DD).').optional().nullable(),
  lignes: z.array(z.object({
    produit_id: z.number({ invalid_type_error: 'Produit invalide.' }).int().positive('Produit invalide.'),
    quantite_constatee: z.number({ invalid_type_error: 'Quantité constatée invalide.' }).int().min(0, 'Quantité constatée invalide.'),
    quantite_perte: z.number().int().min(0, 'Quantité de perte invalide.').optional(),
    motif_perte: z.string().trim().max(300).optional().nullable(),
  })).min(1, 'Le contrôle doit porter sur au moins un produit.'),
});

exports.retourMagasinCreateSchema = z.object({
  magasin_id: z.number({ invalid_type_error: 'Magasin requis.' }).int().positive('Magasin requis.'),
  items: z.array(z.object({
    produit_id: z.number({ invalid_type_error: 'Produit invalide.' }).int().positive('Produit invalide.'),
    quantite: z.number({ invalid_type_error: 'Quantité invalide.' }).int().positive('Quantité invalide.'),
  })).min(1, 'Le panier de retour ne peut pas être vide.'),
  motif: z.string().trim().max(300).optional().nullable(),
});

exports.recouvrementCreateSchema = z.object({
  magasin_id: z.number({ invalid_type_error: 'Magasin requis.' }).int().positive('Magasin requis.'),
  lignes: z.array(z.object({
    produit_id: z.number({ invalid_type_error: 'Produit invalide.' }).int().positive('Produit invalide.'),
    montant_recouvre: z.number({ invalid_type_error: 'Montant invalide.' }).positive('Le montant doit être positif.'),
    mode_vente: z.enum(['GROS', 'DETAIL'], { errorMap: () => ({ message: 'Mode de vente invalide.' }) }),
  })).min(1, 'Le recouvrement doit porter sur au moins un produit.'),
  notes: z.string().trim().max(1000).optional().nullable(),
});

const empruntClientFields = {
  client_prenom: z.string().trim().min(1, 'Prénom du client requis.').max(100),
  client_nom: z.string().trim().min(1, 'Nom du client requis.').max(100),
  client_age: z.number().int().positive().optional().nullable(),
  client_profession: z.string().trim().max(150).optional().nullable(),
  client_adresse: z.string().trim().max(300).optional().nullable(),
  client_telephone: z.string().trim().max(50).optional().nullable(),
  date_echeance: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date d\'échéance invalide (format YYYY-MM-DD).'),
  taux_penalite: z.number().min(0, 'Le taux de pénalité doit être positif ou nul.').optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
};

exports.empruntCreateSchema = z.object({
  ...empruntClientFields,
  items: z.array(z.object({
    produit_id: z.number({ invalid_type_error: 'Produit invalide.' }).int().positive('Produit invalide.'),
    quantite: z.number({ invalid_type_error: 'Quantité invalide.' }).int().positive('Quantité invalide.'),
    mode_vente: z.enum(['GROS', 'DETAIL']).optional(),
  })).min(1, 'Le panier de l\'emprunt ne peut pas être vide.'),
  date_emprunt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide (format YYYY-MM-DD).').optional().nullable(),
});

exports.empruntUpdateSchema = z.object(empruntClientFields);

exports.stockMovementSchema = z.object({
  type: z.enum(['RECEPTION', 'AJUSTEMENT', 'PERTE'], { errorMap: () => ({ message: 'Type de mouvement invalide.' }) }),
  delta: z.number({ invalid_type_error: 'Le delta doit être un nombre entier.' }).int('Le delta doit être un entier.'),
  motif: z.string().trim().max(300).optional().nullable(),
}).superRefine((data, ctx) => {
  if (data.type === 'RECEPTION' && data.delta <= 0) {
    ctx.addIssue({ code: 'custom', message: 'Une réception doit avoir un delta positif.', path: ['delta'] });
  }
  if (data.type === 'PERTE' && data.delta >= 0) {
    ctx.addIssue({ code: 'custom', message: 'Une perte doit avoir un delta négatif.', path: ['delta'] });
  }
});
