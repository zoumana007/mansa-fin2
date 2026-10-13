# Tontine — couverture du socle de tests

Le test historique de fondation distingue désormais le périmètre de la migration initiale du schéma courant. La fondation ne crée pas les tables financières ; les migrations additives suivantes créent les cotisations, parts, distributions, remboursements, reports et versements réduits. Un test rapproche les neuf modèles concernés de leurs noms de tables et migrations.

La commande racine `test` inclut explicitement ce test, les preuves d’engagement de remboursement, la protection de la base shadow et le test SQL Tontine. Les tests PostgreSQL restent opt-in : sans `RUN_TONTINE_POSTGRES_TEST=1`, leur absence d’exécution apparaît comme un test ignoré, pas comme une validation SQL réussie.

Validation SQL indépendante :

```sh
RUN_TONTINE_POSTGRES_TEST=1 node --test tests/tontine-payout-postgres.test.mjs
```

Ce test démarre et supprime son propre cluster PostgreSQL privé sans listener TCP. Il ne lit pas DATABASE_URL et ne migre pas une base existante. Ses tables parentes sont minimales : il vérifie les migrations ciblées, pas toute la chaîne historique ni un E2E API/Prisma/Ledger.

Le contrôle TypeScript des outils prend également en charge le test de fondation et les imports TypeScript exécutés nativement par Node 24. Les assertions de présence des entrées financières et des erreurs SQL sont explicites, sans assertions de type forcées.

Aucun code métier, schéma, migration, écran ou cahier des charges officiel n’est modifié par ce lot. Une validation E2E réelle et native reste nécessaire avant production.
