# 87A — MANSA Partner Attribution Runtime — API, State Machines, Errors & Operations

> **Statut : CANONIQUE / PRODUCTION-CRITICAL / SPECIFIED / DOCUMENTED**
>
> Ce document est l’appendice d’exécution du canon `87-partner-attribution-conversion-revenue-reconciliation-canonique.md`.
>
> Il ne redéfinit ni le modèle économique, ni les règles de commission, ni le settlement. Il précise ce qui manquait pour rendre le bloc exécutable sans ambiguïté : contrats API, state machines, invariants de transition, erreurs, replay/backfill, UX Control/Partner Workspace et tests supplémentaires.
>
> Le canon 87 reste autoritatif pour attribution, Partner Revenue Engine, reconciliation et modèles métier. Le canon 85 reste autoritatif pour settlement/payables/receivables.

---

## 1. Invariants runtime

1. Toute mutation possède `idempotencyKey`, `correlationId`, `actor`, `environment` et timestamp serveur.
2. Aucun client mobile/web public ne peut déclarer seul une conversion `VERIFIED` ou une commission `CONFIRMED`.
3. Toute preuve partenaire conserve `source`, `sourceReference`, `payloadHash`, `schemaVersion`, `receivedAt` et état de vérification.
4. Aucun événement tardif ou out-of-order ne réécrit silencieusement l’historique : il produit une transition valide, un adjustment ou un break.
5. Une erreur analytics/attribution ne bloque jamais un paiement essentiel ; elle crée au besoin un statut `ATTRIBUTION_PENDING` réconciliable.
6. Les URL de redirect ne contiennent aucune PII ; seuls des identifiants opaques et paramètres allowlistés sont autorisés.
7. Les écritures financières ne sont jamais calculées depuis le front-end.
8. Sandbox et production ont credentials, IDs, storage, queues, webhooks et datasets séparés.

---

## 2. API surface canonique

Les chemins sont indicatifs ; la convention finale suit l’API Gateway MANSA. Tous les endpoints mutatifs sont versionnés et idempotents.

### 2.1 Redirect / clicks

`POST /v1/partner-clicks`

Entrée minimale :

```json
{
  "partnerId": "ptn_opaque",
  "campaignId": "cmp_opaque",
  "placementId": "plc_opaque",
  "creativeId": "crt_opaque",
  "destinationId": "dst_opaque",
  "channel": "ORGANIC|SPONSORED|FEATURED|NOTIFICATION|SEARCH|EDITORIAL",
  "clientContext": {
    "countryCode": "ML",
    "locale": "fr-ML",
    "platform": "IOS|ANDROID|WEB"
  }
}
```

Réponse : `clickId`, `attributionId`, destination résolue, expiration et éventuel `redirectToken` signé.

`GET /r/{clickId}` : résolution serveur, policy check, allowlist, création de touch, puis `302/307` contrôlé.

Interdits : `?email=`, `?phone=`, account ID, KYC ID, nom, PAN, IBAN ou toute PII dans l’URL.

### 2.2 Conversions partenaires

`POST /v1/partners/{partnerId}/conversions`

Champs minimaux : `sourceReference`, `eventType`, `occurredAt`, `amountMinor?`, `currency?`, `attributionId?`, `promoCode?`, `orderId?`, `schemaVersion`, signature/auth context.

Réponse : `conversionId`, `status`, `confidence`, `matchedAttributionId?`, `holdUntil?`, `reconciliationState`.

`GET /v1/partners/{partnerId}/conversions/{conversionId}` : lecture tenant-scoped.

`POST /v1/partners/{partnerId}/conversions/{conversionId}/events` : refund, cancellation, chargeback, renewal ou correction append-only.

### 2.3 Statements et reconciliation

`POST /v1/partners/{partnerId}/statements` : upload ou référence SFTP ; retourne `statementId`, checksum, ingestion status.

`POST /v1/reconciliation-runs` : réservé Control/Finance ; paramètres `partnerId`, période, source set, legal entity, currency scope.

`GET /v1/reconciliation-runs/{runId}` : état, compteurs, breaks, freshness.

`POST /v1/reconciliation-breaks/{breakId}/resolve` : reason code, evidence, action ; maker-checker si impact financier.

### 2.4 Commissions

`GET /v1/partner-commissions/{commissionId}` : snapshot + adjustments + settlement links.

`POST /v1/partner-commissions/{commissionId}/adjustments` : Control/Finance uniquement, avec reason/evidence/approval policy.

Aucune route générique `setCommissionStatus` n’est exposée : les états avancent uniquement via commandes métier autorisées.

### 2.5 Campaigns / capabilities

`POST|PATCH /v1/partner-campaigns`

`POST /v1/partner-campaigns/{id}/submit-review`

`POST /v1/partner-campaigns/{id}/approve`

`POST /v1/partner-campaigns/{id}/pause`

`GET /v1/partners/{partnerId}/capabilities`

Chaque mutation applique Contract Registry, License Registry, country/legal entity gating, audience, budget et moderation policy.

---

## 3. Webhook contract

Headers minimaux :

- `X-Mansa-Webhook-Id` ;
- `X-Mansa-Timestamp` ;
- `X-Mansa-Nonce` ;
- `X-Mansa-Signature` ;
- `X-Mansa-Schema-Version` ;
- `Idempotency-Key` si fourni par le partenaire.

Validation :

1. client/partner actif ;
2. secret/certificat correspondant à l’environnement ;
3. timestamp dans fenêtre anti-replay ;
4. nonce non réutilisé ;
5. signature sur raw body ;
6. schema connu ;
7. payload size limite ;
8. `sourceReference` présent ;
9. tenant/legal entity cohérents ;
10. stockage du hash avant traitement métier.

Réponse rapide `202 Accepted` après validation d’enveloppe ; traitement asynchrone lorsque possible. Une indisponibilité interne transitoire ne doit pas inviter le partenaire à marteler l’endpoint : `Retry-After` et politique de retry documentée.

---

## 4. State machine — PartnerConversion

Transitions principales autorisées :

- `RECEIVED -> PENDING`
- `RECEIVED -> REJECTED`
- `RECEIVED -> DUPLICATE`
- `PENDING -> VALIDATED`
- `PENDING -> REJECTED`
- `PENDING -> FRAUD_SUSPECTED`
- `PENDING -> UNKNOWN`
- `FRAUD_SUSPECTED -> VALIDATED|REJECTED`
- `UNKNOWN -> VALIDATED|REJECTED|CANCELLED`
- `VALIDATED -> CANCELLED|REFUNDED|CHARGEBACK`
- `REFUNDED -> CHARGEBACK` seulement si juridiquement/métier pertinent

Une conversion terminale n’est jamais réouverte par simple PATCH. Une correction crée `ConversionEvent` ou nouvelle version liée avec reason code.

Transitions interdites typiques : `REJECTED -> VALIDATED` sans processus de correction contrôlé ; `DUPLICATE -> VALIDATED` sans résolution de clé source ; `CHARGEBACK -> VALIDATED`.

---

## 5. State machine — Commission

Transitions principales :

`ESTIMATED -> PENDING_CONFIRMATION -> CONFIRMED -> INVOICED -> PAYABLE -> PAID`

Branches :

- `PENDING_CONFIRMATION -> DISPUTED`
- `CONFIRMED -> DISPUTED`
- `DISPUTED -> ADJUSTED|CONFIRMED|WRITTEN_OFF`
- `CONFIRMED|INVOICED|PAYABLE|PAID -> ADJUSTED` via `CommissionAdjustment`
- toute commission affectée par refund/chargeback peut produire `REVERSED` ou un adjustment partiel, selon policy

`PAID` ne signifie pas « cash effectivement rapproché » si le paiement est un flux externe : le rapprochement bancaire/provider final reste distinct et peut créer `paid-not-received`.

---

## 6. Attribution resolution order

Pipeline déterministe :

1. preuve `MANSA_PAYMENT` si elle porte une référence partenaire/campagne valide ;
2. promo/QR explicitement contractuel si règle prioritaire ;
3. touch set compatible avec fenêtre et consentement ;
4. modèle snapshot `FIRST_CLICK|LAST_CLICK|LAST_NON_DIRECT|CUSTOM` ;
5. preuve S2S/API/statement ;
6. manual review uniquement si aucune résolution automatique sûre.

Le moteur retourne :

- `attributionStatus`: `UNATTRIBUTED|CLICK_ONLY|PENDING_EVIDENCE|VERIFIED_CONVERSION|CONFLICT|MANUAL_REVIEW_REQUIRED` ;
- `conversionSource` ;
- `confidence` ;
- `ruleSnapshotId` ;
- `evidenceRefs[]`.

Un conflit entre promo, QR, click et MANSA Payment suit la règle contractuelle snapshotée ; aucun « dernier événement gagne » implicite.

---

## 7. ReconciliationRun

Modèle opérationnel :

- `runId` ;
- partner/legal entity ;
- période ;
- sources attendues ;
- watermarks/freshness ;
- initiatedBy ;
- state `QUEUED|RUNNING|COMPLETED|COMPLETED_WITH_BREAKS|FAILED|CANCELLED` ;
- counts : MANSA rows, partner rows, matched, unmatched, duplicates, adjusted ;
- total amounts par devise ;
- breaks by category/severity ;
- startedAt/completedAt ;
- replayOfRunId? ;
- algorithmVersion.

Un rerun ne détruit pas les breaks précédents ; il peut les auto-résoudre avec lien vers le run ayant apporté la preuve.

---

## 8. Error catalog

Format commun :

```json
{
  "error": {
    "code": "PARTNER_WEBHOOK_SIGNATURE_INVALID",
    "message": "Signature validation failed",
    "correlationId": "corr_opaque",
    "retryable": false,
    "details": {}
  }
}
```

Codes minimaux :

- `PARTNER_NOT_ACTIVE`
- `PARTNER_CAPABILITY_NOT_ACTIVE`
- `PARTNER_CONTRACT_EXPIRED`
- `PARTNER_LICENSE_INVALID`
- `CAMPAIGN_NOT_ACTIVE`
- `CAMPAIGN_BUDGET_EXCEEDED`
- `DESTINATION_NOT_ALLOWLISTED`
- `REDIRECT_TOKEN_INVALID`
- `ATTRIBUTION_WINDOW_EXPIRED`
- `ATTRIBUTION_CONFLICT`
- `CONVERSION_DUPLICATE`
- `CONVERSION_INVALID_TRANSITION`
- `CONVERSION_EVIDENCE_INSUFFICIENT`
- `PARTNER_WEBHOOK_SIGNATURE_INVALID`
- `PARTNER_WEBHOOK_REPLAY_DETECTED`
- `PARTNER_SCHEMA_UNSUPPORTED`
- `PARTNER_RATE_LIMITED`
- `STATEMENT_CHECKSUM_MISMATCH`
- `STATEMENT_SCHEMA_INVALID`
- `STATEMENT_QUARANTINED`
- `RECONCILIATION_BREAK_OPEN`
- `COMMISSION_RULE_NOT_EFFECTIVE`
- `COMMISSION_INVALID_TRANSITION`
- `FX_SNAPSHOT_MISSING`
- `LEGAL_ENTITY_MISMATCH`
- `CURRENCY_MISMATCH`
- `MANUAL_REVIEW_REQUIRED`
- `TENANT_ACCESS_DENIED`

Les erreurs 4xx non retryables ne sont pas rejouées automatiquement. Les 429/5xx retryables utilisent exponential backoff + jitter et dead-letter après seuil.

---

## 9. Replay, backfill et correction

Trois opérations distinctes :

- `REPLAY` : retraiter le même événement avec même identité logique ; doit rester idempotent.
- `BACKFILL` : ingérer des événements historiques manquants avec provenance et période déclarées.
- `CORRECTION` : nouvelle donnée métier qui modifie le résultat via adjustment/version, jamais écrasement silencieux.

Tout outil Control exige preview du nombre d’objets affectés, dry-run, scope explicite, reason code, permission dédiée et audit. Au-dessus d’un seuil financier/configuré : maker-checker.

---

## 10. UX Control — Partner Operations

### 10.1 Partner 360

Vue partenaire : statut contrat/licence, capabilities, campagnes actives, health, incidents, credentials status sans secret, conversions, commissions, statements, settlements, breaks, disputes, concentration risk.

### 10.2 Conversion detail

Timeline lisible : impression/click/touch -> redirect -> conversion evidence -> validation -> commission -> invoice -> settlement -> reconciliation.

Afficher clairement : source de preuve, confidence, attribution rule snapshot, fenêtre, campaign/creative/placement, montant/devise, hold, adjustments, loyalty impact, evidence et correlation IDs.

### 10.3 Reconciliation workspace

Filtres : partner, période, legal entity, currency, break type, severity, age, owner, status.

Actions : assign, add evidence, compare rows side-by-side, open case, request partner clarification, propose adjustment, approve/reject, resolve. Les actions financières sensibles sont maker-checker.

### 10.4 États UX

Prévoir explicitement : loading/skeleton, no-data, source stale, partner down, partial data, quarantined file, reconciliation running, breaks found, all matched, access denied, contract suspended, license expired, retry scheduled.

Aucune vue ne doit afficher `0` lorsque la donnée est inconnue ou stale : utiliser `N/A`, `Pending` ou timestamp de fraîcheur.

---

## 11. UX Partner Workspace

Le partenaire voit seulement son scope :

- dashboard funnel ;
- campaigns/promos ;
- conversions et statut de preuve ;
- expected/confirmed/paid commissions ;
- statements et imports ;
- settlements/invoices ;
- reconciliation breaks qui lui sont partageables ;
- disputes/cases ;
- webhook/API health ;
- contract/license milestones ;
- sandbox/developer tools.

Exports : colonnes allowlistées, watermark/audit, volume/rate limits et masking. Aucune donnée d’un autre partenaire, ni PII utilisateur non nécessaire.

---

## 12. Data lineage

Chaque nombre du dashboard doit être traçable jusqu’à sa source :

`metric -> aggregate -> conversion/commission -> source event/statement -> partner/campaign -> contract/rule version`.

Les dashboards affichent `asOf`, timezone, devise d’affichage et règle FX. Les recalculs historiques dus à correction sont versionnés et auditables.

---

## 13. Performance / SLO

Cibles à définir par environnement, avec valeurs configurables :

- redirect p95/p99 ;
- webhook envelope acceptance latency ;
- conversion processing freshness ;
- partner API polling freshness ;
- statement ingestion duration ;
- reconciliation completion SLA ;
- dashboard data freshness.

Le redirect doit avoir dépendances minimales, caches sûrs et fallback. Aucun appel synchrone non essentiel vers analytics, ML ou reporting dans le chemin critique.

---

## 14. Sécurité opérationnelle

- credentials par partenaire et environnement ;
- rotation sans downtime avec overlap de clés ;
- mTLS pour partenaires à risque/volume élevé selon policy ;
- IP allowlist optionnelle en complément, jamais comme seul contrôle ;
- secrets dans Vault/KMS ;
- RBAC/ABAC tenant + legal entity ;
- export authorization séparée ;
- journal admin immutable ;
- payload raw chiffré si conservation nécessaire ;
- logs redacted ;
- DLP sur exports ;
- kill switch partner/campaign/capability sans suppression historique.

---

## 15. Tests d’acceptation additionnels

En plus des 46 tests du canon 87 :

47. API create click refuse destination non allowlistée ;
48. redirect n’expose aucune PII dans URL ou logs ;
49. webhook valide retourne rapidement `202` puis traite async ;
50. signature correcte avec ancien secret pendant fenêtre de rotation ;
51. ancien secret refusé après fin d’overlap ;
52. nonce rejoué refusé ;
53. duplicate sourceReference ne double ni conversion ni commission ;
54. conversion out-of-order finit dans le même état déterministe après replay ;
55. transition `CHARGEBACK -> VALIDATED` refusée ;
56. refund partiel crée adjustment partiel immuable ;
57. correction ne modifie pas le CommissionSnapshot original ;
58. conflit promo vs click suit le snapshot contractuel ;
59. MANSA Payment gagne uniquement si contractuellement prioritaire ;
60. consentement retiré empêche nouvelles touches marketing non autorisées ;
61. attribution existante légalement conservable reste auditée selon retention policy ;
62. statement checksum invalide va en quarantine ;
63. schema drift ne confirme aucune commission ;
64. reconciliation rerun conserve historique du premier run ;
65. break résolu automatiquement pointe vers la nouvelle preuve ;
66. dashboard affiche stale/N/A et non zéro mensonger ;
67. Partner Workspace bloque cross-tenant export ;
68. export est audité et maské ;
69. manual correction exige dry-run et reason code ;
70. seuil financier déclenche maker-checker ;
71. kill switch stoppe nouvelles exposures mais conserve refunds/settlements historiques ;
72. sandbox event ne peut jamais toucher objet prod ;
73. replay est idempotent ;
74. backfill historique est marqué avec provenance ;
75. rate limit partenaire renvoie erreur retryable cohérente ;
76. provider analytics down ne bloque pas paiement essentiel ;
77. redirect respecte budget de latence sans dépendance reporting ;
78. contract expiry bloque nouvelle campagne selon policy ;
79. license suspension stoppe exposition réglementée ;
80. commission `PAID` sans cash rapproché déclenche `paid-not-received` ;
81. cash reçu sans booking déclenche `received-not-booked` ;
82. data lineage permet de remonter d’un KPI à la source ;
83. FX affiché indique version/timestamp ;
84. loyalty reward est reversed selon policy après chargeback ;
85. notification sponsorisée respecte opt-out/frequency cap ;
86. incident de partner health dégrade score sans modifier arbitrairement des transactions historiques.

---

## 16. Critères de complétude

Ce document reste **SPECIFIED / DOCUMENTED**. Il ne constitue pas une preuve d’implémentation.

Le runtime ne peut être déclaré `IMPLEMENTED` qu’après démonstration des endpoints, schémas, state machines, auth/signatures, idempotency, replay/backfill, tenant isolation, Control UX, Partner Workspace, reconciliation runs, alerting et tests automatisés associés.
