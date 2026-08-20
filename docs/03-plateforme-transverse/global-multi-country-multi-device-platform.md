# MANSA — Plateforme globale multi-pays, multi-entités et multi-device

**Statut : ARCHITECTURE / SPECIFICATION.** Ce document définit la cible transverse de toute la plateforme MANSA. Il ne constitue pas une preuve que chaque composant est déjà implémenté ou déployé. Les documents canoniques sécurité, ledger, conformité, paiements, produits et opérations restent sources de vérité dans leurs domaines ; ce document les orchestre sans les dupliquer.

## 1. Principe fondamental

Multi-pays, multi-régions, multi-entités juridiques et multi-device sont des fondations communes à **MANSA, MANSA Pro, MANSA Pay/TPE, MANSA Hub, MANSA Control, Services, sites web, APIs et futures surfaces**. Une fonctionnalité ne doit jamais supposer un pays, une devise, une langue, un fournisseur, une adresse, un appareil, un OS ou une taille d’écran précis : elle demande le contexte à la plateforme puis applique les policies effectives.

```text
Request / Session / Event
        ↓
Context Resolver
        ↓
GlobalIdentity + CountryAccount + Region + Country + LegalEntity
+ Product + Organization/Partner + Location + Segment + User
+ Device + OS/AppVersion + Entitlements + Provider availability
        ↓
Regulatory + Security + Residency + Compatibility + Policy evaluation
        ↓
Effective Configuration + provenance + explanation
        ↓
Capability execution / degraded path / explicit denial
```

Le contexte autoritatif ne se déduit jamais d’un seul signal. GPS, IP, SIM, locale OS et device location sont des signaux auxiliaires ; rattachement de compte, KYC/résidence, legal entity, organisation, contrat et service demandé ont priorité selon policy. Aucune règle sensible ne doit être dispersée dans des `if country == ...`, `if iPhone`, ou valeurs hardcodées.

## 2. Global Configuration Inheritance

Hiérarchie de référence :

`GLOBAL -> REGION -> COUNTRY -> LEGAL_ENTITY -> PRODUCT -> ORGANIZATION/PARTNER -> LOCATION/STORE -> SEGMENT -> USER`

Chaque valeur configurable porte au minimum : clé, valeur, scope, version, date d’effet, source/provenance, owner, statut, hard/soft policy, approbations, motif et audit. Une couche inférieure ne surcharge une règle supérieure que si la policy l’autorise. **Security Hard Gates** et **Regulatory Hard Gates** sont non contournables par les administrateurs métier.

MANSA Control fournit : Effective Configuration Inspector, provenance de chaque valeur, priorité, preview, diff, simulation d’impact, affected population, staged rollout, rollback et `why is this enabled/disabled?`.

## 3. Region, Country et Legal Entity

### Region Engine

`Region` représente un regroupement géographique, économique, commercial ou réglementaire sans le confondre avec une juridiction. Exemples possibles : Afrique de l’Ouest, UEMOA, CEDEAO, région commerciale. Une région peut porter campagnes, providers, capabilities, rollouts, analytics et règles partagées, mais une policy régionale ne remplace jamais une obligation pays/legal entity plus stricte.

### Country Platform

Chaque `Country` possède : `countryId`, lifecycle, régions, langues, devise(s), fuseaux, formats, legal entities, KYC/KYB/AML, limites, partenaires, banques, Mobile Money, taxes, pricing/commissions, produits/capabilities, contenus, campagnes, support, data policies, conformité et feature flags.

Le même cœur logiciel dessert Mali, Burkina Faso, Côte d’Ivoire, Sénégal et futurs pays. **Aucune copie indépendante de l’application par pays.**

### Legal Entity Engine

`Country != LegalEntity`. Le moteur détermine quelle entité MANSA fournit contractuellement le service, facture, perçoit la commission, porte obligations/licences, produit reporting, tient les ledgers/settlements concernés et expose les CGU applicables. Il supporte groupe, filiales, établissements et futures structures.

## 4. Country Provisioning, Readiness et Exit

Lifecycle de référence :

`DRAFT -> SANDBOX/STAGING -> PILOT -> LIMITED_ROLLOUT -> LIVE -> SUSPENDED -> EXIT`

Le Country Provisioning Wizard vérifie : legal entity, licences/autorisations, partenaires, paiements, KYC/KYB, AML/sanctions, ledger/settlement/reconciliation, fraude, sécurité, support, CGU/privacy, data residency, langues, devises, taxes, notifications, providers, monitoring, DR/BCP et readiness opérationnelle.

`CountryReadiness` contient score informatif, domaines, blockers, owner, evidence, expiry, approbations et lastVerifiedAt. Un score élevé ne contourne jamais un hard gate. `LIVE` est impossible tant qu’un gate déterministe obligatoire reste rouge.

`CountryExit` orchestre arrêt onboarding/nouveaux services, opérations existantes, retraits, settlement, remboursements, contrats, partenaires, conservation légale, data export/migration/delete selon policy, communications, support et audit. Aucun bouton naïf `DELETE COUNTRY`.

## 5. Licensing / Regulatory Capability Matrix

Matrice canonique :

`Country x Product x Capability x LegalEntity x Provider x License/Authorization`

Une capability techniquement disponible peut rester `OFF`. Chaque décision expose état, reason code, evidence, owner, date d’effet et expiry. Aucun admin métier ne peut forcer une capability bloquée par réglementation, sécurité ou contrat.

## 6. Data Residency, Sovereignty et Partitioning

Un seul MANSA Control ne signifie pas une seule base physique. `DataResidencyPolicy` détermine, selon pays, legal entity, type/sensibilité de donnée, finalité et juridiction : stockage autorisé, lieu de traitement, backup, réplication, cache, logs, analytics, exports, support access et sous-traitants.

Modes possibles : base partagée avec partition stricte, cluster dédié, région cloud dédiée ou autre architecture approuvée. Les background jobs/queues/workers, observability, backups et restore respectent aussi la résidence ; pas seulement la DB primaire.

Isolation : tenant/country/legalEntity IDs, RLS/ABAC + contrôles applicatifs, encryption scopes, KMS/Vault scopes, backups, analytics et exports partitionnés. Les vues Groupe utilisent fédération/agrégation contrôlée et minimisation. Toute migration cross-region est planifiée, versionnée, réconciliée, auditable et bloquée si la policy l’interdit.

Le `CountryResolver` ne se base jamais uniquement sur GPS. Un client sénégalais voyageant en France conserve son rattachement tant qu’une règle métier/légale autorisée ne dit pas autrement.

## 7. Localization, Currency, FX, Timezone et Address

`LocalizationPack` versionné : langues, traductions, dates/heures/nombres/téléphones/adresses, unités, documents, textes légaux, support, contenus, pluralisation et futur RTL. Fallback explicite. Contenu dynamique sûr peut évoluer sans release ; chaînes embarquées suivent le cycle app.

Le `CurrencyPolicy` distingue devise d’affichage, compte, transaction, settlement, provider et reporting. `FxQuote` conserve source, paire, taux, timestamp, expiration, spread/marge, frais, precision, rounding, lock et audit. **Aucun FX hardcodé.**

`CountryCalendar` gère fuseau, DST si applicable, jours fériés/ouvrés, cut-offs bancaires, settlement windows, échéances, horaires commerce/support/campagnes.

`AddressProfile` supporte adresse structurée si disponible + GPS/pin + landmark/repère + quartier + téléphone + instructions + point de retrait et futur provider d’adressage. Ne jamais imposer rue/numéro. Confidentialité et validation par finalité.

## 8. Global Identity et Business Identity

`GlobalIdentity` est distincte des `CountryAccount` et services locaux. Linking/deduplication cross-product/cross-country respecte legal entity, residency et sécurité. Aucun merge automatique risqué ; match incertain -> revue/step-up. Recovery, merge, split et link sont audités.

Une entreprise multi-pays possède `GlobalBusinessIdentity` et établissements/legal entities locaux séparés pour catalogues, prix, stock, employés, fiscalité, settlement et contrats, tout en permettant analytics Groupe autorisés.

## 9. Cross-Border et Global Partner Registry

`CrossBorderEngine` prépare corridors futurs : eligibility, corridor, FX, limites, sanctions/compliance, beneficiary, fees, provider, routing, settlement, reconciliation et country/legal gates. Aucun corridor actif sans partenaires/autorisations réels.

`GlobalPartnerRegistry` gère parent-child global/régional/local, capabilities par pays, contrats, credentials séparés, endpoints/env, pricing/commission, settlement, compliance, health, data access et expiry. Un partenaire mondial peut être actif CI et OFF ML.

`ProviderMigration` supporte assessment, shadow/dual-run/canary si sûr, reconciliation, rollback, token/data migration, cutover, monitoring et exit plan. Aucun big-bang par défaut.

## 10. Multi-Device Foundation et Device Capability Engine

Toutes les surfaces pertinentes sont pensées téléphone, tablette, foldable, desktop/web, TPE et companion watch. L’UI s’adapte à la **window size, input modality et capabilities**, pas uniquement au nom de l’OS.

Capabilities extensibles : `NFC`, `CAMERA`, `BIOMETRIC`, `SECURE_HARDWARE`, `GPS`, `LARGE_SCREEN`, `KEYBOARD`, `MOUSE`, `STYLUS`, `PRINTER`, `BARCODE_SCANNER`, `CONTACTLESS_PAYMENT`, `WATCH`, `OFFLINE_STORAGE`, etc. Chaque fonctionnalité déclare requirements, optional capabilities et fallback.

### Adaptive Design System

- téléphone compact : navigation/opérations rapides ;
- tablette/foldable : list-detail, split view, multi-pane ;
- desktop/web : densité supérieure, raccourcis clavier, bulk actions, investigation ;
- watch : glanceable, actions limitées ;
- TPE : parcours opérateur, périphériques, offline/payment policy.

Même identité MANSA, interaction adaptée au contexte.

### Input Modality & Accessibility

Touch, souris, clavier, stylet, voix, caméra, scanner, NFC et biométrie sont des modalités. Respect screen readers, font scaling/Dynamic Type, contraste, focus, keyboard navigation, reduced motion, labels, captions/transcripts, alternatives à la couleur, touch targets et paramètres OS. Pro/Control desktop/tablette disposent de raccourcis/focus lorsque utile.

## 11. Performance, Low-Bandwidth et Offline Capability Matrix

`PerformanceTier` adapte médias, animations, prefetch, cache, background work selon device/network/memory/battery sans profiling abusif. Modes low-end/data saver.

`LowBandwidthMode` couvre MANSA, Pro, Pay, Hub, Control, Services et surfaces pertinentes : compression, pagination/cursors, cache, skeleton, retry, resumable upload, queue, médias réduits, état clair. **Aucune fausse réussite financière.**

`OfflinePolicy` classe chaque capability : `ONLINE_ONLY`, `READ_CACHE`, `QUEUEABLE`, `OFFLINE_SIGNED` ou équivalent. Consultation catalogue ≠ mouvement financier. Offline financier uniquement avec protocole explicitement sécurisé, autorisé, limité, expirant et réconcilié.

`SyncConflict` impose object version, optimistic concurrency, idempotence, conflict reason et politique par type. `last-write-wins` uniquement lorsque sûr ; merge/manual resolution pour sensible ; jamais d’écrasement silencieux.

## 12. Device Registry, Trust et Cross-Device Continuity

`Device` conserve deviceId stable, type, platform, OS/app version, capabilities, trust/risk, last activity, sessions, push tokens, attestation si applicable et minimisation privacy. Révocation, lost-device mode, device transfer et risk-based step-up.

Cross-device continuity : état serveur autoritatif, handoff token court/scopé/one-time, device eligibility et audit. Aucune copie aveugle de biométrie, clé ou session. Exemple Pro PC -> téléphone, Hub téléphone -> tablette.

Companion Watch : notifications, activité récente, solde masqué selon préférence, statut transfert, pass/QR si sécurisé, gel carte, approbations très limitées. Pas de KYC complexe ni d’admin complet. Permissions et revoke séparés.

## 13. MANSA Pro et MANSA Control multi-device

### MANSA Pro

Téléphone = opérations rapides ; tablette = caisse/catalogue/commandes multi-pane ; PC/web = stock, fournisseurs, employés, CRM, analytics et marketing avancés. Même compte/données/entitlements ; UI/capabilities adaptées.

### MANSA Control

Un seul produit Control. Mobile = alertes, monitoring, dashboards, approbations autorisées, incidents, emergency controls limités. Web/desktop = administration/configuration/investigation complète. Une hard policy peut interdire certaines actions ultra-critiques sur mobile.

**Distribution mobile privée/interne** : prévoir Apple Business Manager/Custom Apps, Android Enterprise/Managed Google Play ou mécanisme équivalent selon plateforme/contrat. Pour les rôles définis, appareil entreprise/managed profile requis. Le nom, l’URL ou l’absence de référencement public ne sont jamais des mécanismes de sécurité.

**Conditional Access Web** : même URL connue -> identité employé, MFA/passkey, posture appareil selon rôle, session risk, country/network policy, RBAC/ABAC, step-up, PAM/JIT pour privilèges. Télétravail autorisé/refusé par policy contextualisée ; aucune règle hardcodée `maison = interdit`.

## 14. Control Organizational UX, Hierarchy et Internal Profiles

Scopes : `countryScope`, `regionScope`, `legalEntityScope`, `departmentScope`, `productScope`, `organizationScope`, `dataClassificationScope`.

Le serveur applique les droits ; le menu dynamique n’en est qu’une projection. Marketing CI voit CI, Finance ML voit ML, Security voit son périmètre, Direction Groupe la consolidation autorisée. Hiérarchie UI : `Groupe -> Région -> Pays -> Legal Entity -> Produit/Organisation`. Aucun Control séparé par pays.

Profils `INTERNAL`, `PARTNER_ADMIN` et autres rôles réduits peuvent partager certaines surfaces sans partager les pouvoirs employés. Le partenaire n’obtient jamais implicitement les scopes MANSA internes.

## 15. Rollout, Compatibility Matrix, Min Version et Remote Config

`Rollout` cible région, pays, ville/zone, legal entity, produit, capability, provider, segment, plan, organisation, device, OS, app version, pourcentage et dates. Canary, pause, rollback, kill switch et automatic/manual health gates.

`CompatibilityRule` calcule :

`Country x Region x LegalEntity x Product x Capability x Provider x Device x OS x AppVersion x Entitlement`

États explicables : `ENABLED`, `DISABLED`, `DEGRADED`, `UPGRADE_REQUIRED`, `PROVIDER_UNAVAILABLE`, `REGULATORY_BLOCK`, `SECURITY_BLOCK`, etc.

Minimum app version par capability/pays/device, soft/hard upgrade uniquement si nécessaire. Remote Config signée, versionnée, allowlistée, previewable, auditable et rollbackable ; jamais d’injection de code arbitraire ni contournement store review.

## 16. Universal Deep-Link Router et Notification Orchestrator

Deep links/app links/universal links résolus selon produit installé, device, pays, entitlement, auth et capability, avec fallback web sécurisé. Allowlist, anti-open-redirect/phishing et signature lorsque nécessaire.

`NotificationOrchestrator` choisit push téléphone/montre, in-app, email, SMS, Control ou Pro selon urgence, coût, consentement, pays, device availability et préférence. Deduplication, quiet hours, retry et escalation. Une alerte critique peut outrepasser certaines préférences uniquement selon policy légale/sécurité.

## 17. Global Support, Incident et Operations Command Center

`GlobalSupportRouting` : langue + pays + produit + business type + priorité + compétence + horaires -> équipe/queue. Follow-the-sun futur avec règles data access/handoff ; aucun accès cross-country automatique.

`Incident` scope : `GLOBAL`, `REGION`, `COUNTRY`, `LEGAL_ENTITY`, `PRODUCT`, `PROVIDER`, `CAPABILITY`. Provider health, dependency graph, blast radius, internal/external status, kill switch et communication ciblée.

`Global Operations Command Center` consolide availability, transaction health, incidents, fraude, providers, queues, settlement/reconciliation, app versions, devices, security alerts et readiness, avec drill-down strictement autorisé.

## 18. Global Search, Analytics, Ledger Consolidation et Finance Groupe

Global Search est fédérée vers les partitions autorisées, avec minimisation ; aucun dump central inutile.

Global + Local Analytics : métriques comparables, vues locales, agrégation/anonymisation si nécessaire, residency, RBAC/ABAC et lineage. Les spécificités locales ne sont pas écrasées pour simplifier le dashboard.

Les ledgers locaux/legal entities restent sources de vérité distinctes. `GlobalLedgerConsolidation` produit reporting Groupe, FX, consolidation et futures éliminations intercompany sans fusion physique des écritures.

Préparer sans surconstruire : intercompany accounting, cost allocation, transfer pricing et Country P&L par pays/legal entity/product/provider.

`GlobalTaxConfiguration` : juridiction, legal entity, produit, règle/taux, date d’effet, exemptions, evidence et provider éventuel. Aucun taux fiscal hardcodé.

## 19. Contract / Consent Version Engine

`ContractConsentVersion` gère CGU, privacy, consentements, mandats et contrats par pays, legal entity, langue, produit, version et date. MANSA conserve exactement version acceptée, preuve, timestamp, canal et re-consent lorsque requis.

## 20. Security & Privacy

Ce document référence le Security Master Plan existant. Toutes les couches utilisent RBAC/ABAC, maker-checker, Security/Regulatory Hard Gates, audit immuable, encryption, data minimization, tenant/provider isolation, Vault/KMS, signed config, rate limits, least privilege et secrets scoppés. Les détails cryptographiques/opérationnels restent canoniques dans le référentiel sécurité.

Les accès support cross-country exceptionnels sont JIT, time-boxed, justified, approved et audités selon classification. Aucun rôle global implicite.

## 21. Administrabilité MANSA Control

Control administre dans les limites des hard gates : regions, countries, legal entities, providers, capabilities, localization packs, FX sources, calendars, address modes, lifecycle pays, rollouts, device policies, minimum versions, offline policies, access policies, data residency, notifications, partner registry et provider migrations.

Fonctions obligatoires : versioning, provenance, date d’effet, preview, simulation d’impact, approvals, staged rollout, rollback, audit, Effective Configuration Inspector et explication de la décision.

## 22. Data/API Concepts

Entités ou équivalents : `Region`, `Country`, `LegalEntity`, `CountryConfiguration`, `RegulatoryCapability`, `DataResidencyPolicy`, `LocalizationPack`, `CurrencyPolicy`, `FxQuote`, `CountryCalendar`, `AddressProfile`, `GlobalIdentity`, `CountryAccount`, `GlobalBusinessIdentity`, `Device`, `DeviceCapability`, `DeviceTrust`, `CompatibilityRule`, `Rollout`, `OfflinePolicy`, `SyncConflict`, `ControlAccessPolicy`, `GlobalPartner`, `ProviderMigration`, `CountryLaunch`, `CountryReadiness`, `CountryExit`, `ContractConsentVersion`, `Incident`.

Principes : IDs stables, versions explicites, events idempotents, correlation/causation IDs, timestamps, scopes, provenance et audit.

## 23. Matrice de scopes

| Domaine | Scope de référence | Règle |
|---|---|---|
| Configuration | GLOBAL/REGION/COUNTRY/LEGAL_ENTITY/PRODUCT/... | héritage + override autorisé |
| Données | COUNTRY/LEGAL_ENTITY/TENANT/CLASSIFICATION | partition + ABAC/RLS |
| Réglementaire | COUNTRY x PRODUCT x CAPABILITY x LEGAL_ENTITY x PROVIDER | hard gates |
| Device | DEVICE/OS/APP_VERSION/CAPABILITY | compatibility calculée |
| Rollout | REGION/COUNTRY/ZONE/SEGMENT/DEVICE/% | canary + rollback |
| Control | REGION/COUNTRY/LEGAL_ENTITY/DEPARTMENT/PRODUCT | least privilege |
| Incident | GLOBAL/REGION/COUNTRY/PRODUCT/PROVIDER/CAPABILITY | blast radius ciblé |
| Reporting | LOCAL/GROUP | agrégation contrôlée |

## 24. Policy Dependency Graph et Configuration Governance

Le `PolicyDependencyGraph` expose quelles capabilities dépendent d’une licence, provider, legal entity, data location, device, version ou entitlement. Avant publication, Control calcule blast radius et populations affectées.

`ConfigurationDriftDetection` détecte divergence inattendue entre environnements ou pays censés partager un template. Un template de lancement pays peut cloner structure et valeurs sûres, **jamais** secrets, contrats, preuves ou hard gates propres au pays.

`ConfigSchemaMigration` garde anciennes versions interprétables pendant migration. Le `BackwardCompatibilityContract` évite de casser apps/APIs anciennes avant deprecation explicite.

## 25. Residency-aware Operations et Recovery

Queues, workers, caches, exports, search indexes, observability et AI processing respectent `DataResidencyPolicy`. Les backups conservent leurs contraintes de localisation/chiffrement ; restore drills réguliers vérifient RPO/RTO et souveraineté.

Toute copie temporaire/intermédiaire est classifiée, expirante et supprimée selon lifecycle. Cross-border analytics/support use cases passent par policy, minimisation et evidence.

## 26. Provider Migration Lifecycle

```text
ASSESS -> SANDBOX -> SHADOW/DUAL-RUN(if safe) -> CANARY
-> LIMITED -> CUTOVER -> RECONCILE -> STABILIZE -> OLD_PROVIDER_EXIT
```

Chaque phase possède owner, scope, success criteria, rollback point, data/token migration plan, reconciliation evidence et customer impact. Les mouvements financiers ne sont jamais dual-run s’ils risquent un double débit/crédit.

## 27. Country / Device Synthetic Testing

Profils synthétiques permettent de simuler pays, langue, devise, legal entity, provider, device, OS/app version, réseau faible, offline, managed/unmanaged device et scopes Control sans toucher aux vrais clients. Tests peuvent être exécutés en sandbox/recette et produire evidence de readiness.

## 28. Tests d’acceptation obligatoires

Au minimum : Sénégal `DRAFT -> config -> PILOT -> LIVE`; licence manquante bloque LIVE ; donnée SN stockée/traitée selon residency ; backup/worker cross-region interdit ; voyageur SN en France conserve rattachement ; override Global->SN ; hard gate non surchargeable ; entreprise multi-pays ; partenaire actif CI mais OFF ML ; FX quote expiré refusé ; timezone/cutoff ; adresse sans rue GPS+repère ; Android low-end réseau faible ; iPhone ; iPad multi-pane ; foldable ; desktop keyboard ; watch companion ; TPE ; offline catalogue ; action financière offline refusée si non autorisée ; conflict sync ; lost-device revoke ; device transfer ; cross-device handoff expiré ; Control mobile appareil non géré refusé selon policy ; Control web télétravail autorisé/refusé selon rôle/policy ; Marketing CI isolé de ML ; Direction Groupe consolidation ; deep-link fallback ; notification dedup ; minimum app version ; config drift ; provider migration avec rollback/reconciliation ; country exit ; data residency cross-border denial ; accessibility ; tenant escape tests.

## 29. Lacunes de plateforme à surveiller

- capability dependency health et propagation d’état `DEGRADED` sans couper tout le produit ;
- policy/conflict inspector pour règles contradictoires ;
- country template registry avec provenance/version ;
- localisation QA et missing-key monitoring ;
- FX source failover avec staleness hard limit ;
- device/app-version adoption dashboards ;
- residency-aware disaster recovery et failover policy ;
- scoped support access evidence ;
- provider/country contract expiry coupling ;
- country shutdown drills et migration rehearsals.

## 30. Règle de livraison et vérité documentaire

Chaque produit MANSA doit référencer ce socle pour contexte global au lieu de recréer ses propres règles pays/device. Les documents produit peuvent ajouter contraintes spécifiques mais ne doivent pas contredire les hard gates de ce document ou du Security Master Plan.

Toute documentation distingue :

- `SPECIFIED` / `DOCUMENTED` : exigence définie ;
- `PARTIALLY_IMPLEMENTED` : preuves partielles dans code/infrastructure ;
- `IMPLEMENTED` : tests et preuves disponibles ;
- `DEPLOYED` : effectivement déployé dans l’environnement déclaré.

**Ne jamais transformer une spécification en affirmation de production sans preuve.**

## 31. Context Snapshot, déterminisme et traçabilité de décision

Chaque requête sensible ou opération financière capture un `ContextSnapshot` immuable contenant au minimum les IDs/révisions effectifs de `Country`, `Region`, `LegalEntity`, `Product`, `Organization`, `User`, `Device`, `Provider`, `RegulatoryCapability`, `DataResidencyPolicy`, `CurrencyPolicy`, `CompatibilityRule` et configuration applicable. Les changements de configuration postérieurs ne réécrivent jamais rétroactivement la décision historique.

Le moteur retourne un `DecisionTrace` structuré : `decision`, `reasonCodes`, `policyVersions`, `evidenceRefs`, `effectiveAt`, `expiresAt` et corrélation. Cela permet de répondre de façon reproductible à `pourquoi cette capability était-elle active/bloquée à cet instant ?` sans dépendre d’un état courant mutable.

## 32. Evidence, expiry et revalidation automatique

Licences, contrats, certifications, attestations sécurité, DPIA/avis conformité, credentials, certificats, preuves de résidence et validations opérationnelles ont `validFrom`, `expiresAt`, `owner`, `scope`, `evidenceRef` et règle de revalidation. Une preuve expirée peut dégrader ou bloquer automatiquement la capability concernée selon hard gate ; aucun simple dashboard vert ne masque une evidence obsolète.

Control doit produire des alertes avant expiration, relancer les owners, montrer l’impact prévu et empêcher une transition `LIVE` ou le maintien d’une capability lorsque l’autorisation déterminante n’est plus valide.

## 33. Policy Conflict Resolver et fail-closed ciblé

Quand deux policies se contredisent, le moteur applique une priorité explicite et documentée : sécurité/réglementaire/data sovereignty > contrat/provider > legal entity/country > produit/business > personnalisation utilisateur, sous réserve des règles de scope. Une policy moins stricte ne peut annuler un hard gate plus strict.

Si le moteur ne peut pas déterminer de façon sûre une legal entity, une résidence de données, une autorisation ou l’état final d’une opération financière, il applique un **fail-closed ciblé** à la capability concernée avec message/incident explicite, sans indisponibiliser inutilement tout MANSA. Les lectures non sensibles peuvent utiliser un mode dégradé seulement si leur policy l’autorise.

## 34. Global resilience, dependency failure et graceful degradation

Chaque capability déclare ses dépendances critiques/non critiques et sa stratégie de dégradation. Une panne de provider SMS ne doit pas couper une consultation de solde ; une panne du provider autoritatif de paiement doit empêcher toute fausse confirmation de paiement. `DependencyHealth` calcule impact par région/pays/legal entity/produit/capability et alimente rollouts, kill switches et Operations Command Center.

Les timeouts, circuit breakers, retries, queues et failovers sont configurés par type d’opération. Les retries d’écriture utilisent idempotency keys ; les états `UNKNOWN/PENDING_RECONCILIATION` sont préférés à une réussite inventée. Toute bascule cross-region respecte Data Residency et ne peut être déclenchée uniquement pour gagner en disponibilité si elle violerait une exigence de souveraineté.

## 35. Tests supplémentaires de cohérence globale

Ajouter aux tests obligatoires : reproduction d’une décision historique à partir d’un `ContextSnapshot`; changement de policy après transaction sans mutation rétroactive ; expiration d’une licence/provider contract désactive seulement les capabilities impactées ; conflit entre override utilisateur et hard gate ; Country Resolver avec GPS/IP/SIM contradictoires ; legal entity indéterminée fail-closed ; provider critique indisponible sans faux succès ; dépendance non critique indisponible avec dégradation autorisée ; failover interdit par data residency ; preuve expirée bloque `LIVE`; rollback de configuration restaure exactement la révision précédente et son `DecisionTrace`.
