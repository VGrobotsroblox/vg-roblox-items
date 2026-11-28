# Préparation de la version 10 — panneau admin

## Accès prévu après publication

- Site public : https://vg-roblox-items.onrender.com
- Panneau admin : https://vg-roblox-items.onrender.com/admin

Le panneau est servi par le même service Render que le site public. Tant que la branche n’est pas fusionnée dans `main`, le panneau n’est pas disponible sur le site en ligne.

## Variables Render obligatoires

Dans Render, ouvrir le service `vg-roblox-items`, puis **Environment** et configurer :

| Variable | Règle |
|---|---|
| `ADMIN_USERNAME` | Identifiant unique du compte créateur |
| `ADMIN_PASSWORD` | Mot de passe d’au moins 12 caractères |
| `ADMIN_ACCESS_CODE` | Code numérique de 6 chiffres |
| `ADMIN2_USERNAME` | Identifiant différent pour le sous-chef |
| `ADMIN2_PASSWORD` | Mot de passe d’au moins 12 caractères |
| `ADMIN2_ACCESS_CODE` | Code numérique de 6 chiffres |
| `SESSION_SECRET` | Secret aléatoire d’au moins 32 caractères |

Le premier compte reçoit le rôle **creator** et le second le rôle **deputy**. Les deux identifiants doivent être différents. Ne jamais placer ces valeurs dans le dépôt Git, dans une issue ou dans une conversation.

Pour générer un secret de session localement : `openssl rand -base64 48`. Coller le résultat directement dans la variable Render.

## Fonctions incluses

- Connexion avec cookie HTTP-only, HTTPS, SameSite strict et limitation des tentatives.
- Rôles créateur et sous-chef, contrôlés aussi côté serveur.
- Consultation du catalogue Roblox, masquage administratif et notes internes.
- Ajout, modification, suppression et vérification des événements.
- Gestion des jeux et des codes de jeux, avec statuts « Répertorié actif », « À vérifier » et « Expiré ».
- Traitement des signalements et suivi des tâches.
- Contrôle intégral du catalogue, des événements, des jeux et des codes.
- La liste publique des codes est alimentée par le référentiel utilisé par l’administration.

## Limite importante : stockage

Le service Render est sur le plan gratuit sans disque persistant ni base de données connectée. Les modifications faites dans l’administration sont stockées en mémoire et peuvent être perdues lors d’un redémarrage ou d’un déploiement. Les 16 codes initiaux sont réinstallés depuis le code, mais les ajouts, modifications, notes, masquages, tâches et événements créés en direct ne sont pas garantis après redémarrage.

Ne pas considérer les données administratives comme permanentes tant qu’un stockage persistant n’a pas été choisi et configuré. Aucun service payant n’a été créé pour cette préparation.

## Tests

Le workflow GitHub Actions exécute :
- vérification de syntaxe des scripts JavaScript intégrés et du serveur ;
- vérifications statiques des routes, rôles, codes et branchements ;
- tests d’intégration de connexion, rôles, catalogue, tâches, événements, signalements, jeux, codes, audit et déconnexion.

## Publication

Cette branche et la demande de fusion restent en brouillon. Ne pas fusionner et ne pas déclencher de déploiement Render avant l’autorisation explicite du propriétaire du site.
