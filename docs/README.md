# Documentation — Ma Boutique

Cette documentation couvre le déploiement et l'installation de l'application **chez un client** (une installation locale, par poste ou par site). Chaque fichier traite un seul sujet, dans l'ordre où vous en aurez besoin lors d'une installation réelle.

## Sommaire

| # | Fichier | Contenu |
|---|---------|---------|
| 1 | [01-prerequis.md](01-prerequis.md) | Logiciels requis sur le poste du client et comment vérifier qu'ils sont installés |
| 2 | [02-installation-nouveau-client.md](02-installation-nouveau-client.md) | Procédure complète, étape par étape, pour installer l'application chez un nouveau client (checklist du premier déploiement) |
| 3 | [03-configuration.md](03-configuration.md) | Explication précise de chaque variable de `backend/.env` |
| 4 | [04-base-de-donnees.md](04-base-de-donnees.md) | Ordre exact des scripts SQL à exécuter et rôle de chacun |
| 5 | [05-demarrage-arret.md](05-demarrage-arret.md) | Démarrer, arrêter, garder l'application active en permanence sur le poste client |
| 6 | [06-sauvegarde-restauration.md](06-sauvegarde-restauration.md) | Sauvegarder et restaurer les données d'un client |
| 7 | [07-mise-a-jour-client.md](07-mise-a-jour-client.md) | Mettre à jour un client déjà installé vers une nouvelle version de l'application |
| 8 | [08-depannage.md](08-depannage.md) | Solutions aux erreurs les plus fréquentes rencontrées en déploiement |

## Comment utiliser cette documentation

- **Nouveau client (première installation)** : suivez les fichiers 1 → 2 → 5 dans l'ordre. Le fichier 2 renvoie vers le 3 et le 4 au bon moment.
- **Client existant à mettre à jour** : allez directement au fichier 7.
- **Problème en cours d'utilisation** : allez directement au fichier 8.

## Portée de cette documentation

Cette documentation décrit le déploiement **réel et actuel** de l'application (Node.js/Express + MySQL, authentification par jeton JWT, aucune dépendance internet requise en fonctionnement). Elle ne décrit pas d'architecture hypothétique ou future — uniquement ce qui existe et fonctionne dans le dépôt à ce jour.

Pour la logique métier interne (conventions de code, pièges connus pour les développeurs), voir [CLAUDE.md](../CLAUDE.md) à la racine du dépôt. Cette documentation-ci s'adresse à la personne qui **installe et exploite** l'application chez un client, pas à celle qui modifie le code.
