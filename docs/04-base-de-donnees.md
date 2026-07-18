# 4. Base de données — rôle du script SQL

L'application ne dispose pas d'un système de migration automatique (pas d'outil type Flyway/Prisma Migrate). Toute la structure de la base est définie dans un **unique fichier `database/schema.sql`**, rejouable sans risque à tout moment.

## 4.1 Exécution

```bash
mysql -u root -p < database/schema.sql
```

## 4.2 Ce que fait ce script

- Crée la base de données **`boutique`** (le nom interne de la base — voir [03-configuration.md](03-configuration.md) §3.1 pour la distinction avec le nom affiché dans l'interface, personnalisable via le module Statistiques → Personnalisation).
- Crée toutes les tables de l'application : `users`, `fournisseurs`, `produits`, `ventes`, `commandes`, `commandes_details`, `connexions`, `emprunts`, `retours`, `categories_depenses`, `depenses`, `boutique_config`.
- Insère les données de référence indispensables (catégories de dépenses par défaut, ligne de configuration boutique par défaut).
- Affiche `Schéma Boutique appliqué avec succès.` en fin d'exécution si tout s'est bien passé.

## 4.3 Ce script peut-il être exécuté plusieurs fois sans risque ?

**Oui, sans risque.** Chaque table utilise `CREATE TABLE IF NOT EXISTS` et chaque insertion de référence utilise `INSERT IGNORE` : relancer le script sur une base déjà à jour ne fait rien de plus et ne touche jamais aux données déjà présentes (produits, ventes, utilisateurs, etc.). C'est le comportement attendu si un doute existe sur l'état d'une base existante.

**Dans tous les cas** : en cas de doute sur l'état d'une base existante, faire une sauvegarde avant de relancer le script (voir [06-sauvegarde-restauration.md](06-sauvegarde-restauration.md)).

## 4.4 Compte administrateur et données de démonstration

Ce script crée uniquement la **structure** (tables, colonnes, contraintes). Il ne crée **aucun compte utilisateur** et **aucune donnée applicative**. C'est le rôle du script de seed, exécuté séparément :

```bash
cd backend
npm run seed
```

Ce script (`database/seed.js`) :
- Crée (ou met à jour) le compte `admin` / `admin123`.
- Insère dix produits de démonstration génériques (à supprimer ou remplacer par le vrai catalogue du client une fois l'installation validée).

Il est idempotent (peut être relancé sans créer de doublons) et peut être exécuté à tout moment après `schema.sql`.

## 4.5 Vérifier l'état d'une base existante

Pour lister les tables présentes :
```bash
mysql -u root -p boutique -e "SHOW TABLES;"
```
Une base à jour doit afficher : `boutique_config`, `categories_depenses`, `commandes`, `commandes_details`, `connexions`, `depenses`, `emprunts`, `fournisseurs`, `produits`, `retours`, `users`, `ventes`.

## 4.6 Évolutions futures du schéma

Si une prochaine version de l'application ajoute des tables ou des colonnes, la structure attendue est un nouveau fichier `database/migration_vN.sql` (idempotent, avec le pattern `information_schema` + `PREPARE`/`EXECUTE` pour toute `ADD COLUMN` — MySQL ne supporte pas `ADD COLUMN IF NOT EXISTS` nativement, contrairement à MariaDB) à appliquer **après** `schema.sql` sur les bases déjà en production. Voir [07-mise-a-jour-client.md](07-mise-a-jour-client.md) pour la procédure. Tant qu'aucune de ces migrations n'existe, `schema.sql` seul suffit à toute installation, neuve ou existante.
