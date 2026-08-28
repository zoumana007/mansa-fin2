# 87B — MANSA Partner Reconciliation — Matching, Cut-off, Evidence & Financial Controls

> **Statut : CANONIQUE / PRODUCTION-CRITICAL / SPECIFIED / DOCUMENTED**
>
> Ce document complète `87` et `87A`. Il ne remplace ni le moteur d’attribution, ni le Revenue Engine, ni le canon `85` de settlement/payables/receivables. Il fixe les règles qui manquaient pour rendre le rapprochement partenaire déterministe, auditable et exploitable par Finance/Ops.

---

## 1. Invariants de rapprochement

1. Un montant « attendu » n’est jamais présenté comme cash reçu.
2. Une commission `CONFIRMED` n’implique pas que la facture a été émise, ni qu’elle a été payée, ni que le cash est rapproché.
3. Toute ligne externe ingérée conserve sa provenance, son hash, son fichier/source, son timestamp d’ingestion et son schéma.
4. Aucun rapprochement ne fusionne deux devises sans FX snapshot explicite.
5. Aucun break financier n’est fermé par simple édition de champ : il faut une résolution avec evidence + reason code.
6. Les corrections historiques passent par adjustment/version/event append-only.
7. Les règles de matching, tolérances et cut-off sont versionnées par partenaire/contrat/legal entity.
8. Le résultat d’un run reste reproductible à partir des mêmes entrées et de la même `algorithmVersion`.

---

## 2. Sources et ordre de vérité

Les sources sont qualifiées par rôle, pas par confiance universelle.

### 2.1 Sources possibles

- MANSA payment/ledger reference ;
- `PartnerConversion` + `ConversionEvent` ;
- S2S webhook signé ;
- Partner API ;
- statement CSV/SFTP ;
- invoice ;
- settlement advice ;
- bank/provider confirmation ;
- manual evidence approuvée.

### 2.2 Principe

Une source peut être autoritative pour un champ et non pour un autre.

Exemple :
- MANSA Payment peut être autoritatif pour `amountPaid` ;
- le partenaire peut être autoritatif pour `bookingStatus` ;
- le contrat snapshoté est autoritatif pour `commissionRule` ;
- la banque/provider confirmation est autoritative pour `cashReceived`.

Le moteur stocke `fieldEvidence[]` lorsqu’une décision dépend de plusieurs sources.

---

## 3. Canonical Reconciliation Key

Chaque verticale définit une hiérarchie de clés de matching.

### 3.1 Clés fortes

Exemples :
- `partnerId + sourceReference` ;
- `partnerId + partnerOrderId` ;
- `partnerId + bookingId` ;
- `partnerId + transactionReference` ;
- `partnerId + esimOrderId` ;
- `partnerId + policyId` ;
- `partnerId + giftCardOrderId`.

### 3.2 Clés secondaires

Si aucune clé forte n’est disponible :
- montant exact ;
- devise ;
- event type ;
- timestamp dans tolérance ;
- campaign/attributionId ;
- pseudonymous customer reference contractuellement autorisée.

Le fuzzy matching ne peut jamais auto-confirmer une écriture financière sensible au-dessus du seuil configuré : il crée un break `MANUAL_REVIEW_REQUIRED`.

---

## 4. Matching engine

Le matching s’exécute par étapes déterministes :

1. exact strong-key match ;
2. exact alternate-key match ;
3. one-to-many / many-to-one selon capability contractuelle ;
4. constrained secondary match ;
5. unresolved -> break.

Résultats :

`EXACT_MATCH`, `PARTIAL_MATCH`, `AGGREGATE_MATCH`, `AMBIGUOUS_MATCH`, `NO_MATCH`, `DUPLICATE_MATCH`, `CONFLICTING_MATCH`.

Chaque match conserve :
- `matchRuleId` ;
- `algorithmVersion` ;
- input references ;
- score si matching secondaire ;
- amount delta ;
- timestamp delta ;
- currency ;
- decisionAt ;
- auto/manual ;
- reviewer si manuel.

---

## 5. One-to-many et many-to-one

Le système doit supporter explicitement :

- une commande partenaire réglée par plusieurs paiements ;
- plusieurs commandes agrégées dans une ligne de settlement ;
- commission consolidée par période ;
- refund partiel ;
- chargeback partiel ;
- split par legal entity ou devise.

Aucune agrégation n’est implicite : elle dépend d’une `AggregationRuleSnapshot` versionnée.

---

## 6. Tolérances et matérialité

`ReconciliationTolerancePolicy` contient au minimum :

- tolérance montant absolue ;
- tolérance montant en bps/% ;
- tolérance timestamp ;
- rounding mode ;
- taxes/withholding tolerance ;
- FX tolerance ;
- auto-resolve threshold ;
- maker-checker threshold ;
- materiality severity thresholds.

Une tolérance ne modifie jamais le montant comptable réel : elle détermine seulement si un écart peut être accepté automatiquement ou doit devenir un break.

---

## 7. Cut-off et périodes financières

Chaque partenaire/legal entity possède une `ReconciliationCalendar` :

- timezone ;
- business day calendar ;
- statement period ;
- settlement period ;
- invoice period ;
- close cut-off ;
- grace period ;
- late-arrival policy ;
- holiday rules.

Les événements reçus après cut-off sont marqués `LATE_ARRIVAL` et traités dans la période suivante ou via adjustment selon policy.

Le moteur distingue :
- `occurredAt` ;
- `partnerReportedAt` ;
- `receivedAt` ;
- `validatedAt` ;
- `accountingPeriod` ;
- `settlementPeriod`.

---

## 8. Break taxonomy renforcée

En plus du canon 87 :

- `MISSING_MANSA_SIDE` ;
- `MISSING_PARTNER_SIDE` ;
- `MULTIPLE_CANDIDATES` ;
- `AGGREGATION_MISMATCH` ;
- `PARTIAL_REFUND_MISMATCH` ;
- `TAX_MISMATCH` ;
- `WITHHOLDING_MISMATCH` ;
- `FX_RATE_MISMATCH` ;
- `CUT_OFF_MISMATCH` ;
- `LATE_ARRIVAL` ;
- `INVALID_LEGAL_ENTITY` ;
- `INVALID_PERIOD` ;
- `STATEMENT_TOTAL_MISMATCH` ;
- `INVOICE_TOTAL_MISMATCH` ;
- `SETTLEMENT_TOTAL_MISMATCH` ;
- `CASH_NOT_RECEIVED` ;
- `CASH_UNALLOCATED` ;
- `EVIDENCE_CONFLICT`.

Chaque break a severity, monetary exposure, age, owner, SLA, source refs, evidence refs et finance impact.

---

## 9. Aging et SLA

Buckets minimaux :

`0-1d`, `2-3d`, `4-7d`, `8-14d`, `15-30d`, `31-60d`, `60d+`.

Le dashboard expose :
- break count ;
- exposure amount ;
- oldest break ;
- mean/median resolution time ;
- partner response SLA ;
- finance owner ;
- concentration par partenaire/pays/verticale.

Les breaks critiques dépassant SLA créent alerte + Case Management.

---

## 10. Statement control totals

Chaque statement doit pouvoir fournir ou dériver :

- row count ;
- gross amount total ;
- refund total ;
- net amount ;
- commission total ;
- taxes/withholding ;
- currency ;
- period ;
- checksum.

Le moteur vérifie d’abord les control totals avant le row-level matching. Un fichier dont les totaux sont incohérents peut être `QUARANTINED` sans contaminer les écritures aval.

---

## 11. Invoice & receivable boundary

Le canon 87B calcule et rapproche la preuve économique ; le canon 85 reste autoritatif pour receivable/payable/settlement.

États conceptuels distincts :

`COMMISSION_CONFIRMED -> BILLING_ELIGIBLE -> INVOICED -> RECEIVABLE_OPEN -> PARTIALLY_COLLECTED -> COLLECTED -> RECONCILED`.

Le système ne doit jamais afficher « commission payée » lorsque seul le partenaire a déclaré `PAID` mais qu’aucune preuve de cash/settlement n’est rapprochée.

---

## 12. Cash allocation

Lorsqu’un règlement couvre plusieurs factures/settlements :

- matching exact reference si possible ;
- allocation contractuelle/documentée ;
- partial allocation ;
- overpayment ;
- underpayment ;
- unapplied cash ;
- refund/credit note handling.

Toute allocation manuelle au-dessus du seuil nécessite maker-checker.

---

## 13. FX et multi-currency

Conserver séparément :

- transaction currency ;
- commission currency ;
- invoice currency ;
- settlement currency ;
- reporting currency.

Chaque conversion/commission/settlement référence son `fxSnapshotId` quand conversion nécessaire. Le dashboard ne mélange jamais des montants multi-devises sans afficher la devise de reporting et la règle FX.

---

## 14. Taxes et withholding

Le moteur conserve :

- gross commission ;
- tax basis ;
- tax amount ;
- withholding amount ;
- net receivable ;
- tax jurisdiction ;
- tax rule version ;
- supporting document reference.

Une divergence fiscale n’est pas auto-corrigée par le moteur d’attribution ; elle devient break Finance/Tax.

---

## 15. Evidence model

`ReconciliationEvidence` :

- `evidenceId` ;
- type ;
- source ;
- sourceReference ;
- file/hash ;
- collectedAt ;
- validFrom/validTo si applicable ;
- schemaVersion ;
- retentionClass ;
- redaction status ;
- access scope ;
- verification status.

Les pièces sensibles sont chiffrées et protégées par RBAC/ABAC ; seules les métadonnées nécessaires apparaissent dans les dashboards.

---

## 16. Data quality gates

Avant matching :

- required IDs ;
- valid currency ISO ;
- valid amount scale ;
- valid timestamps/timezone ;
- period coherence ;
- partner/legal entity coherence ;
- schema version ;
- duplicate line/file detection ;
- impossible negative/positive sign checks selon event type.

Résultats : `ACCEPTED`, `ACCEPTED_WITH_WARNINGS`, `QUARANTINED`, `REJECTED`.

---

## 17. Underreporting controls

Comparer périodiquement :

- MANSA observed clicks vs partner conversions ;
- MANSA Payment attributed volume vs partner reported volume ;
- expected refunds vs reported refunds ;
- commission calculated vs commission reported ;
- statement completeness vs API/webhook events ;
- historical baseline par partner/campaign.

Les anomalies créent signal, pas accusation automatique. Seuils, saisonnalité et changements contractuels doivent être pris en compte.

---

## 18. Operational UX

### Reconciliation Run detail

Afficher :
- période/timezone/cut-off ;
- sources et freshness ;
- control totals ;
- exact/partial/unmatched ;
- amount deltas ;
- breaks par severity ;
- version de l’algorithme ;
- comparaison avec run précédent.

### Break detail

Afficher side-by-side :
- ligne MANSA ;
- ligne partenaire ;
- invoice/settlement evidence ;
- clés de matching ;
- différences mises en évidence ;
- timeline ;
- actions autorisées.

Actions : `ASSIGN`, `REQUEST_EVIDENCE`, `LINK_MATCH`, `UNLINK_MATCH`, `PROPOSE_ADJUSTMENT`, `CREATE_CASE`, `RESOLVE`, `ESCALATE`.

---

## 19. API / events additionnels

Events internes :

- `partner.reconciliation.run.started` ;
- `partner.reconciliation.control_totals.failed` ;
- `partner.reconciliation.match.created` ;
- `partner.reconciliation.match.ambiguous` ;
- `partner.reconciliation.break.opened` ;
- `partner.reconciliation.break.escalated` ;
- `partner.reconciliation.break.resolved` ;
- `partner.reconciliation.cash.unallocated` ;
- `partner.reconciliation.late_arrival.detected`.

APIs Control indicatives :

- `GET /v1/reconciliation-runs/{id}/matches` ;
- `GET /v1/reconciliation-runs/{id}/breaks` ;
- `POST /v1/reconciliation-breaks/{id}/link` ;
- `POST /v1/reconciliation-breaks/{id}/request-evidence` ;
- `POST /v1/reconciliation-breaks/{id}/escalate` ;
- `POST /v1/reconciliation-runs/{id}/rerun` avec dry-run/version explicite.

---

## 20. Acceptance tests additionnels

1. strong-key exact match produit un seul match ;
2. duplicate source reference n’est pas double-compté ;
3. ambiguous secondary match crée break, pas auto-match ;
4. one payment -> multiple orders selon règle autorisée ;
5. aggregated settlement -> multiple commissions ;
6. partial refund produit delta exact ;
7. amount within tolerance accepté sans modifier montant réel ;
8. amount beyond tolerance crée break ;
9. timestamp beyond tolerance crée break ;
10. wrong currency ne matche jamais implicitement ;
11. FX snapshot absent bloque la conversion de reporting ;
12. late arrival après cut-off suit policy versionnée ;
13. statement control total incohérent -> quarantine ;
14. statement checksum mismatch -> reject/quarantine ;
15. invoice total mismatch -> break ;
16. partner says paid sans cash evidence -> non réconcilié ;
17. partial cash allocation correctement suivie ;
18. unapplied cash visible séparément ;
19. tax mismatch escaladé Finance/Tax ;
20. withholding mismatch n’est pas auto-corrigé ;
21. rerun même inputs + même algorithmVersion reproduit résultat ;
22. nouvelle algorithmVersion ne réécrit pas run historique ;
23. break closure exige reason + evidence ;
24. financial adjustment au-dessus seuil exige maker-checker ;
25. tenant isolation empêche cross-partner evidence access ;
26. redacted logs n’exposent pas PII ;
27. aged break déclenche SLA alert ;
28. underreporting signal compare plusieurs sources sans auto-sanction ;
29. multi-currency dashboard affiche reporting currency/asOf ;
30. offboarding conserve runs, matches, breaks, evidence et audit.

---

## 21. Statut d’implémentation

Tout ce document reste **SPECIFIED / DOCUMENTED** tant que migrations, services, queues, matching engine, ingestion statement, APIs Control, dashboards, alerting et tests automatisés correspondants n’ont pas été démontrés dans le code et les environnements cibles.
