# MANSA — Global Platform Policy Contract

**Statut : ARCHITECTURE / SPECIFICATION.** Ce document complète `global-multi-country-multi-device-platform.md`. Il ne remplace pas le canon transverse et ne constitue pas une preuve d’implémentation ou de déploiement. Son rôle est de définir le contrat commun que les APIs, backends, workers, applications et MANSA Control doivent respecter pour obtenir une décision globale cohérente et explicable.

## 1. Objectif

Éviter que chaque produit réimplémente séparément les règles pays, région, legal entity, provider, device, version, résidence, entitlement ou sécurité. Toute capability sensible passe par un contrat de décision commun, déterministe et auditable.

```text
Caller
  -> Context Resolution
  -> Scope Resolution
  -> Effective Configuration
  -> Hard Gates
  -> Compatibility / Entitlement / Provider Health
  -> Decision
  -> ContextSnapshot + DecisionTrace
```

## 2. PolicyEvaluationRequest

Une requête d’évaluation porte au minimum :

- `requestId`, `correlationId`, `requestedAt` ;
- `actorType`, `actorId` lorsque connu ;
- `globalIdentityId` et `countryAccountId` lorsque applicables ;
- `organizationId`, `partnerId`, `locationId`, `segmentId` selon contexte ;
- `productId`, `capabilityId`, `operationType` ;
- `countryId`, `regionIds`, `legalEntityId` résolus ou candidats ;
- `providerId` ou ensemble de providers candidats lorsque la capability en dépend ;
- `deviceId`, `deviceClass`, `os`, `appVersion`, `deviceCapabilities`, `deviceTrust` ;
- `networkState`, `offlineState` lorsque pertinent ;
- `currencyContext` : display/account/transaction/settlement/provider/reporting ;
- `dataClasses` et finalité de traitement ;
- `entitlements`, auth strength et session risk ;
- références aux signaux auxiliaires GPS/IP/SIM/locale sans les traiter comme vérité unique.

Les champs non connus sont explicitement `UNKNOWN`; aucune valeur sensible n’est inventée par fallback implicite.

## 3. Résolution du contexte autoritatif

Le resolver produit un `ResolvedContext` avec provenance et confiance de chaque dimension. La priorité exacte est policy-driven, mais les principes sont obligatoires :

1. rattachement contractuel/KYC/organisation/legal entity avant géolocalisation opportuniste ;
2. pays de visite distinct du pays de service ;
3. `countryId` et `legalEntityId` résolus séparément ;
4. conflit de signaux conservé dans le trace au lieu d’être silencieusement écrasé ;
5. impossibilité de résoudre une dimension réglementaire critique -> `FAIL_CLOSED` ciblé ;
6. une requête en lecture non sensible peut utiliser un mode dégradé uniquement si la policy le permet.

Le resolver ne mute pas le profil client simplement parce que GPS/IP/SIM changent.

## 4. Effective Configuration Contract

L’évaluation suit la hiérarchie canonique :

`GLOBAL -> REGION -> COUNTRY -> LEGAL_ENTITY -> PRODUCT -> ORGANIZATION/PARTNER -> LOCATION/STORE -> SEGMENT -> USER`

Pour chaque clé effective, conserver :

- `key`, `effectiveValue`, `valueType` ;
- `sourceScope`, `sourceObjectId`, `sourceVersion` ;
- `effectiveFrom`, `expiresAt` ;
- `overridePolicy` ;
- `hardGate` ;
- `evidenceRefs` ;
- `approvalRefs` ;
- `reasonCode`.

Une couche inférieure ne peut pas outrepasser une valeur marquée non-overridable. Les modifications de configuration sont versionnées, previewables, rollbackables et auditées.

## 5. Ordre des gates

L’ordre d’évaluation doit rester explicite et stable. Référence :

1. sécurité et identité/session ;
2. data sovereignty / residency ;
3. réglementation/licence/autorisation ;
4. legal entity et contrat ;
5. capability/provider availability ;
6. compatibility device/OS/app version ;
7. entitlement/plan/segment ;
8. rollout/feature configuration ;
9. préférence utilisateur lorsque autorisée.

Une règle business ou utilisateur ne peut jamais rouvrir une capability fermée par sécurité, souveraineté ou réglementation.

## 6. PolicyEvaluationResult

Résultat normalisé :

```text
ALLOW
DENY
DEGRADED
UPGRADE_REQUIRED
AUTH_STEP_UP_REQUIRED
PROVIDER_UNAVAILABLE
REGULATORY_BLOCK
SECURITY_BLOCK
RESIDENCY_BLOCK
LEGAL_ENTITY_UNRESOLVED
EVIDENCE_EXPIRED
CONFIGURATION_ERROR
```

Chaque réponse contient :

- `decision` ;
- `reasonCodes[]` stables et documentés ;
- `humanExplanationKey` localisable ;
- `policyVersions[]` ;
- `evidenceRefs[]` sans fuite de données sensibles ;
- `effectiveAt`, `expiresAt` ;
- `fallbackCapability` éventuelle ;
- `requiredAction` éventuelle : upgrade, step-up, contact support, retry, wait, switch provider autorisé ;
- `contextSnapshotId`, `decisionTraceId`.

Une erreur interne ne doit jamais être transformée en réussite métier.

## 7. ContextSnapshot

Pour toute opération sensible/financière, le snapshot est immuable et référence exactement les versions utilisées :

- Region/Country/LegalEntity ;
- Product/Capability ;
- Organization/Partner/Location lorsque pertinent ;
- User/CountryAccount sans données inutiles ;
- Device/DeviceTrust/AppVersion ;
- Provider et capability provider ;
- RegulatoryCapability ;
- DataResidencyPolicy ;
- CurrencyPolicy/FxQuote si applicable ;
- CompatibilityRule ;
- Rollout/RemoteConfig révision ;
- Contract/Consent versions pertinentes.

Le snapshot permet de reproduire pourquoi une opération était permise ou bloquée au moment T sans réinterpréter l’historique avec la configuration actuelle.

## 8. DecisionTrace et confidentialité

`DecisionTrace` est exploitable par support, conformité, sécurité et audit selon scope. Il ne doit pas exposer secrets, raw credentials, clés KMS/Vault, données KYC non nécessaires ou attributs sensibles hors autorisation.

Deux niveaux minimum :

- trace technique restreint ;
- explication métier/localisée avec reason codes sûrs.

MANSA Control propose `Why enabled/disabled?`, provenance, policy versions et evidence status selon RBAC/ABAC.

## 9. Evidence lifecycle

Toute evidence critique possède : `evidenceId`, type, scope, issuer/source, owner, `validFrom`, `expiresAt`, `lastVerifiedAt`, statut, référence documentaire et impact.

À l’expiration :

- recalculer les capabilities dépendantes ;
- notifier les owners avant échéance ;
- bloquer `LIVE` ou capability si hard gate l’exige ;
- ne jamais considérer une ancienne validation comme éternelle ;
- conserver l’historique de la preuve utilisée par les anciennes décisions.

## 10. Data Residency Decision

Pour chaque data class/finalité, la policy retourne au minimum :

- `allowedStorageRegions[]` ;
- `allowedProcessingRegions[]` ;
- `crossBorderAllowed` ;
- `backupRegions[]` ;
- `analyticsMode` ;
- `supportAccessMode` ;
- `encryptionScope` / KMS policy reference ;
- `retentionPolicyRef` ;
- `exportPolicyRef`.

DB primaire, cache, queue, worker, search index, logs, observability, analytics, backups, restore, exports et AI processing sont tous couverts. Aucun failover cross-region ne peut violer cette décision.

## 11. Device / Compatibility Decision

Le moteur n’utilise pas uniquement le nom de l’OS. Il calcule requirements à partir de :

`deviceClass + capabilities + trust + OS + appVersion + input modalities + network/offline state + entitlement + policy`.

Une capability doit déclarer : `requiredCapabilities`, `optionalCapabilities`, `fallback`, `minimumAppVersion`, `offlineClass`, `managedDeviceRequirement` éventuel.

Exemple : une action Control critique peut être autorisée sur web managed + passkey mais refusée sur mobile non géré, même si le même utilisateur est authentifié.

## 12. Offline / Sync Contract

Chaque opération expose une classe : `ONLINE_ONLY`, `READ_CACHE`, `QUEUEABLE`, `OFFLINE_SIGNED` ou équivalent.

Pour toute écriture queueable :

- idempotency key obligatoire ;
- object/version precondition ;
- expiry ;
- statut local non ambigu ;
- retry policy ;
- reconciliation ;
- conflict strategy ;
- aucune confirmation financière définitive avant autorité compétente.

Les conflits sensibles n’utilisent pas `last-write-wins` sans policy explicite.

## 13. Country lifecycle and readiness gate API

Une transition pays demande :

`fromState`, `toState`, `countryId`, `legalEntityIds`, `readinessRevision`, `evidenceRefs`, `approvals`, `requestedBy`.

La transition `LIVE` échoue si un hard gate requis est incomplet/expiré. Le score de readiness ne peut jamais remplacer le résultat déterministe des gates.

Même principe pour `SUSPENDED` et `EXIT`: les workflows conservent opérations existantes, retraits/settlement, obligations contractuelles, rétention et communication.

## 14. Provider migration contract

Une migration provider déclare :

- capability/pays/legal entity concernés ;
- ancien/nouveau provider ;
- phase ;
- critères entrée/sortie ;
- données/tokens à migrer ;
- reconciliation ;
- rollback point ;
- customer impact ;
- residency/compliance checks.

Le dual-run n’est autorisé que si la sémantique de l’opération le permet. Une opération financière ne doit jamais être doublée pour tester un provider.

## 15. Configuration promotion entre environnements

Les environnements `DEV/SANDBOX/STAGING/PROD` ou équivalents utilisent le même schéma, mais pas nécessairement les mêmes valeurs. Promotion = version déclarative + diff + approbation + validation ; jamais copie sauvage de secrets ou d’evidence.

Avant promotion Production :

- schema validation ;
- unresolved references = erreur ;
- hard-gate simulation ;
- blast-radius preview ;
- policy-conflict check ;
- residency validation ;
- rollback revision identifiée ;
- maker-checker pour changements critiques.

## 16. Cache et cohérence des décisions

Les caches de policy/configuration doivent respecter version, scope et TTL. Une révocation sécurité/réglementaire critique doit supporter invalidation rapide et propagation mesurable.

Aucune décision financière ne doit dépendre d’un cache dont la version/provenance est inconnue. Si la freshness requise ne peut être garantie, appliquer le comportement fail-closed/degraded défini par la capability.

## 17. Events

Events de référence, ou équivalents :

- `CountryConfigurationChanged` ;
- `CountryLifecycleChanged` ;
- `LegalEntityPolicyChanged` ;
- `RegulatoryCapabilityChanged` ;
- `EvidenceExpiring` / `EvidenceExpired` ;
- `DataResidencyPolicyChanged` ;
- `ProviderCapabilityChanged` ;
- `ProviderHealthChanged` ;
- `CompatibilityRuleChanged` ;
- `MinimumAppVersionChanged` ;
- `DeviceTrustChanged` ;
- `RolloutChanged` ;
- `ControlAccessPolicyChanged`.

Events versionnés, idempotents, correlation/causation IDs et partition/scope explicites.

## 18. Observabilité

Mesures minimales : décision par reason code, policy evaluation latency, resolver conflicts, unknown context rate, stale configuration rate, cache invalidation lag, hard-gate blocks, evidence expiry blocks, provider degradation, residency denials, app-version blocks et device-trust blocks.

Les métriques ne doivent pas contenir des données personnelles ou secrets inutilement.

## 19. Tests contractuels obligatoires

- même input + mêmes versions -> même décision ;
- GPS/IP/SIM contradictoires ne changent pas arbitrairement le country account ;
- `countryId != legalEntityId` correctement géré ;
- override USER ne contourne pas hard gate COUNTRY/LEGAL_ENTITY ;
- evidence expirée bloque la capability dépendante ;
- rollback retrouve exactement l’ancienne décision ;
- policy revision après transaction ne modifie pas le snapshot historique ;
- cache stale critique n’autorise pas une opération interdite ;
- résidence interdit traitement/failover cross-region ;
- provider CI actif et ML inactif reste correctement scoppé ;
- minimum app version retourne `UPGRADE_REQUIRED` sans couper les capabilities compatibles ;
- device Control non géré refusé uniquement selon policy ;
- offline financial unsupported retourne un refus explicite ;
- queued operation duplicate reste idempotente ;
- provider critique indisponible ne produit aucun faux succès ;
- dépendance non critique peut produire `DEGRADED` si autorisé ;
- Country `LIVE` impossible avec hard gate manquant ;
- `DecisionTrace` n’expose aucun secret ;
- tenant/country/legalEntity escape tests.

## 20. Règle d’adoption

Les services MANSA n’ont pas à partager obligatoirement une implémentation monolithique, mais ils doivent partager ce **contrat sémantique** : mêmes concepts, reason codes, versioning, snapshots, hard-gate precedence et garanties d’audit. Toute implémentation divergente doit être explicitement documentée et prouvée compatible par contract tests.

Ce document reste `SPECIFIED/DOCUMENTED` tant qu’aucune preuve de code, tests et déploiement n’établit un état supérieur.
