# 5. Démarrage, arrêt et exécution permanente

## 5.1 Démarrer manuellement

Depuis le dossier `backend` :

```bash
npm start
```

Le terminal reste occupé tant que le serveur tourne — c'est normal, il affiche les logs en direct. Fermer le terminal, ou faire `Ctrl+C`, arrête le serveur.

**`npm start` (production, chez le client) vs `npm run dev` (développement uniquement)** :
- `npm start` lance `node server.js` — le serveur ne redémarre jamais tout seul.
- `npm run dev` lance `nodemon server.js` — le serveur redémarre automatiquement à chaque modification d'un fichier backend. **Ne pas utiliser cette commande chez un client** : elle est réservée au développement, elle consomme plus de ressources et redémarre inutilement si un fichier est modifié par erreur.

## 5.2 Vérifier que le serveur tourne

Une fois démarré, `http://localhost:<PORT>` (le port défini dans `backend/.env`) doit afficher la page de connexion dans un navigateur sur la même machine.

Pour vérifier en ligne de commande que quelque chose écoute sur le port :
```bash
netstat -ano | findstr :3005
```
*(remplacer `3005` par le `PORT` réellement configuré)*. Une ligne contenant `LISTENING` confirme que le serveur écoute.

## 5.3 Arrêter le serveur

Dans le terminal où `npm start` tourne : `Ctrl+C`.

Si le terminal a été fermé sans arrêter proprement le serveur (le processus continue de tourner en arrière-plan), le retrouver et l'arrêter :
```bash
netstat -ano | findstr :3005
```
Noter le PID (dernière colonne), puis :
```bash
taskkill /PID <le-PID-trouvé> /F
```

## 5.4 Redémarrer après une modification

Toute modification de `backend/.env` ou d'un fichier backend (`.js`) nécessite un redémarrage manuel pour être prise en compte : `Ctrl+C` puis `npm start` à nouveau. Les fichiers du dossier `frontend/` (HTML/CSS/JS) n'exigent pas de redémarrage du serveur — un simple rafraîchissement du navigateur (F5) suffit, puisqu'ils sont servis directement depuis le disque à chaque requête.

## 5.5 Garder l'application active en permanence chez le client

Sur le poste d'un client, l'application doit généralement tourner en continu (ou au moins pendant les heures d'ouverture) sans qu'un terminal reste visible à l'écran. Deux approches, de la plus simple à la plus robuste :

### Option A — Démarrage automatique à l'ouverture de session (le plus simple)

1. Créer un fichier `demarrer-boutique.bat` dans le dossier `backend` avec ce contenu :
   ```bat
   @echo off
   cd /d "%~dp0"
   npm start
   ```
2. Créer un raccourci vers ce fichier `.bat`.
3. Placer le raccourci dans le dossier de démarrage Windows : appuyer sur `Win+R`, taper `shell:startup`, valider, puis coller le raccourci dans le dossier qui s'ouvre.
4. Au prochain démarrage de session Windows, une fenêtre de terminal s'ouvre automatiquement et lance le serveur.

**Limite** : si l'utilisateur ferme cette fenêtre par erreur, le serveur s'arrête. Convient à un poste où un seul utilisateur technique gère la machine.

### Option B — Tâche planifiée Windows (recommandé, fenêtre masquée, redémarre après un plantage)

1. Ouvrir le **Planificateur de tâches** Windows (rechercher "Planificateur de tâches" dans le menu Démarrer).
2. **Créer une tâche** (pas "Créer une tâche de base", pour avoir accès à toutes les options) :
   - **Général** : nom `Boutique - Serveur`, cocher **"Exécuter avec les autorisations maximales"**.
   - **Déclencheurs** : nouveau déclencheur → **"Au démarrage de l'ordinateur"**.
   - **Actions** : nouvelle action → **Démarrer un programme** :
     - Programme/script : `npm.cmd`
     - Ajouter des arguments : `start`
     - Commencer dans : le chemin complet du dossier `backend` (ex. `C:\Boutique\backend`)
   - **Conditions** : décocher **"Ne démarrer la tâche que si l'ordinateur est branché sur secteur"** si c'est un ordinateur portable.
   - **Paramètres** : cocher **"Redémarrer si la tâche échoue"**, toutes les 1 minute, 3 tentatives.
3. Enregistrer, puis clic droit sur la tâche → **Exécuter** pour tester immédiatement sans attendre un redémarrage.
4. Vérifier avec l'étape 5.2 ci-dessus que le serveur écoute bien sur le port configuré.

Avec cette option, le serveur démarre automatiquement à chaque démarrage de Windows, sans fenêtre visible, et redémarre seul en cas d'arrêt inattendu.

### Option C — Gestionnaire de processus Node.js (`pm2`)

Pour une installation plus proche d'un usage serveur classique (redémarrage automatique en cas de crash, logs centralisés) :
```bash
npm install -g pm2
cd backend
pm2 start server.js --name boutique
pm2 save
pm2 startup
```
La dernière commande (`pm2 startup`) affiche une commande supplémentaire à copier-coller (spécifique à la machine) pour enregistrer `pm2` comme service au démarrage de Windows. Cette option demande une familiarité avec `pm2` — préférer l'Option B pour une installation standard chez un client sans suivi technique régulier.

### Option D — Servy (service Windows natif, recommandé pour ce déploiement)

[Servy](https://github.com/aelassas/servy) enregistre le serveur Node comme un vrai service Windows (comme MySQL) : démarrage **avant même l'ouverture de session**, aucune fenêtre visible, redémarrage automatique en cas de plantage (health check), logs dans des fichiers.

**Prérequis** : MySQL installé via le MySQL Installer officiel (il s'enregistre déjà comme service Windows en démarrage Automatique — rien à faire de ce côté), Node.js ≥18 et Servy installés sur le poste, `backend/.env` déjà rempli avec les vraies valeurs de production.

1. Copier le projet dans son dossier définitif chez le client (ex. `C:\Boutique`).
2. Dans `C:\Boutique\backend`, exécuter `npm install` puis appliquer le schéma (voir [04-base-de-donnees.md](04-base-de-donnees.md)).
3. Ouvrir un PowerShell **en tant qu'administrateur**, puis :
   ```powershell
   cd C:\Boutique\scripts
   .\servy-install-backend.ps1
   ```
   Le script détecte automatiquement `node.exe`, détecte le service Windows MySQL déjà installé (ex. `MySQL80`) et configure le service `BoutiqueServer` pour **dépendre de lui** (le serveur Node attend que MySQL soit démarré avant de se lancer), avec démarrage automatique, redémarrage automatique en cas de plantage, et logs dans `C:\Boutique\logs\out.log` / `err.log`.
4. Vérifier : `servy-cli status --name="BoutiqueServer"` doit afficher `Running`, et `http://localhost:<PORT>` doit répondre dans un navigateur.
5. Redémarrer l'ordinateur une fois pour confirmer que tout démarre seul, sans ouvrir de session.

**Pour désinstaller ou réinstaller** (ex. après un changement de port ou de chemin) :
```powershell
cd C:\Boutique\scripts
.\servy-uninstall-backend.ps1
```
puis relancer `servy-install-backend.ps1`.

**Attention** : ne pas cumuler cette option avec l'Option A ou B (raccourci de démarrage / tâche planifiée) — un seul mécanisme doit lancer le serveur, sinon deux instances tenteraient d'écouter sur le même port.

## 5.6 Accès depuis d'autres postes du même réseau local

Par défaut, le serveur écoute sur toutes les interfaces réseau de la machine, pas seulement `localhost`. Un autre poste du même réseau local (ex. une tablette à la caisse) peut donc accéder à l'application via l'adresse IP locale du poste serveur :

1. Trouver l'adresse IP locale du poste serveur : `ipconfig` (chercher la ligne "Adresse IPv4").
2. Depuis l'autre poste, ouvrir `http://<adresse-IP-du-serveur>:<PORT>` dans un navigateur.
3. Si l'accès ne fonctionne pas, vérifier le pare-feu Windows du poste serveur : autoriser les connexions entrantes sur le port configuré (`PORT` dans `.env`) pour le profil réseau concerné (privé de préférence).

Cette configuration reste **strictement locale** (même réseau Wi-Fi/Ethernet) : l'application n'est pas conçue pour être exposée sur internet.
