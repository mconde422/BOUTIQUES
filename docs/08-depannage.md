# 8. Dépannage

Chaque section suit le même format : **symptôme observé** → **cause** → **solution**. Chercher le symptôme le plus proche de ce qui est constaté.

---

## Le serveur affiche `Erreur connexion MySQL` et s'arrête

**Symptôme** : au lancement de `npm start`, le message `Boutique - Serveur démarré` s'affiche, puis quelques secondes plus tard : `Erreur connexion MySQL: ...` suivi de l'arrêt du processus.

**Cause la plus fréquente** : le service MySQL n'est pas démarré sur la machine.

**Solution** :
1. Vérifier l'état du service :
   ```bash
   sc query MySQL80
   ```
   *(le nom du service peut être `MySQL`, `MySQL80` ou différent selon l'installateur utilisé — voir [01-prerequis.md](01-prerequis.md) §1.3 pour les trois options possibles)*
2. Si l'état affiché n'est pas `RUNNING`, démarrer le service :
   - Panneau **Services** Windows (`Win+R` → `services.msc`) → trouver le service MySQL → clic droit → **Démarrer**.
   - Ou, dans un terminal **PowerShell ouvert en administrateur** : `Start-Service MySQL80`.
   - Avec XAMPP/WAMP : ouvrir le panneau de contrôle correspondant et démarrer MySQL depuis là.
3. Relancer `npm start`.

**Autre cause possible** : `DB_HOST`, `DB_PORT`, `DB_USER` ou `DB_PASSWORD` incorrects dans `backend/.env`. Le message d'erreur affiché après `Erreur connexion MySQL:` précise la cause exacte :
- `ECONNREFUSED` ou `connect ETIMEDOUT` → le service MySQL n'écoute pas à l'adresse/port indiqué (voir ci-dessus).
- `Access denied for user '...'@'localhost'` → `DB_USER` ou `DB_PASSWORD` incorrect. Revérifier ces deux valeurs dans `backend/.env` (voir [03-configuration.md](03-configuration.md) §3.1).
- `Unknown database 'boutique'` → `database/schema.sql` n'a pas encore été exécuté (voir [04-base-de-donnees.md](04-base-de-donnees.md)).

---

## `npm start` échoue avec `EADDRINUSE`

**Symptôme** : `Error: listen EADDRINUSE: address already in use :::3005` (ou un autre numéro de port).

**Cause** : un autre processus (souvent une instance précédente du serveur qui n'a pas été arrêtée proprement) occupe déjà ce port.

**Solution** :
```bash
netstat -ano | findstr :3005
```
Noter le PID affiché en dernière colonne, puis :
```bash
taskkill /PID <le-PID> /F
```
Relancer `npm start`. Si le problème persiste, choisir un autre port dans `backend/.env` (voir [03-configuration.md](03-configuration.md) §3.1) et redémarrer.

---

## La page de connexion s'affiche, mais se connecter échoue avec une erreur réseau / "Impossible de contacter le serveur"

**Cause la plus fréquente** : erreur CORS liée à un `PORT` mal configuré.

**Vérification** : ouvrir la console du navigateur (`F12` → onglet **Console**). Un message contenant `blocked by CORS policy` confirme cette cause.

**Solution** : dans `backend/.env`, s'assurer que `PORT` est **explicitement défini** (voir [03-configuration.md](03-configuration.md) §3.1 — cette variable sert à la fois à l'écoute du serveur et à l'autorisation CORS ; la laisser vide crée un décalage entre les deux). Redémarrer le serveur après correction.

---

## Après une connexion réussie, l'application redemande immédiatement de se reconnecter ("Session expirée")

**Cause probable** : `JWT_SECRET` a été modifié dans `backend/.env` et le serveur a été redémarré, alors que le navigateur a conservé un jeton de connexion signé avec l'ancienne valeur.

**Solution** : dans le navigateur, se déconnecter puis se reconnecter (ou vider le stockage local du site : `F12` → **Application** → **Local Storage** → supprimer `token` et `user`). Ce comportement est normal après un changement de `JWT_SECRET` — inévitable et sans conséquence sur les données.

**Autre cause possible** : l'horloge système du poste est fortement décalée (JWT vérifie une date d'expiration). Vérifier la date et l'heure de la machine.

---

## `mysqldump introuvable` en cliquant sur "Télécharger la sauvegarde"

**Cause** : `MYSQL_DUMP_PATH` dans `backend/.env` ne pointe pas vers un exécutable valide.

**Solution** : voir [03-configuration.md](03-configuration.md) §3.1. Tester le chemin directement dans un terminal :
```bash
"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqldump.exe" --version
```
Si cette commande fonctionne, copier exactement ce chemin dans `MYSQL_DUMP_PATH`, puis redémarrer le serveur (voir [05-demarrage-arret.md](05-demarrage-arret.md) §5.4).

---

## `mysql CLI introuvable` en restaurant une sauvegarde

Même cause et solution que ci-dessus, mais pour `MYSQL_CLI_PATH` et l'exécutable `mysql.exe`.

---

## Caractères accentués corrompus dans le terminal en exécutant un script SQL

**Symptôme** : en exécutant `mysql -u root -p < database/schema.sql` depuis Git Bash, des mots comme "Électricité" s'affichent `�lectricit�` dans le terminal.

**Cause** : problème d'affichage du client Git Bash uniquement — **les données stockées ne sont pas corrompues**. La base est créée avec l'encodage `utf8mb4`, correct de bout en bout.

**Vérification** (si un doute persiste) :
```bash
mysql -u root -p boutique -e "SELECT nom, HEX(nom) FROM categories_depenses;"
```
Comparer la valeur hexadécimale à l'encodage UTF-8 attendu du mot. Si elle correspond, les données sont intactes malgré l'affichage.

**Pour éviter l'affichage corrompu à l'avenir** : exécuter les scripts SQL depuis l'Invite de commandes (`cmd`) ou PowerShell plutôt que Git Bash, ou configurer l'encodage du terminal Git Bash sur UTF-8.

---

## Une page affiche des données visiblement obsolètes après une mise à jour

**Cause** : le navigateur a mis en cache un ancien fichier JavaScript ou CSS.

**Solution** : rafraîchissement forcé du navigateur, `Ctrl+F5` (ou `Ctrl+Maj+R`), sur la page concernée. L'application ne dispose pas de mise en cache applicative propre (pas de PWA) — un simple rechargement forcé du navigateur résout systématiquement ce cas.

---

## `npm install` échoue

**Cause la plus fréquente** : version de Node.js trop ancienne, ou coupure réseau pendant le téléchargement des paquets.

**Solution** :
1. Vérifier `node --version` (doit afficher 18.x ou supérieur — voir [01-prerequis.md](01-prerequis.md) §1.2).
2. Relancer `npm install` — une coupure réseau ponctuelle se résout souvent en réessayant.
3. Si l'erreur persiste, nettoyer le cache npm puis réessayer :
   ```bash
   npm cache clean --force
   npm install
   ```

---

## Aucune solution ci-dessus ne correspond

Recueillir avant de chercher plus loin :
1. Le message d'erreur exact, complet, depuis le terminal.
2. Le contenu de `backend/.env` **en masquant `DB_PASSWORD` et `JWT_SECRET`**.
3. Le résultat de `mysql -u root -p boutique -e "SHOW TABLES;"` (voir [04-base-de-donnees.md](04-base-de-donnees.md) §4.5) pour situer l'état de la base.

Ces trois éléments permettent de diagnostiquer la quasi-totalité des cas non couverts ici.
