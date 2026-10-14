# Tontine — historique complet, Prisma et Ledger réels

## Correction minimale

La reconstruction des migrations a révélé que Prisma recherchait `tontines.rotationMethod`, tandis que les migrations créent `rotation_method`. Le champ reçoit son mapping SQL correct ; aucune colonne n'est renommée et aucune migration historique n'est modifiée.

Les index déjà présents sur le bénéficiaire-part et l'expiration des décisions sont conservés explicitement dans le schéma Prisma. Aucun index ni contrainte existante n'est supprimé.

## Test reproductible

Après installation des dépendances et génération du client Prisma :

```sh
RUN_TONTINE_POSTGRES_TEST=1 RUN_PRISMA_HISTORY_POSTGRES_TEST=1 node --test --test-concurrency=2 tests/tontine-payout-postgres.test.mjs tests/prisma-history-postgres.test.mjs
```

Le nouveau test :

- démarre un cluster privé sans listener TCP et remplace explicitement les URL de base du processus de test ;
- déploie la chaîne complète (173 migrations au bilan du 14 octobre 2026), vérifie son historique puis répète le déploiement sans duplication ;
- lit quinze modèles Tontine avec le client Prisma généré et l'adaptateur PostgreSQL réels ;
- utilise LedgerService réel et les mêmes calculs/écritures que la distribution Tontine ;
- vérifie la distribution fictive de 15 000 XOF : 10 920 et 3 640 aux deux bénéficiaires, 300 de frais, 100 de commission et 40 de taxe ;
- vérifie un rollback après une comptabilisation effective, les soldes persistants, le rejeu idempotent et le refus d'une référence substituée ;
- ferme les connexions et supprime le cluster automatiquement.

Ce test ne lit jamais une base utilisateur ou de production. Les URL temporaires ne sont pas enregistrées dans le dépôt. Le test racine est ignoré explicitement sans opt-in ; la commande `test:tontine:postgres` active les deux tests PostgreSQL. Il faut régénérer Prisma après modification du schéma.

## Limites importantes

Les scénarios [HTTP standard](tontine-http-distribution-v1.md), [HTTP réduit](tontine-http-reduced-distribution-v1.md) et [HTTP report](tontine-http-deferred-round-v1.md) complètent maintenant ce test avec les guards, services, remboursement préalable et consentement de replan réels. Les bénéficiaires/collecte utilisés sont des comptes de test, pas des fonds réels. Le test mobile, les parts partagées HTTP et les autres cas financiers restent distincts.

Le diff initial de ce lot avait révélé des écarts globaux de noms SQL, defaults, relations fidélité et objets absents. Ils sont maintenant corrigés dans le [lot d'alignement global](prisma-global-alignment-v1.md), qui exige un diff vide sur base reconstruite et rejeu complet en shadow privée. Cette vérification complémentaire ne transforme pas le présent parcours en E2E HTTP/mobile ni en validation de production.

Aucun écran, document officiel, déploiement, migration utilisateur ou paiement réel n'est modifié ou exécuté.
