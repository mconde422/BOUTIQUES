# 2. Installation chez un nouveau client

Procédure complète pour installer l'application depuis zéro sur le poste (ou serveur local) d'un client. Suivre les étapes **dans l'ordre** ; chacune dépend de la précédente.

Prérequis : avoir terminé la checklist de [01-prerequis.md](01-prerequis.md).

---

## Étape 1 — Récupérer le code

**Choisir un dossier d'installation**, par exemple `C:\Boutique`. Éviter les chemins contenant des espaces ou des caractères accentués (source d'erreurs avec certains outils en ligne de commande).

**Option A — avec Git :**
```bash
git clone <url-du-dépôt> C:\Boutique
cd C:\Boutique
```

**Option B — sans Git (archive ZIP) :**
1. Décompresser l'archive du projet dans `C:\Boutique`.
2. Ouvrir un terminal dans ce dossier.

Vérifier que la structure suivante est présente avant de continuer :
```
C:\Boutique\
├── backend\
├── database\
├── frontend\
└── README.md
```

---

## Étape 2 — Installer les dépendances Node.js

```bash
cd C:\Boutique\backend
npm install
```

Cette commande installe les bibliothèques listées dans `backend/package.json` (Express, mysql2, bcryptjs, jsonwebtoken, dotenv, express-validator, multer, cors) ainsi que `nodemon` pour le développement.

**Vérification** : un dossier `backend/node_modules/` doit apparaître, sans message d'erreur rouge dans la sortie de la commande.

---

## Étape 3 — Créer la base de données MySQL

Ouvrir un terminal et se connecter à MySQL avec le compte root (mot de passe noté à l'étape des prérequis) :

```bash
mysql -u root -p
```

Une fois connecté (invite `mysql>` affichée), quitter avec `exit` — cette commande sert uniquement à vérifier que la connexion fonctionne avant de continuer.

Le script SQL crée la base : voir [04-base-de-donnees.md](04-base-de-donnees.md) pour le détail. Depuis `C:\Boutique`, exécuter :

```bash
mysql -u root -p < database/schema.sql
```

La commande demande le mot de passe root. Une exécution réussie affiche `Schéma Boutique appliqué avec succès.` en fin de script, sans ligne `ERROR`. Ce script est rejouable sans risque (il peut être relancé à tout moment sans dupliquer de données ni écraser l'existant).

> Si `mysql` n'est pas reconnu comme commande, utiliser le chemin complet, par exemple :
> ```bash
> "C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p < database/schema.sql
> ```

---

## Étape 4 — Configurer l'application

```bash
cd C:\Boutique\backend
copy .env.example .env
```
*(sous Git Bash : `cp .env.example .env`)*

Ouvrir le fichier `backend/.env` créé et renseigner au minimum :
- `DB_PASSWORD` — le mot de passe root MySQL noté précédemment
- `JWT_SECRET` — une valeur unique à cette installation (voir [03-configuration.md](03-configuration.md) pour la générer)

Le détail de **chaque variable** du fichier est expliqué dans [03-configuration.md](03-configuration.md) — le lire avant de continuer si un doute existe sur une valeur.

---

## Étape 5 — Créer le compte administrateur et les données de démonstration

Toujours depuis `C:\Boutique\backend` :

```bash
npm run seed
```

Résultat attendu :
```
Connexion MySQL établie.
Compte admin créé : username=admin / password=admin123
Données de démonstration insérées (produits).
Terminé.
```

Ce script est **idempotent** : le relancer ne crée pas de doublons (il met simplement à jour le mot de passe admin si le compte existe déjà).

> **Sécurité** : le mot de passe `admin123` est un mot de passe par défaut connu de tous. Il doit être changé dès la première connexion — voir Étape 7.

---

## Étape 6 — Démarrer le serveur

```bash
npm start
```

Résultat attendu dans le terminal :
```
MySQL connecté avec succès.

╔══════════════════════════════════════╗
║   Boutique - Serveur démarré         ║
║   http://localhost:3005              ║
╚══════════════════════════════════════╝
```
(Le numéro de port affiché correspond à la valeur `PORT` définie dans `backend/.env`.)

Pour l'usage courant chez le client (garder le serveur actif en permanence, démarrage automatique, etc.), voir [05-demarrage-arret.md](05-demarrage-arret.md) — ne pas fermer ce terminal pour l'instant, l'étape suivante vérifie que tout fonctionne.

---

## Étape 7 — Vérification finale et sécurisation du compte admin

1. Ouvrir un navigateur sur le poste client à l'adresse affichée (ex. `http://localhost:3005`).
2. La page de connexion doit s'afficher avec le nom et les couleurs de la boutique par défaut.
3. Se connecter avec `admin` / `admin123`.
4. Aller dans **Utilisateurs** → cliquer sur le compte `admin` → **Modifier** → cocher **Changer le mot de passe** → saisir un nouveau mot de passe → **Enregistrer**.
5. Se déconnecter puis se reconnecter avec le nouveau mot de passe pour confirmer qu'il fonctionne.
6. (Optionnel) Aller dans **Statistiques** → section **Personnalisation de la boutique** → renseigner le nom réel du commerce et ses couleurs.

**Checklist de fin d'installation :**

- [ ] Les 4 scripts SQL ont été exécutés dans l'ordre sans erreur
- [ ] `backend/.env` contient le vrai mot de passe MySQL et un `JWT_SECRET` propre à cette installation
- [ ] Le serveur démarre sans erreur (`MySQL connecté avec succès.`)
- [ ] La connexion avec `admin` fonctionne dans le navigateur
- [ ] Le mot de passe admin par défaut a été changé
- [ ] Le nom/les couleurs de la boutique ont été personnalisés (optionnel mais recommandé)

L'installation est terminée. Pour la suite :
- Garder l'application démarrée en permanence → [05-demarrage-arret.md](05-demarrage-arret.md)
- Mettre en place des sauvegardes régulières → [06-sauvegarde-restauration.md](06-sauvegarde-restauration.md)
