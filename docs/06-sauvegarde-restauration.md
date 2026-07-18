# 6. Sauvegarde et restauration

Deux méthodes sont disponibles : la fonctionnalité intégrée à l'interface (recommandée pour un usage courant) et la ligne de commande MySQL directe (utile en dépannage, ou si l'interface n'est pas accessible).

## 6.1 Sauvegarde depuis l'interface (recommandé)

1. Se connecter avec un compte **ADMIN**.
2. Aller dans **Statistiques**.
3. Section **Sauvegarde & Restauration** → cliquer **💾 Télécharger la sauvegarde**.
4. Le navigateur télécharge un fichier `boutique_backup_AAAAMMJJ.sql` — c'est une sauvegarde complète de la base de données au format SQL, à un instant donné.

Cette fonctionnalité appelle `mysqldump` en interne, via le chemin configuré dans `MYSQL_DUMP_PATH` (voir [03-configuration.md](03-configuration.md) §3.1). Si le téléchargement échoue avec une erreur mentionnant `mysqldump introuvable`, corriger cette variable et redémarrer le serveur.

**Où stocker le fichier téléchargé** : ne jamais le laisser uniquement sur le disque du poste qui héberge l'application — copier systématiquement chaque sauvegarde vers un support externe (clé USB, disque réseau, service cloud du client) immédiatement après le téléchargement.

## 6.2 Restauration depuis l'interface

> ⚠️ **La restauration remplace intégralement les données actuelles.** Toute vente, produit ou utilisateur créé après la sauvegarde restaurée sera définitivement perdu. Ne restaurer qu'en connaissance de cause, idéalement après avoir pris une sauvegarde de l'état actuel (même s'il est jugé incorrect) au cas où l'opération devrait être annulée.

1. Se connecter avec un compte **ADMIN**.
2. Aller dans **Statistiques** → section **Sauvegarde & Restauration** → **📂 Restaurer**.
3. Sélectionner un fichier `.sql` précédemment généré par la fonction de sauvegarde (Étape 6.1) — d'autres fichiers `.sql` valides (voir §6.4) fonctionnent aussi.
4. Confirmer l'avertissement affiché.
5. Attendre le message de confirmation — la page se recharge automatiquement une fois la restauration terminée.

## 6.3 Sauvegarde manuelle en ligne de commande

Utile si l'interface n'est pas accessible (serveur arrêté, problème réseau) mais que MySQL fonctionne toujours.

```bash
mysqldump -u root -p boutique > sauvegarde_2026-07-12.sql
```
*(remplacer la date dans le nom du fichier ; `boutique` est le nom interne de la base, voir [03-configuration.md](03-configuration.md) §3.1 — ne pas le confondre avec le nom affiché dans l'interface).*

## 6.4 Restauration manuelle en ligne de commande

```bash
mysql -u root -p boutique < sauvegarde_2026-07-12.sql
```

Si le fichier de sauvegarde a été généré avec l'option `--databases` (c'est le cas des sauvegardes issues de l'interface, §6.1, qui incluent l'instruction `CREATE DATABASE`), il peut aussi être restauré sans préciser de base :
```bash
mysql -u root -p < sauvegarde_2026-07-12.sql
```

Dans les deux cas, le serveur backend doit être **redémarré** après une restauration manuelle pour repartir avec des connexions propres à la base (voir [05-demarrage-arret.md](05-demarrage-arret.md) §5.4).

## 6.5 Fréquence recommandée

Pour un commerce en activité quotidienne :
- **Sauvegarde automatique quotidienne** en fin de journée, avant la fermeture (peut être planifiée via le Planificateur de tâches Windows en exécutant la commande de la §6.3 dans un script `.bat`).
- **Copie hors du poste** au moins une fois par semaine (clé USB, disque réseau, ou cloud), pour survivre à une panne matérielle du poste lui-même.
- **Avant toute mise à jour de l'application** — voir [07-mise-a-jour-client.md](07-mise-a-jour-client.md), qui rappelle cette étape.
