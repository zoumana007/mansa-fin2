# 85 — Spécification canonique MANSA — Commissions partenaires, Settlement, Reconciliation & Partner Portal

> **Statut : CANONIQUE / PRODUCTION-CRITICAL**
>
> Ce document est la source de vérité transverse pour le partage de revenus et commissions, la comptabilisation des obligations partenaires, le règlement réel des partenaires, le rapprochement, les disputes, le Partner Portal et les contrôles associés.
>
> Il complète sans les remplacer :
> - `docs/02-architecture-financiere/10-architecture-du-ledger-financier-de-mansa.md` ;
> - `docs/02-architecture-financiere/09-gestion-multi-devises-de-mansa.md` ;
> - `docs/82-referentiel-final-et-matrice-globale-mansa.md` ;
> - `docs/83-production-readiness-canonique-mansa.md` ;
> - `docs/84-matrice-globale-operationnelle-mansa.md`.
>
> En cas d’ambiguïté sur le settlement partenaire, **ce document prévaut**.

---

## 1. Objectif

MANSA doit pouvoir calculer, comptabiliser, régler et rapprocher la part économique due à chaque bénéficiaire d’une opération sans hardcoder les pourcentages, montants, calendriers ou rails de paiement dans les apps.

La plateforme doit supporter notamment :

- MANSA ;
- banque ou EME partenaire ;
- agent ;
- commerçant ;
- opérateur Mobile Money ;
- acquéreur ;
- émetteur ;
- réseau carte ;
- assureur / courtier ;
- prêteur ;
- gestionnaire d’investissement ;
- administration ;
- opérateur transport / billetterie ;
- fournisseur de service ;
- affilié / apporteur d’affaires ;
- tout autre bénéficiaire contractuel configuré.

Une seule transaction métier peut produire plusieurs frais, taxes, coûts, commissions et obligations partenaires.

---

# 2. Séparation obligatoire des responsabilités

## 2.1 Pricing & Commission Engine

Responsabilités :

- déterminer les frais applicables ;
- déterminer les bénéficiaires ;
- calculer la part économique de chacun ;
- appliquer contrats, dates d’effet, paliers, minima, caps et exceptions ;
- produire un `PricingBreakdown` versionné et immuable pour la transaction.

Il **ne paie pas** les partenaires.

## 2.2 Ledger

Responsabilités :

- comptabiliser les mouvements en partie double ;
- matérialiser les créances et dettes ;
- porter les comptes `partner_payable`, `partner_receivable`, `settlement_in_transit`, `reserve`, `suspense`, etc. ;
- conserver l’historique immuable ;
- générer reversals et adjustments au lieu d’éditer les écritures postées.

Le ledger **ne décide pas du pricing** et **ne déclare pas un virement externe réussi** sans preuve externe.

## 2.3 Settlement Engine

Responsabilités :

- déterminer quelles obligations sont arrivées à échéance ;
- appliquer cut-off, calendrier, réserve, hold, seuil, netting et fréquence ;
- créer les batches ;
- faire approuver les règlements si nécessaire ;
- soumettre les payouts vers le rail externe ;
- suivre les retours, rejets et paiements partiels.

## 2.4 Reconciliation Engine

Responsabilités :

- rapprocher ledger, batch, instruction payout et confirmation/relevé externe ;
- identifier doublons, manquants, écarts, retours et orphelins ;
- ouvrir des breaks ;
- gérer suspense, aging et résolution ;
- empêcher qu’un batch soit `RECONCILED` uniquement parce qu’il a été soumis.

### Invariant d’architecture

```text
Pricing calcule -> Ledger comptabilise -> Settlement règle -> Reconciliation vérifie
```

Aucune app Client, Commerce, Agent, TPE ou Partner Portal ne doit contourner cette chaîne.

---

# 3. Modèle de données canonique

Les noms exacts peuvent être adaptés aux conventions NestJS/Prisma existantes, mais les concepts suivants doivent exister.

## 3.1 Partner

Champs minimum :

- `id` ;
- `legalEntityId` ;
- `organizationId` ;
- `type` ;
- `displayName` ;
- `countryCode` ;
- `status` ;
- `riskStatus` ;
- `settlementEnabled` ;
- `createdAt`, `updatedAt`.

## 3.2 PartnerContract

- `id` ;
- `partnerId` ;
- `version` ;
- `status: DRAFT | REVIEW | APPROVED | ACTIVE | RETIRED` ;
- `effectiveFrom`, `effectiveTo` ;
- `jurisdiction` ;
- `products[]` ;
- `channels[]` ;
- `countries[]` ;
- `currencies[]` ;
- `grossOrNetBasis` ;
- `nettingAllowed` ;
- `reservePolicyId` ;
- `settlementScheduleId` ;
- `taxProfileId` ;
- `invoiceProfileId` ;
- `approvalPolicyId` ;
- `slaProfileId` ;
- `createdBy`, `approvedBy` ;
- audit complet.

Une version `ACTIVE` ne doit pas être éditée en place. Toute modification crée une nouvelle version à date d’effet.

## 3.3 CommissionRule

Doit supporter :

- montant fixe ;
- pourcentage ;
- fixe + pourcentage ;
- tiers/paliers ;
- minimum/floor ;
- maximum/cap ;
- partage sur montant brut ;
- partage sur revenu net si contrat l’autorise ;
- seuils de volume cumulés ;
- segment utilisateur/commerçant/agent ;
- pays ;
- devise ;
- canal ;
- produit ;
- type d’opération ;
- partenaire ;
- plan/entitlement ;
- campagne ;
- dates d’effet ;
- priorités et exclusions.

Aucun taux n’est hardcodé dans le mobile.

## 3.4 PricingSnapshot

Snapshot immuable attaché à l’opération :

```ts
interface PricingSnapshot {
  transactionId: string;
  pricingVersion: string;
  contractVersion?: string;
  principalMinor: bigint;
  transactionCurrency: string;
  customerFeeMinor: bigint;
  subsidizedFeeMinor: bigint;
  taxesMinor: bigint;
  externalCostsMinor: bigint;
  allocations: CommissionAllocationSnapshot[];
  fx?: FxSnapshot;
  roundingMinor: bigint;
  calculatedAt: string;
}
```

Chaque `CommissionAllocationSnapshot` contient au minimum :

- bénéficiaire ;
- type ;
- montant ;
- devise ;
- base de calcul ;
- ruleId ;
- ruleVersion ;
- contractId/version ;
- statut économique ;
- metadata contrôlée.

Une modification Admin future ne change jamais un snapshot historique.

## 3.5 PartnerPayable

Représente une dette comptable de MANSA envers un bénéficiaire.

Champs :

- `id` ;
- `partnerId` ;
- `sourceTransactionId` ;
- `allocationId` ;
- `ledgerTransactionId` ;
- `amountMinor` ;
- `currency` ;
- `state` ;
- `eligibleAt` ;
- `holdUntil` ;
- `settlementBatchId?` ;
- `reserveAmountMinor` ;
- `adjustmentBalanceMinor` ;
- `createdAt`, `updatedAt`.

## 3.6 SettlementSchedule

- fréquence : realtime / intraday / daily / weekly / monthly / custom ;
- timezone ;
- cut-off ;
- jours ouvrés ;
- calendrier bancaire ;
- holiday calendar ;
- seuil minimum ;
- carry-forward ;
- délai de grâce ;
- devise de settlement ;
- règle de réserve ;
- règle de netting ;
- stratégie de retry.

## 3.7 SettlementAccount

- partenaire ;
- entité légale ;
- devise ;
- rail ;
- coordonnées chiffrées/tokenisées ;
- statut vérification ;
- allowlist ;
- date activation ;
- cooling-period éventuel ;
- auteur du changement ;
- approbateur ;
- version.

## 3.8 SettlementBatch

- `id` ;
- partenaire ;
- entité ;
- pays ;
- devise ;
- rail ;
- période ;
- cut-off ;
- nombre d’opérations ;
- grossAmount ;
- refunds ;
- chargebacks ;
- taxes ;
- withholding ;
- reserveHeld ;
- adjustments ;
- receivablesNetted ;
- netPayable ;
- état ;
- version de contrat ;
- approbations ;
- references externes ;
- timestamps.

## 3.9 PayoutInstruction

- `id` ;
- `settlementBatchId` ;
- rail ;
- montant ;
- devise ;
- destination versionnée ;
- idempotencyKey ;
- providerReference ;
- status ;
- submittedAt ;
- settledAt ;
- failureCode ;
- returnCode ;
- raw provider reference sécurisée.

## 3.10 ReconciliationRecord / Break

- source interne ;
- source externe ;
- montant attendu ;
- montant observé ;
- devise ;
- résultat matching ;
- tolérance utilisée ;
- catégorie d’écart ;
- propriétaire ;
- SLA ;
- âge ;
- priorité ;
- statut ;
- résolution ;
- preuves/pièces jointes ;
- audit.

## 3.11 PartnerDispute

`OPEN | UNDER_REVIEW | RESOLVED | REJECTED`

Champs :

- partenaire ;
- transaction/allocation/batch concerné ;
- reason code ;
- description ;
- pièces ;
- openedAt ;
- owner ;
- SLA ;
- décision ;
- adjustmentId éventuel ;
- resolvedAt.

---

# 4. Ledger — comptes obligatoires

Le plan de comptes technique doit pouvoir représenter au minimum :

- fonds clients / safeguarding lorsque applicable ;
- clearing interne par rail ;
- receivables partenaires ;
- payables partenaires ;
- commission MANSA ;
- commission agent ;
- commission commerçant ;
- taxes collectées ;
- taxes dues ;
- withholding/retenues ;
- remboursements ;
- chargebacks ;
- réserve partenaire ;
- rolling reserve ;
- settlement in transit ;
- suspense ;
- frais externes ;
- frais bancaires ;
- FX gain/loss ;
- arrondis ;
- ajustements.

Chaque compte est séparé par devise. Aucun solde multi-devise dans un même compte ledger.

---

# 5. Moment de reconnaissance des commissions

Le moteur doit distinguer :

- calcul indicatif ;
- allocation économique ;
- commission accrued ;
- commission eligible ;
- commission settled.

La reconnaissance dépend du rail et du contrat.

Exemple générique :

| État transaction | Effet commission |
|---|---|
| `AUTHORIZED` | calcul/snapshot possible, pas forcément revenu acquis |
| `CAPTURED` | allocation peut devenir accrued selon rail |
| `SETTLED` | payable partenaire peut devenir éligible |
| `FAILED` | aucune obligation définitive |
| `REVERSED` | reversal des allocations concernées |
| `REFUNDED` | adjustment/reversal total ou partiel |
| `CHARGEBACK` | récupération/clawback selon contrat |

Codex doit implémenter une politique configurable par type de rail, pas une règle universelle.

---

# 6. Exemple de posting multi-bénéficiaires

Transaction fictive : principal `100 000 XOF`, frais client `1 000 XOF`.

Répartition configurée : MANSA 500, banque 300, agent 150, autre partenaire 50.

Exemple comptable simplifié :

```text
Débit  Client / clearing                         101 000
Crédit Principal destination                     100 000
Crédit Revenue MANSA                                 500
Crédit Partner payable banque                        300
Crédit Partner payable agent                         150
Crédit Partner payable partenaire                     50
```

Cet exemple ne fixe aucun pourcentage par défaut. Le vrai posting dépend du produit, de qui collecte les fonds, du safeguarding, des taxes et du rail.

---

# 7. Settlement lifecycle canonique

États minimum :

```text
ACCRUED
ELIGIBLE
HELD
PENDING_CUTOFF
BATCH_CREATED
APPROVAL_REQUIRED
APPROVED
SUBMITTED
PROCESSING
SETTLED
PARTIALLY_SETTLED
FAILED
RETURNED
CANCELLED
RECONCILIATION_PENDING
RECONCILED
DISPUTED
```

Les transitions sont contrôlées par state machine.

Règles :

- une obligation ne peut être ajoutée à deux batches actifs ;
- un batch soumis ne peut pas être resoumis avec une nouvelle clé ;
- `SETTLED` nécessite une preuve externe appropriée ;
- `RECONCILED` nécessite un rapprochement réussi ;
- tout changement d’état émet un event métier et un audit record.

---

# 8. Gross settlement, net settlement et netting

## Gross settlement

Chaque obligation est réglée sans compensation avec des créances inverses.

## Net settlement

Les obligations et créances contractuellement compensables peuvent produire un montant net.

Exemple :

```text
Payable MANSA -> banque       10 000 000 XOF
Receivable banque -> MANSA     3 000 000 XOF
Net payable autorisé           7 000 000 XOF
```

**Condition absolue :** le netting n’est permis que si contrat, entités légales, devise, juridiction et règles de risque l’autorisent.

Le moteur ne doit jamais compenser arbitrairement deux obligations juridiquement distinctes.

---

# 9. Réserves, holds et carry-forward

Supporter :

- réserve fixe ;
- pourcentage de réserve ;
- rolling reserve ;
- réserve par risque ;
- hold jusqu’à date ;
- hold jusqu’à événement ;
- minimum payout ;
- carry-forward si seuil non atteint ;
- blocage Compliance/Risk ;
- blocage dispute.

Une somme `ACCRUED` ou `HELD` peut apparaître comme gagnée économiquement sans être immédiatement retirable.

Cette règle s’applique également aux agents et commerçants.

---

# 10. Génération des batches

Batching configurable par :

- partenaire ;
- entité légale ;
- pays ;
- devise ;
- rail ;
- produit ;
- période ;
- cut-off.

Algorithme conceptuel :

1. sélectionner `ELIGIBLE` ;
2. exclure holds/disputes ;
3. appliquer réserves ;
4. appliquer adjustments ;
5. appliquer withholding/taxes ;
6. appliquer netting autorisé ;
7. appliquer minimum payout ;
8. verrouiller les obligations dans un batch ;
9. produire totaux et hash du contenu ;
10. lancer approval workflow si requis.

Le contenu d’un batch approuvé est immuable. Toute correction produit un nouveau batch/adjustment.

---

# 11. Maker-checker et séparation des tâches

Rôles possibles :

- Finance Maker ;
- Finance Checker ;
- Treasury ;
- Ops ;
- Compliance ;
- Risk ;
- Super Admin contrôlé.

Configuration par seuil :

- approbation simple ;
- double approbation ;
- multi-niveaux ;
- Compliance obligatoire ;
- Treasury obligatoire.

Protection essentielle : un utilisateur ayant modifié les coordonnées bancaires d’un partenaire ne peut pas approuver immédiatement un payout vers ces nouvelles coordonnées lorsque la politique SoD l’interdit.

Les changements critiques peuvent imposer :

- MFA ;
- step-up ;
- cooling period ;
- notification hors bande ;
- allowlist ;
- validation secondaire.

---

# 12. Payout réel

Rails possibles, uniquement si contractuellement et techniquement disponibles :

- virement bancaire ;
- API bancaire ;
- API partenaire ;
- fichier bancaire ;
- settlement account externe ;
- crédit d’un solde interne suivi d’un payout ;
- rail Mobile Money B2B si autorisé ;
- mode manuel exceptionnel sous contrôle.

Le mode manuel :

- nécessite privilèges élevés ;
- justification ;
- preuve ;
- maker-checker ;
- audit ;
- reconciliation obligatoire.

Aucun payout externe ne doit être déclenché depuis le mobile.

---

# 13. Idempotence, concurrence et reprise

Clés d’idempotence obligatoires pour :

- allocation de commission ;
- création payable ;
- création batch ;
- approbation ;
- soumission payout ;
- traitement callback ;
- reversal ;
- adjustment.

Contrôles :

- optimistic locking/version ;
- verrou transactionnel sur sélection batch ;
- unicité d’appartenance d’un payable à un batch actif ;
- déduplication callbacks ;
- gestion callbacks hors ordre ;
- retries exponentiels ;
- DLQ ;
- replay sûr ;
- reprise déterministe après crash.

Invariant : **aucune reprise ne peut produire un double settlement ou double payout**.

---

# 14. Refunds, reversals, chargebacks et adjustments

## Avant settlement

L’obligation peut être réduite ou annulée par reversal lié à l’original.

## Après settlement

Ne jamais modifier l’ancien batch. Créer :

- receivable partenaire ;
- clawback futur si contrat ;
- adjustment négatif ;
- débit de réserve ;
- dispute si nécessaire.

Cas à gérer :

- remboursement total ;
- remboursement partiel ;
- frais remboursables ou non ;
- taxe recalculée ;
- commission agent déjà payée ;
- chargeback tardif ;
- partenaire sans solde suffisant ;
- carry-forward de créance ;
- remboursement multi-devise.

Chaque correction conserve :

- `originalTransactionId` ;
- `originalCommissionAllocationId` ;
- `originalLedgerTransactionId` ;
- `settlementId` éventuel ;
- reason code ;
- auteur ;
- approbateur.

---

# 15. Multi-devise & FX

Toujours distinguer :

- devise transaction ;
- devise commission ;
- devise settlement.

`FxSnapshot` doit conserver :

- paire ;
- taux ;
- source ;
- timestamp ;
- spread ;
- marge FX ;
- règle d’arrondi ;
- résidu d’arrondi ;
- moment de fixation du taux ;
- partie supportant le risque FX.

Aucune conversion implicite.

Les arrondis doivent être déterministes et réconciliables.

---

# 16. Taxes, withholding et facturation

Le moteur doit séparer :

- commission économique ;
- taxe collectée ;
- taxe due ;
- retenue à la source ;
- facture partenaire ;
- avoir ;
- net payé.

Les taux fiscaux sont configurés par juridiction et validés par Compliance/Finance. Aucun taux universel hardcodé.

Supporter selon disponibilité juridique :

- facture partenaire ;
- self-billing ;
- avoir ;
- séquence de numérotation ;
- période fiscale ;
- documents PDF ;
- exports comptables ;
- statut facture.

---

# 17. Reconciliation canonique

Chaîne minimum :

```text
Ledger MANSA
    <-> SettlementBatch
    <-> PayoutInstruction
    <-> banque/partenaire/relevé externe
```

Matching :

- référence exacte ;
- montant ;
- devise ;
- date/période ;
- partenaire ;
- tolérance explicitement configurée.

Catégories d’écarts :

- missing internal ;
- missing external ;
- duplicate ;
- amount mismatch ;
- currency mismatch ;
- reference mismatch ;
- partial payout ;
- returned payout ;
- bank fee ;
- late settlement ;
- orphan transaction ;
- unknown credit ;
- unknown debit.

Aucune tolérance silencieuse : toute tolérance est versionnée et auditable.

---

# 18. Suspense & break management

Un écart non résolu va dans un compte/registre de suspense contrôlé.

Chaque break contient :

- âge ;
- montant ;
- devise ;
- catégorie ;
- propriétaire ;
- priorité ;
- SLA ;
- échéance ;
- commentaires ;
- preuves ;
- historique ;
- résolution.

Dashboard :

- nombre de breaks ;
- montant total ;
- aging `0-1j / 2-3j / 4-7j / 8-30j / >30j` configurable ;
- top partenaires ;
- top causes ;
- SLA breaches.

Interdit : effacer un écart via modification manuelle de solde sans adjustment ledger justifié.

---

# 19. Partner Portal

## 19.1 Isolation

Multi-tenant stricte : un partenaire n’accède qu’à ses entités, contrats, opérations, batches et documents autorisés.

RBAC + ABAC selon :

- organisation ;
- entité ;
- pays ;
- rôle ;
- produit ;
- niveau de sensibilité.

MFA obligatoire pour rôles financiers sensibles.

## 19.2 Dashboard

Afficher :

- volume ;
- nombre opérations ;
- commissions brutes ;
- part partenaire ;
- refunds ;
- chargebacks ;
- taxes ;
- withholding ;
- reserve held/released ;
- adjustments ;
- accrued ;
- eligible ;
- settled ;
- restant dû ;
- prochain settlement ;
- aging ;
- disputes ouvertes.

## 19.3 Batches

Pour chaque batch :

- période ;
- statut ;
- gross ;
- net ;
- taxes ;
- reserve ;
- adjustments ;
- opérations ;
- référence payout ;
- date soumission ;
- date settlement ;
- statut reconciliation.

## 19.4 Exports

Selon droits :

- CSV ;
- XLSX ;
- PDF ;
- format contractuel ;
- API ;
- webhook.

Exports asynchrones volumineux : lien signé temporaire, chiffrement, expiration et audit.

## 19.5 Confidentialité

Ne jamais exposer des données client non nécessaires au partenaire. Masquage/tokenisation des PII et données de paiement.

---

# 20. Admin MANSA — Partner Contract & Settlement Configuration

Écrans minimum :

1. partenaires ;
2. contrats/version ;
3. bénéficiaires ;
4. commission rules ;
5. simulation pricing ;
6. settlement schedules ;
7. settlement accounts ;
8. reserve/hold ;
9. netting ;
10. taxes/withholding ;
11. invoices ;
12. approbations ;
13. batches ;
14. payouts ;
15. reconciliation ;
16. breaks/suspense ;
17. disputes ;
18. reporting ;
19. audit.

Cycle configuration :

```text
DRAFT -> REVIEW -> APPROVED -> ACTIVE -> RETIRED
```

Supporter :

- preview ;
- simulation sur transaction fictive ;
- simulation sur historique sans mutation ;
- publication planifiée ;
- dates d’effet ;
- versioning ;
- rollback prospectif ;
- audit ;
- maker-checker.

Un rollback ne réécrit jamais l’historique.

---

# 21. APIs internes

Exemples d’endpoints conceptuels :

```text
POST /internal/pricing/evaluate
POST /internal/commissions/allocate
GET  /internal/partners/{id}/payables
POST /internal/settlements/batches/generate
POST /internal/settlements/batches/{id}/approve
POST /internal/settlements/batches/{id}/submit
POST /internal/settlements/payouts/{id}/retry
POST /internal/reconciliation/import
POST /internal/reconciliation/run
POST /internal/breaks/{id}/resolve
POST /internal/disputes
POST /internal/disputes/{id}/resolve
```

Exigences :

- auth service-to-service ;
- RBAC/ABAC ;
- idempotency ;
- correlation ID ;
- schema validation ;
- API versioning ;
- rate limiting approprié ;
- audit pour writes sensibles.

Aucune app ne lit/écrit directement les tables ledger.

---

# 22. Events métier

Events minimum :

```text
pricing.calculated
commission.allocated
partner.payable.accrued
partner.payable.eligible
partner.payable.held
settlement.batch.created
settlement.approval.required
settlement.approved
settlement.submitted
settlement.processing
settlement.settled
settlement.partially_settled
settlement.failed
settlement.returned
settlement.reconciliation_pending
settlement.reconciled
settlement.disputed
reconciliation.break.opened
reconciliation.break.resolved
partner.bank_account.changed
partner.contract.activated
```

Chaque event :

- `eventId` unique ;
- `eventType` ;
- `version` ;
- `occurredAt` ;
- `correlationId` ;
- `causationId` ;
- entité/pays ;
- ressource métier ;
- payload minimisé.

Outbox pattern recommandé pour événements issus d’une transaction DB critique.

Consumers idempotents. DLQ et replay contrôlé.

---

# 23. Webhooks partenaires

Si activés contractuellement :

- signature HMAC ou équivalent ;
- timestamp ;
- nonce ;
- protection replay ;
- secret rotatif ;
- retry exponentiel ;
- statut de livraison ;
- désactivation automatique après seuil configurable ;
- possibilité de replay manuel audité.

Ne jamais envoyer credentials, PAN complet, secrets ou PII inutile.

---

# 24. Sécurité et fraude interne

Contrôles obligatoires :

- chiffrement coordonnées de settlement ;
- Vault/KMS ;
- rotation secrets ;
- mTLS lorsque disponible ;
- IP/network allowlists pour endpoints sensibles ;
- MFA/step-up ;
- least privilege ;
- accès JIT pour opérations exceptionnelles ;
- journal d’audit immuable ;
- détection modification inhabituelle ;
- alerte changement compte bancaire ;
- cooling period configurable ;
- séparation maker/checker ;
- contrôle insider threat.

Scénarios fraude à couvrir :

- compte partenaire compromis ;
- admin compromis ;
- changement frauduleux de compte bancaire ;
- double payout ;
- batch artificiellement gonflé ;
- adjustment abusif ;
- fausse résolution de break ;
- manipulation de commission rule ;
- webhook falsifié.

---

# 25. Observabilité & FinOps

Métriques par partenaire/pays/devise/rail :

- accrued payable ;
- eligible payable ;
- held payable ;
- settled amount ;
- settlement aging ;
- batch count ;
- payout success rate ;
- payout failure rate ;
- return rate ;
- reconciliation pending amount ;
- unreconciled amount/count ;
- suspense amount/aging ;
- settlement latency ;
- retry count ;
- adjustments ;
- refunds ;
- chargebacks ;
- reserve balance ;
- expected MANSA margin ;
- realized MANSA margin ;
- margin variance.

Alertes :

- double payout potentiel ;
- payout supérieur au payable ;
- montant inhabituel ;
- batch bloqué ;
- bank account change ;
- reconciliation break majeur ;
- suspense âgé ;
- SLA dépassé ;
- dérive de marge ;
- callbacks anormaux ;
- volume anormal.

Logs structurés sans secrets ni données sensibles inutiles.

---

# 26. Reporting, audit et clôture

Tous les relevés doivent être reproductibles depuis :

- snapshots tarifaires ;
- ledger ;
- batches ;
- payouts ;
- reconciliation.

Audit append-only pour :

- règles ;
- contrats ;
- approbations ;
- coordonnées de settlement ;
- simulations sensibles ;
- batches ;
- payouts ;
- reversals ;
- adjustments ;
- disputes ;
- rapprochements ;
- résolutions de breaks.

Clôture de période :

- verrouillage des périodes fermées ;
- écritures correctives dans période ultérieure ;
- aucune réécriture rétroactive ;
- export Finance/Compliance/audit externe.

---

# 27. Disputes partenaires

Le Partner Portal permet une contestation sans mutation ledger.

Workflow :

```text
OPEN -> UNDER_REVIEW -> RESOLVED
                    -> REJECTED
```

Une décision favorable peut créer un adjustment lié à la dispute.

La dispute conserve :

- reason code ;
- preuves ;
- communications ;
- owner ;
- SLA ;
- décision ;
- adjustment ;
- audit.

---

# 28. Agents et commerçants

Distinguer obligatoirement :

- commission gagnée ;
- commission accrued ;
- commission éligible ;
- solde disponible ;
- réserve ;
- hold ;
- dette/avance ;
- payout ;
- liquidité opérationnelle.

Le fait qu’une commission soit affichée comme `gagnée` ne signifie pas qu’elle est immédiatement retirable.

Les délais et conditions sont configurables par contrat/risk policy.

---

# 29. Business continuity

Si le rail de payout est indisponible :

- conserver les obligations dans le ledger ;
- ne pas perdre les allocations ;
- placer le payout en attente ;
- retry selon politique ;
- permettre désactivation d’urgence du rail ;
- permettre reroutage uniquement si contractuellement autorisé ;
- mode manuel contrôlé en dernier recours ;
- reconciliation renforcée après incident.

Prévoir runbooks :

- banque indisponible ;
- API Mobile Money indisponible ;
- fichier rejeté ;
- callback perdu ;
- double callback ;
- outage interne ;
- restauration DB ;
- reprise de batch ;
- retour bancaire massif.

---

# 30. Règles d’erreur et reprise

Codes métier minimum :

```text
SETTLEMENT_NOT_ELIGIBLE
SETTLEMENT_HELD
SETTLEMENT_ALREADY_BATCHED
BATCH_ALREADY_SUBMITTED
APPROVAL_REQUIRED
SEGREGATION_OF_DUTIES_VIOLATION
PAYOUT_DESTINATION_NOT_VERIFIED
PAYOUT_PROVIDER_UNAVAILABLE
PAYOUT_DUPLICATE
PAYOUT_REJECTED
PAYOUT_RETURNED
RECONCILIATION_MISMATCH
RECONCILIATION_DUPLICATE
RECONCILIATION_ORPHAN
FX_RATE_MISSING
CONTRACT_NOT_ACTIVE
NETTING_NOT_ALLOWED
RESERVE_POLICY_BLOCK
```

Les erreurs externes sont normalisées mais la référence brute du provider est conservée de façon sécurisée.

---

# 31. Invariants financiers automatisés

Tests/invariants bloquants :

1. somme débits = somme crédits par transaction ledger et devise ;
2. aucune écriture posted n’est modifiable ;
3. aucune allocation négative hors reversal/adjustment explicite ;
4. somme économique du snapshot = résultat Pricing attendu ;
5. aucun payable ne peut être réglé deux fois ;
6. aucun payout > payable éligible sans adjustment autorisé ;
7. aucun batch ne contient deux fois la même obligation ;
8. aucune obligation ne disparaît entre accrued et clôture ;
9. tout `SETTLED` possède une preuve externe appropriée ;
10. tout `RECONCILED` possède un rapprochement réussi ;
11. toute conversion FX a un taux snapshot ;
12. tout adjustment référence une cause et un auteur ;
13. toute modification sensible est auditée ;
14. tout netting est explicitement autorisé ;
15. toute période clôturée reste immuable.

---

# 32. Tests d’acceptation obligatoires

## Pricing/allocations

- multi-bénéficiaires ;
- fixe ;
- % ;
- fixe + % ;
- tiers ;
- minimum ;
- cap ;
- changement à date d’effet ;
- snapshot historique ;
- campagne ;
- pays/devise/segment différents.

## Lifecycle

- success ;
- failed ;
- reversed ;
- refund total ;
- refund partiel ;
- chargeback tardif ;
- adjustment ;
- commission reconnue trop tôt interdite.

## Settlement

- daily ;
- weekly ;
- custom ;
- cut-off ;
- weekend ;
- jour férié ;
- seuil minimum ;
- carry-forward ;
- hold ;
- reserve ;
- gross ;
- netting autorisé ;
- netting interdit ;
- payout partiel ;
- returned payout.

## FX/taxes

- devise transaction != settlement ;
- taux manquant ;
- arrondi ;
- résidu ;
- tax ;
- withholding ;
- facture ;
- avoir.

## Sécurité

- maker-checker ;
- double approbation ;
- modification coordonnées ;
- cooling period ;
- MFA ;
- tenant isolation ;
- privilege escalation refusée ;
- webhook signature invalide ;
- replay webhook.

## Idempotence/reprise

- double clic ;
- double création batch ;
- double soumission ;
- callback dupliqué ;
- callback hors ordre ;
- crash après soumission provider mais avant commit local ;
- DLQ + replay ;
- retry provider.

## Reconciliation

- exact match ;
- montant différent ;
- devise différente ;
- duplicate ;
- missing internal ;
- missing external ;
- orphan ;
- bank fee ;
- returned payout ;
- suspense ;
- aging ;
- résolution break.

## Partner Portal

- dashboard ;
- drill-down ;
- export ;
- accès organisation incorrect refusé ;
- PII masquée ;
- dispute ;
- MFA ;
- audit.

## Performance/résilience

- batch très volumineux ;
- traitement parallèle ;
- provider lent ;
- provider down ;
- DB failover ;
- reprise après incident ;
- restauration et reconciliation post-restauration.

---

# 33. Critères Go/No-Go production

**NO-GO** si l’un des points suivants n’est pas validé :

- ledger double entrée et invariants ;
- idempotence end-to-end ;
- destination payout vérifiée ;
- maker-checker sur changements sensibles ;
- reconciliation opérationnelle ;
- suspense/break queue opérationnelle ;
- audit append-only ;
- monitoring/alertes ;
- runbooks incidents ;
- tests refunds/chargebacks ;
- tests double payout ;
- tests multi-devise ;
- isolation Partner Portal ;
- procédures Finance/Ops validées ;
- contrat/règles partenaires actifs et versionnés.

---

# 34. Responsabilités opérationnelles

## Product

- définition business des règles ;
- UX Admin/Partner Portal ;
- non-régression fonctionnelle.

## Finance/Treasury

- comptes de settlement ;
- cut-offs ;
- approbations ;
- clôture ;
- reporting.

## Ops

- batches ;
- exceptions ;
- breaks ;
- incidents ;
- escalades partenaires.

## Risk/Compliance

- holds ;
- réserves ;
- pays/partenaires autorisés ;
- contrôle fraude interne ;
- exigences réglementaires.

## Engineering

- ledger ;
- pricing ;
- settlement ;
- reconciliation ;
- sécurité ;
- observabilité ;
- tests.

## Security

- secrets ;
- clés ;
- accès privilégiés ;
- détection ;
- audit sécurité.

---

# 35. Ordre d’implémentation recommandé pour Codex

1. consolider modèles `PartnerContract`, `CommissionRule`, `PricingSnapshot` ;
2. ajouter comptes ledger payables/receivables/reserve/suspense ;
3. implémenter allocation immutable + events/outbox ;
4. implémenter `PartnerPayable` lifecycle ;
5. implémenter schedule + eligibility ;
6. implémenter batch generation idempotente ;
7. implémenter approval/maker-checker ;
8. implémenter abstraction `PayoutProvider` + mock ;
9. implémenter payout state machine ;
10. implémenter reconciliation engine + import provider ;
11. implémenter breaks/suspense ;
12. implémenter refunds/chargebacks/clawback ;
13. implémenter Admin configuration/versioning ;
14. implémenter Partner Portal read-only ;
15. ajouter disputes ;
16. ajouter exports/API/webhooks ;
17. ajouter observabilité et runbooks ;
18. exécuter invariants/tests de charge/sécurité ;
19. brancher un partenaire réel uniquement après validation sandbox/recette.

---

# 36. Définition de terminé

Cette spécification est considérée implémentée uniquement si :

- le Pricing Engine produit un snapshot versionné ;
- les obligations partenaires existent dans le ledger ;
- le settlement les transforme en payouts contrôlés ;
- la reconciliation confirme les mouvements externes ;
- les écarts sont gérés en suspense/breaks ;
- refunds/chargebacks créent reversals/adjustments ;
- le Partner Portal montre des chiffres reproductibles ;
- l’Admin peut configurer sans hardcode les règles contractuelles ;
- toutes les actions sensibles sont sécurisées et auditées ;
- les invariants financiers et tests d’acceptation passent ;
- aucun partenaire ne peut recevoir deux fois la même obligation.

---

# 37. Règle finale

MANSA ne doit jamais considérer qu’une commission est « payée » simplement parce qu’elle a été calculée ou comptabilisée.

Une commission partenaire suit obligatoirement cette logique :

```text
CALCULÉE
-> SNAPSHOTTÉE
-> COMPTABILISÉE
-> ACCRUED
-> ELIGIBLE
-> BATCHÉE
-> APPROUVÉE
-> SOUMISE
-> RÉGLÉE EXTERNEMENT
-> RAPPROCHÉE
```

Toute exception doit être explicite, contractuelle, contrôlée et auditée.
