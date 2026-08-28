# 87C — MANSA Partner Revenue Engine — Calculation Semantics, Accrual & Billing Controls

> **Statut : CANONIQUE / PRODUCTION-CRITICAL / SPECIFIED / DOCUMENTED**
>
> Ce document complète `87`, `87A` et `87B` sans les remplacer. Il précise la sémantique de calcul qui doit rester déterministe lorsque les contrats utilisent pourcentages, CPA/CPL, first-deposit bounty, revenue share, recurring share, paliers, bonus, caps/floors, hybrides, taxes et FX.
>
> Le canon `85` reste autoritatif pour les objets comptables de receivable/payable, les settlement batches, les paiements et le rapprochement financier final. `87C` détermine uniquement **ce qui est économiquement dû/à recevoir, pourquoi, selon quelle version de contrat, et quand cette valeur devient éligible à facturation**.

---

## 1. Invariants absolus

1. Un calcul de commission est reproductible à partir de ses inputs, de ses snapshots et de `calculationVersion`.
2. Aucun changement de contrat futur ne recalcule silencieusement une conversion historique.
3. Aucun montant n’est calculé à partir d’un taux « courant » sans effective dating.
4. `GMV`, `eligibleBase`, `grossCommission`, `netCommission`, `receivable`, `invoiceAmount`, `cashCollected` et `recognizedRevenue` sont des notions distinctes.
5. Toute correction financière est append-only via adjustment/version ; jamais d’édition destructive d’un `CommissionSnapshot`.
6. Les paliers, caps, floors, bonus et minimums sont appliqués dans un ordre explicite et versionné.
7. Les taxes/withholding/FX ne sont jamais implicites ; chaque transformation conserve ses snapshots.
8. Une source partenaire déclarant un montant de commission n’est pas automatiquement autoritative : elle est comparée au calcul MANSA et au contrat.
9. Une commission ne devient `CONFIRMED` que si ses conditions de validation/hold/evidence sont satisfaites.
10. Une panne analytics ou reporting ne doit pas interrompre un paiement utilisateur essentiel ; le calcul de revenu peut être différé et réconcilié.

---

## 2. CommissionPlan versionné

`CommissionPlan` est une définition logique. Toute modification crée une nouvelle `CommissionPlanVersion` avec :

- `planVersionId` ;
- `partnerContractVersionId` ;
- `legalEntityId` ;
- pays/verticale/produit/campaign scopes ;
- `effectiveFrom`, `effectiveTo?` ;
- timezone contractuelle ;
- devise de calcul ;
- type de rémunération ;
- paramètres de base ;
- exclusions ;
- hold period ;
- refund/chargeback policy ;
- taxes/withholding policy ;
- FX policy ;
- caps/floors ;
- tiers ;
- bonus ;
- recurring rules ;
- billing eligibility rules ;
- rounding policy ;
- approval status ;
- maker/checker ;
- audit metadata.

Une version ne peut être activée si ses périodes chevauchent de façon ambiguë une autre version applicable au même scope, sauf priorité contractuelle explicite.

---

## 3. Types de rémunération supportés

### 3.1 Flat fee

Montant fixe par conversion éligible :

`commission = fixedAmount`

Le contrat précise si le montant est par order, booking, user, item, ticket, activation, renewal ou autre unité.

### 3.2 Percentage

`commission = eligibleBase × rate`

`eligibleBase` est défini explicitement : gross paid, net of VAT, net of refund, merchant subtotal, margin, premium, fare excluding taxes, deposit amount, etc.

### 3.3 CPA / CPL

- CPA : action qualifiée définie contractuellement ;
- CPL : lead qualifié selon critères précis.

Un `SIGNUP` seul ne devient pas CPA si le contrat exige KYC, first purchase ou activation.

### 3.4 First-deposit bounty

Le moteur vérifie :

- premier dépôt réellement éligible ;
- minimum contractuel ;
- délai depuis signup ;
- pays/KYC/licence ;
- absence de self-referral/fraude ;
- éventuelle période de hold.

Un second dépôt ne peut jamais produire un second first-deposit bounty.

### 3.5 Revenue share

Le contrat définit précisément :

- base de revenu ;
- période ;
- exclusions ;
- netting autorisé ou interdit ;
- traitement des refunds/chargebacks ;
- éventuel carry-forward négatif ;
- plafond/plancher ;
- reporting source.

Aucun « revenue share » générique ne peut être implémenté sans formule contractuelle exacte.

### 3.6 Processing fee

Peut être fixe, variable ou hybride, mais reste distinct d’une commission commerciale et du frais facturé à l’utilisateur.

### 3.7 Recurring share

Une conversion racine peut ouvrir un `RecurringCommissionSchedule` lié à : subscription, renewal, monthly active account, recurring premium, top-up plan ou autre événement autorisé.

Chaque occurrence reste un objet distinct, relié à la conversion racine et à sa version contractuelle.

### 3.8 Hybrid

Le moteur supporte composition explicite :

`flat + percentage`, `CPA + recurring`, `base rate + tier bonus`, etc.

Chaque composant possède son propre line item pour audit et reconciliation.

---

## 4. EligibleBase déterministe

`EligibleBaseSnapshot` contient :

- raw transaction amount ;
- transaction currency ;
- included/excluded taxes ;
- discounts ;
- shipping/service fees ;
- refunded amount connu au moment du snapshot ;
- excluded categories/SKUs ;
- contract-specific deductions ;
- resulting eligible amount ;
- source references ;
- rule version ;
- calculatedAt.

Le moteur n’utilise jamais un champ `amount` ambigu. Chaque verticale mappe ses champs vers une base canonique documentée.

Exemples :
- hôtel : room subtotal vs taxes/local fees ;
- vol : base fare vs airport taxes ;
- eSIM : package price vs provider fee ;
- assurance : premium eligible vs taxes ;
- crédit : fee/revenue basis explicitement contractuelle ;
- gaming réglementé : base autorisée par contrat/réglementation, sans transformer MANSA en opérateur de pari.

---

## 5. Ordre de calcul canonique

L’ordre par défaut est :

1. résoudre contract/version applicable ;
2. vérifier conversion éligible ;
3. calculer `eligibleBase` ;
4. appliquer rate/fixed/CPA/CPL/recurring components ;
5. calculer tiers ;
6. appliquer bonus contractuels ;
7. appliquer floor ;
8. appliquer cap ;
9. appliquer rounding ;
10. calculer taxes/withholding selon policy ;
11. appliquer FX si devise de settlement/reporting différente ;
12. produire `CommissionSnapshot` + line items ;
13. placer en hold si requis ;
14. confirmer seulement après conditions de validation.

Un contrat peut définir un ordre différent ; dans ce cas `CalculationOrderSnapshot` le rend explicite.

---

## 6. Tiers et paliers de volume

`TierRule` précise :

- métrique : conversions, GMV, eligibleBase, nouveaux clients, revenu, autre ;
- scope : partner, campaign, country, legal entity, vertical ;
- période : day/week/month/quarter/contract period ;
- seuils ;
- taux/montants ;
- mode `MARGINAL` ou `RETROACTIVE` ;
- reset policy ;
- timezone ;
- late-arrival policy.

### 6.1 Marginal

Chaque tranche ne s’applique qu’au volume dans cette tranche.

### 6.2 Retroactive

Quand un seuil est atteint, le nouveau taux peut s’appliquer à toute la période si le contrat le prévoit. Cela produit des `TierTrueUpAdjustment` append-only pour les conversions déjà snapshotées ; aucun snapshot historique n’est écrasé.

Les late arrivals après cut-off suivent `ReconciliationCalendar` et peuvent créer un true-up sur période suivante.

---

## 7. Caps, floors, budgets et guardrails

Supporter séparément :

- cap par conversion ;
- cap par utilisateur pseudonyme si juridiquement autorisé ;
- cap par campagne ;
- cap par jour/mois/contrat ;
- floor par conversion ;
- minimum payout/billing threshold ;
- sponsor budget ;
- co-funded reward budget ;
- maximum liability.

Un cap atteint peut :

- stopper nouvelle exposure ;
- continuer l’exposition mais rendre la commission non éligible ;
- basculer sur un autre plan ;
- déclencher approval.

Le comportement est contractuel et ne doit jamais être implicite.

---

## 8. Bonus et incentives

`CommissionBonusRule` peut dépendre de :

- volume ;
- qualité ;
- taux de conversion ;
- campagne ;
- nouveaux clients ;
- objectifs de période ;
- SLA partner ;
- autre condition contractuelle autorisée.

Les bonus ne peuvent pas dépendre d’un critère discriminatoire interdit ou d’une métrique non auditée.

Les bonus de fin de période produisent des line items/adjustments séparés, pas une modification opaque des commissions unitaires.

---

## 9. Recurring commissions et cohortes

`RecurringCommissionSchedule` contient :

- root conversion ;
- partner/customer pseudonymous reference ;
- cadence ;
- start/end ;
- max occurrences ;
- renewal event required ;
- active/cancelled status ;
- plan version ;
- hold period ;
- country/legal entity ;
- nextExpectedAt.

Règles :

- aucune occurrence sans preuve d’événement éligible ;
- cancellation stoppe futures occurrences ;
- refund peut reverse occurrence ciblée ;
- changement de contrat futur n’altère pas les occurrences historiques ;
- migration vers une nouvelle version de plan doit être explicitement prévue.

Le reporting distingue acquisition bounty et recurring revenue share.

---

## 10. Hold et validation

`CommissionHoldPolicy` peut dépendre de :

- refund window ;
- chargeback window ;
- partner confirmation ;
- KYC/activation completion ;
- booking consumed/stay completed ;
- eSIM activated ;
- policy issued ;
- subscription survived N days ;
- loan disbursed ;
- statement received ;
- fraud review.

États opérationnels supplémentaires :

`HOLD_ACTIVE`, `HOLD_EXPIRED_AWAITING_EVIDENCE`, `READY_TO_CONFIRM`, `BLOCKED_BY_DISPUTE`, `BLOCKED_BY_FRAUD_REVIEW`.

Ces états opérationnels n’ajoutent pas de nouvelles valeurs à la state machine Commission canonique ; ils expliquent pourquoi `PENDING_CONFIRMATION` n’avance pas.

---

## 11. CommissionCalculationTrace

Chaque snapshot conserve une trace lisible machine + humain :

- input facts ;
- contract/version ;
- eligibility decisions ;
- base calculation ;
- line items ;
- tier chosen ;
- bonus ;
- cap/floor ;
- rounding ;
- tax/withholding ;
- FX ;
- final gross/net ;
- hold reason ;
- evidence refs ;
- calculationVersion ;
- correlationId.

Control doit pouvoir afficher « Comment ce montant a été calculé ? » sans relancer une formule actuelle.

---

## 12. Taxes, withholding et net/gross semantics

Conserver au minimum :

- `grossCommissionMinor` ;
- `taxBasisMinor` ;
- `taxAmountMinor` ;
- `withholdingMinor` ;
- `netCommissionMinor` ;
- `taxRuleVersionId` ;
- `taxJurisdiction` ;
- supporting evidence.

Le moteur ne décide pas seul d’une obligation fiscale ; il applique une policy validée/versionnée par Tax/Legal.

`grossCommission` et `netCommission` ne doivent jamais être mélangés dans dashboards, invoices ou statements.

---

## 13. FX semantics

Séparer :

- source transaction currency ;
- eligible base currency ;
- commission calculation currency ;
- invoice currency ;
- settlement currency ;
- reporting currency.

`FxSnapshot` conserve provider/source, rate, timestamp, pair, spread/markup si contractuellement applicable, rounding et version.

Une conversion historique n’est jamais recalculée au taux FX courant lors d’un rerun de reporting.

---

## 14. Refunds, cancellations et chargebacks

Événements aval créent des adjustments :

- `FULL_REVERSAL` ;
- `PARTIAL_REVERSAL` ;
- `REFUND_TRUE_UP` ;
- `CHARGEBACK_REVERSAL` ;
- `CANCELLATION_REVERSAL` ;
- `TIER_TRUE_UP` ;
- `MANUAL_CORRECTION` ;
- `TAX_CORRECTION` ;
- `FX_CORRECTION` seulement si le contrat exige une correction explicite, jamais pour réévaluer arbitrairement l’historique.

Chaque `CommissionAdjustment` contient : amount, currency, reason, source event, original snapshot, approval, accounting period et reconciliation impact.

Un refund partiel doit utiliser la règle contractuelle : pro-rata eligible base, line-item exact, fee non-remboursable, ou autre formule explicite.

---

## 15. Negative revenue share et carry-forward

Pour les contrats qui le permettent, `NegativeCarryForwardPolicy` précise :

- autorisé/interdit ;
- scope ;
- période ;
- floor ;
- expiration ;
- reset conditions ;
- treatment on contract termination.

Le moteur ne transporte jamais un solde négatif d’une période à l’autre sans clause contractuelle explicite.

Un solde négatif n’autorise jamais un débit utilisateur MANSA.

---

## 16. Billing eligibility boundary

`CommissionSnapshot` confirmé peut devenir `BILLING_ELIGIBLE` seulement si :

- contrat actif pour la période concernée ;
- hold satisfait ;
- aucune dispute bloquante ;
- evidence minimale présente ;
- tax profile résolu ;
- legal entity résolue ;
- devise de facturation résolue ;
- seuil minimum éventuel atteint ;
- période fermée/cut-off selon policy.

`BILLING_ELIGIBLE` ne signifie ni `INVOICED`, ni `RECEIVABLE_OPEN`, ni `PAID`. Le canon 85 prend le relais pour facturation/receivable/settlement.

---

## 17. Accrual, reporting et revenue recognition

Le système peut exposer pour Finance :

- `estimatedCommission` ;
- `confirmedCommission` ;
- `billingEligibleCommission` ;
- `invoicedCommission` ;
- `receivableOpen` ;
- `cashCollected`.

Toute notion comptable de `recognizedRevenue` doit être pilotée par une policy Finance/Accounting séparée et ne doit pas être déduite automatiquement du simple statut `CONFIRMED`.

Le dashboard commercial peut montrer « revenu attendu » mais doit l’étiqueter distinctement du revenu comptablement reconnu et du cash encaissé.

---

## 18. Partner-reported commission vs MANSA-calculated commission

Conserver séparément :

- `partnerReportedCommission` ;
- `mansaCalculatedCommission` ;
- delta absolu ;
- delta % ;
- tolerance policy ;
- resolution status.

Si delta hors tolérance : `COMMISSION_VARIANCE` / `ReconciliationBreak`.

Le partenaire ne peut pas remplacer le calcul MANSA par simple webhook sauf si le contrat désigne explicitement sa source comme autoritative pour la valeur et que les contrôles de reconciliation l’acceptent.

---

## 19. Disputes économiques

Motifs minimaux :

- ineligible conversion ;
- wrong attribution ;
- wrong rate ;
- wrong base ;
- tier disagreement ;
- cap/floor disagreement ;
- duplicate ;
- refund/chargeback ;
- FX ;
- tax/withholding ;
- contract version ;
- period/cut-off ;
- missing evidence.

Une dispute conserve : claimed amount, disputed amount, contract refs, calculation trace, statement refs, messages/evidence, SLA, owner et résolution.

Toute résolution avec impact financier produit adjustment/credit note/debit note via les couches autoritatives appropriées.

---

## 20. UX Control — Revenue Calculation Detail

La fiche d’une commission affiche :

- conversion et partenaire ;
- statut commission ;
- montant brut/net ;
- base éligible ;
- règle/taux ;
- tiers/bonus ;
- cap/floor ;
- taxes/withholding ;
- FX ;
- hold et date estimée ;
- adjustments ;
- statement/settlement links ;
- « pourquoi ce montant ? » ;
- snapshots contractuels ;
- freshness/asOf ;
- evidence ;
- audit timeline.

États UX : calculated, awaiting evidence, hold active, disputed, adjusted, billing eligible, invoiced, partially collected, collected, stale source, reconciliation break.

Aucune vue ne doit afficher un montant arrondi sans permettre l’accès au montant minor-units/source exact pour Finance/Ops.

---

## 21. Partner Workspace — Revenue Transparency

Le partenaire peut voir, dans son tenant seulement :

- règle économique publiée/contractuelle applicable ;
- conversions éligibles ;
- expected vs confirmed ;
- hold reason ;
- adjustments ;
- period totals ;
- statement comparison ;
- disputes ;
- invoice/settlement status autorisé.

Les informations internes de marge MANSA, autres partenaires ou règles non partageables restent masquées.

---

## 22. APIs additionnelles indicatives

- `GET /v1/partner-commissions/{id}/calculation-trace`
- `GET /v1/partner-commission-plans/{id}/versions`
- `POST /v1/partner-commission-plans/{id}/simulate` — sandbox/Control, sans écriture financière
- `POST /v1/partner-commissions/{id}/recalculate-preview` — dry-run uniquement ; un changement réel passe par correction/adjustment
- `GET /v1/partners/{partnerId}/revenue-periods/{period}`
- `POST /v1/partner-revenue-periods/{id}/close` — Finance/Control selon policy
- `POST /v1/partner-revenue-periods/{id}/reopen-request` — maker-checker, jamais réouverture silencieuse

Tous les endpoints mutatifs sont RBAC/ABAC, idempotents, auditables et séparés sandbox/prod.

---

## 23. Événements internes additionnels

- `partner.commission.calculated`
- `partner.commission.hold_started`
- `partner.commission.ready_to_confirm`
- `partner.commission.billing_eligible`
- `partner.commission.adjustment_created`
- `partner.commission.tier_trueup_created`
- `partner.commission.variance_detected`
- `partner.revenue_period.opened`
- `partner.revenue_period.closed`
- `partner.revenue_period.reopen_requested`
- `partner.revenue.negative_carry_forward_updated`

Consumers idempotents, schémas versionnés, correlation ID obligatoire.

---

## 24. Data Quality et erreurs spécifiques

Codes minimaux :

- `COMMISSION_PLAN_VERSION_NOT_FOUND`
- `COMMISSION_PLAN_OVERLAP`
- `COMMISSION_ELIGIBLE_BASE_UNRESOLVED`
- `COMMISSION_TIER_UNRESOLVED`
- `COMMISSION_CAP_EXCEEDED`
- `COMMISSION_HOLD_NOT_SATISFIED`
- `COMMISSION_TAX_PROFILE_UNRESOLVED`
- `COMMISSION_FX_SNAPSHOT_MISSING`
- `COMMISSION_NEGATIVE_CARRY_FORWARD_NOT_ALLOWED`
- `COMMISSION_BILLING_NOT_ELIGIBLE`
- `COMMISSION_REPORTED_VARIANCE`
- `COMMISSION_RECALCULATION_REQUIRES_ADJUSTMENT`
- `REVENUE_PERIOD_CLOSED`
- `REVENUE_PERIOD_REOPEN_REQUIRES_APPROVAL`

Les erreurs de configuration empêchent confirmation/facturation mais ne détruisent jamais la conversion source.

---

## 25. Observabilité

Métriques minimales :

- calculation latency ;
- calculation failure rate ;
- commissions by status ;
- value on hold ;
- hold age ;
- plan/version usage ;
- tier true-up volume ;
- adjustment rate ;
- partner-reported variance ;
- negative carry-forward exposure ;
- billing eligible backlog ;
- revenue period close duration.

Alertes : plan overlap, unresolved base, excessive adjustments, abnormal variance, hold stuck, close failed, negative carry-forward beyond threshold, billing eligibility backlog.

---

## 26. Tests d’acceptation additionnels

1. flat fee calcule exactement le montant contractuel ;
2. percentage utilise `eligibleBase`, pas gross amount par défaut ;
3. CPA exige action qualifiée ;
4. first-deposit bounty n’est versé qu’une fois ;
5. first deposit sous minimum n’est pas éligible ;
6. recurring share exige occurrence prouvée ;
7. cancellation stoppe futures occurrences ;
8. hybrid produit line items séparés ;
9. plan version applicable résolue par effective dating ;
10. overlapping plans ambigus bloqués ;
11. changement de taux futur ne recalcule pas l’historique ;
12. tier marginal calcule chaque tranche correctement ;
13. tier retroactive produit true-up append-only ;
14. late arrival déclenche true-up selon cut-off policy ;
15. cap par conversion appliqué dans l’ordre snapshoté ;
16. campaign cap atteint suit policy explicite ;
17. floor ne modifie pas la base éligible ;
18. bonus de période crée line item/adjustment séparé ;
19. rounding reproduit exactement le snapshot ;
20. FX historique reste stable après changement de taux courant ;
21. tax/withholding conservent gross et net séparés ;
22. refund total crée reversal immuable ;
23. refund partiel utilise la méthode contractuelle ;
24. chargeback après paiement crée adjustment/reconciliation impact ;
25. negative carry-forward interdit ne peut pas apparaître ;
26. carry-forward autorisé respecte scope et période ;
27. hold actif empêche `CONFIRMED` ;
28. hold expiré sans evidence reste bloqué ;
29. billing eligibility exige tax/legal entity/currency résolus ;
30. `BILLING_ELIGIBLE` ne devient pas automatiquement `PAID` ;
31. partner-reported variance hors tolérance crée break ;
32. recalculation preview ne modifie aucune écriture ;
33. correction réelle passe par adjustment ;
34. period close empêche mutation non autorisée ;
35. reopen demande maker-checker ;
36. calculation trace reconstruit le montant sans dépendre du plan courant ;
37. tenant isolation Partner Workspace ;
38. sandbox simulation ne touche pas prod ;
39. dashboard distingue estimated/confirmed/invoiced/cash collected ;
40. revenue recognition n’est pas déduit automatiquement de `CONFIRMED`.

---

## 27. Statut d’implémentation

Tout ce document reste **SPECIFIED / DOCUMENTED** tant que modèles/migrations, resolver de versions, moteur de calcul, tier engine, recurring scheduler, hold engine, adjustment workflow, period close, APIs, dashboards, reconciliation et tests automatisés correspondants n’ont pas été démontrés en code et dans les environnements cibles.