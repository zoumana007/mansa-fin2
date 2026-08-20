# MANSA — Global Policy Propagation & Consistency Contract

**Statut : ARCHITECTURE / SPECIFICATION.** Ce document complète `global-multi-country-multi-device-platform.md`, `global-platform-policy-contract.md` et la gouvernance de configuration existante. Il ne constitue pas une preuve d’implémentation ou de déploiement. Il définit comment une décision de configuration/policy validée devient visible de façon cohérente dans MANSA, MANSA Pro, MANSA Pay/TPE, MANSA Hub, MANSA Control, APIs, workers et surfaces futures.

## 1. Objectif

Éviter qu’une même capability soit simultanément considérée `ON` par une app, `OFF` par un backend et `DEGRADED` par un worker à cause d’une propagation incomplète, d’un cache périmé, d’une application partielle ou d’une lecture de versions différentes.

Toute configuration sensible doit être publiée comme **release immuable, versionnée, signée et atomiquement adressable**. Les consommateurs doivent savoir exactement quelle révision ils évaluent.

## 2. Global Configuration Revision

Chaque publication produit une `GlobalConfigurationRevision` ou équivalent avec :

- `revisionId` stable et monotone/logiquement ordonné ;
- `schemaVersion` ;
- `createdAt`, `effectiveAt`, `expiresAt` éventuel ;
- `scopeSet` affecté ;
- `changedKeys` ;
- `policyBundleHashes` ;
- `evidenceSnapshotRefs` ;
- `approvalRefs` ;
- `signingKeyId` / signature ;
- `rollbackRevisionId` ;
- `releaseReason` ;
- `author` et maker-checker lorsque requis.

Une révision publiée est immuable. Toute correction crée une nouvelle révision ; aucune modification silencieuse d’une release historique.

## 3. Scope Epochs

Pour limiter le blast radius, la plateforme maintient des epochs/version stamps par scope pertinent : `GLOBAL`, `REGION`, `COUNTRY`, `LEGAL_ENTITY`, `PRODUCT`, `PROVIDER`, `ORGANIZATION`, `DEVICE_POLICY` ou équivalent.

Un changement Sénégal ne doit pas invalider inutilement toutes les configurations Mali. Un hard gate global peut au contraire incrémenter l’epoch global et imposer une revalidation immédiate partout.

Chaque `DecisionTrace` conserve les epochs utilisés afin de reproduire précisément la décision historique.

## 4. Publication atomique

Une release critique ne devient effective qu’après validation complète du bundle : schéma, références, hard gates, signatures, evidence, compatibility, residency, secrets references, rollback target et blast radius.

La publication suit au minimum :

```text
DRAFT
 -> VALIDATED
 -> APPROVED
 -> SIGNED
 -> PUBLISHED_NOT_EFFECTIVE
 -> EFFECTIVE
 -> SUPERSEDED / ROLLED_BACK
```

Aucun consommateur ne doit voir un état partiellement publié où la capability est active mais sa règle de data residency, son provider ou son contrat n’est pas encore disponible.

## 5. Distribution et Event Contract

La source de vérité publie un event idempotent `ConfigurationRevisionPublished` avec `revisionId`, scopes, effectiveAt et hash. Les consumers utilisent outbox/transactional publication ou mécanisme équivalent afin d’éviter `DB committed, event lost`.

Consumers : API gateways, policy service, workers, notification orchestrator, rollout engine, device policy service, Control, Pro, Hub, Pay/TPE et caches autorisés.

Tout consumer accuse réception ou expose son `lastAppliedRevision`. L’Operations Command Center doit pouvoir afficher les consommateurs en retard.

## 6. Read-your-policy consistency

Pour une opération sensible, le backend autoritatif choisit la révision applicable et l’inclut dans la décision. Le client ne décide jamais seul à partir d’un Remote Config local.

Les écritures financières, changement de permissions, activation provider, KYC/KYB, sanctions, residency, settlement et actions Control critiques exigent une révision suffisamment fraîche selon leur policy.

Les lectures non sensibles peuvent tolérer une révision légèrement antérieure uniquement si `stalenessBudget` explicite l’autorise.

## 7. Staleness Budget

Chaque capability déclare sa tolérance de staleness :

- `ZERO_STALENESS` : hard gates sécurité/réglementaire critiques ;
- `SHORT_STALENESS` : quelques secondes/minutes selon contrat ;
- `BOUNDED_STALENESS` : contenu, catalogue, campagnes ;
- `EVENTUAL` : métriques non critiques ou contenu dérivé.

Le budget est policy-driven et jamais déduit arbitrairement par le client.

Si la freshness exigée n’est pas démontrable : `FAIL_CLOSED`, `DEGRADED`, `REFRESH_REQUIRED` ou `READ_ONLY` selon capability. Jamais de faux succès.

## 8. Cache Contract

Toute entrée de cache de policy/configuration contient : `revisionId`, scope epochs, hash, `cachedAt`, `expiresAt`, source et classification.

Les clés de cache incluent les dimensions nécessaires de scope ; aucun cache global naïf pour une règle country/legal entity. Les invalidations critiques utilisent event + TTL de sécurité + version check.

Une entrée dont la provenance/version manque est invalide pour les décisions sensibles.

## 9. Signed Client Configuration

Les apps peuvent recevoir des bundles de configuration destinés à l’UX : navigation, copy, placements, feature presentation, minimum version, limites d’affichage et fallbacks autorisés.

Ces bundles sont signés/versionnés et ne peuvent :

- injecter du code arbitraire ;
- contourner Store review ;
- créer une permission serveur ;
- contourner un hard gate ;
- contenir secret/API key sensible ;
- déclarer une transaction réussie sans autorité backend.

Le backend reste autoritatif pour toute capability sensible.

## 10. Client Drift & Compatibility

Chaque session peut reporter `appVersion`, `deviceId`, `lastConfigRevision`, `schemaVersion` et capability set. Le serveur détecte les clients trop anciens pour comprendre une policy essentielle.

Réponses possibles : continuer, forcer refresh config, soft upgrade, hard upgrade ciblé, désactiver seulement la capability incompatible ou refuser l’action critique.

Un nouveau champ de policy doit avoir règle de backward compatibility ou minimum app version explicite avant publication.

## 11. Cross-surface consistency

Une même capability évaluée pour le même `ContextSnapshot` doit produire la même décision sur MANSA, Pro, Control et API, sauf différence explicitement due à `productSurface`, `deviceCapability`, `entitlement`, `role` ou autre dimension déclarée.

Toute divergence non expliquée est un `PolicyConsistencyIncident` et doit être observable.

## 12. Policy Decision Lease

Pour certains workflows multi-étapes, le moteur peut émettre un `PolicyDecisionLease` court : `leaseId`, `contextSnapshotId`, `revisionId`, scope, allowedOperation, `expiresAt`, nonce et conditions de révocation.

Exemple : une approval Control ou un parcours de paiement multi-écrans ne doit pas réinterpréter silencieusement une ancienne autorisation après plusieurs minutes. À l’expiration ou en cas de révocation critique, revalidation obligatoire.

Un lease n’est jamais une autorisation réglementaire permanente.

## 13. Emergency Revocation

Les hard gates critiques doivent supporter une révocation accélérée : provider compromis, licence suspendue, faille sécurité, fraude systémique, fuite credential, data residency incident.

`EmergencyRevocation` porte scope, capability, reason, severity, effectiveAt, approver/emergency authority, expiry/review et audit. Propagation prioritaire, cache invalidation immédiate et vérification de convergence.

Les emergency controls restent soumis à least privilege et post-incident review.

## 14. Convergence Monitor

MANSA Control expose pour chaque release :

- consumers attendus ;
- `lastAppliedRevision` ;
- propagation lag ;
- scope epochs ;
- signature/hash status ;
- stale nodes ;
- incompatible clients ;
- rollback readiness ;
- incidents liés.

Une release critique ne peut être considérée pleinement convergée tant que les consommateurs obligatoires ne sont pas sur la révision attendue ou explicitement isolés.

## 15. Rollback cohérent

Rollback = publication d’une nouvelle révision qui rétablit l’état antérieur sûr ; ne jamais muter l’historique.

Le moteur vérifie avant rollback : migrations de schéma, provider state, transactions en vol, ledger/settlement, contract/evidence changes, app compatibility et data residency. Un rollback de config ne peut annuler magiquement une opération financière déjà exécutée.

## 16. Partial Failure

Cas obligatoires : event publié mais consumer indisponible ; cache non invalidé ; app offline ; worker ancien ; provider state changé ; evidence expirée pendant propagation ; rollout interrompu ; signature invalide.

Chaque cas possède état explicite, retry/backoff, DLQ ou recovery path et reason code. Aucun consumer ne doit remplacer une erreur de cohérence par une valeur par défaut permissive.

## 17. Observability

Métriques minimales : propagation latency p50/p95/p99, stale decision count, revision mismatch, cache invalidation lag, signature failures, consumer apply failures, rollback rate, incompatible app versions et policy inconsistency incidents.

Logs/traces portent `revisionId`, `contextSnapshotId`, `decisionTraceId` et correlation ID dans les limites de minimisation/privacy.

## 18. MANSA Control UX

Ajouter aux outils de configuration :

- `Publish revision` ;
- `Preview effective state` ;
- `Compare revisions` ;
- `Convergence status` ;
- `Who is stale?` ;
- `Why does this surface differ?` ;
- `Emergency revoke` selon rôle ;
- `Rollback` ;
- `Force refresh` non destructif lorsque sûr ;
- timeline d’effectiveAt et epochs.

L’UI ne remplace jamais les contrôles serveur.

## 19. Concepts/API

Prévoir ou réutiliser : `GlobalConfigurationRevision`, `ScopeEpoch`, `PolicyBundle`, `ConfigurationRevisionPublished`, `ConsumerRevisionState`, `StalenessPolicy`, `PolicyDecisionLease`, `EmergencyRevocation`, `PolicyConsistencyIncident`, `ConvergenceStatus`.

Tous les events sont idempotents, versionnés et corrélables.

## 20. Tests d’acceptation

- publication SN n’invalide pas ML si scope indépendant ;
- hard gate GLOBAL se propage partout ;
- écriture financière refuse une révision trop stale ;
- lecture catalogue accepte bounded staleness ;
- app offline ne peut transformer une capability retirée en permission serveur ;
- signature bundle invalide rejetée ;
- consumer manquant détecté par convergence monitor ;
- duplicate event idempotent ;
- event perdu récupéré via replay/reconciliation ;
- worker ancien incompatible isolé ;
- Control et API produisent même décision pour même contexte ;
- divergence due à device capability reste explicable ;
- emergency revoke provider coupe uniquement les scopes/capabilities ciblés ;
- rollback crée une nouvelle révision et conserve l’historique ;
- rollback n’annule pas une transaction déjà exécutée ;
- `PolicyDecisionLease` expiré exige revalidation ;
- evidence expirée pendant propagation bloque la capability selon hard gate ;
- stale cache sans revision/provenance invalide pour action sensible ;
- minimum app version appliqué uniquement aux capabilities incompatibles.

## 21. Règle de vérité

Cette spécification définit une cible transverse. Les statuts restent `SPECIFIED/DOCUMENTED`, `PARTIALLY_IMPLEMENTED`, `IMPLEMENTED` ou `DEPLOYED` uniquement selon preuves réelles. Une release de documentation n’est jamais une preuve de convergence runtime ou de déploiement Production.
