# Réinitialisation de la base de données et du tableau de bord

Procédure pour repartir d'une base de données vierge (aucun produit, aucune vente,
un seul compte administrateur) et vérifier que le tableau de bord reflète bien cet état.

## Prérequis

- MySQL accessible localement (`mysql` dans le PATH, ou configuré via `backend/.env`).
- `backend/.env` renseigné (copié depuis `backend/.env.example`), notamment `DB_NAME`,
  `DB_USER`, `DB_PASSWORD`.
- Le serveur backend peut rester démarré pendant toute la procédure.

## 1. Réinitialiser la base de données

PowerShell (remplacer `<DB_USER>` / `<DB_PASSWORD>` / `<DB_NAME>` par les valeurs de `backend/.env`) :

```powershell
$env:MYSQL_PWD = "<DB_PASSWORD>"
mysql -u <DB_USER> -e "DROP DATABASE IF EXISTS <DB_NAME>; CREATE DATABASE <DB_NAME> CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
Get-Content database/schema.sql | mysql -u <DB_USER> <DB_NAME>
```

`schema.sql` est idempotent (peut être rejoué plusieurs fois sans erreur) : cette
dernière commande peut aussi servir à simplement vérifier/mettre à jour une base
existante, sans passer par le DROP/CREATE ci-dessus.

## 2. Recréer le compte administrateur

Depuis la racine du projet :

```bash
node database/seed.js
```

Crée (ou met à jour) le compte :
- Username : `admin`
- Password : `admin224`

Ce script ne crée aucune donnée applicative (produits, magasins, ventes...) — seul
le compte admin est (re)créé. La "Boutique principale" (magasin id=1) est recréée
automatiquement par `schema.sql`.

## 3. Vérifier le tableau de bord

Le tableau de bord n'a pas d'état propre à réinitialiser : il est entièrement
recalculé à partir du contenu de la base à chaque chargement. Après les étapes 1-2 :

1. Se (re)connecter sur `/pages/login.html` avec `admin` / `admin224` (les sessions
   précédentes sont invalidées, la table `users` ayant été recréée).
2. Ouvrir `dashboard.html` : tous les compteurs (ventes du jour/du mois, bénéfice,
   alertes stock, magasins en déficit de valeur) doivent afficher 0 / des états
   vides, sans erreur dans la console du navigateur.

## Résultat attendu

- 1 utilisateur (`admin`)
- 0 produit
- 1 magasin ("Boutique principale")
- `boutique_config` remise aux valeurs par défaut ("Ma Boutique", couleurs par défaut)
