# 7. Mettre à jour un client déjà installé

Procédure pour appliquer une nouvelle version de l'application sur un poste où elle est **déjà installée et utilisée en production**, sans perdre de données.

## 7.1 Règle d'or

**Toujours sauvegarder avant de mettre à jour.** Voir [06-sauvegarde-restauration.md](06-sauvegarde-restauration.md) §6.1. Une mise à jour qui échoue en cours de route (script SQL interrompu, erreur de dépendance) doit pouvoir être annulée en restaurant la sauvegarde prise juste avant.

## 7.2 Étapes

### 1. Sauvegarder la base actuelle
```bash
mysqldump -u root -p boutique > sauvegarde_avant_maj_2026-07-12.sql
```
Copier ce fichier hors du poste avant de continuer (voir [06-sauvegarde-restauration.md](06-sauvegarde-restauration.md) §6.5).

### 2. Arrêter le serveur
`Ctrl+C` dans le terminal où il tourne (voir [05-demarrage-arret.md](05-demarrage-arret.md) §5.3). Si le serveur a été configuré pour démarrer automatiquement (Option B ou C du fichier 5), désactiver temporairement la tâche planifiée ou le service `pm2` pour éviter qu'il ne redémarre pendant la mise à jour.

### 3. Récupérer le nouveau code

**Si le client a été installé avec Git :**
```bash
cd C:\Boutique
git pull
```

**Si le client a été installé par copie de fichiers :** remplacer les dossiers `backend/` et `frontend/` par leur nouvelle version, **sans toucher à `backend/.env`** ni au dossier `backend/node_modules/` (ce dernier sera régénéré à l'étape suivante). Le plus sûr est de :
1. Copier `backend/.env` du client vers un emplacement temporaire.
2. Remplacer `backend/` et `frontend/` par les nouveaux dossiers.
3. Remettre `backend/.env` du client à sa place (il ne fait pas partie du code livré, voir [03-configuration.md](03-configuration.md)).

### 4. Réinstaller les dépendances
```bash
cd C:\Boutique\backend
npm install
```
Nécessaire même si `node_modules/` existait déjà : une nouvelle version peut avoir ajouté ou mis à jour une dépendance dans `package.json`.

### 5. Réappliquer le schéma et identifier d'éventuels nouveaux scripts de migration

Toujours réexécuter `database/schema.sql` — il est idempotent et ne touche jamais aux données existantes (voir [04-base-de-donnees.md](04-base-de-donnees.md) §4.3) :

```bash
mysql -u root -p < database/schema.sql
```

Si la nouvelle version ajoute en plus un ou plusieurs fichiers `database/migration_vN.sql` (voir §4.6 du fichier 04), les exécuter ensuite dans l'ordre numérique croissant. **Ne jamais ré-exécuter un script déjà appliqué en pensant "ça ne fera rien de toute façon"** sans avoir vérifié qu'il est bien idempotent — dans le doute, vérifier d'abord l'état de la base :

```bash
mysql -u root -p boutique -e "SHOW TABLES;"
```

Comparer la liste obtenue à celle de [04-base-de-donnees.md](04-base-de-donnees.md) §4.5.

### 6. Redémarrer le serveur
```bash
cd C:\Boutique\backend
npm start
```
Vérifier l'absence d'erreur au démarrage, en particulier `MySQL connecté avec succès.` (voir [05-demarrage-arret.md](05-demarrage-arret.md) §5.2).

Si le serveur avait été configuré pour démarrer automatiquement, réactiver la tâche planifiée ou le service désactivé à l'étape 2.

### 7. Vérification fonctionnelle

- [ ] Connexion avec un compte existant fonctionne toujours
- [ ] Les données du client (produits, ventes, clients, historique) sont toutes présentes
- [ ] Les nouvelles fonctionnalités annoncées pour cette version sont visibles et utilisables
- [ ] Aucune page n'affiche d'erreur au chargement (vérifier la console du navigateur avec F12 en cas de doute)

Si un problème survient et ne peut être résolu rapidement, restaurer la sauvegarde prise à l'étape 1 (voir [06-sauvegarde-restauration.md](06-sauvegarde-restauration.md) §6.4) et revenir au code de la version précédente en attendant.

## 7.3 Fréquence

Il n'y a pas de calendrier imposé : mettre à jour un client seulement lorsqu'une nouvelle version corrige un problème qu'il rencontre ou apporte une fonctionnalité qu'il a demandée. Éviter les mises à jour pendant les heures d'ouverture du commerce — préférer un moment de fermeture, l'application étant indisponible pendant les étapes 2 à 6.
