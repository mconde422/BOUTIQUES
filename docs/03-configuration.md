# 3. Configuration (`backend/.env`)

Toute la configuration de l'application tient dans un seul fichier : **`backend/.env`**. Ce fichier n'est jamais fourni avec le code (il est exclu du dépôt Git volontairement, car il contient des mots de passe) — il doit être créé à partir de `backend/.env.example` lors de chaque nouvelle installation (voir [02-installation-nouveau-client.md](02-installation-nouveau-client.md), Étape 4).

> Le serveur lit uniquement `backend/.env`. Un fichier `.env` placé ailleurs (par exemple à la racine du projet) n'est **pas** pris en compte par l'application.

## 3.1 Variable par variable

### `PORT`
Port TCP sur lequel le serveur backend écoute, et sert aussi le frontend (les fichiers HTML/CSS/JS sont servis par ce même serveur, il n'y a qu'un seul port à ouvrir).

```env
PORT=3005
```

**Important** : cette valeur est utilisée à deux endroits dans le code — pour démarrer le serveur, et pour autoriser les requêtes du navigateur (CORS). Si `PORT` n'est pas défini, ces deux usages retombent sur des valeurs par défaut **différentes** (`3000` pour le serveur, `3001` pour CORS), ce qui casse l'application (le navigateur ne peut plus appeler l'API). **Toujours définir `PORT` explicitement**, ne jamais laisser cette ligne vide ou absente.

Choisir un port libre sur la machine. `3005` convient dans la grande majorité des cas pour une installation locale.

### `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
Coordonnées de connexion à MySQL.

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=le-mot-de-passe-root-mysql
DB_NAME=boutique
```

- `DB_HOST` : `localhost` dans la quasi-totalité des installations (MySQL tourne sur la même machine que l'application). Ne changer que si MySQL est hébergé sur une autre machine du réseau local.
- `DB_PORT` : `3306` est le port par défaut de MySQL. Ne changer que si MySQL a été configuré sur un port différent à l'installation.
- `DB_USER` : `root` par défaut. Un utilisateur MySQL dédié avec des droits restreints peut être utilisé à la place, s'il a été créé au préalable.
- `DB_PASSWORD` : le mot de passe du compte `DB_USER`. **Ne jamais laisser vide** sauf si MySQL a explicitement été configuré sans mot de passe (cas de XAMPP par défaut).
- `DB_NAME` : **`boutique`** — ne pas changer cette valeur. C'est le nom interne de la base créée par `database/schema.sql` ; le renommer casserait la connexion sans bénéfice, puisque ce nom est invisible pour les utilisateurs de l'application (le nom affiché dans l'interface est configurable séparément, voir §3.4).

### `JWT_SECRET`
Clé secrète utilisée pour signer les jetons de connexion (JWT). Toute personne connaissant cette valeur pourrait forger une session valide — elle doit donc être **unique à chaque installation** et **jamais partagée**.

```env
JWT_SECRET=<valeur-aléatoire-longue>
```

Générer une valeur aléatoire sûre avec Node.js (déjà installé, voir [01-prerequis.md](01-prerequis.md)) :
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Copier la chaîne affichée (64 caractères hexadécimaux) dans `JWT_SECRET`.

### `JWT_EXPIRES_IN`
Durée de validité d'une session avant déconnexion automatique.

```env
JWT_EXPIRES_IN=8h
```
Format accepté : nombre suivi d'une unité (`h` = heures, `m` = minutes, `d` = jours). `8h` convient à une journée de travail type. Après ce délai, l'utilisateur est redirigé vers la page de connexion à sa prochaine action.

### `MYSQL_DUMP_PATH` et `MYSQL_CLI_PATH`
Chemins vers les exécutables `mysqldump` et `mysql`, utilisés par la fonctionnalité de sauvegarde/restauration intégrée (page Statistiques, voir [06-sauvegarde-restauration.md](06-sauvegarde-restauration.md)).

```env
MYSQL_DUMP_PATH=mysqldump
MYSQL_CLI_PATH=mysql
```

- Si `mysql --version` fonctionne directement dans un terminal (MySQL est dans le PATH système), laisser ces deux lignes telles quelles.
- Sinon, indiquer le chemin complet de chaque exécutable. Exemple typique pour une installation MySQL Installer sur Windows :
  ```env
  MYSQL_DUMP_PATH=C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe
  MYSQL_CLI_PATH=C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe
  ```

## 3.2 Exemple de fichier complet

```env
PORT=3005

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=MotDePasseDuClient2026
DB_NAME=boutique

JWT_SECRET=6f2c9a1e4b7d3f0a8c5e2b9d1a4f7c0e3b6d9a2c5f8e1b4d7a0c3f6e9b2d5a8c
JWT_EXPIRES_IN=8h

MYSQL_DUMP_PATH=mysqldump
MYSQL_CLI_PATH=mysql
```

## 3.3 Après toute modification de `.env`

Le serveur ne relit pas `.env` à chaud. **Redémarrer le serveur** (`Ctrl+C` puis `npm start`) après toute modification pour que le changement soit pris en compte. Voir [05-demarrage-arret.md](05-demarrage-arret.md).

## 3.4 Nom et couleurs affichés dans l'interface

Le nom de la boutique et ses deux couleurs d'accent (visibles sur la page de connexion, la barre latérale, etc.) **ne se configurent pas** dans `.env` — ce sont des réglages applicatifs modifiables directement depuis l'interface, par un compte ADMIN, dans **Statistiques → Personnalisation de la boutique**. Ce réglage est propre à chaque client et stocké en base de données (table `boutique_config`).
