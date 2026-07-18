# Sauvegarde et restauration

## Fonctionnalité

Exporter l'intégralité de la base MySQL en un fichier `.sql` téléchargeable, et pouvoir la restaurer à partir d'un tel fichier. Réservé à l'**ADMIN**, avec confirmations obligatoires côté restauration car l'opération **écrase** les données actuelles.

## Fonctionnement

- Panneau "Sauvegarde & restauration" dans `frontend/pages/statistiques.html`.
- `GET /api/backup` (ADMIN) : lance `mysqldump` et **streame** directement le résultat au navigateur (pas de fichier temporaire côté serveur) avec un nom horodaté (`ma_boutique_backup_AAAA-MM-JJ_HH-MM-SS.sql`).
- `POST /api/restore` (ADMIN) : upload d'un fichier `.sql` (max 80 Mo, extension vérifiée) + confirmation exacte du mot `RESTORE` dans le corps de la requête (`restoreBodySchema`) — en plus de deux boîtes de dialogue JavaScript côté frontend avant l'envoi.

## Algorithme

**Sauvegarde (`streamDatabaseDump`, `backend/services/backupService.js`)** :
```
localiser l'exécutable mysqldump :
  1. MYSQL_DUMP_PATH (.env) si défini
  2. sinon MYSQL_BIN_DIR (.env) + mysqldump.exe
  3. sinon auto-détection : C:\Program Files\MySQL\*\bin, C:\Program Files (x86)\MySQL\*\bin, C:\xampp\mysql\bin
  4. sinon suppose mysqldump dans le PATH système
si le chemin résolu n'existe pas sur disque → 500 avec message d'aide (dumpPathHint)

spawn(mysqldump, ['-h host', '-u user', '-p password si défini',
                  '--single-transaction', '--routines', '--databases', dbName])
stdout du process → directement piped vers la réponse HTTP (Content-Type: application/sql)
si code de sortie != 0 → 500 avec stderr du process
```
`--single-transaction` garantit un dump cohérent sans verrouiller les tables pendant l'export (InnoDB).

**Restauration (`restoreFromSqlFile`)** :
```
même résolution du binaire pour `mysql` (MYSQL_CLIENT_PATH / MYSQL_BIN_DIR / auto-détection / PATH)
spawn(mysql, ['-h host', '-u user', '-p password si défini'])
le fichier .sql uploadé est streamé vers stdin du process mysql
si code de sortie != 0 → rejette avec stderr du process
```
Le fichier temporaire uploadé (via `multer`, dossier `os.tmpdir()/ma-boutique-restore`) n'est pas géré par ce service — nettoyage à la charge du contrôleur/route appelante.

**Garde-fous côté frontend** (`statistiques.html`) avant l'appel API : `confirm()` natif, saisie exacte de `RESTORE` dans un champ dédié, second `confirm()` — trois barrières successives avant d'envoyer une requête qui écrasera la base.

## Fichiers concernés

- Backend : `backend/services/backupService.js`, `backend/controllers/backupController.js`, routes déclarées directement dans `backend/server.js` (upload via `multer`, filtre `.sql`, limite 80 Mo).
- Frontend : panneau dans `frontend/pages/statistiques.html`, `Boutique.downloadBackup()` et `Boutique.apiForm()` (`frontend/js/api.js`).
- Variables d'environnement : `MYSQL_DUMP_PATH`, `MYSQL_CLIENT_PATH`, `MYSQL_BIN_DIR` (voir `.env.example`, utile si `mysqldump`/`mysql` ne sont pas dans le PATH — cas fréquent sous Windows).
