# 1. Prérequis

Ce document liste ce qui doit être installé sur le poste (ou serveur local) du client **avant** de commencer l'installation décrite dans [02-installation-nouveau-client.md](02-installation-nouveau-client.md).

## 1.1 Résumé

| Logiciel | Version minimale | Obligatoire | Rôle |
|----------|-------------------|-------------|------|
| Node.js  | 18.x ou supérieur | Oui | Fait tourner le serveur backend |
| npm      | 8.x (fourni avec Node.js) | Oui | Installe les dépendances du backend |
| MySQL Server | 8.0 ou supérieur | Oui | Stocke toutes les données de la boutique |
| Git      | 2.x | Non | Utile pour récupérer/mettre à jour le code, mais pas indispensable |

L'application fonctionne **entièrement en local** : aucune connexion internet n'est nécessaire une fois ces logiciels installés et l'application démarrée.

## 1.2 Node.js

**Vérifier si Node.js est déjà installé :**
```bash
node --version
```
Résultat attendu : `v18.x.x` ou supérieur (ex. `v20.11.0`). Si la commande est introuvable ou affiche une version inférieure à 18 :

1. Télécharger l'installeur **LTS** depuis https://nodejs.org
2. Lancer l'installeur. Sur Windows, cocher l'option **"Add to PATH"** si elle est proposée.
3. Fermer et rouvrir le terminal après l'installation (le PATH n'est pris en compte que dans un nouveau terminal).
4. Relancer `node --version` pour confirmer.

**Vérifier npm en même temps :**
```bash
npm --version
```
npm est installé automatiquement avec Node.js — si `node --version` fonctionne, `npm --version` doit fonctionner aussi.

## 1.3 MySQL Server

**Vérifier si MySQL est déjà installé :**
```bash
mysql --version
```
Résultat attendu : `mysql  Ver 8.x.x` (ou supérieur). Si la commande est introuvable, choisir l'une des options suivantes.

### Option A — MySQL Community Server (recommandé pour un serveur dédié)
1. Télécharger depuis https://dev.mysql.com/downloads/mysql/
2. Choisir **"MySQL Installer for Windows"**.
3. Pendant l'installation, **noter précisément le mot de passe root** défini — il sera nécessaire à chaque étape suivante.
4. Cocher **"Add MySQL to PATH"** si l'option est proposée.

### Option B — XAMPP (plus rapide pour un poste client unique)
1. Télécharger depuis https://www.apachefriends.org/fr/
2. Lancer le panneau de contrôle XAMPP et cliquer **"Start"** sur la ligne **MySQL**.
3. Le mot de passe root est **vide** par défaut avec XAMPP (à garder en tête pour l'étape de configuration).

### Option C — WampServer
1. Télécharger depuis https://www.wampserver.com/
2. Démarrer WampServer (icône dans la barre des tâches, elle doit devenir verte).
3. MySQL démarre automatiquement avec WampServer.

> **Peu importe l'option choisie**, ce qui compte pour la suite est de connaître : l'hôte (`localhost` dans presque tous les cas), le port (`3306` par défaut), l'utilisateur (`root` dans presque tous les cas) et le mot de passe root. Ces quatre informations seront saisies dans `backend/.env` à l'étape de configuration.

## 1.4 Git (optionnel)

Nécessaire uniquement si le code est récupéré par clonage plutôt que par copie d'une archive ZIP.

```bash
git --version
```
Si absent : télécharger depuis https://git-scm.com/, ou ignorer cette étape et récupérer le code sous forme d'archive `.zip`.

## 1.5 Terminal

- **Windows** : Invite de commandes (cmd), PowerShell, ou Git Bash conviennent tous.
- Recommandé : Windows Terminal ou le terminal intégré de VS Code, pour un historique de commandes plus confortable.

## 1.6 Checklist avant de passer à l'installation

Cocher chaque ligne avant de continuer :

- [ ] `node --version` affiche `v18.x.x` ou supérieur
- [ ] `npm --version` affiche une version
- [ ] `mysql --version` affiche `mysql  Ver 8.x.x` ou supérieur
- [ ] Le mot de passe root MySQL est connu et noté
- [ ] Le code de l'application est disponible (clone Git ou dossier décompressé) sur le poste du client

Une fois toutes les cases cochées, passer à [02-installation-nouveau-client.md](02-installation-nouveau-client.md).
