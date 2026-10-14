# Tontine — qualification HTTP des sorties et remplacements

Le harness exerce un groupe synthétique distinct avec un tour passé et un tour partagé futur.
Les états initiaux sont préprovisionnés ; les cotisations passées sont réellement réglées
par HTTP et Ledger. Sortie, proposition, votes, acceptation et transfert passent ensuite
par les routes de production, sans mocks ni triggers désactivés.

## Transfert futur partagé

- Créateur : une part individuelle et 75 % d'une part partagée. Membre sortant : 25 %.
  Cotisations agrégées de 17 500 et 2 500 ; principal collecté de 20 000, frais/taxes configurés.
- Demande de sortie répétée : même référence. Le créateur ne peut pas annuler
  la demande d'un autre membre.
- Candidat KYC éligible et deux votes unanimes. L'exécution avant unanimité est refusée
  et reste indisponible avant consentement du candidat.
- Seul le candidat lit ses engagements. Empreinte substituée refusée ; acceptation
  courante et rejeu sans duplication de membership.
- Le candidat ne peut pas exécuter le remplacement. Son KYC suspendu bloque
  le créateur sans retirer le membre actuel.
- Après rétablissement, deux exécutions simultanées et un rejeu retournent la même
  preuve EXECUTED et la même date : un audit d'exécution et trois notifications.
- Sortant REPLACED, candidat ACTIVE, demande APPROVED. Seule l'obligation future de
  2 500 change de propriétaire. Les 75 % du co-titulaire sont conservés ; les 25 %
  du futur tour passent au candidat.
- Cotisations et tour passés comparés intégralement : inchangés. Le tour futur garde
  ses dates et son brut ; toutes les transactions et écritures Ledger restent inchangées.

## Cas particuliers en revue manuelle

Le groupe de distribution partagée possède des tours reçus prouvés par HTTP/Ledger :
`receivedTurnAt` n'est pas falsifié pour le test. Deux sorties sont exercées : membre
ayant reçu son tour, puis créateur. Votes et consentement précèdent l'exécution.
Pour chacune, REQUIRES_MANUAL_REVIEW ouvre un dossier unique retrouvé au rejeu.
Membre toujours ACTIVE et sortie PENDING ; tour payé, titulaires et Ledger inchangés.

Cela qualifie le routage et l'absence de transfert, pas la résolution financière
ou juridique ni une renonciation de dette.

## Corrections de qualification

Le premier résultat utilisait l'instant métier `now`, le rejeu relisait un timestamp
d'audit généré séparément : quelques millisecondes d'écart. Les nouveaux audits
`replacement_executed` enregistrent explicitement le même instant que le résultat
et les transitions. Le test unitaire l'exige et ne reconstruit plus artificiellement
l'instant depuis les seuls détails. Aucun ancien audit, timestamp ou schéma réécrit.

La suite complète a également révélé une fixture Projet avec une date cible devenue
passée le 14 octobre 2026. Seule cette donnée de test devient future relativement
à l'exécution ; les contrôles métier de date passée restent inchangés.

## Limites

Identités et KYC sont synthétiques. Ce n'est pas une inscription ni un contrôle
documentaire ni une validation native/visuelle. Résolution de litiges, décès/incapacité,
frais remboursables, dettes après bénéfice, clôture et rails externes restent distincts.
Le harness déploie les migrations sur un cluster privé, vérifie redéploiement/diffs
Prisma et utilise guards, MFA et services réels. Aucune base utilisateur migrée,
aucun aperçu, déploiement ou argent réel. Artefacts et dépendances nettoyés ensuite.
