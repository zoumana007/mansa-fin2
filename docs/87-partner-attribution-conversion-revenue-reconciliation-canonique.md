# 87 — Spécification canonique MANSA — Partner Attribution, Conversion Tracking, Revenue Share & Reconciliation

> **Statut : CANONIQUE / PRODUCTION-CRITICAL / SPECIFIED**
>
> Ce document est la source de vérité transverse pour l’attribution partenaire, le suivi des conversions, la preuve de conversion, le calcul de revenu/commission, les ajustements, la réconciliation partenaire, la mesure de ROI et les contrôles associés.
>
> Il complète sans les remplacer :
> - `docs/85-partner-commissions-settlement-reconciliation-canonique.md` pour le payable/receivable, settlement, batches, payout et rapprochement financier final ;
> - le ledger financier, le moteur de pricing, les référentiels multi-devises, sécurité, privacy, analytics, case management, Partner Portal, MANSA Services, MANSA+, Hub, Travel, eSIM, Gaming et APIs existants.
>
> **Invariant :** l’attribution dit *à quel partenaire/campagne une conversion est rattachée* ; le Revenue Engine dit *quelle valeur économique est due ou acquise* ; le ledger comptabilise ; le Settlement Engine règle ; la Reconciliation vérifie. Aucun de ces rôles ne doit être confondu.

---

## 1. Objectifs

Le socle doit fonctionner de manière générique pour :

- e-commerce ;
- hôtels, bus, train, avion et autres voyages ;
- eSIM et télécom ;
- gaming et cartes cadeaux ;
- assurance ;
- crédit ;
- utilities ;
- billetterie ;
- restaurants ;
- administrations ;
- partenaires locaux ou internationaux ;
- gaming/betting réglementé lorsque juridiquement autorisé ;
- tout autre partenaire doté d’un contrat d’attribution ou de revenu.

Aucune logique partenaire ne doit être hardcodée dans le client mobile. Le comportement dépend des capabilities, du contrat, de la campagne, de la juridiction et des versions de règles actives.

---

## 2. Identifiants d’attribution et minimisation

Chaque interaction attribuable utilise des identifiants opaques :

- `clickId` ;
- `attributionId` ;
- `subId` ;
- `campaignId` ;
- `placementId` ;
- `creativeId`.

Règles absolues :

1. aucune PII en clair dans les URL, query strings, QR ou deep links ;
2. aucun email, téléphone, nom, identifiant KYC ou account number dans les paramètres d’attribution ;
3. les IDs sont non-devinables, à entropie suffisante et séparés par environnement ;
4. la table de résolution vers utilisateur/tenant/campagne reste côté serveur ;
5. les liens expirables ou sensibles peuvent être signés ;
6. la journalisation redacted conserve la corrélation sans exposer les secrets.

---

## 3. Redirect & Deep-Link Service

MANSA expose un service de redirection sécurisé pour les offres partenaires.

### 3.1 Flux

`Offer/Card -> click created -> policy check -> allowlist check -> destination resolve -> redirect/deep-link -> conversion evidence -> attribution -> revenue`.

### 3.2 Sécurité

- allowlist stricte des domaines et schémas ;
- anti-open-redirect ;
- validation URI normalisée ;
- universal links iOS et app links Android ;
- fallback web puis store si application partenaire absente ;
- refus des schémas arbitraires/non déclarés ;
- protection contre paramètres injectés ;
- correlation ID de bout en bout ;
- latence monitorée et budget de performance ;
- graceful degradation : une panne analytics ne doit jamais bloquer un paiement essentiel ou une fonction réglementaire.

---

## 4. Événements attribuables

Le catalogue d’événements est versionné et configurable par partenaire/capability. Exemples :

`IMPRESSION`, `CLICK`, `OPEN`, `SIGNUP`, `KYC_COMPLETED`, `FIRST_DEPOSIT`, `DEPOSIT`, `WITHDRAWAL`, `PURCHASE`, `BOOKING`, `TICKET_ISSUED`, `ESIM_PURCHASED`, `ESIM_ACTIVATED`, `TOPUP`, `SUBSCRIPTION_STARTED`, `SUBSCRIPTION_RENEWED`, `POLICY_ISSUED`, `LOAN_APPROVED`, `LOAN_DISBURSED`, `GIFT_CARD_DELIVERED`, `REFUND`, `CANCELLATION`, `CHARGEBACK`, `COMMISSION_CONFIRMED`, `COMMISSION_PAID`.

Chaque event comprend au minimum :

- `eventId` ;
- `eventType` ;
- `schemaVersion` ;
- `partnerId` ;
- `campaignId?` ;
- `attributionId?` ;
- `conversionId?` ;
- `occurredAt` ;
- `receivedAt` ;
- `countryCode` ;
- `legalEntityId` ;
- `currency?` ;
- `amountMinor?` ;
- `source` ;
- `sourceReference?` ;
- `correlationId` ;
- metadata allowlistée.

Les événements out-of-order sont acceptés dans un event store, mais les state machines imposent la cohérence métier.

---

## 5. Sources de conversion et niveau de confiance

`ConversionSource` :

- `S2S_WEBHOOK` ;
- `PARTNER_API` ;
- `MANSA_PAYMENT` ;
- `PROMO_CODE` ;
- `QR` ;
- `STATEMENT` ;
- `MANUAL_REVIEW`.

Le statut `CLICK_ONLY` doit rester distinct de `VERIFIED_CONVERSION`.

Ordre de confiance par défaut configurable : preuve MANSA Payment ou S2S signée > API partenaire authentifiée > statement réconcilié > promo/QR selon contrat > revue manuelle.

Une conversion manuelle reste exceptionnelle : maker-checker, evidence obligatoire, reason code, auteur, approbateur et audit immuable.

---

## 6. Multi-touch attribution

Règles supportées :

- `FIRST_CLICK` ;
- `LAST_CLICK` ;
- `LAST_NON_DIRECT` ;
- règles contractuelles spécifiques.

Chaque conversion reçoit un `AttributionRuleSnapshot` immuable contenant :

- modèle appliqué ;
- attribution window ;
- timezone ;
- exclusions ;
- règles de direct traffic ;
- priorité promo/QR/payment ;
- contract version ;
- campaign version ;
- date de calcul.

La fenêtre d’attribution est versionnée : un changement futur ne modifie jamais les conversions historiques.

Cross-device : seulement en first-party, avec base légale/consentement applicable, account linking autorisé et minimisation. Les visiteurs non connectés utilisent des identifiants pseudonymes soumis aux préférences marketing/consentement applicables.

---

## 7. Partner Capability Matrix

Chaque `Partner` possède des capabilities explicites :

`CLICK_TRACKING`, `DEEP_LINK`, `WEBHOOK`, `PULL_API`, `PROMO_CODE`, `QR`, `ACCOUNT_LINKING`, `PAYIN`, `PAYOUT`, `ORDER_STATUS`, `REFUND`, `COMMISSION_REPORTING`, `SETTLEMENT_FILE`, `SFTP`, `BULK_RECONCILIATION`, `FIRST_PARTY_CHECKOUT`.

Une capability possède :

- statut `NOT_SUPPORTED | SANDBOX | APPROVED | ACTIVE | SUSPENDED` ;
- environnement ;
- date d’effet ;
- SLA ;
- auth profile ;
- schéma/version ;
- restrictions pays/produit ;
- owner ;
- dernier test réussi.

Le moteur choisit le meilleur mécanisme réellement supporté, jamais un mécanisme supposé.

---

## 8. Gaming / Betting réglementé

Lorsque cette verticale est autorisée :

- l’opérateur agréé reste bookmaker/opérateur de jeu ;
- MANSA ne fixe pas les cotes et n’opère pas le pari ;
- âge minimum, KYC, pays, licence, exclusions et Responsible Gaming sont vérifiés avant exposition et redirection ;
- marketing, notifications et recommandations respectent les restrictions locales ;
- licence expirée/suspendue peut désactiver immédiatement toute nouvelle exposition selon policy ;
- les revenus sont ceux contractuellement autorisés, jamais présentés comme gains utilisateurs.

---

## 9. Partner Revenue Engine

Plans configurables :

- flat fee ;
- pourcentage ;
- CPA ;
- CPL ;
- first-deposit bounty ;
- revenue share ;
- processing fee ;
- recurring share ;
- paliers volume ;
- bonus ;
- caps/floors ;
- hybrid.

### 9.1 CommissionSnapshot

Chaque conversion validée produit un snapshot contractuel immuable :

- `commissionPlanId` + version ;
- partner + legal entity ;
- conversionId ;
- base de calcul ;
- gross amount ;
- eligible amount ;
- exclusions ;
- taxes ;
- withholding ;
- FX snapshot ;
- currency ;
- rate/fixed amount ;
- tiers atteints ;
- cap/floor ;
- bonus ;
- calculated amount ;
- attribution rule snapshot ;
- contract version ;
- calculatedAt.

Le moteur doit distinguer GMV, revenu MANSA brut, coûts/subventions, commission receivable et cash réellement encaissé.

---

## 10. États conversion et commission

### 10.1 PartnerConversion

`RECEIVED`, `PENDING`, `VALIDATED`, `REJECTED`, `CANCELLED`, `REFUNDED`, `CHARGEBACK`, `DUPLICATE`, `FRAUD_SUSPECTED`, `UNKNOWN`.

### 10.2 Commission

`ESTIMATED`, `PENDING_CONFIRMATION`, `CONFIRMED`, `DISPUTED`, `ADJUSTED`, `INVOICED`, `PAYABLE`, `PAID`, `REVERSED`, `WRITTEN_OFF`.

Un hold/validation period peut retarder `CONFIRMED` jusqu’à expiration du délai contractuel de refund/chargeback ou jusqu’à réception d’une preuve partenaire.

Un refund, cancellation ou chargeback ne modifie pas le snapshot historique : il crée un `CommissionAdjustment` immuable total ou partiel.

---

## 11. Idempotency, déduplication et ordering

- clé d’idempotence exigée pour postbacks et écritures mutatives ;
- `(partnerId, sourceReference, eventType)` ou équivalent unique selon contrat ;
- détection duplicate conversion ;
- conservation des payload hashes ;
- replays sûrs ;
- traitement des événements out-of-order ;
- event store append-only ;
- schema versioning ;
- backfill contrôlé ;
- corrections via nouvelles versions/events, jamais réécriture silencieuse.

---

## 12. Webhooks, APIs, polling, SFTP et fichiers

### 12.1 S2S

- OAuth2 client credentials ;
- mTLS optionnel/obligatoire selon risque ;
- webhook HMAC/signature asymétrique ;
- timestamp + nonce ;
- anti-replay ;
- rotation de secrets ;
- rate limits ;
- séparation sandbox/prod ;
- secrets dans Vault/KMS, jamais en base en clair.

### 12.2 Polling fallback

Si webhook indisponible mais API disponible : curseur, pagination, watermark, overlap contrôlé, dédup et freshness SLA.

### 12.3 Statements / CSV / SFTP

- schéma versionné ;
- checksum ;
- antivirus ;
- taille/format limités ;
- validation devise/timestamp/IDs ;
- quarantine si schema drift ;
- dedup par fichier et ligne ;
- archive immuable ;
- source/auteur/heure d’ingestion auditables.

---

## 13. Reconciliation partenaire

Le moteur rapproche :

1. événements MANSA ;
2. webhooks/API partenaire ;
3. statements/CSV/SFTP ;
4. conversion records ;
5. commission snapshots/adjustments ;
6. factures ;
7. receivables/payables ;
8. settlement/bank/provider confirmations.

`ReconciliationBreak` catégories minimales :

- missing conversion ;
- amount mismatch ;
- duplicate ;
- currency mismatch ;
- status mismatch ;
- stale pending ;
- refund missing ;
- commission variance ;
- paid-not-received ;
- received-not-booked ;
- invoice mismatch ;
- invalid timestamp/window ;
- unknown reference.

Chaque break possède owner, severity, SLA, age, evidence, resolution code, maker-checker si impact financier et lien Case Management.

---

## 14. Underreporting & fraude d’attribution

Détections :

- bots ;
- click spam ;
- fake conversions ;
- self-referrals ;
- promo abuse ;
- duplicate postbacks ;
- timestamps impossibles ;
- conversion avant clic si non permise ;
- volume observé MANSA Payment > volume déclaré ;
- gaps postbacks ;
- missing refunds ;
- commissions anormalement basses ;
- CTR spike ;
- conversions concentrées sur devices/IP/identités anormales ;
- campagnes dépassant caps ou budgets.

Les signaux déclenchent review/hold ; ils ne suppriment pas arbitrairement des revenus sans policy et evidence.

---

## 15. Contract Registry

`PartnerContract` référence :

- legal entities ;
- pays ;
- verticales ;
- dates d’effet/expiration ;
- modèles attribution ;
- attribution windows ;
- commission plans ;
- taxes ;
- settlement ;
- SLA ;
- data-sharing ;
- restrictions marketing ;
- licences requises ;
- renewal/offboarding ;
- dispute policy ;
- contacts et ownership.

Alertes J-90/J-60/J-30. À expiration/suspension : stop nouvelles exposures si policy, revoke credentials, terminer refunds/chargebacks/settlements existants et conserver tout historique/audit.

---

## 16. License Registry

Pour verticales réglementées : licence, autorité, pays, produit, numéro/référence, validité, statut `ACTIVE | EXPIRING | EXPIRED | SUSPENDED | REVOKED`, pièces et dernière vérification.

Une licence suspendue/expirée doit alimenter le moteur de policy pour empêcher une nouvelle campagne/exposition lorsque requis.

---

## 17. Partner onboarding

Cycle :

`SANDBOX -> SECURITY REVIEW -> LEGAL/CONTRACT -> CAPABILITIES -> TEST EVENTS -> RECONCILIATION TEST -> PROD APPROVAL -> STAGED ROLLOUT -> ACTIVE`.

Le simulateur doit produire : click, redirect, postback valide/invalide, duplicate, out-of-order, refund, chargeback, amount mismatch, window expiry, signature invalide, stale timestamp et settlement mismatch.

Aucun passage production sans test d’idempotence, signature, reconciliation et rollback/replay.

---

## 18. Campaign Management

`PartnerCampaign` gère :

- creatives/banners ;
- placement ;
- pays ;
- audience ;
- dates ;
- promo codes ;
- attribution window/version ;
- commission plan ;
- budget/cap ;
- regulatory flags ;
- fréquence ;
- review/modération ;
- approval ;
- status.

Les canaux sont distingués : `ORGANIC`, `SPONSORED`, `FEATURED`, `NOTIFICATION`, `SEARCH`, `EDITORIAL`.

Le ranking organique doit rester distinct du sponsoring lorsque pertinent. Tout sponsoring doit être identifiable et mesurable séparément.

Frequency capping, préférences marketing, consentement et contrôle utilisateur permettent de masquer catégories/recommandations. Interdiction des dark patterns.

---

## 19. Partner workspace dans MANSA Services

Chaque partenaire ne voit que son tenant et ses droits :

- campaigns/promos ;
- clicks/uniques ;
- conversions ;
- statements ;
- commissions expected/confirmed/paid ;
- invoices ;
- settlement/reconciliation ;
- discrepancies ;
- disputes ;
- webhook/API health ;
- contract/license status ;
- docs développeur ;
- exports autorisés.

Privacy by default : agrégation/minimisation, aucune donnée utilisateur non requise par le contrat ou la loi.

---

## 20. Analytics et finance

Funnel canonique :

`impression -> click -> signup -> KYC -> first transaction -> repeat -> attributed revenue -> commission confirmed -> commission paid`.

Dashboard Control :

- clicks, uniques ;
- registrations/KYC ;
- conversions ;
- GMV ;
- deposit/payout volume ;
- expected/confirmed/paid commission ;
- conversion rate ;
- refunds/chargebacks ;
- discrepancies ;
- provider health ;
- freshness/SLA.

KPI finance : attributed GMV, net revenue, commission receivable, cash collected, DSO, dispute rate, adjustment rate, partner concentration risk, margin par verticale/pays.

ROI campagne = revenu attribué + valeur contractuelle pertinente - coûts marketing - cashback - points - subventions - coûts externes. Ne jamais présenter GMV comme CA MANSA.

---

## 21. Loyalty / points / cashback

Une conversion validée peut déclencher :

- points ;
- cashback ;
- voucher ;
- bonus campaign.

Le reward conserve son `conversionId`, `commissionSnapshotId?`, policy version et source de preuve. Refund/chargeback déclenche reversal/clawback selon policy, avec journal immuable et communication utilisateur adaptée.

---

## 22. Account linking et checkout

Account linking : OAuth/OIDC, scopes minimum, consentement, expiration, refresh token protégé, révocation utilisateur/partenaire et audit.

Si les APIs partenaire permettent un checkout first-party, il peut être intégré derrière capabilities et règles de sécurité. Sinon, le parcours reste clairement `CLICK_ONLY` jusqu’à réception d’une preuve `VERIFIED_CONVERSION`.

---

## 23. Data Quality

Contrôles à l’ingestion :

- schema drift ;
- missing IDs ;
- invalid currency ;
- invalid amount precision ;
- timezone/timestamp incohérent ;
- country/legal entity mismatch ;
- unknown campaign/partner ;
- impossible transition ;
- stale source ;
- invalid signature.

Les données douteuses vont en quarantine, sans contamination du ledger ou de la commission confirmée.

---

## 24. Observabilité et alertes

Chaque flow porte un `correlationId` partagé redirect -> click -> conversion -> commission -> invoice -> settlement -> reconciliation.

Métriques/logs/traces redacted + alertes :

- provider down ;
- webhook latency élevée ;
- API stale ;
- no conversions despite clicks ;
- CTR spike ;
- commission variance ;
- settlement overdue ;
- reconciliation backlog ;
- contract/license expiry ;
- budget near limit ;
- stuck workflow ;
- schema drift.

---

## 25. Partner Health / SLA / Scorecard

`PartnerHealthSnapshot` :

- webhook success/latency ;
- API freshness ;
- statement timeliness ;
- settlement lateness ;
- reconciliation accuracy ;
- dispute volume ;
- support SLA ;
- data quality score ;
- contract/license expiry ;
- security incidents ;
- overall score + reasons.

Le score peut réduire exposition ou déclencher review, mais les décisions réglementaires/contractuelles restent policy-driven.

---

## 26. Mode petit partenaire / gros partenaire

### Petit partenaire

QR, promo code, CSV, portail, manual-assisted onboarding, statement simple, lower volume, controls compensatoires.

### Gros partenaire

mTLS, S2S high-volume, bulk APIs, SFTP, automated reconciliation, stricter SLA, dedicated credentials, larger batch controls.

Le même modèle canonique s’applique aux deux, seules les capabilities changent.

---

## 27. Modèles canoniques

À réutiliser/aligner sans duplication inutile :

- `Partner` ;
- `PartnerCapability` ;
- `PartnerCampaign` ;
- `PartnerPlacement` ;
- `PartnerCreative` ;
- `AttributionClick` ;
- `AttributionTouch` ;
- `AttributionRuleSnapshot` ;
- `PartnerConversion` ;
- `ConversionEvent` ;
- `CommissionPlan` ;
- `CommissionSnapshot` ;
- `CommissionAdjustment` ;
- `PartnerStatement` ;
- `PartnerSettlement` ;
- `ReconciliationBreak` ;
- `PartnerContract` ;
- `PartnerLicense` ;
- `PromoCode` ;
- `PartnerHealthSnapshot` ;
- `AuditLog`.

---

## 28. Événements internes

- `partner.click.created` ;
- `partner.redirect.completed` ;
- `partner.conversion.received` ;
- `partner.conversion.validated` ;
- `partner.conversion.reversed` ;
- `partner.commission.estimated` ;
- `partner.commission.confirmed` ;
- `partner.commission.adjusted` ;
- `partner.statement.received` ;
- `partner.settlement.received` ;
- `partner.reconciliation.break_opened` ;
- `partner.campaign.started` ;
- `partner.campaign.ended` ;
- `partner.health.degraded` ;
- `partner.contract.expiring` ;
- `partner.license.suspended`.

Tous les consumers sont idempotents et les schémas versionnés.

---

## 29. Disputes et Case Management

Les cases partenaire sont préremplis avec conversion, click/touch, campagne, commission snapshot, statement lines, reconciliation break, contract version, evidence et correlation IDs.

Tout adjustment financier issu d’une dispute exige reason code, evidence, maker-checker selon seuil et nouvelle écriture/adjustment immuable.

---

## 30. Developer Portal

Le portail développeur partenaire fournit :

- docs auth ;
- sandbox ;
- event catalog ;
- sample payloads ;
- webhook tester ;
- signature verifier ;
- idempotency guide ;
- reconciliation guide ;
- error catalog ;
- rate-limit policy ;
- secret rotation ;
- go-live checklist ;
- status/health endpoints appropriés.

Aucun secret prod n’est exposé dans sandbox ou exemples.

---

## 31. Rétention, pseudonymisation et audit

Les données d’attribution/conversion suivent retention policies par pays, contrat et finalité. Les identifiants sont pseudonymisés/agrégés dès que le niveau individuel n’est plus nécessaire. Les obligations légales, audit financier et litiges peuvent justifier des durées distinctes documentées.

---

## 32. Tests d’acceptation obligatoires

Au minimum :

1. aucune PII en URL ;
2. redirect allowlist + open-redirect bloqué ;
3. universal/app link + fallback ;
4. webhook signé valide/invalide ;
5. anti-replay timestamp/nonce ;
6. rotation de secret ;
7. mTLS ;
8. duplicate conversion idempotent ;
9. out-of-order event ;
10. expired attribution window ;
11. FIRST_CLICK ;
12. LAST_CLICK ;
13. LAST_NON_DIRECT ;
14. promo attribution ;
15. QR attribution ;
16. MANSA Payment attribution ;
17. CLICK_ONLY != VERIFIED_CONVERSION ;
18. refund adjustment ;
19. chargeback adjustment ;
20. partial refund ;
21. FX snapshot stable ;
22. statement amount mismatch ;
23. currency mismatch ;
24. missing conversion detection ;
25. missing refund detection ;
26. overdue settlement ;
27. tenant isolation Partner workspace ;
28. gaming country/age/KYC/license gates ;
29. contract suspension ;
30. license suspension ;
31. sandbox isolation ;
32. CSV checksum/schema/antivirus/audit ;
33. schema drift quarantine ;
34. manual conversion maker-checker ;
35. organic vs sponsored reporting ;
36. frequency cap ;
37. marketing opt-out ;
38. loyalty reversal ;
39. campaign budget/cap ;
40. provider outage graceful degradation ;
41. stuck workflow alert ;
42. replay/backfill safe ;
43. rollback/correction via new event ;
44. offboarding conserve historique ;
45. cash collected distinct commission receivable ;
46. GMV distinct revenu MANSA.

---

## 33. Critères de sortie production

Ce bloc reste **SPECIFIED / DOCUMENTED** tant que l’implémentation, les migrations, les state machines, les contrôles d’accès, les intégrations partenaires, la sécurité S2S, le sandbox, la reconciliation, l’observabilité et les tests automatisés ne sont pas démontrés.

La mise en production d’un partenaire exige au minimum : contrat actif, licence valide si requise, capabilities approuvées, redirect testé, auth/secrets validés, test conversion/refund/duplicate, reconciliation test, monitoring actif, owner opérationnel et plan d’offboarding.
