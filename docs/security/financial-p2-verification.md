# 10.4 — preuves transversales et revue finale (lots 6–7)

## Périmètre et autorisation

Les onze routes de l’[inventaire P2](financial-p2-inventory.md) sont raccordées.
Le périmètre anti-solde négatif a été explicitement validé par le propriétaire :
wallets clients et floats agents, sans interdire les positions négatives des
comptes techniques. Aucun déploiement de production n’a été effectué.

Il ne s’agit pas d’une preuve exhaustive de tous les effets financiers du dépôt
(payouts, remboursements, workers, fournisseurs externes et interfaces restent
à qualifier selon leur propre périmètre).

## Contrainte native anti-solde négatif

Migration : [20270204000000](../../database/prisma/migrations/20270204000000_protect_client_and_agent_ledger_balances/migration.sql).

Le solde est dérivé des écritures, pas d’une colonne mutable. Un CHECK SQL ne
peut pas vérifier correctement cette agrégation inter-tables ; des **constraint
triggers différés** imposent donc la condition à la confirmation de transaction.
La violation utilise SQLSTATE 23514, comme une violation de CHECK.

- Protégés : comptes référencés par un wallet avec owner_user_id non nul, ou par
  cash_agent_float_accounts. Ils doivent être LIABILITY / CREDIT.
- Calcul exact : somme des crédits moins débits de amount::numeric * 10000 +
  fractional_atoms ; seules les écritures POSTED de parents POSTED participent.
- Chaque posting sérialise les lignes de comptes concernées, triées par UUID,
  par UPDATE status = status. Ce changement de version MVCC empêche un écrivain
  REPEATABLE READ / SERIALIZABLE de conserver silencieusement un ancien snapshot.
  Le calcul est relu sous verrou en READ COMMITTED.
- Les comptes techniques sont aussi sérialisés quand touchés par le posting,
  notamment contre une attribution concurrente à un wallet ; leur solde n’est
  pas soumis à l’interdiction tant qu’ils ne sont pas attachés à un compte protégé.
- L’attachement ultérieur à un wallet ou un float est contrôlé à la confirmation.
  Changer le sens normal/type d’un compte protégé ne permet pas de contourner
  la protection.
- Aucun montant ni écriture historique n’est modifié, aucun trigger d’intégrité
  existant n’est désactivé. Les valeurs métier des comptes ne sont pas changées
  par le verrou MVCC.

Le précontrôle refuse les formes de comptes incompatibles et les soldes négatifs
existants, au lieu de les corriger artificiellement. La migration est atomique,
avec lock_timeout 2 secondes et statement_timeout 5 secondes. Un refus annule
les créations SQL de cette migration.

Le refus exact est reconnu dans les erreurs Prisma et les erreurs directes de
l’adaptateur PostgreSQL : [classification](../../apps/api-gateway/src/database/protected-ledger-balance.ts).
Le registre générique et le posting ledger autonome le traduisent en 409.
Les autres erreurs SQL ne sont pas masquées. Les conflits 40001 et deadlocks
40P01, déjà annulés par PostgreSQL, peuvent être retentés trois fois au maximum
par les appelants utilisant withSerializationRetry ; une insuffisance n’est pas
retentée comme un deadlock.

## Preuves PostgreSQL

[Sondes natives et invariants](../../apps/api-gateway/test-pilot/support/financial-invariants.ts).

1. Avant migration, la sonde de dépassement échouait : PostgreSQL acceptait le
   solde négatif. L’assertion provoquait le rollback, donc aucun déficit de test
   n’était confirmé. Après migration, la même sonde est refusée par 23514.
2. Sondes de dépassement entier, d’un seul atome fractionnaire et du float agent.
3. Cent écritures directes via le ledger tentent chacune tout le solde d’un même
   wallet : un posting, solde exact nul, autres tentatives refusées. Aucun
   précontrôle de fonds du service de paiement n’intervient dans cette course.
4. Les positions techniques négatives restent possibles. Leur attachement à un
   wallet ou un nouveau float est refusé. Inverser le sens normal d’un wallet
   protégé est refusé.
5. Zéro montant, déséquilibre entier/fractionnaire, devise incohérente, écriture
   POSTED sans parent confirmé et ajout à un parent déjà POSTED sont refusés.
6. La requête de contrôle final n’a trouvé aucun posting déséquilibré ou contexte
   incohérent dans les fixtures. Les onze routes ont une preuve dans le registre,
   et aucune réservation PENDING n’y subsiste en fin de pilote.

Une course supplémentaire READ COMMITTED, sans prélecture applicative de fonds,
est intégrée au même module. Le lot 7 l’a exécutée dans le pilote consolidé :
un commit et 99 refus natifs reconnus par SQLSTATE 23514, un posting et un solde
final exact nul. Les délais de pool ne sont pas assimilés à ces refus natifs.

## Arrêts réels du processus

[Orchestrateur](../../apps/api-gateway/test-pilot/support/financial-crash.ts),
[processus enfant](../../apps/api-gateway/test-pilot/support/financial-crash-child.ts).

Le pilote lance de vrais processus Node séparés. Ils exécutent les classes de
production PaymentService et LedgerService contre PostgreSQL pilote. Un hook
de test place uniquement le point d’arrêt autour de la transaction ; aucun
point d’arrêt n’est ajouté au code de production.

- Avant commit : le processus enfant a observé un paiement et un posting écrits,
  ainsi que la réponse mémorisée dans sa transaction. Une autre connexion ne
  voit encore aucun de ces effets. Le parent termine cet enfant par SIGKILL.
  La transaction et la réservation sont annulées.
- Après commit : le paiement et la réponse sont visibles dans la base avant le
  SIGKILL, sans acquittement HTTP à un client public. La réponse est retrouvée.
- Pour chacune des deux clés, cinq appels dans de nouveaux processus donnent
  la même réponse. Un paiement, un posting, un audit paiement et un audit ledger,
  et un seul débit/crédit de 5 XOF sont confirmés.

Ces deux scénarios ont réussi dans le pilote complet. Il s’agit du processus
financier enfant, pas d’un crash de tout le serveur HTTP, du serveur PostgreSQL
ou d’une application tierce. Ce test ne prouve pas l’idempotence d’un fournisseur
externe ni la remise physique d’espèces.

## Exactitude monétaire

Le schéma ne contient aucun champ scalaire Float ; le test d’inventaire bloque
son introduction. CashAgentFloat est le nom d’un fonds de caisse, pas un type Float.

La recherche des conversions Number / parseFloat / toNumber dans les sources
actives payment, transfer, tontine, savings, agent et ledger n’a pas identifié
de conversion non bornée de montant dans les chemins examinés. Les conversions
restantes concernent heures, dates, numéros de tour, compteurs, tailles de
fichiers et fractions d’écriture bornées. Dans exact-ledger-precision.ts, le
reste converti en Number est strictement inférieur à 10000 et les agrégats
fractionnaires doivent être des entiers sûrs ; les sommes monétaires restent
BigInt. Cela ne remplace pas un audit de tous les modules/interfaces du dépôt.

## Vérifications exécutées

- Pilote P0 complet réussi avec la migration, les SIGKILL et les sondes natives ;
  trois suites PostgreSQL facultatives étaient ignorées.
- Migration appliquée sur la base pilote déjà peuplée, puis rejouée avec toute
  l’histoire sur une base pilote neuve.
- 215 migrations comparées au schéma sur une base shadow distincte : succès.
- prisma validate : succès. Le schéma Prisma n’a pas besoin de nouveau champ
  pour ces fonctions/triggers SQL natifs.
- Treize tests ciblés registre/conflits/migration/inventaire : succès.
- La revue finale ci-dessous distingue les preuves P2 des contrôles globaux.

## Lot 7 — résultat consolidé du 21 décembre 2026

L’implémentation et la vérification locale des onze routes demandées sont
terminées dans le périmètre décrit. Cela n’autorise pas un déploiement et ne
clôture pas l’audit d’accès 10.2/10.3, ni tous les effets financiers du monorepo.

**Clôture finale :** les trois échecs globaux recensés ci-dessous ont été corrigés
dans les tests, sans changer l’application. La relance complète serveur donne
1220 tests : **1218 réussis, aucun échec, 2 ignorés** (232,8 s).
La relance complète mobile donne **750 réussis, aucun échec ni ignoré** (43,8 s).
Les sept lots de 10.4 sont clos en implémentation et validation locale pour
les onze opérations demandées ; aucune action de production n’a été effectuée.

- Pilote P0 sur une base neuve : **succès**, 215 migrations appliquées,
  scénario principal de 101,8 s, trois suites facultatives ignorées.
  Il comprend les onze routes, les SIGKILL et les deux courses ledger natives.
- Un premier lancement avec plusieurs gros contrôles simultanés avait échoué
  sur le délai d’acquisition d’une transaction du pool dans la course ledger.
  La relance isolée réussit sans changer les assertions, les délais de
  production ou la contrainte. Ce résultat ne qualifie pas la capacité sous
  charge de production ; dimensionnement et saturation du pool restent à mesurer.
- Concordance migrations/schéma sur mansa_shadow_p2 distincte : succès.
- Validation Prisma et typecheck complet API : succès.
- **59 tests serveur ciblés** et **50 tests mobile ciblés** : succès.
  **15 tests** de structure, politiques d’accès et sécurité des migrations : succès.
- Le lint ciblé avait signalé la copie de DTO de paiement et des formes de
  callbacks de tests. La copie utilise désormais Object.assign({}, input),
  conservant les mêmes propriétés propres énumérables dans un objet JSON simple.
  Les callbacks n’ont plus d’async sans await ni de faux objets levés comme erreurs.
  La relance du lint ciblé sur les services, contrôleurs, tests P2 et transports
  mobile concernés réussit.
- Deux tests existants ont été corrigés après échec constaté :
  transaction-category-service.spec.ts vérifie la présence de currencyCode sans
  cast incompatible ; client-cash-service.spec.ts attend previousValue, le champ
  réel de CashNetworkAudit (schema.prisma), déjà utilisé par le service corrigé.
  Aucun champ métier ni comportement de paiement n’est ajouté dans ce lot.

### Contrôles globaux : historique, corrections et relance

Le premier passage serveur complet a exécuté 1220 tests : 1210 réussis,
8 échecs et 2 ignorés. Sept échecs ont été vérifiés résolus par relances ciblées :
le test d’audit agent ci-dessus et six tests private-document-immutable-write
qui nécessitaient un serveur HTTP local interdit par le bac à sable. Ces six
tests réussissent avec l’autorisation réseau locale ; le code d’archivage n’a
pas été modifié.

Le dernier échec serveur constaté était project-service.spec.ts : le test du plan
d’achat utilisait la date fixe 2026-12-14, désormais passée. La clôture remplace
cette fixture par une échéance relative de quatorze jours et ajoute une assertion
de refus d’une date passée. Aucun comportement du service Project n’est modifié.

Le premier passage mobile complet avait exécuté 750 tests : 748 réussis et 2 échecs dans
identity-shell.spec.ts et payments-shell.spec.ts. Ils portent sur les écrans
SessionScreen/TransferQuickSheet déjà modifiés, pas sur les transports financiers
P2. À la clôture, leurs contrats statiques sont actualisés sans modifier les écrans :

- Le profil ouvre le Centre de sécurité ; les lectures et révocations des sessions
  restent dans ce sous-espace avec runtime.session. La navigation est vérifiée,
  et le test interdit de réintroduire ces appels directement dans le profil.
- Les modes non raccordés ouvrent un aperçu explicitement fictif. Le test vérifie
  les mentions « service non raccordé », « Aucun envoi ni frais réel », et le
  bouton qui ne fait que basculer le récapitulatif local. Le bloc d’aperçu ne doit
  pas contenir d’appel de transfert, de paiement, de navigation ou de fetch.
  C’est une vérification statique, pas une preuve E2E d’interaction native.

Les trois échecs ont été reproduits avant correction. Les relances ciblées
réussissent : 17 tests projets/calculateur et 12 tests profil/navigation/sécurité.
La nouvelle suite mobile complète réussit : 750 tests, aucun échec ni ignoré.

Les suites facultatives PostgreSQL Tontine HTTP/Prisma et précision ledger
n’ont pas été activées dans ce passage. Leurs absences sont des limites, pas
des succès. Le pnpm check global, le build et l’audit des dépendances de CI
ne sont pas déclarés validés par les seuls contrôles exécutés ici.
Ces limites de validation restent des conditions de livraison, distinctes de
la clôture locale des onze opérations de 10.4.

## Déploiement sans coupure programmée — conditions, pas promesse de zéro verrou

1. Sauvegarder et vérifier une restauration. Exécuter les contrôles de soldes,
   formes et équilibre sur une copie représentative ; toute anomalie exige une
   réconciliation approuvée. Ne jamais mettre les soldes à zéro pour migrer.
2. Qualifier les lecteurs de clés métier historiques/nouvelles et la traduction
   23514 sur toutes les instances serveur. Les migrations du registre doivent
   précéder leur utilisation. La migration 20270204000000 ne change aucun format
   de lecture, ni colonne métier.
3. Mesurer l’agrégation au volume réel, la contention et les temps de commit.
   Les vérifications supplémentaires relisent l’historique des comptes ; ce coût
   n’est pas qualifié par les petites fixtures. Préférer une période calme.
4. Installer la contrainte après disponibilité du code compatible. L’acquisition
   des verrous DDL est bornée à 2 s et chaque instruction à 5 s. En cas d’échec,
   contrôler le rollback SQL et le statut Prisma avant toute nouvelle tentative.
   Pas de boucle aveugle, pas de désactivation des triggers pour passer.
5. Aucune indisponibilité n’est programmée, mais un verrou DDL transitoire et une
   variation de latence restent possibles : mesurer et qualifier avant production.
   Le contrôle initial peut dépasser le délai sur une grosse base ; dans ce cas
   il faut préparer une procédure adaptée, pas retirer silencieusement le contrôle.
6. Publier les clients transmettant les en-têtes et inventorier les intégrations
   externes avant obligation stricte. Les anciennes versions ne sont pas présumées
   compatibles ; la stratégie de transition reste une décision de mise en service.
7. Observer conflits, temps de transaction, soldes protégés et cohérence des
   réponses. Un retour applicatif conserve un lecteur compatible avec les clés
   nouvelles ; ne pas retirer la contrainte ni les preuves d’idempotence sans
   nouvelle autorisation et analyse des opérations intervenues.

Aucune base de production, aucun simulateur et aucun compte personnel n’a été
modifié par ces tests. La base pilote et la base shadow sont jetables et locales.

## Fichiers et commandes du lot

- database/prisma/migrations/20270204000000_protect_client_and_agent_ledger_balances/migration.sql
- apps/api-gateway/src/database/protected-ledger-balance.ts
- apps/api-gateway/src/database/financial-idempotency.ts
- apps/api-gateway/src/database/serialization-retry.ts
- apps/api-gateway/src/ledger/ledger.service.ts
- apps/api-gateway/test/protected-ledger-balance.spec.ts
- apps/api-gateway/test/protected-ledger-migration.spec.ts
- apps/api-gateway/test-pilot/support/financial-crash-child.ts
- apps/api-gateway/test-pilot/support/financial-crash.ts
- apps/api-gateway/test-pilot/support/financial-invariants.ts
- apps/api-gateway/test-pilot/p0-technical-pilot.spec.ts
- docs/security/financial-idempotency-p2.md et le présent rapport

Fichiers ajustés au lot 7 : payment/payment.service.ts (copie des DTO),
test/financial-idempotency.spec.ts, test/serialization-retry.spec.ts,
test/client-cash-service.spec.ts, test/transaction-category-service.spec.ts,
et les trois documents financial-p2-inventory.md, financial-idempotency-p2.md,
financial-p2-verification.md. Aucun nouveau test n’a été ajouté au lot 7 ;
les tests existants ont été corrigés/rejoués et les preuves des lots précédents consolidées.

Clôture dans le dernier tour : trois fichiers de tests ajustés
(apps/api-gateway/test/project-service.spec.ts,
apps/client-mobile/test/identity-shell.spec.ts,
apps/client-mobile/test/payments-shell.spec.ts) et deux documents mis à jour
(le présent rapport et financial-idempotency-p2.md). Assertions renforcées,
aucun nouveau cas node:test, aucune modification du code d’application.
Lint et formatage ciblés de ces trois tests : succès.

Depuis la racine :

```sh
pnpm --filter @mansa/api-gateway exec node --import tsx --test test/protected-ledger-balance.spec.ts test/protected-ledger-migration.spec.ts test/serialization-retry.spec.ts test/financial-idempotency.spec.ts test/financial-p2-inventory.spec.ts
pnpm prisma:validate
pnpm --filter @mansa/api-gateway typecheck
```

Pour les 59 tests serveur ciblés, depuis apps/api-gateway :

```sh
pnpm exec node --import tsx --test test/*financial-idempotency.spec.ts test/financial-p2-inventory.spec.ts test/financial-idempotency-owner-scope.spec.ts test/financial-idempotency-scope-migration.spec.ts test/protected-ledger*.spec.ts test/serialization-retry.spec.ts test/client-cash-service.spec.ts test/transaction-category-service.spec.ts
```

Pour les 50 tests mobile ciblés, depuis apps/client-mobile :

```sh
pnpm exec node --import tsx --test test/qr-payment.spec.ts test/transfers.spec.ts test/savings.spec.ts test/expense-share-actions.spec.ts test/tontines*.spec.ts
```

Pour les suites complètes serveur et mobile, exécuter depuis chacun des répertoires
apps/api-gateway puis apps/client-mobile :

```sh
pnpm exec node --import tsx --test --test-concurrency=2 test/**/*.spec.ts
```

La suite serveur exige l’autorisation d’écoute HTTP sur loopback pour les fixtures
d’archivage ; aucun service distant ni identifiant réel n’est nécessaire.

Pour le pilote : variables locales/CI du job pilot dans .github/workflows/ci.yml,
DATABASE_URL exclusivement vers la base locale jetable mansa_pilot et
PILOT_ENVIRONMENT=test, puis pnpm pilot:check. Ce script applique les migrations
sur cette seule base après le contrôle de sécurité. Il exige des fixtures neuves.
Pour la concordance : définir en plus SHADOW_DATABASE_URL vers une base jetable
**distincte** (mansa_shadow_p2 a été utilisée), puis pnpm prisma:migrations:check.
Prisma réinitialise la base shadow ; ne jamais y mettre des données à conserver.
