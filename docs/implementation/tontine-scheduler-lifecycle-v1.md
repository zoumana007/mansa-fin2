# Tontine — traitements automatiques et cycle de vie

## Écart corrigé

La sélection et la revendication des transitions EXPECTED/GRACE_PERIOD ne
vérifiaient pas l'état du groupe ni du membre. Une cotisation future conservée
après annulation pouvait donc devenir LATE quand sa date arrivait, malgré la
clôture du groupe. Les rappels à venir filtraient déjà les groupes actifs, mais
utilisaient encore les informations d'une sélection antérieure à leur écriture.

## Corrections minimales

- Le passage en grâce/retard requiert groupe ACTIVE et membre ACTIVE, à la
  sélection puis dans le prédicat transactionnel de mise à jour.
- Les gardes existantes de date, grâce et statut de cotisation sont conservées.
- Audit et notification restent atomiques avec la transition ; une revendication
  perdue ne produit ni audit ni rappel périmé.
- Les rappels à venir ne sélectionnent d'abord que les identifiants, par lots de
  500. Groupe, membre, échéance, statut et montant sont relus dans une transaction
  sérialisable avant persistance de la notification privée.
- Les deux chemins réemploient le retry borné existant pour les seuls conflits
  de sérialisation. Les clés d'idempotence des notifications ne changent pas.

Ces traitements n'ajoutent ni pénalité, débit, remboursement, abandon d'obligation,
nouveau calendrier ou nouveau fournisseur. Le gel automatique hors ACTIVE ne
repousse pas les dates : après reprise, les échéances persistées restent la base
du calcul. Aucune règle de dette ou de succession n'est inventée.

## Qualification

Tests unitaires : filtres de sélection/revendication, grâce et retard, absence
d'audit après revendication perdue, rollback après erreur d'audit/notification,
relecture d'un candidat devenu inéligible, utilisation des données fraîches,
retry de sérialisation, pagination au-delà de 500 et poursuite après une erreur.

Le harness PostgreSQL/HTTP existant appelle aussi le véritable processor sur des
fixtures synthétiques datées. Les treize états non ACTIVE du cycle de vie sont
vérifiés, ainsi qu'un membre suspendu dans un groupe ACTIVE : cotisations inchangées,
aucun audit de retard et aucun rappel. Un groupe ACTIVE vérifie séparément entrée
en grâce, retard sans grâce, grâce expirée et rappel avant échéance. Deux exécutions
concurrentes puis un rejeu conservent une seule transition/notification attendue.
Tours, dates et écritures Ledger restent inchangés.

Ces fixtures ne prétendent pas avoir été créées par le parcours produit, ni
reproduire un cycle financier complet. Le test appelle le worker explicitement ;
il ne certifie ni le déclenchement cron en production ni la livraison push/SMS/mail.
Aucun écran, document officiel, schéma ou migration n'est modifié.

Vérifications du lot : suite API complète, 855 tests réussis et 1 ignoré ;
qualification PostgreSQL/HTTP avec historique complet des migrations, relecture
Prisma/Ledger et worker réel ; TypeScript, ESLint des fichiers modifiés et build
NestJS. La pagination et les erreurs transactionnelles sont aussi testées sans
dépendre d'un ordonnanceur déployé.
