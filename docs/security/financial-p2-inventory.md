# 10.4 — inventaire des opérations demandées

Ce relevé couvre les onze opérations nommées dans le prompt. Il ne prétend pas
recenser tous les effets financiers du monorepo (remboursements, payouts,
opérations planifiées et réparations doivent faire l’objet d’un complément).
« À raccorder » signifie : aucun raccordement au nouveau registre générique,
pas absence de mécanisme métier existant.

| Route POST exacte | Preuve dans le service | Protection observée / travail restant |
|---|---|---|
| POST /v1/transfers/mansa | [TransferService](../../apps/api-gateway/src/transfer/transfer.service.ts) | Raccordé au registre en Serializable. Mobile adapté ; rejeux, corps différent, rollback/reprise sous la même clé, 100 demandes concurrentes et revue/réconciliation vérifiés. Le crash réel est éprouvé sur le paiement interne, pas séparément sur ce parcours. |
| POST /v1/payments/internal | [createInternalIdempotent](../../apps/api-gateway/src/payment/payment.service.ts#L91) | Raccordé au registre ; Serializable conservé. Rejeu HTTP et concurrence à 100 vérifiés dans le pilote. SIGKILL avant/après commit et cinq reprises dans de nouveaux processus : un seul effet. |
| POST /v1/payments/qr | [PaymentService](../../apps/api-gateway/src/payment/payment.service.ts) | Raccordé au registre en Serializable ; clé transmise par le mobile. 100 demandes sur un QR unique puis sur 100 QR distincts avec fonds limités, rejeux, corps différent et panne avant commit vérifiés. Pas de SIGKILL distinct pour ce parcours. |
| POST /v1/transfers/payment-requests/:publicReference/accept | [acceptClientPaymentRequestIdempotent](../../apps/api-gateway/src/transfer/transfer.service.ts#L3101) | Raccordé en Serializable ; mobile adapté. Rejeux, corps différent, expiration, portée et panne/reprise injectée vérifiés en HTTP ; 100 acceptations d’une demande, 100 rejeux et 100 demandes distinctes à fonds limités vérifiés via service. Pas de SIGKILL distinct pour ce parcours. |
| POST /v1/tontines/contributions/:contributionReference/initiate | [initiateContributionIdempotent](../../apps/api-gateway/src/tontine/tontine.service.ts#L3454) | Raccordé au registre en Serializable ; clé d’en-tête égale au corps, membre actif vérifié avant rejeu, tarif figé sans débit dans le client transactionnel partagé. |
| POST /v1/tontines/contributions/:contributionReference/settle | [settleContributionIdempotent](../../apps/api-gateway/src/tontine/tontine.service.ts#L3466) | Raccordé ; en-tête obligatoire et corps vide, utilisation du snapshot d’initiation ; registre, ledger, confirmation, total collecté, reçu et notification dans une transaction. |
| POST /v1/savings/:vaultId/fund | [movementIdempotent](../../apps/api-gateway/src/savings/savings.service.ts#L336) | Raccordé : en-tête égal à la clé métier, empreinte incluant coffre et environnement, registre et ledger dans une transaction Serializable, reprise des postings historiques vérifiés. |
| POST /v1/savings/:vaultId/withdraw | [movementIdempotent](../../apps/api-gateway/src/savings/savings.service.ts#L336) | Raccordé au même moteur, route distincte, propriétaire vérifié avant rejeu ; nouveau retrait direct limité aux coffres FREE actifs. |
| POST /v1/agent/deposits | [createCashDepositIdempotent](../../apps/api-gateway/src/agent/agent.service.ts#L812) | Raccordé au registre en Serializable. Clé de stockage interne isolée par agent/opération, clé publique conservée en réponse ; reprise historique vérifie auteur, empreinte et confirmation. |
| POST /v1/agent/withdrawals | [executeCashWithdrawalIdempotent](../../apps/api-gateway/src/agent/agent.service.ts#L850) | Raccordé ; propriété de l’autorisation vérifiée avant cache, consommation unique, compteur journalier, ledger, caisse, reçu et notification dans une transaction. |
| POST /v1/transfers/expense-shares/:publicReference/send/:participantId | [sendExpenseShareParticipantRequestIdempotent](../../apps/api-gateway/src/transfer/transfer.service.ts#L2608) | Raccordé en Serializable ; clé d’en-tête obligatoire et corps vide, propriété OPEN/PENDING avant cache ; lien, demande, audit, notification et réponse mémorisée atomiques. Aucun débit à l’envoi. |

## Ambiguïtés levées

Le contrôleur Pay des demandes d’organisation expose création, lecture et annulation,
mais pas une route accept dans le fichier examiné :
[contrôleur](../../apps/api-gateway/src/pay/payment-request.controller.ts#L13).
L’acceptation client listée ici est celle du module Transfer.

## Montants

Aucun champ scalaire Prisma de type Float détecté dans le schéma actuel.
Le test financial-p2-inventory.spec.ts bloque son introduction. Le nom
CashAgentFloat désigne un fonds de caisse, pas le type scalaire Float.
Les chemins payment, transfer, tontine, savings, agent et ledger ont été examinés :
les montants y restent exacts et les devises explicites dans les opérations
auditées. Les limites de cette vérification et les conversions fractionnaires
bornées sont détaillées dans le [rapport transversal](financial-p2-verification.md).
Il ne s’agit pas d’un audit de toutes les interfaces du monorepo.

## Ordre de raccordement

Paiement interne, QR, transfert, acceptation client, épargne et cotisations de
tontine raccordés ; voir les scénarios vérifiés et limites dans le suivi P2.
Agents et collecte de dépenses également raccordés. Les onze routes demandées
utilisent désormais le registre ; cela ne clôture pas les vérifications transversales.
Adapter chaque méthode au
client transactionnel fourni : ne jamais entourer une transaction métier
indépendante avec une simple réservation externe.

Chaque route raccordée exige ses tests de rejeu, corps différent, concurrence
et panne. Les preuves obtenues sur payments/internal ne sont pas transposables
automatiquement aux dix autres opérations.
