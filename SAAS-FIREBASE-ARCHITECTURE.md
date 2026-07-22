# Proposition d'architecture — Ma Boutique en SaaS multi-boutique (Firebase)

> Document de proposition, pas encore implémenté. Rien dans le code actuel n'est modifié par ce document. Rédigé à partir d'une lecture complète du code réel de ce dépôt (schéma SQL, services, contrôleurs, frontend), pas d'une description générique d'application de gestion.

## Avant-propos — un point d'honnêteté architecturale à trancher avant tout le reste

Deux exigences de la demande sont en tension directe, et un bon architecte doit le dire avant de proposer quoi que ce soit :

- **"Aucun calcul métier ne doit être modifié, aucun workflow ne doit être cassé"** — l'application actuelle applique cette garantie via des **transactions SQL avec verrous `FOR UPDATE`** : par exemple, `venteService.js` verrouille la ligne de stock, vérifie la quantité disponible, décrémente, insère la vente, tout dans une seule transaction atomique. Si deux caissiers vendent la dernière unité en même temps, la base MySQL garantit qu'un seul y arrive. Ce même mécanisme protège `empruntService`, `ravitaillementService`, `recouvrementService`.
- **"Mode hors ligne obligatoire avec Firestore"** — le SDK offline de Firestore fonctionne en écriture **optimiste locale** : un client hors ligne écrit dans son cache IndexedDB immédiatement, sans savoir si le document a changé ailleurs, et la synchronisation ne se fait qu'au retour du réseau. **Il n'existe aucun verrou pessimiste possible contre un client déconnecté** — c'est une limite du modèle, pas un détail d'implémentation.

Conséquence concrète : deux vendeurs sur deux téléphones différents, tous les deux hors ligne, peuvent chacun vendre la dernière unité d'un produit. Le stock deviendra négatif après synchronisation dans ce cas précis. Ce n'est pas un bug de mon architecture, c'est une propriété physique du offline-first. La bonne réponse n'est pas de prétendre que "rien ne change" mais de **documenter la règle de gestion du conflit** (section 7) : on ne bloque jamais une vente créée hors ligne, on la laisse passer, et le stock peut temporairement diverger — exactement comme aujourd'hui le recouvrement satellite tolère déjà un stock négatif (`stockMagasinModel.adjustAllowNegative`, décision déjà actée dans ce projet). C'est en fait cohérent avec une décision métier déjà prise ailleurs dans l'application.

Le reste de ce document est écrit dans cet esprit : préserver le comportement observable pour l'utilisateur (mêmes écrans, mêmes calculs, mêmes règles de blocage visibles), tout en étant honnête sur ce que le offline change structurellement en coulisses.

---

## 1. Analyse de l'architecture actuelle

Constat basé sur la lecture réelle du dépôt (pas une supposition) :

**Backend** — Node.js/Express, couches strictes `routes → validate (Zod ou express-validator) → controller → service (transactions SQL) → model (requêtes SQL)`. Une seule base MySQL `boutique`, schéma unique `database/schema.sql` (idempotent, pas d'outil de migration séparé). Authentification par **session cookie** (`express-session` + `session-file-store`, `httpOnly`/`sameSite=strict`), pas de JWT malgré ce qu'indique la documentation actuelle (à corriger indépendamment de ce projet). Rôles `ADMIN`/`EMPLOYE` via `middlewares/role.js`.

**Modèle métier déjà en place** (à préserver à l'identique) :
- **Magasins** : une "boutique principale" (id figé, stock temps réel avec double pool gros/détail dérivé — cartons pleins + carton entamé) et des **magasins satellites** (un seul pool de stock, pas de caisse temps réel, valorisés via `valeur_actuelle`).
- **Ravitaillement** : transfert principale → satellite, gros ou détail au choix, prix figés au moment du transfert, annulable symétriquement.
- **Recouvrement** : tournée d'encaissement du satellite, quantité déduite du montant recouvré (arrondi), tolère un stock négatif (aucune vérification bloquante).
- **Ventes** : transactions + lignes, mode gros/détail, rabais par ligne ou global avec répartition proportionnelle, plancher = coût d'achat converti selon le mode.
- **Emprunts** (crédit client), **retours clients** (garantie), **retours magasin→principale**, **contrôle physique** (purement informatif), **fournisseurs/achats**, **dépenses**, **recettes/bénéfice**, **tableau de bord**, **utilisateurs**, **configuration boutique** (branding), **sauvegarde/restauration** (`mysqldump`).
- **Frontend** : modules ES vanilla, une paire HTML/JS par page, wrapper `api.js` (fetch + cookies), PWA avec service worker network-first — mais **aucune donnée n'est aujourd'hui stockée hors ligne**, seul le shell applicatif est mis en cache.

**Ce qui n'existe pas du tout aujourd'hui** : aucune notion de tenant/client payant, une seule base = une seule entreprise, aucune dépendance Firebase, aucune queue de synchronisation offline pour les données métier, aucun système d'abonnement.

C'est ce dernier point qui définit tout le travail à faire : il ne s'agit pas d'ajouter une fonctionnalité, il s'agit d'ajouter une **dimension entière** (le tenant) au-dessus d'un modèle métier qui n'a jamais eu besoin d'en connaître l'existence.

---

## 2. Nouvelle architecture SaaS

### Décision structurante n°1 — ce qu'est un "tenant"

Le mot **"boutique"** est déjà pris dans le code actuel (`boutique_config`, nom de la base). Pour éviter toute confusion dans la suite du document :

- **Tenant = "Compte client"** : une entreprise qui paie l'abonnement. Un tenant contient **exactement** la hiérarchie qui existe déjà aujourd'hui : une boutique principale + ses magasins satellites, ses utilisateurs, ses produits, etc.
- **Magasin** garde son sens actuel (un point de vente à l'intérieur d'un tenant).

Un tenant = une installation actuelle complète (ce qui tourne aujourd'hui chez un client). La SaaS-isation ne touche pas à la structure interne (principale/satellites) — elle ajoute une frontière étanche **au-dessus**.

### Schéma général

```
Firebase Hosting (frontend statique — mêmes fichiers HTML/CSS/JS, inchangés)
        │
        ▼
Firebase Authentication (identité) ──── custom claims { tenantId, role }
        │
        ▼
Firestore (source de vérité + cache offline local sur chaque poste/téléphone)
        │
        ├──► Cloud Functions (déclenchées sur écriture) :
        │        - recalcule les agrégats (tableau de bord, recettes, situation des magasins)
        │        - vérifie l'abonnement à chaque requête sensible
        │        - réconcilie les écritures offline (double-vente, etc.)
        │
        ├──► Cloud Scheduler (tâche quotidienne) : expiration des abonnements
        │
        └──► Cloud Storage : exports de sauvegarde, pièces jointes futures

Firestore Security Rules : isolation stricte par tenantId + rôle (couche 8)
```

**Ce qui disparaît** : Express, MySQL, `express-session`, `mysqldump`.
**Ce qui est conservé à l'identique** : chaque règle de calcul de `venteService.js`, `empruntService.js`, `ravitaillementService.js`, `recouvrementService.js`, `produitService.js`, `statsService.js`, `recetteService.js`, `situationMagasinsService.js` — portées telles quelles vers des Cloud Functions ou des règles de sécurité/validation côté client, pas réécrites "à l'esprit".

---

## 3-4. Structure Firestore complète et structure des collections

Modèle recommandé : **sous-collections imbriquées sous `/tenants/{tenantId}/`**, plutôt qu'un simple champ `tenantId` sur des collections plates. Raison : avec des sous-collections, une seule ligne de règle de sécurité (`request.auth.token.tenantId == tenantId`) protège tout le sous-arbre — l'isolation devient quasiment impossible à contourner par erreur. Le prix à payer : les vues transverses (facturation, support) doivent utiliser des **collection group queries** (`db.collectionGroup('produits')`), ce qui est un détail d'implémentation mineur face au gain de sécurité.

```
/tenants/{tenantId}                          — doc racine : nom, plan, dateDebutAbonnement,
                                                dateFinAbonnement, statutAbonnement, devise,
                                                branding { nomAffiche, couleurPrimaire, ... }
  /users/{uid}                               — role (ADMIN|EMPLOYE), nom, email, magasinsAutorises[]
  /magasins/{magasinId}                      — nom, estPrincipale, valeurInitiale, valeurActuelle,
                                                responsableNom, responsableTelephone, isActive
    /responsablesHistorique/{id}
  /categories/{categorieId}
  /categoriesDepenses/{id}
  /fournisseurs/{fournisseurId}
  /produits/{produitId}                      — nom, categorieId, prixVenteGros, prixVenteDetail,
                                                prixAchat, unitesParGros, stockMinimum, dateExpiration,
                                                fournisseurId, dureeGarantieJours, isDeleted
  /stockMagasin/{magasinId}_{produitId}       — quantite, quantiteGros, unitesEntamees
  /mouvementsStock/{id}                       — append-only (type, delta, magasinId, produitId, motif)
  /transactions/{id}                          — en-tête vente (numeroTicket, total, vendeurId)
    /lignes/{id}                              — produitId, quantite, modeVente, prixUnitaire, prixTotal
  /retours/{id}
  /emprunts/{id}
    /lignes/{id}
  /commandesFournisseur/{id}
    /lignes/{id}
  /depenses/{id}
  /ravitaillements/{id}
    /lignes/{id}                              — inclut modeVente (gros/détail, feature déjà livrée)
  /recouvrements/{id}
    /lignes/{id}
  /demandesRavitaillement/{id}
  /retoursMagasin/{id}
    /lignes/{id}
  /controlesPhysiques/{id}
    /lignes/{id}
  /agregats/dashboard                         — document unique, recalculé par Cloud Function
  /agregats/situationMagasins                 — idem
  /backups/{id}                               — métadonnées (date, taille, référence Cloud Storage)
```

**Points de conception importants, hérités directement du schéma SQL réel :**
- `stockMagasin` reste une entité distincte par `(magasinId, produitId)`, exactement comme la table `stock_magasin` aujourd'hui — c'est ce qui porte le modèle gros/détail dérivé (cartons pleins + carton entamé) déjà construit.
- Les lignes figées (`prix_achat_fige`, `prix_vente_fige`, `unites_par_gros_fige` sur `ravitaillement_lignes`/`recouvrement_lignes`) sont **conservées telles quelles** comme champs figés au moment de l'écriture du document — c'est déjà le bon pattern pour un modèle document, rien à changer.
- Les agrégats (tableau de bord, recettes, situation des magasins) qui sont aujourd'hui des requêtes SQL `SUM`/`JOIN` à la volée deviennent des **documents pré-calculés**, maintenus par des Cloud Functions déclenchées sur chaque écriture pertinente (`onCreate` transaction, `onWrite` dépense, etc.). C'est le changement le plus structurant : Firestore n'a pas d'agrégation serveur à la volée comparable à SQL.

---

## 5. Gestion des utilisateurs

- Firebase Authentication porte l'identité (email/mot de passe, éventuellement téléphone pour un marché où le SMS est plus fiable que l'email).
- À la création d'un utilisateur, une **Cloud Function** pose des **custom claims** `{ tenantId, role }` sur le token Firebase — c'est ce qui permet aux règles de sécurité Firestore de vérifier l'appartenance au tenant sans lecture supplémentaire.
- Les rôles `ADMIN`/`EMPLOYE` et la restriction "un employé ne voit que ses propres ventes" (déjà existante dans `retourModel.getAll({ createdBy })` etc.) sont conservés à l'identique — simplement exprimés en règles Firestore + filtres de requête au lieu de clauses SQL `WHERE`.
- Un utilisateur ne peut appartenir qu'à **un seul tenant** (cohérent avec le modèle actuel où un compte = une installation).

## 6. Gestion des abonnements

Champs sur `/tenants/{tenantId}` : `plan` (`BASIC`|`PRO`), `dateDebutAbonnement`, `dateFinAbonnement`, `statutAbonnement` (`ACTIF`|`GRACE`|`EXPIRE`).

- **Vérification à la connexion** : au login, avant d'ouvrir l'application, une lecture du doc tenant (mise en cache par le SDK, donc rapide même en 3G) déclenche le blocage ou l'avertissement.
- **Avertissement avant expiration** : bandeau non bloquant dès J-7 (configurable), basé sur `dateFinAbonnement`.
- **Blocage après expiration** : une **Cloud Function planifiée quotidienne** (Cloud Scheduler) passe `statutAbonnement` à `EXPIRE` pour les tenants dépassés, avec une **période de grâce** (ex. 3 jours) où l'accès reste en lecture seule (consultation des données, aucune nouvelle vente) avant blocage total — recommandé pour éviter qu'un commerçant perde une vente en cours au milieu d'une transaction pour un renouvellement en retard de quelques heures.
- Le blocage réel est appliqué **des deux côtés** : dans les Security Rules (refus d'écriture si `statutAbonnement == 'EXPIRE'`) et dans l'UI (redirection vers un écran de renouvellement) — ne jamais compter uniquement sur le frontend.
- Paiement : non demandé explicitement dans la liste des livrables, mais à prévoir en phase ultérieure (Mobile Money étant le moyen de paiement réaliste pour ce marché — Firebase n'a pas d'intégration native, il faudra un fournisseur tiers + Cloud Function webhook).

## 7. Gestion offline (obligatoire)

- SDK Firestore Web/Mobile avec cache persistant (`persistentLocalCache` avec `persistentMultipleTabManager` si plusieurs onglets sur un même poste) — stockage IndexedDB.
- Opérations garanties hors ligne : lecture des données déjà synchronisées, création de ventes/dépenses/mouvements de stock/clients/fournisseurs (correspond exactement à la liste demandée). Chaque écriture passe par le SDK client directement vers Firestore (pas via une API intermédiaire), c'est la seule façon d'obtenir le comportement offline.
- **Ce que le offline ne peut pas faire** : exécuter une Cloud Function (elles ne tournent que côté serveur, donc uniquement quand la connexion revient), ni garantir un verrou pessimiste contre un autre appareil déconnecté (voir avant-propos).
- **Règle de gestion documentée pour les conflits de stock** : une vente créée hors ligne n'est **jamais rejetée après coup**. Si le stock devient négatif après synchronisation de plusieurs ventes concurrentes, une Cloud Function de réconciliation détecte l'écart et crée une **alerte "stock à vérifier"** visible dans le tableau de bord (nouvel encart, cohérent avec les alertes déjà existantes) — exactement le même traitement que le recouvrement satellite applique déjà aujourd'hui à un stock négatif.

## 8. Synchronisation

- **Création hors ligne** : le SDK assigne un ID de document local, la lecture immédiate voit la donnée (UI cohérente), l'écriture réelle part au retour réseau — comportement natif du SDK, rien à coder.
- **Modification/suppression hors ligne** : idem, avec la même règle : dernière écriture gagnante par **document** (pas par champ) sauf sur les compteurs de stock, qui doivent utiliser `FieldValue.increment()` plutôt qu'une réécriture de valeur absolue — **incrément atomique**, seule façon de fusionner correctement deux décréments de stock survenus hors ligne sur deux appareils différents.
- **Prévention des doublons** : chaque document créé côté client porte un ID généré côté client (UUID) au lieu d'un ID auto-incrémenté serveur — un retry réseau réécrit le même document au lieu d'en créer un second (idempotence naturelle).
- **Conflits de données** : documentés dans un tableau dédié à livrer avant le développement (quel champ gagne, quel champ s'additionne) — ébauche : stock → incrément atomique ; statut d'un emprunt/ravitaillement → dernière écriture serveur fait foi, un Cloud Function rejoue la validation métier (ex. un ravitaillement ne peut pas être annulé deux fois) et journalise un rejet visible si la règle est violée après coup.

## 9. Sécurité

Extrait représentatif de règles Firestore (isolation stricte + rôles) :

```
match /tenants/{tenantId} {
  allow read: if request.auth.token.tenantId == tenantId;
  allow write: if request.auth.token.tenantId == tenantId
               && request.auth.token.role == 'ADMIN';

  match /produits/{produitId} {
    allow read: if request.auth.token.tenantId == tenantId;
    allow write: if request.auth.token.tenantId == tenantId
                 && request.auth.token.role == 'ADMIN'
                 && get(/databases/$(database)/documents/tenants/$(tenantId)).data.statutAbonnement != 'EXPIRE';
  }

  match /transactions/{id} {
    allow create: if request.auth.token.tenantId == tenantId; // ADMIN et EMPLOYE peuvent vendre
    allow read: if request.auth.token.tenantId == tenantId
                && (request.auth.token.role == 'ADMIN'
                    || resource.data.vendeurId == request.auth.uid); // un employé ne voit que ses ventes
  }
}
```

Principes : refus par défaut (aucune règle ouverte), toute vérification de rôle lit le **custom claim du token** (jamais un champ Firestore modifiable par le client), le champ `tenantId` n'est jamais accepté depuis le client — il est toujours dérivé du token, jamais du payload envoyé.

## 10. Plan de migration MySQL → Firestore

1. **Export** : réutiliser le mécanisme de sauvegarde existant (`backupService.js`) pour un dump complet, plus un export JSON structuré par table (script Node.js dédié, un tenant = un export).
2. **Script de transformation** : un script Node.js unique lit chaque table MySQL et écrit les documents Firestore correspondants, en conservant les ID SQL actuels comme ID de document (traçabilité totale, zéro re-mapping de clé étrangère).
3. **Vérification par les nombres** : après import, comparer des totaux de contrôle (nombre de lignes par collection, somme des `prix_total` des ventes, somme des `valeur_actuelle` des magasins) entre MySQL et Firestore — écart = migration rejouée, jamais corrigée à la main.
4. **Fenêtre de bascule** : geler les écritures MySQL (mode maintenance), exporter, importer, vérifier, basculer le DNS/l'accès vers la version Firebase. Le mode local MySQL reste disponible en lecture seule quelques semaines comme filet de sécurité.
5. **Un tenant à la fois** pour les premiers clients migrés (pas de big bang), pour absorber les surprises sur un périmètre réduit.

## 11. Plan de déploiement

- **Firebase Hosting** pour le frontend (fichiers statiques déjà présents dans `frontend/`, aucune modification de structure nécessaire).
- **Cloud Functions** (Node.js, région proche du marché cible pour la latence) pour : agrégats, vérification d'abonnement, réconciliation offline, export de sauvegarde.
- **Environnements séparés** : projet Firebase de développement/test distinct du projet de production, dès le premier jour (évite qu'un test touche des données réelles).
- **Déploiement progressif** : Firebase Hosting supporte le déploiement par canal de prévisualisation — utile pour valider un changement avant `production`.

## 12. Liste des modifications de code

À anticiper, sans toucher à l'apparence ni aux règles métier :

- Remplacer `backend/middlewares/auth.js` (session) par une vérification de token Firebase ID.
- Remplacer chaque `models/*.js` (requêtes SQL) par des appels Firestore SDK (lecture) ou des Cloud Functions (écriture avec logique transactionnelle).
- `frontend/js/api.js` (wrapper fetch REST) devient un module d'accès Firestore direct + une file d'attente offline explicite pour les écritures critiques.
- Nouveau module `frontend/js/firebase.js` (initialisation SDK, config par variable d'environnement de build).
- Nouveau module de garde d'abonnement (vérifie `statutAbonnement` à chaque montage de page, avant `requireAuth()` existant).
- `service-worker.js` : conserver le cache de l'app shell, ajouter la gestion du SDK offline Firestore (compatible, pas de conflit).
- Les fichiers HTML/CSS et la logique d'affichage (formatage, tableaux, modales) ne changent pas.

## 13. Risques

| Risque | Impact | Mitigation |
|---|---|---|
| Cohérence du stock affaiblie hors ligne (voir avant-propos) | Stock négatif possible après double-vente offline | Toléré et détecté (alerte), jamais bloquant — cohérent avec une décision déjà prise pour le recouvrement satellite |
| Agrégations SQL (`SUM`/`JOIN`) sans équivalent Firestore natif | Tableau de bord/recettes plus complexes à maintenir | Documents d'agrégats pré-calculés par Cloud Functions, à tester rigoureusement |
| Règles de sécurité mal écrites | Fuite de données entre tenants — risque le plus grave du projet | Sous-collections `/tenants/{id}/...` (isolation par construction) + suite de tests des règles (`@firebase/rules-unit-testing`) avant toute mise en production |
| Limite de 1 Mo par document, 500 documents par transaction | Rare avec ce volume de données, mais à surveiller pour un très gros historique de mouvements de stock | Pagination par sous-collection datée si un tenant devient très volumineux |
| Dépendance à un unique fournisseur (Google/Firebase) | Coût ou conditions qui évoluent, migration future coûteuse | Accepté consciemment — c'est le prix du offline-first "clé en main" demandé |
| Courbe d'apprentissage de l'équipe sur un modèle document après des années de SQL | Ralentissement du développement au démarrage | Un POC ciblé sur le module Ventes seul avant de généraliser (section 14) |

## 14. Estimation des coûts Firebase

**À titre indicatif** — les tarifs Firebase évoluent, à reconfirmer sur la grille officielle au moment du chiffrage final. Ordre de grandeur pour un plan Blaze, hypothèse d'un petit réseau de boutiques (quelques dizaines de tenants, quelques centaines de transactions/jour au total) :

- **Firestore** : facturé au nombre de lectures/écritures/suppressions et au stockage. Un tableau de bord qui s'abonne à des documents en temps réel évite de re-lire à chaque affichage (le SDK sert depuis le cache local tant que rien ne change) — c'est justement ce qui rend Firestore raisonnable ici. Ordre de grandeur pour ce volume : quelques dizaines d'euros/mois.
- **Cloud Functions** : facturées à l'invocation + au temps de calcul — les fonctions d'agrégation étant courtes et déclenchées seulement sur écriture (pas de polling), coût marginal.
- **Firebase Authentication** : gratuit jusqu'à un volume d'utilisateurs actifs largement suffisant pour ce cas d'usage.
- **Cloud Storage** (sauvegardes/exports) : quelques euros/mois selon la rétention choisie.
- **Firebase Hosting** : gratuit ou quasi gratuit pour ce volume de trafic statique.

Globalement, pour la taille de projet décrite, un budget mensuel Firebase de l'ordre de **quelques dizaines à une centaine d'euros** est un point de départ réaliste, à valider avec un suivi réel des premières semaines (Firebase fournit un tableau de bord de coût détaillé par service).

## 15. Roadmap complète

| Phase | Contenu | Sortie |
|---|---|---|
| 0 — Cadrage | Valider ce document, choisir la structure exacte des règles de sécurité, créer les projets Firebase (dev/prod) | Projets Firebase prêts |
| 1 — POC ciblé | Porter **un seul module** (Ventes) en Firestore + offline, sur un tenant de test, sans toucher au reste de l'app | Preuve que le modèle offline/agrégats fonctionne avant de généraliser |
| 2 — Authentification | Bascule Firebase Auth + custom claims, en parallèle de la session actuelle (les deux coexistent le temps de la transition) | Connexion Firebase opérationnelle |
| 3 — Schéma Firestore + règles de sécurité | Écrire toutes les collections (section 3-4), écrire et tester les règles (section 9) | Suite de tests des règles verte |
| 4 — Portage des modules restants | Un module à la fois (Stock, Emprunts, Ravitaillement, Recouvrement, Dépenses, Fournisseurs...), chacun avec son offline propre | Parité fonctionnelle complète |
| 5 — Agrégats & rapports | Cloud Functions de recalcul (tableau de bord, recettes, situation des magasins) | Rapports identiques à l'existant |
| 6 — Abonnements | Champs tenant, garde d'accès, Cloud Function d'expiration planifiée | Blocage/avertissement fonctionnels |
| 7 — Migration des données réelles | Export MySQL → transformation → import Firestore → vérification par les nombres (section 10) | Un premier tenant réel basculé |
| 8 — Bascule progressive | Un tenant à la fois, ancien système MySQL en lecture seule de secours | Tous les tenants migrés |
| 9 — Décommissionnement | Arrêt de MySQL une fois la période de filet de sécurité passée | Infrastructure 100% Firebase |

---

*Document de proposition — aucune implémentation n'a été commencée. Prêt à servir de base de discussion avant de lancer la phase 0.*
