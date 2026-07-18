# 🛍️ Ma Boutique — Logiciel de Gestion de Boutique

> Système de gestion de boutique **100% local** (offline), professionnel et sécurisé.
> Développé avec Node.js, Express, MySQL et du JavaScript pur — **aucune connexion internet requise**.

> 📖 **Déploiement chez un client ?** Le dossier [`docs/`](docs/README.md) contient une procédure détaillée, étape par étape : prérequis, installation, configuration, sauvegarde, mise à jour et dépannage.

---

## 📋 Table des matières

1. [Prérequis](#-prérequis)
2. [Installation](#-installation)
3. [Configuration](#-configuration)
4. [Démarrage](#-démarrage)
5. [Comptes par défaut](#-comptes-par-défaut)
6. [Fonctionnalités](#-fonctionnalités)
7. [Architecture](#-architecture)
8. [Rôles et permissions](#-rôles-et-permissions)
9. [Sauvegarde et restauration](#-sauvegarde-et-restauration)
10. [Dépannage](#-dépannage)

---

## ✅ Prérequis

Avant d'installer Ma Boutique, assurez-vous que les logiciels suivants sont installés sur votre machine.

### 1. Node.js (version 18 ou supérieure)

Node.js est le moteur qui fait tourner le serveur de l'application.

**Vérifier si Node.js est déjà installé :**
```bash
node --version
# Résultat attendu : v18.x.x ou supérieur (ex: v20.11.0)
```

**Si Node.js n'est pas installé :**
- Télécharger depuis : https://nodejs.org
- Choisir la version **LTS** (Long Term Support)
- Suivre l'installateur (cocher "Add to PATH" sur Windows)
- Redémarrer le terminal après installation

---

### 2. MySQL (version 8.0 ou supérieure)

MySQL est le système de base de données utilisé pour stocker toutes les données.

**Vérifier si MySQL est déjà installé :**
```bash
mysql --version
# Résultat attendu : mysql  Ver 8.x.x
```

**Si MySQL n'est pas installé :**

**Option A — MySQL Community Server (recommandé)**
- Télécharger depuis : https://dev.mysql.com/downloads/mysql/
- Choisir "MySQL Installer for Windows"
- Pendant l'installation, noter le **mot de passe root** que vous définissez
- Cocher l'option "Add MySQL to PATH" si proposée

**Option B — XAMPP (plus simple pour débutants)**
- Télécharger depuis : https://www.apachefriends.org/fr/
- Lancer XAMPP Control Panel
- Cliquer "Start" sur **MySQL**
- Le mot de passe root est vide par défaut avec XAMPP

**Option C — WampServer**
- Télécharger depuis : https://www.wampserver.com/
- Démarrer WampServer (icône verte dans la barre des tâches)
- MySQL démarre automatiquement

---

### 3. Git (optionnel — pour cloner le projet)

**Vérifier si Git est installé :**
```bash
git --version
# Résultat attendu : git version 2.x.x
```

**Si Git n'est pas installé :**
- Télécharger depuis : https://git-scm.com/
- Ou décompresser l'archive ZIP du projet directement

---

### 4. Un terminal / invite de commande

- **Windows** : Invite de commandes (cmd), PowerShell, ou Git Bash
- **Recommandé** : Windows Terminal ou VS Code Terminal

---

### Tableau récapitulatif des prérequis

| Logiciel    | Version minimale | Obligatoire | Vérification          |
|-------------|-----------------|-------------|----------------------|
| Node.js     | 18.x            | ✅ Oui      | `node --version`     |
| npm         | 8.x (inclus)    | ✅ Oui      | `npm --version`      |
| MySQL       | 8.0             | ✅ Oui      | `mysql --version`    |
| Git         | 2.x             | ❌ Non      | `git --version`      |

---

## 🚀 Installation

Suivez ces étapes **dans l'ordre**.

### Étape 1 — Récupérer le projet

**Option A — Avec Git :**
```bash
git clone <url-du-projet>
cd boutique
```

**Option B — Sans Git :**
- Décompresser l'archive `boutique.zip`
- Ouvrir un terminal dans le dossier `boutique`

---

### Étape 2 — Créer la base de données

Ouvrir un terminal et se connecter à MySQL :

```bash
# Connexion à MySQL (saisir votre mot de passe root quand demandé)
mysql -u root -p
```

Une fois connecté, exécuter le script de création :

```bash
# Depuis le terminal, toujours dans le dossier boutique :
mysql -u root -p < database/schema.sql
```

> **Note :** Si MySQL n'est pas dans le PATH Windows, utilisez le chemin complet :
> ```bash
> "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p < database/schema.sql
> ```

Ce script crée (en une seule exécution, rejouable sans risque) :
- La base de données `boutique`
- Les tables `users`, `produits`, `ventes`, `fournisseurs`, `commandes`, `commandes_details`,
  `connexions`, `emprunts`, `retours`, `categories_depenses`, `depenses`, `boutique_config`
- Tous les **index** et **clés étrangères** pour des performances et une intégrité optimales

---

### Étape 3 — Installer les dépendances Node.js

```bash
# Aller dans le dossier backend
cd backend

# Installer toutes les bibliothèques nécessaires
npm install
```

Cette commande installe automatiquement :
- `express` — serveur web
- `mysql2` — connexion à MySQL (avec prepared statements)
- `bcryptjs` — chiffrement des mots de passe
- `jsonwebtoken` — authentification JWT
- `dotenv` — gestion des variables d'environnement
- `express-validator` — validation des données
- `multer` — upload de fichiers (restauration backup)
- `cors` — sécurité cross-origin
- `nodemon` — redémarrage automatique en développement

---

### Étape 4 — Configurer l'application

Ouvrir le fichier `backend/.env` et le modifier selon votre configuration :

```env
# ── Serveur ─────────────────────────────────────────────────
PORT=3000                          # Port d'écoute (ne pas changer sauf conflit)

# ── Base de données MySQL ────────────────────────────────────
DB_HOST=localhost                  # Adresse du serveur MySQL (localhost = ce PC)
DB_PORT=3306                       # Port MySQL (3306 par défaut)
DB_USER=root                       # Nom d'utilisateur MySQL
DB_PASSWORD=                       # ← IMPORTANT : mettre votre mot de passe MySQL ici
DB_NAME=boutique                   # Nom de la base de données (ne pas changer)

# ── Sécurité JWT ─────────────────────────────────────────────
JWT_SECRET=boutique_jwt_secret_change_moi_en_production_2024
# ↑ Changer cette valeur en production (clé secrète pour les tokens de session)
JWT_EXPIRES_IN=8h                  # Durée de session (8 heures)

# ── Outils MySQL (pour sauvegarde/restauration) ──────────────
MYSQL_DUMP_PATH=mysqldump          # Chemin vers mysqldump
MYSQL_CLI_PATH=mysql               # Chemin vers mysql

# Si MySQL n'est pas dans le PATH Windows, utiliser le chemin complet :
# MYSQL_DUMP_PATH=C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump
# MYSQL_CLI_PATH=C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql
```

> **Important :** Le fichier `.env` contient des informations sensibles.
> Ne jamais le partager ni le publier sur internet.

---

### Étape 5 — Créer le compte administrateur

Exécuter le script de seed (depuis le dossier `backend`) :

```bash
# Toujours dans le dossier backend/
node ../database/seed.js
```

Ce script :
- Crée le compte **admin** avec le mot de passe `admin123` (haché avec bcrypt)
- Insère **10 Produits de démonstration** avec des données réalistes
- Est idempotent : peut être relancé sans créer de doublons

Résultat attendu :
```
Connexion MySQL établie.
Compte admin créé : username=admin / password=admin123
Données de démonstration insérées (Produits).
Terminé.
```

---

## ⚙️ Configuration

### Variables d'environnement détaillées

| Variable           | Valeur par défaut        | Description                                    |
|--------------------|--------------------------|------------------------------------------------|
| `PORT`             | `3000`                   | Port du serveur HTTP                           |
| `DB_HOST`          | `localhost`              | Hôte MySQL                                    |
| `DB_PORT`          | `3306`                   | Port MySQL                                    |
| `DB_USER`          | `root`                   | Utilisateur MySQL                              |
| `DB_PASSWORD`      | *(vide)*                 | **Mot de passe MySQL — à définir !**          |
| `DB_NAME`          | `boutique`               | Nom de la base                                |
| `JWT_SECRET`       | *(valeur par défaut)*    | Clé secrète JWT — **changer en production**   |
| `JWT_EXPIRES_IN`   | `8h`                     | Durée de validité du token de session         |
| `MYSQL_DUMP_PATH`  | `mysqldump`              | Chemin vers l'outil de sauvegarde             |
| `MYSQL_CLI_PATH`   | `mysql`                  | Chemin vers le client MySQL                   |

---

### Configuration MySQL pour XAMPP

Si vous utilisez XAMPP, le mot de passe root est vide par défaut :

```env
DB_USER=root
DB_PASSWORD=         # Laisser vide
DB_PORT=3306
```

---

### Configuration MySQL pour WampServer

```env
DB_USER=root
DB_PASSWORD=         # Vide par défaut, ou votre mot de passe si défini
DB_PORT=3306
```

---

## ▶️ Démarrage

### Mode développement (avec redémarrage automatique)

```bash
# Depuis le dossier backend/
npm run dev
```

### Mode production

```bash
# Depuis le dossier backend/
npm start
```

### Résultat attendu au démarrage

```
MySQL connecté avec succès.

╔══════════════════════════════════════╗
║   Boutique - Serveur démarré        ║
║   http://localhost:3000              ║
╚══════════════════════════════════════╝
```

Si vous voyez `MySQL connecté avec succès.`, tout fonctionne.

---

### Accéder à l'application

Ouvrir un navigateur et aller sur :

```
http://localhost:3000
```

Vous serez redirigé automatiquement vers la page de connexion.

---

## 🔑 Comptes par défaut

| Utilisateur | Mot de passe | Rôle  | Accès                         |
|-------------|-------------|-------|-------------------------------|
| `admin`     | `admin123`  | ADMIN | Complet (toutes les pages)    |

> **Recommandation de sécurité :** Changer le mot de passe admin dès la première connexion
> via la page Utilisateurs → Modifier → Nouveau mot de passe.

---

## 🎯 Fonctionnalités

### Pour tous les utilisateurs
- **Connexion sécurisée** — JWT avec expiration de session
- **Catalogue Produits** — Consultation avec recherche et filtres
- **Nouvelle vente** — Enregistrement rapide avec calcul automatique du total
- **Mode sombre / clair** — Toggle persisté dans le navigateur

### Pour les ADMIN uniquement
- **Gestion Produits** — Ajout, modification, suppression (soft delete)
- **Historique ventes** — Filtres par date, Produits, vendeur
- **Gestion utilisateurs** — Créer/modifier/supprimer des comptes ADMIN et EMPLOYÉ
- **Statistiques avancées** — KPIs, top produits, évolution CA, alertes
- **Sauvegarde** — Export `.sql` avec nom horodaté
- **Restauration** — Import `.sql` avec confirmation

### Logique métier automatique
- ✅ Stock décrémenté automatiquement à chaque vente
- ✅ Blocage de vente si stock insuffisant (avec message d'erreur précis)
- ✅ Alertes visuelles pour les produits en rupture de stock
- ✅ Alertes pour les Produits qui expirent dans les 30 jours
- ✅ Soft delete (les Produits supprimés restent dans l'historique des ventes)

---

## 🏗️ Architecture

```
boutique/
│
├── database/                   ← Scripts SQL
│   ├── schema.sql              ← Création des tables et index
│   └── seed.js                 ← Admin + données de démonstration
│
├── backend/                    ← Serveur Node.js/Express
│   ├── .env                    ← Configuration (ne pas partager)
│   ├── server.js               ← Point d'entrée du serveur
│   ├── package.json            ← Dépendances npm
│   │
│   ├── controllers/            ← Logique métier
│   │   ├── authController.js   ← Connexion, token JWT
│   │   ├── produitsController.js
│   │   ├── ventesController.js ← Transaction atomique anti-overselling
│   │   ├── usersController.js
│   │   ├── statsController.js  ← Agrégations SQL
│   │   └── backupController.js ← mysqldump / restauration
│   │
│   ├── routes/                 ← Définition des endpoints API
│   │   ├── auth.js             ← POST /api/auth/login
│   │   ├── produits.js       ← GET/POST/PUT/DELETE /api/produits
│   │   ├── ventes.js           ← GET/POST /api/ventes
│   │   ├── users.js            ← CRUD /api/users
│   │   ├── stats.js            ← GET /api/stats/dashboard
│   │   └── backup.js           ← GET /api/backup/download, POST /api/backup/restore
│   │
│   ├── models/                 ← Requêtes SQL (prepared statements)
│   │   ├── db.js               ← Pool de connexions MySQL
│   │   ├── userModel.js
│   │   ├── produitModel.js
│   │   └── venteModel.js
│   │
│   ├── middlewares/            ← Sécurité
│   │   ├── auth.js             ← Vérification du token JWT
│   │   └── role.js             ← Contrôle d'accès par rôle
│   │
│   └── services/
│       └── backupService.js    ← Wrapper mysqldump/mysql CLI
│
└── frontend/                   ← Interface utilisateur (HTML/CSS/JS pur)
    ├── css/
    │   ├── variables.css       ← Design tokens, thème clair/sombre
    │   ├── main.css            ← Layout, sidebar, topbar
    │   └── components.css      ← Boutons, tableaux, modals, toasts...
    │
    ├── js/
    │   ├── api.js              ← Client HTTP (fetch) avec gestion JWT
    │   ├── utils.js            ← escapeHtml, toast, pagination, formatage...
    │   ├── auth.js             ← Page de connexion
    │   ├── dashboard.js        ← Tableau de bord
    │   ├── produits.js       ← CRUD Produits
    │   ├── ventes.js           ← Enregistrement des ventes
    │   ├── users.js            ← Gestion utilisateurs
    │   └── stats.js            ← Statistiques + backup
    │
    └── pages/                  ← Pages HTML
        ├── login.html
        ├── dashboard.html
        ├── produits.html
        ├── ventes.html
        ├── users.html
        └── stats.html
```

---

## 🔐 Rôles et permissions

| Action                        | ADMIN | EMPLOYÉ |
|-------------------------------|-------|---------|
| Consulter les Produits     | ✅    | ✅      |
| Enregistrer une vente         | ✅    | ✅      |
| Ajouter un Produits         | ✅    | ❌      |
| Modifier un Produits        | ✅    | ❌      |
| Supprimer un Produits       | ✅    | ❌      |
| Voir l'historique des ventes  | ✅    | ❌      |
| Gérer les utilisateurs        | ✅    | ❌      |
| Voir les statistiques         | ✅    | ❌      |
| Sauvegarder / Restaurer       | ✅    | ❌      |

---

## 💾 Sauvegarde et restauration

### Sauvegarder la base de données

1. Se connecter en tant qu'**ADMIN**
2. Aller sur **Statistiques** (menu gauche)
3. Cliquer sur **"💾 Sauvegarder"** dans la barre du haut
4. Un fichier `boutique_backup_AAAAMMJJ.sql` est téléchargé automatiquement

> Stocker ce fichier sur une clé USB ou un disque externe pour éviter toute perte de données.

### Restaurer la base de données

1. Se connecter en tant qu'**ADMIN**
2. Aller sur **Statistiques**
3. Cliquer sur **"📂 Restaurer"**
4. Sélectionner un fichier `.sql` précédemment sauvegardé
5. Confirmer dans la boîte de dialogue
6. L'application se recharge automatiquement

> ⚠️ **Attention :** La restauration **remplace toutes les données actuelles**.
> Toujours sauvegarder avant de restaurer.

### Sauvegarde manuelle (ligne de commande)

```bash
# Générer un backup manuellement
mysqldump -u root -p boutique > backup_$(date +%Y%m%d).sql

# Restaurer manuellement
mysql -u root -p boutique < backup_20240315.sql
```

---

## 🔧 Dépannage

### Erreur : "MySQL connexion échouée"

**Causes possibles :**
1. MySQL n'est pas démarré → Démarrer MySQL via XAMPP/WampServer/Services Windows
2. Mot de passe incorrect → Vérifier `DB_PASSWORD` dans `backend/.env`
3. Base de données inexistante → Relancer `mysql -u root -p < database/schema.sql`

**Vérification :**
```bash
# Tester la connexion MySQL manuellement
mysql -u root -p -e "SHOW DATABASES;"
# Doit afficher 'boutique' dans la liste (nom interne de la base, voir docs/03-configuration.md)
```

---

### Erreur : "Port 3000 déjà utilisé"

```bash
# Windows — Trouver le processus qui utilise le port 3000
netstat -ano | findstr :3000

# Terminer le processus (remplacer XXXX par le PID trouvé)
taskkill /PID XXXX /F

# Ou changer le port dans backend/.env
PORT=3001
```

---

### Erreur : "mysqldump introuvable" (backup ne fonctionne pas)

Trouver le chemin complet de mysqldump :
```bash
# Windows
where mysqldump
# Exemple de résultat : C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe
```

Puis mettre à jour `backend/.env` :
```env
MYSQL_DUMP_PATH=C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump
MYSQL_CLI_PATH=C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql
```

---

### La page affiche "Impossible de contacter le serveur"

- Vérifier que le serveur backend est bien démarré (`npm run dev`)
- Vérifier que vous accédez à `http://localhost:3000` (pas `file://...`)
- Vérifier qu'aucun antivirus ne bloque le port 3000

---

### Réinitialiser le mot de passe admin

```bash
# Depuis le dossier backend/
node ../database/seed.js
# Remet le mot de passe admin à "admin123"
```

---

### Réinitialiser complètement la base de données

```bash
# ATTENTION : supprime toutes les données !
mysql -u root -p -e "DROP DATABASE IF EXISTS boutique;"
mysql -u root -p < database/schema.sql
node database/seed.js
```

---

## 📞 Informations techniques

| Technologie     | Version  | Rôle                              |
|-----------------|----------|-----------------------------------|
| Node.js         | ≥ 18     | Environnement d'exécution serveur |
| Express.js      | 4.x      | Framework HTTP                    |
| MySQL           | ≥ 8.0    | Base de données                   |
| mysql2          | 3.x      | Driver MySQL avec prepared stmt   |
| bcryptjs        | 2.x      | Hachage des mots de passe         |
| jsonwebtoken    | 9.x      | Tokens JWT                        |
| express-validator | 7.x   | Validation des entrées            |
| HTML5/CSS3/JS   | Natif    | Interface utilisateur             |

---

## ⚡ Performances

- **Index SQL** sur toutes les colonnes de recherche et de filtrage
- **Pagination** sur toutes les listes (20 éléments par défaut)
- **Recherche debounce** (300ms) pour éviter les requêtes excessives
- **Transaction atomique** pour les ventes (`SELECT FOR UPDATE`)
- **Pool de connexions** MySQL (10 connexions simultanées)
- **ES Modules natifs** — pas de bundler, pas de build step

---

*Ma Boutique — Conçu pour fonctionner 100% hors ligne sur votre réseau local.*
