# MANSA — Plateforme globale multi-pays, multi-entités et multi-device

**Statut : ARCHITECTURE / SPECIFICATION.** Ce document définit la cible transverse de toute la plateforme MANSA. Il ne constitue pas une preuve que chaque composant est déjà implémenté ou déployé. Les documents de sécurité, ledger, conformité, produits et opérations existants restent canoniques dans leurs domaines ; le présent document les orchestre sans les dupliquer.

## 1. Principe fondamental

Multi-pays, multi-régions, multi-entités juridiques et multi-device sont des fondations communes à **MANSA, MANSA Pro, MANSA Pay/TPE, MANSA Hub, MANSA Control, Services, sites web, APIs et futures surfaces**. Une fonctionnalité ne doit jamais supposer un pays, une devise, une langue, un fournisseur, une adresse, un OS, un appareil ou une taille d’écran précis. Elle demande le contexte à la plateforme puis applique les policies effectives.

```text
Request / Session / Event
        ↓
Context Resolver
        ↓
GlobalIdentity + CountryAccount + Region + Country + LegalEntity
+ Product + Organization/Partner + Location + Segment + User
+ Device + OS/AppVersion + Entitlements + Provider availability
        ↓
Policy / Compatibility / Regulatory / Residency evaluation
        ↓
Effective Configuration + explanation
        ↓
Capability execution or explicit denial/fallback
```

Aucune règle sensible ne doit être dispersée dans des `if country == ...`, `if iPhone`, ou valeurs hardcodées.

## 2. Hiérarchie de configuration et résolution effective

Hiérarchie de référence :

`GLOBAL -> REGION -> COUNTRY -> LEGAL_ENTITY -> PRODUCT -> ORGANIZATION/PARTNER -> LOCATION/STORE -> SEGMENT -> USER`

Chaque valeur configurable doit porter au minimum : clé, valeur, scope, version, date d’effet, source, owner, statut, hard/soft policy, approbations si nécessaires et audit. L’écran Control doit afficher **la valeur effective**, sa provenance et `why is this enabled/disabled?`.

Une couche inférieure ne peut surcharger une règle supérieure que si la policy l’autorise. Les **Security Hard Gates** et **Regulatory Hard Gates** sont non contournables par les administrateurs métier. Preview, simulation d’impact, rollout progressif et rollback sont requis pour les changements importants.

## 3. Region, Country et Legal Entity

### Region Engine

`Region` représente un regroupement géographique, économique, commercial ou réglementaire sans le confondre avec une juridiction. Exemples possibles : Afrique de l’Ouest, UEMOA, CEDEAO, sous-région commerciale. Une région peut porter campagnes, providers, capabilities, règles, analytics et rollouts partagés.

### Country Platform

Chaque `Country` possède notamment : `countryId`, statut lifecycle, régions, langues, devises, fuseaux, formats, entités juridiques, KYC/KYB/AML, limites, providers, banques, Mobile Money, taxes, pricing, commissions, capabilities, contenus, campagnes, support, data policies, conformité et feature flags.

Le même cœur logiciel dessert Mali, Burkina Faso, Côte d’Ivoire, Sénégal et futurs pays. **Aucune copie indépendante de l’application par pays.**

### Legal Entity Engine

`Country != LegalEntity`. Le Legal Entity Engine détermine quelle entité MANSA fournit contractuellement le service, facture, perçoit la commission, porte les obligations, produit le reporting, tient les ledgers/settlements concernés et expose les CGU applicables. Il doit supporter groupe, filiales, établissements et futures structures.

## 4. Country Launch, readiness et exit

Lifecycle de référence :

`DRAFT -> SANDBOX/STAGING -> PILOT -> LIMITED_ROLLOUT -> LIVE -> SUSPENDED -> EXIT`

Le Country Provisioning Wizard vérifie au minimum : legal entity, licence/autorisation, partenaires, paiements, KYC/KYB, AML, sanctions, ledger/settlement, reconciliation, fraude, sécurité, support, CGU/privacy, data residency, langues, devises, taxes, notifications, monitoring, DR/BCP et readiness opérationnelle.

`CountryReadiness` contient domaines, score informatif, blockers, owner, evidence, expiry et approvals. **Un score élevé ne peut jamais contourner un hard gate.** Le passage `LIVE` est refusé tant qu’un gate déterministe obligatoire reste rouge.

`CountryExit` orchestre arrêt onboarding/nouveaux services, opérations existantes, retraits, settlement, remboursements, contrats, partenaires, données, conservation légale, communications, support, exports et audit. Il n’existe pas de bouton naïf `DELETE COUNTRY`.

## 5. Regulatory Capability Matrix

Matrice canonique :

`Country x Product x Capability x LegalEntity x Provider x License/Authorization`

Une capability techniquement développée reste `OFF` tant que les autorisations, licences, partenaires, contrats ou obligations nécessaires ne sont pas satisfaits. Chaque décision doit être explicable et auditée.

## 6. Data residency, sovereignty et partitioning

Un MANSA Control global ne signifie pas une base physique unique. `DataResidencyPolicy` définit, selon pays, legal entity, type/sensibilité de donnée et juridiction, le mode autorisé : base partagée avec partition stricte, cluster dédié, région cloud dédiée ou architecture future approuvée.

Le `CountryResolver` ne se base **jamais uniquement sur le GPS**. Il considère rattachement du compte, KYC/résidence, organisation, legal entity, produit/service, contrat et règles applicables. Un client sénégalais voyageant en France ne devient pas automatiquement un client France.

Isolation requise : tenant/country/legalEntity IDs, RLS/ABAC et contrôles applicatifs, encryption scopes, backups, exports et analytics respectant la partition. Les vues Groupe utilisent fédération/agrégation contrôlée, minimisation et autorisations explicites. Les migrations cross-region sont versionnées, auditées et bloquées si la policy les interdit.

## 7. Localization, langue, devise, FX, temps et adresse

### Localization Engine

`LocalizationPack` versionné : langues, traductions dynamiques, formats date/heure/nombre/téléphone/adresse, unités, documents, textes légaux, support, contenus, pluralisation et futur RTL. Fallback explicite. Les textes dynamiques sûrs peuvent évoluer sans release ; les chaînes embarquées suivent le cycle store/app.

### Currency & FX Engine

Distinguer : devise d’affichage, compte, transaction, settlement, provider et reporting. `FxQuote` conserve source, paire, taux, timestamp, expiration, spread/marge, frais, precision, rounding, lock et audit. **Aucun taux FX hardcodé.**

### Timezone & Calendar

Stockage temporel cohérent, rendu local, DST si applicable, jours fériés, jours ouvrés, cut-offs bancaires, settlement windows, échéances, horaires commerce/support/campagnes.

### AddressProfile

Supporter adresse structurée lorsqu’elle existe + GPS/pin + landmark/repère + quartier + téléphone + instructions + point de retrait et futur provider d’adressage. Ne jamais imposer rue/numéro si le contexte local ne le permet pas. Réutilisable Hub, livraison, Agent, Services et KYC lorsque permis.

## 8. Identité globale et entreprises multi-pays

`GlobalIdentity` est distincte des `CountryAccount` et services locaux. Linking/deduplication cross-product/cross-country doit respecter legal entity, data residency et sécurité. Aucun merge automatique risqué. Toute résolution d’identité, récupération et fusion/séparation sensible est auditée.

Une entreprise multi-pays possède une `GlobalBusinessIdentity` et des établissements/legal entities locaux séparés pour catalogue, prix, stock, employés, fiscalité, settlement et contrats, tout en autorisant des analytics groupe selon droits.

## 9. Cross-border et partenaires

`CrossBorderEngine` prépare les corridors futurs : eligibility, corridor, FX, limites, sanctions/compliance, routing, beneficiary, fees, provider, settlement, reconciliation et legal/country gates. Aucun corridor ne peut être déclaré actif sans preuve d’autorisation et partenaires réels.

`GlobalPartnerRegistry` gère parent/enfants global-régional-local, capabilities par pays, contrats, credentials séparés, endpoints/env, pricing, commissions, settlement, compliance, health et data access. Un partenaire global peut être actif en Côte d’Ivoire et désactivé au Mali.

`ProviderMigration` supporte shadow/dual-run/canary lorsque approprié, reconciliation, rollback, token/data migration, cutover et exit plan. Pas de migration big-bang par défaut.

## 10. Multi-device Foundation

Toutes les surfaces pertinentes sont conçues pour téléphone, tablette, foldable, desktop/web, TPE et companion watch lorsque le cas d’usage est pertinent. L’UI est adaptative selon **window size, input modality et capabilities**, pas uniquement selon le nom de l’OS.

### Device Capability Engine

Capabilities extensibles : `NFC`, `CAMERA`, `BIOMETRIC`, `SECURE_HARDWARE`, `GPS`, `LARGE_SCREEN`, `KEYBOARD`, `MOUSE`, `STYLUS`, `PRINTER`, `BARCODE_SCANNER`, `CONTACTLESS_PAYMENT`, `WATCH`, `OFFLINE_STORAGE`, etc. Chaque fonctionnalité déclare ses requirements et un fallback éventuel.

### Adaptive Design System

- téléphone compact : navigation et opérations rapides ;
- tablette/foldable : list-detail, split view et multi-pane lorsque utile ;
- desktop/web : densité supérieure, raccourcis clavier, bulk actions et investigation ;
- watch : information glanceable et actions très limitées ;
- TPE : parcours opérateur optimisé, périphériques, offline policy et paiement.

Même identité visuelle MANSA, interaction adaptée au contexte.

### Input & Accessibility

Touch, souris, clavier, stylet, voix, caméra, scanner, NFC et biométrie sont des modalités, jamais des hypothèses exclusives. Respect screen readers, font scaling/Dynamic Type, contraste, focus, clavier, reduced motion, labels, captions/transcripts, tailles tactiles et localisation.

## 11. Performance, réseau faible et offline

`PerformanceTier` ajuste médias, animations, prefetch, cache et background work selon capacités réelles sans profiling abusif. Modes low-end/data saver prévus.

Le `LowBandwidthMode` s’applique aux surfaces pertinentes : compression, cache, pagination, skeleton, retry, resumable upload, queue, réduction des médias et état clair. **Aucune fausse réussite pour une action financière.**

`OfflinePolicy` classe chaque capability : `ONLINE_ONLY`, `READ_CACHE`, `QUEUEABLE`, `OFFLINE_SIGNED` ou équivalent. Un catalogue peut être consulté offline ; un mouvement financier n’est offline que si protocole sécurisé, autorisé et réconcilié explicitement.

`SyncConflict` impose versioning, optimistic concurrency, idempotence et politique par type de donnée. `last-write-wins` uniquement lorsque sûr ; merge/manual resolution pour données sensibles ; jamais d’écrasement silencieux.

## 12. Device Registry, trust et continuity

`Device` : deviceId stable, platform, OS/app version, capabilities, trust/risk, dernière activité, sessions, push token, attestation si applicable et minimisation privacy. Support révocation, lost-device mode, transfert d’appareil et sessions scoppées.

Cross-device continuity : état serveur autoritatif, handoff token court et scoppé, aucune copie aveugle de clé/biométrie/session. Exemple : MANSA Pro PC -> téléphone, Hub téléphone -> tablette.

Companion Watch : notifications, activité récente, solde masqué selon préférence, statut transfert, pass/QR sécurisé, gel carte et approbations extrêmement limitées. Pas de KYC complexe ni d’admin complet. Revocation séparée.

## 13. MANSA Pro et MANSA Control multi-device

### MANSA Pro

- téléphone : opérations rapides ;
- tablette : caisse, catalogue, commandes, scanner et multi-pane ;
- PC/web : stock, fournisseurs, employés, CRM, analytics et marketing avancés.

Même compte, données et entitlements ; UI/capabilities adaptées.

### MANSA Control

Un seul produit Control. Mobile : alertes, monitoring, dashboards, approbations autorisées, incidents et emergency controls limités. Web/desktop : configuration, investigation et administration complète. Une hard policy peut interdire certaines actions ultra-critiques sur mobile.

Distribution mobile interne/privée via mécanismes enterprise appropriés (par ex. Apple Business Manager/Custom Apps et Android Enterprise/Managed Google Play lorsque retenus). Le secret de l’URL ou du nom de l’app n’est jamais un contrôle de sécurité.

Control Web utilise identité employé, MFA/passkey, device posture selon rôle, session risk, country/network policy, RBAC/ABAC, step-up et PAM/JIT pour privilèges. Le télétravail est gouverné par policy, pas par une règle naïve `maison = interdit`.

## 14. Scopes Control et UX organisationnelle

Scopes de référence : `countryScope`, `regionScope`, `legalEntityScope`, `departmentScope`, `productScope`, `organizationScope`, `dataClassificationScope`.

Le serveur applique les droits ; les menus dynamiques n’en sont qu’une représentation. Exemple : Marketing CI voit uniquement son périmètre CI ; Finance ML son périmètre ML ; Security ses domaines autorisés ; Direction Groupe la consolidation autorisée.

Hiérarchie UI : `Groupe -> Région -> Pays -> Legal Entity -> Produit/Organisation`. Aucun Control séparé par pays. Des profils `INTERNAL`, `PARTNER_ADMIN` ou autres peuvent partager l’application sans partager les privilèges.

## 15. Rollout, compatibility et remote config

`Rollout` peut cibler région, pays, ville/zone, legal entity, produit, capability, provider, segment, plan, organisation, device, OS, app version, pourcentage et dates. Canary, pause, rollback et kill switch.

`CompatibilityRule` calcule l’état de :

`Country x Region x LegalEntity x Product x Capability x Provider x Device x OS x AppVersion x Entitlement`

Le résultat expose `ENABLED`, `DISABLED`, `DEGRADED`, `UPGRADE_REQUIRED`, `PROVIDER_UNAVAILABLE`, `REGULATORY_BLOCK`, etc., plus la raison.

Minimum app version configurable par capability/pays/device, avec soft ou hard upgrade uniquement si nécessaire. Remote Config est signée, versionnée, limitée aux paramètres autorisés, previewable et rollbackable. Elle ne sert jamais à injecter du code arbitraire ou contourner le review des stores.

## 16. Deep links et notifications

`UniversalDeepLinkRouter` résout destination selon produit installé, appareil, pays, entitlement, auth et capability, avec fallback web sécurisé. Allowlist, anti-open-redirect et signatures lorsque nécessaire.

`NotificationOrchestrator` choisit push téléphone/montre, in-app, email, SMS, Control ou Pro selon urgence, coût, consentement, pays, device availability et préférence. Deduplication, quiet hours, retry et escalation. Les alertes sécurité critiques suivent les règles légales et security policy.

## 17. Support, incidents et command center

`GlobalSupportRouting` : langue + pays + produit + business type + priorité + compétence + horaires -> équipe/queue. Follow-the-sun futur uniquement avec règles data access/handoff ; aucun accès cross-country automatique.

`Incident` scope : `GLOBAL`, `REGION`, `COUNTRY`, `LEGAL_ENTITY`, `PRODUCT`, `PROVIDER`, `CAPABILITY`. Provider health, dépendances, blast radius, internal/external status, kill switch et communication ciblée.

Le `Global Operations Command Center` consolide availability, transaction health, incidents, fraude, providers, queues, settlement/reconciliation, app versions, devices, security alerts et country readiness, avec drill-down strictement autorisé.

## 18. Analytics, search, ledger et finance Groupe

Global + Local Analytics : métriques comparables, vues locales, agrégation/anonymisation si nécessaire, RBAC/ABAC, residency et lineage. Une spécificité locale n’est pas écrasée pour simplifier le dashboard.

Global Search est fédérée vers les partitions autorisées ; pas de dump central inutile.

Les ledgers locaux/legal entities restent sources de vérité distinctes. `GlobalLedgerConsolidation` produit reporting Groupe, FX, consolidation et futures eliminations intercompany sans fusion physique des écritures.

Préparer sans surconstruire : intercompany accounting, cost allocation, transfer pricing et Country P&L par pays/legal entity/product/provider.

`GlobalTaxConfiguration` : juridiction, legal entity, produit, taux/règle, date d’effet, exemptions, evidence et provider éventuel. Aucun taux fiscal hardcodé.

## 19. Contracts, consentements et versions

`ContractConsentVersion` gère CGU, privacy, consentements, mandats et contrats par pays, legal entity, langue, produit, version et date. MANSA conserve exactement la version acceptée, la preuve et le timestamp, puis déclenche re-consent si requis.

## 20. Security et privacy

Ce document **référence** le Security Master Plan et les documents canoniques existants. Toutes les couches utilisent : RBAC/ABAC, maker-checker, Security/Regulatory Hard Gates, audit immuable, encryption, data minimization, tenant isolation, provider isolation, Vault/KMS, signed config, rate limiting, least privilege et secrets/credentials scoppés. Les détails cryptographiques et procédures opérationnelles restent dans le référentiel sécurité dédié.

## 21. Administrabilité MANSA Control

Control administre dans les limites des hard gates : regions, countries, legal entities, providers, capabilities, localization packs, FX sources, calendars, address modes, country lifecycle, rollouts, device policies, minimum versions, offline policies, Control access policies, data residency, notifications, partner registry et provider migrations.

Fonctions obligatoires pour configurations complexes : versioning, provenance, date d’effet, preview, simulation d’impact, approbations, staged rollout, rollback, audit et **Effective Configuration Inspector**.

## 22. Concepts de données/API de référence

Entités ou équivalents stables :

`Region`, `Country`, `LegalEntity`, `CountryConfiguration`, `RegulatoryCapability`, `DataResidencyPolicy`, `LocalizationPack`, `CurrencyPolicy`, `FxQuote`, `CountryCalendar`, `AddressProfile`, `GlobalIdentity`, `CountryAccount`, `GlobalBusinessIdentity`, `Device`, `DeviceCapability`, `DeviceTrust`, `CompatibilityRule`, `Rollout`, `OfflinePolicy`, `SyncConflict`, `ControlAccessPolicy`, `GlobalPartner`, `ProviderMigration`, `CountryLaunch`, `CountryReadiness`, `CountryExit`, `ContractConsentVersion`, `Incident`.

Principes : IDs stables, versions explicites, events idempotents, timestamps, audit, scopes et provenance.

## 23. Matrice de scopes

| Domaine | Exemple de scope | Règle |
|---|---|---|
| Configuration | GLOBAL/REGION/COUNTRY/LEGAL_ENTITY/PRODUCT/... | héritage + override autorisé |
| Données | COUNTRY/LEGAL_ENTITY/TENANT/CLASSIFICATION | partition + ABAC/RLS |
| Réglementaire | COUNTRY x PRODUCT x CAPABILITY x LEGAL_ENTITY x PROVIDER | hard gates |
| Device | DEVICE/OS/APP_VERSION/CAPABILITY | compatibility calculée |
| Rollout | REGION/COUNTRY/ZONE/SEGMENT/DEVICE/% | canary + rollback |
| Control | REGION/COUNTRY/LEGAL_ENTITY/DEPARTMENT/PRODUCT | least privilege |
| Incident | GLOBAL/REGION/COUNTRY/PRODUCT/PROVIDER/CAPABILITY | blast radius ciblé |
| Reporting | LOCAL/GROUP | agrégation contrôlée |

## 24. Tests d’acceptation obligatoires

Au minimum : Sénégal `DRAFT -> config -> PILOT -> LIVE`; licence manquante bloque LIVE ; donnée SN routée selon residency ; voyageur SN en France conserve son rattachement ; override Global->SN ; hard gate non surchargeable ; entreprise multi-pays ; partenaire actif CI mais OFF ML ; FX quote expiré refusé ; timezone/cutoff ; adresse sans rue GPS+repère ; Android low-end réseau faible ; iPhone ; iPad/tablette multi-pane ; foldable ; desktop keyboard ; watch companion ; TPE ; offline catalogue ; action financière offline refusée sans policy ; conflict sync ; lost-device revoke ; device transfer ; Control mobile appareil non conforme refusé selon policy ; Control web télétravail autorisé/refusé selon rôle ; Marketing CI isolé de ML ; Direction Groupe consolidation ; deep-link fallback ; notification dedup ; minimum app version ; provider migration ; country exit ; cross-border data residency denial ; accessibility ; tenant escape tests.

## 25. Lacunes supplémentaires à traiter comme exigences de plateforme

- **Policy dependency graph** : visualiser quelles capabilities dépendent d’un provider, d’une licence, d’un device ou d’une donnée avant changement.
- **Configuration drift detection** : détecter divergence inattendue entre environnements ou pays censés partager un template.
- **Template de lancement pays** : cloner une configuration de référence sans cloner les secrets, contrats ou hard gates.
- **Residency-aware background jobs** : queues/workers respectent le lieu de traitement autorisé, pas seulement le stockage.
- **Backup residency & restore drills** : restauration testée dans les mêmes contraintes de souveraineté.
- **Cross-border support evidence** : chaque accès exceptionnel inter-pays porte justification, durée, approbation et audit.
- **Capability dependency health** : une capability devient dégradée si une dépendance est malade, sans forcément mettre tout le produit offline.
- **Config schema migration** : les anciennes versions de configuration restent interprétables pendant les migrations.
- **Backward compatibility contract** : APIs et apps anciennes continuent de fonctionner jusqu’à une politique de dépréciation explicite.
- **Country/Device synthetic testing** : jeux de données et profils synthétiques pour simuler pays, langues, devices, réseau, providers et legal entities sans toucher aux vrais clients.

## 26. Règle de livraison et vérité documentaire

Chaque produit MANSA doit référencer ce socle pour le contexte global au lieu de recréer ses propres règles pays/device. Les documents produit peuvent ajouter des contraintes spécifiques mais ne doivent pas contredire les hard gates de ce document et du Security Master Plan.

Toute documentation doit distinguer :

- `SPECIFIED` / `DOCUMENTED` : exigence définie ;
- `PARTIALLY_IMPLEMENTED` : preuves partielles dans le code/infrastructure ;
- `IMPLEMENTED` : tests et preuves disponibles ;
- `DEPLOYED` : effectivement déployé dans l’environnement déclaré.

**Ne jamais transformer une spécification en affirmation de production sans preuve.**
