# Tontine — distribution HTTP à deux co-titulaires

Ce scénario complète [la création et collecte par parts](tontine-http-shared-cycle-v1.md).
Il utilise un **autre groupe synthétique déjà à échéance**, avec membres, part et
tour préprovisionnés. Le groupe futur créé par HTTP reste inchangé et son paiement
anticipé reste refusé. Ni horloge ni échéance persistante n'est modifiée pour forcer
un versement. Ce n'est pas un cycle complet accéléré création → clôture.

## Parcours réel et garanties vérifiées

- Part active unique à deux titulaires, répartition 75/25 et snapshot des bénéficiaires.
  Cotisations personnelles de 7 500 et 2 500, réglées via initiation/règlement HTTP
  avec le pricing configuré et LedgerService réel.
- Préparation refusée avant collecte complète. Après collecte, principal de 10 000
  et nouvelle préparation de distribution via HTTP.
- Paiement sans deux revues refusé, fraude avant conformité refusée, auto-revue refusée.
  Deux opérateurs indépendants approuvent le dossier.
- Suspension KYC du second titulaire après revue : exécution refusée, collection
  toujours à 10 000, aucune transaction de distribution. L'éligibilité est ensuite
  rétablie dans les données synthétiques du test, pas par un contournement du contrôle.
- Deux POST simultanés et un rejeu retournent la même transaction PAID. Une seule
  transaction `TONTINE_PAYOUT`, collection soldée, snapshot 75/25 conservé.
- Frais 400 et taxe 40 sur la distribution : net 9 560, soit 7 170 et 2 390.
  Les soldes individuels vérifient aussi les débits de cotisation, frais et fonds de test.
- Deux documents financiers et deux notifications pour ce payout, sans duplication.
  Chaque titulaire lit son propre montant et pourcentage dans un reçu privé/no-store.
  Chacun télécharge un PDF réel. Un étranger ne peut pas lire le reçu.

## Vérifications et limites

Le harness privé déploie toute la chaîne de migrations, vérifie son redéploiement
et les deux diffs Prisma globaux, puis exécute Prisma/Ledger et les parcours HTTP.
Les guards, permissions, MFA, revues, KYC, triggers, transactions, notifications et
génération PDF ne sont ni remplacés ni désactivés.

La création, invitation, acceptation des parts et activation sont qualifiées dans
le scénario distinct de création/collecte. Celui-ci préprovisionne l'état initial
déjà arrivé à échéance. Inscription/enrôlement MFA, rails partenaires, remboursement
automatique, trois co-titulaires, arrondis non divisibles, succession, clôture et
interactions natives/Control restent des cas distincts ; cette note ne les déclare
pas validés. Aucun audit réglementaire externe ou readiness production n'est revendiqué.

Aucun écran, document officiel, migration utilisateur, aperçu, déploiement ou
argent réel modifié. Les artefacts de test et dépendances sont supprimés ensuite.

Complément ultérieur : la [qualification à trois bénéficiaires](tontine-http-three-holders-v1.md)
réutilise ce scénario pour 50/30/20 et vérifie aussi le refus sans distribution
d'une répartition indivisible. Elle n'ajoute aucune règle d'arrondi non validée.
