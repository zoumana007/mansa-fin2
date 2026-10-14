# Tontine — qualification HTTP du report après remboursement

Cette note décrit les preuves d'implémentation, sans modifier le cahier des charges.
Le scénario authentifié existant inclut une troisième tontine synthétique DEFER.
La préparation des cotisations, le remboursement et les votes réutilisent la fixture
REDUCED_PAYOUT : pas de duplication du workflow ni de mock des services métier.

## Parcours réellement exécuté

- Deux cotisations de 10 000 sont comptabilisées ; la préparation initiale reste figée.
- Un remboursement manuel de 5 000 est revu, consenti unanimement, payé dans le wallet
  source et rejoué sans doublon par les routes de production.
- Une décision DEFER propose une date future située avant le tour suivant.
  Un dossier avant le dernier vote est refusé et aucune application n'est créée.
- Après unanimité, préparation, rejeu et lookup par décision retrouvent le même dossier.
  Le lookup porte `Cache-Control: private, no-store`.
- Application prématurée, fraude avant conformité, auto-revue, empreinte substituée,
  absence de MFA, mauvaise permission, montant injecté et autre pays sont refusés.
- Deux nouvelles revues indépendantes autorisent un opérateur distinct, avec la
  permission `tontine.round.replan.apply`, à appliquer la seule nouvelle date.
- Deux POST concurrents, un nouveau POST et un rejeu de préparation/lookup retournent
  la même preuve APPLIED. Il existe un seul dossier et un seul audit d'application.
- La durée de grâce est conservée. Le tour reste BLOCKED et le consentement devient EXECUTED.
  Tous les autres champs du tour, les autres tours, les cotisations et le dossier initial
  sont comparés à leurs valeurs précédentes ; ils restent inchangés.
- Toutes les transactions Ledger et leurs écritures, ainsi que les soldes collection
  et wallets, sont comparés avant/après le report : aucun nouveau mouvement.
- Chaque membre reçoit exactement une notification privée pour cette application.
  L'ancien chemin de distribution standard reste bloqué.

## Environnement et limites

`tests/prisma-history-postgres.test.mjs` déploie toute la chaîne des migrations sur un
cluster temporaire privé, vérifie son redéploiement et les deux diffs Prisma globaux,
puis lance les parcours Prisma/Ledger et HTTP. Le serveur PostgreSQL est Europe/Paris,
les connexions Prisma sont UTC. Guards, MFA, permissions, contrôles de consentement,
triggers, Ledger et notifications ne sont ni remplacés ni désactivés.

Les sessions MFA, rôles et données initiales sont préprovisionnés : ce n'est pas un
test d'inscription ou d'enrôlement MFA. Le bénéficiaire est individuel ; ce scénario
ne qualifie pas les parts partagées via HTTP. Le remboursement automatique, le mobile,
les interactions visuelles Control, les fournisseurs et la succession restent distincts.
Le report n'effectue pas une future distribution : les fonds restants sont toujours bloqués.

Aucun aperçu, déploiement, argent réel ou migration de base utilisateur. Les artefacts
de compilation et dépendances installés pour ces vérifications sont supprimés ensuite.
