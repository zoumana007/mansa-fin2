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
- déploie les 172 migrations existantes, vérifie leur historique puis répète le déploiement sans duplication ;
- lit quinze modèles Tontine avec le client Prisma généré et l'adaptateur PostgreSQL réels ;
- utilise LedgerService réel et les mêmes calculs/écritures que la distribution Tontine ;
- vérifie la distribution fictive de 15 000 XOF : 10 920 et 3 640 aux deux bénéficiaires, 300 de frais, 100 de commission et 40 de taxe ;
- vérifie un rollback après une comptabilisation effective, les soldes persistants, le rejeu idempotent et le refus d'une référence substituée ;
- ferme les connexions et supprime le cluster automatiquement.

Ce test ne lit jamais une base utilisateur ou de production. Les URL temporaires ne sont pas enregistrées dans le dépôt. Le test racine est ignoré explicitement sans opt-in ; la commande `test:tontine:postgres` active les deux tests PostgreSQL. Il faut régénérer Prisma après modification du schéma.

## Limites importantes

Ce n'est pas encore un E2E HTTP authentifié du règlement réduit : préparation, rôles, MFA, deux revues, consentement, notifications et reçus ne sont pas exercés ensemble dans ce test. Les bénéficiaires/collecte utilisés sont des comptes de test, pas des fonds réels ni un remboursement réel préalable. Le test mobile reste distinct.

Le déploiement de toute la chaîne est réussi, **pas son alignement global avec le schéma**. Le diff Prisma global initial a notamment révélé : noms SQL longs d'index/contraintes, defaults UUID/updated_at, relations fidélité absentes du schéma, enum P2pLimitDecision, index expense_shares. Le présent lot corrige uniquement les écarts Tontine ci-dessus. Le contrôle global `prisma:migrations:check` reste à réparer et demeure bloquant avant production ; ne pas masquer ce diff ou supprimer des contraintes pour obtenir un résultat vert.

Aucun écran, document officiel, déploiement, migration utilisateur ou paiement réel n'est modifié ou exécuté.
