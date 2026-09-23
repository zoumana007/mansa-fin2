# MANSA Capability & Feature Control Center

## 1. Statut et objectif

Ce document est la source de vérité transverse pour l’activation, la désactivation, la visibilité, l’éligibilité et la disponibilité effective des fonctionnalités MANSA. Il complète le moteur de configuration global, le Navigation & Icon Configuration Engine, MANSA Control, les entitlements, les readiness gates, le Design System et les services métier sans créer un moteur concurrent.

Principe fondamental : **une fonction codée n’est pas nécessairement disponible, une fonction masquée n’est pas nécessairement désactivée, et une fonction désactivée ne doit pas pouvoir être contournée par une ancienne app, un deep link, une URL directe ou un appel API.**

MANSA Control est la surface d’administration centrale ; l’autorité d’exécution réelle reste appliquée côté backend par le Capability Decision Engine.

Surfaces couvertes : App Client, MANSA Pro/Commerce, Agent, MANSA Services, POS/TPE, Admin Lite si conservé, MANSA Control, Jini, Jini Voice, web public, portail Pro/Commerce, Developer Portal, Partner Portal, Help Center, checkout/pages embarquées, mini-apps, expériences État/Pass et futures surfaces.

---

## 2. Registre central des capabilities

Chaque capability possède un identifiant technique stable et immuable. Le label, l’icône ou l’ordre ne doivent jamais être utilisés comme identifiant métier.

Modèle conceptuel `CapabilityDefinition` :

```text
id
key
domain
parentCapabilityId?
description
surfaces[]
ownerTeam
criticality: LOW | MEDIUM | HIGH | CRITICAL
flagType: RELEASE | BUSINESS_CAPABILITY | ENTITLEMENT | EXPERIMENT | COUNTRY_AVAILABILITY | PARTNER_READINESS | MAINTENANCE | LEGAL_GATE | KILL_SWITCH
offlinePolicy
fallbackPolicy
requiresBackendEnforcement
createdAt
reviewAt?
expiresAt?
status
```

Un `CapabilityRule` porte le scope et les conditions ; une `CapabilityDecision` est le résultat effectif évalué pour un contexte donné.

---

## 3. Dimensions minimales de décision

Pour chaque capability, distinguer lorsque pertinent :

- `visible` : affichage UI ;
- `enabled` : activation fonctionnelle ;
- `backendEnabled` : autorisation serveur ;
- `marketingVisible` : présence éditoriale/web ;
- `transactionallyAvailable` : exécution réelle ;
- `countryEnabled` ;
- `regionEnabled` ;
- `audienceEnabled` ;
- `segmentEnabled` ;
- `planEnabled` / entitlement ;
- `roleEnabled` ;
- `partnerReady` ;
- `legalReady` ;
- `complianceReady` ;
- `riskReady` ;
- `pricingReady` ;
- `maintenance` ;
- `readOnly` ;
- `newOperationsEnabled` ;
- `servicingEnabled` ;
- `scheduledFrom` ;
- `scheduledUntil` ;
- `environment` ;
- `minimumAppVersion` ;
- `maximumAppVersion` lorsque nécessaire ;
- `emergencyOverride` fortement sécurisé.

Ces dimensions ne doivent pas être compressées en un unique booléen si elles ont des conséquences différentes.

---

## 4. Tout est administrable lorsque cela a du sens

MANSA Control doit pouvoir piloter séparément, selon droits et readiness : modules et sous-modules ; cartes ; virements ; transferts ; Mobile Money ; cash-in/cash-out ; QR ; NFC ; TPE ; prélèvements ; factures ; abonnements ; crédit ; nouvelles demandes ; servicing ; assurance ; investissement ; crypto ; Open Banking ; cagnottes ; tontines ; MansaPoints ; rewards ; cashback ; coffres ; fonctionnalités Pro ; Agent ; Services ; Pass ; Jini/Jini Voice skills ; produits API ; partenaires ; campagnes ; pages et CTA web ; mini-apps ; banners ; composants éditoriaux et futures capabilities.

Exceptions : les éléments nécessaires aux droits et obligations existants ne doivent pas être supprimés mécaniquement par un OFF global. Exemples : contrats, reçus, servicing d’un crédit, gestion d’un sinistre d’assurance actif, consultation d’un investissement existant selon cadre légal, remboursement déjà dû, historique réglementaire.

---

## 5. Hiérarchie et héritage de configuration

Scopes supportés :

```text
GLOBAL MANSA
  -> ENVIRONMENT
  -> COUNTRY
  -> REGION/TERRITORY si pertinent
  -> SURFACE/APP
  -> PRODUCT
  -> MODULE
  -> SUB-FEATURE
  -> PARTNER/RAIL
  -> PLAN/SEGMENT/ROLE
  -> ORGANIZATION/USER seulement si explicitement justifié
```

Le moteur doit avoir une résolution déterministe et expliquer la décision finale. Exemple : `Global ON + Mali ON + PartnerReady=false => EFFECTIVE OFF / PARTNER_NOT_READY`.

Les règles deny critiques et les hard gates non contournables ont priorité selon politique. Deux règles ambiguës de même priorité doivent bloquer la publication jusqu’à résolution.

---

## 6. Capability Decision Engine

Entrée conceptuelle :

```text
CapabilityEvaluationContext {
  capabilityKey,
  environment,
  surface,
  country,
  region?,
  userId?,
  organizationId?,
  roles[],
  segment?,
  plan?,
  kycLevel?,
  partnerId?,
  rail?,
  appVersion?,
  deviceClass?,
  timestamp
}
```

Sortie :

```text
CapabilityDecision {
  allowed,
  visible,
  mode: ENABLED | DISABLED | READ_ONLY | SERVICING_ONLY | MAINTENANCE,
  reasonCode,
  configVersion,
  matchedRuleIds[],
  dependencyStatus[],
  evaluatedAt,
  expiresAt?,
  userMessageKey?
}
```

Le `decision trace` détaillé est visible uniquement aux Admins autorisés ; les clients reçoivent un message sûr, non technique.

---

## 7. Reason codes

Prévoir notamment :

`ADMIN_DISABLED`, `COUNTRY_UNAVAILABLE`, `REGION_UNAVAILABLE`, `PARTNER_NOT_READY`, `LEGAL_NOT_READY`, `COMPLIANCE_BLOCK`, `RISK_BLOCK`, `PRICING_NOT_READY`, `MAINTENANCE`, `READ_ONLY`, `PLAN_NOT_ELIGIBLE`, `ROLE_NOT_ELIGIBLE`, `KYC_LEVEL_INSUFFICIENT`, `APP_VERSION_UNSUPPORTED`, `EMERGENCY_SHUTDOWN`, `SCHEDULE_NOT_STARTED`, `SCHEDULE_ENDED`, `DEPENDENCY_DISABLED`, `ENVIRONMENT_MISMATCH`, `CONFIG_INVALID`, `CONFIG_UNAVAILABLE`.

---

## 8. Servicing et obligations existantes

Toujours distinguer :

- acquisition / nouvelle demande / nouvelle opération ;
- servicing / obligations existantes.

Exemples :

- Crédit : `newCreditApplications=false`, `creditServicing=true` ;
- Assurance : nouvelles souscriptions OFF, contrats actifs et sinistres existants accessibles ;
- Investissement : nouveaux achats OFF, positions existantes visibles et actions obligatoires permises selon cadre ;
- Cartes : nouvelle émission OFF, cartes existantes gérables selon politique ;
- API : nouvel onboarding OFF, contrats/intégrations existants traités selon politique de dépréciation.

Aucun toggle ne doit faire disparaître une obligation financière ou réglementaire existante.

---

## 9. Dependency Graph et readiness

Une capability peut dépendre d’autres capabilities, partenaires, contrats et gates.

Exemples :

- `CardIssuing` -> KYC + issuerPartnerReady + legalReady + pricingReady ;
- `CryptoBuy` -> countryAllowed + partnerReady + complianceReady + riskReady + custodyReady ;
- `CreditApplications` -> lenderReady + legalReady + scoringReady + pricingReady + termsPublished ;
- `MobileMoneyCashOut` -> operatorReady + liquidityControls + reconciliationReady.

Le graphe de dépendances doit empêcher l’activation effective si une dépendance obligatoire manque. MANSA Control affiche `Blocked by dependency` avec explication.

---

## 10. Country Launch Gate et produits réglementés

Une fonctionnalité disponible dans le code ne devient pas disponible commercialement par simple toggle. Le moteur doit intégrer le Country Launch Gate et les Legal/Compliance Readiness Gates.

Pour une capability réglementée en PROD, vérifier selon besoin : entité/périmètre pays, partenaire et contrat, KYC/KYB, AML/CFT, pricing, limites, terms/disclosures, support, settlement/reconciliation, data/privacy, risk et operational readiness.

Les hard gates juridiquement non-waivable ne peuvent pas être forcés durablement par un Admin produit.

---

## 11. MANSA Control — cockpit `Capabilities & Availability`

Écran obligatoire avec :

- recherche universelle ;
- arbre domaine -> produit -> module -> sous-feature ;
- filtres surface, pays, environnement, partenaire, plan, criticité, état ;
- vues `Configured`, `Effective`, `Inherited`, `Blocked by dependency`, `Scheduled`, `Emergency override` ;
- explication de décision ;
- preview ;
- simulation ;
- diff ;
- historique ;
- propagation ;
- audit.

Outils avancés : `Effective Configuration Inspector`, `Capability Simulator`, `Config Diff`, `Dependency Explorer`, `Scheduled Changes Calendar`, `Emergency Controls`, `Propagation Monitor`, `Stale Client Monitor`, `Orphan/Unused Feature Flag Detector`, `Feature Flag Expiry/Technical Debt`, `Ownership & Review Date`, `Bulk Operations` avec preview/approbation, clone de configuration entre pays/environnements avec revue des différences.

---

## 12. RBAC/ABAC Admin

Rôles conceptuels minimum : `SUPER_ADMIN`, `PRODUCT_ADMIN`, `COUNTRY_ADMIN`, `OPERATIONS_ADMIN`, `PARTNER_ADMIN`, `SECURITY_ADMIN`, `COMPLIANCE_ADMIN`, `LEGAL_ADMIN`, `SUPPORT_ADMIN`.

Les permissions sont scopées par : pays, entité, surface, produit, capability, partenaire, environnement et criticité.

Un Support Admin peut expliquer un blocage sans pouvoir modifier la capability. Un Country Admin ne peut pas couper une capability globale hors de son pays. Un Product Admin ne peut pas contourner un Legal hard gate.

---

## 13. Criticité et politique d’approbation

- `LOW` : contenu/bannière non sensible ;
- `MEDIUM` : fonctionnalité non financière ;
- `HIGH` : capability financière ou opérationnelle importante ;
- `CRITICAL` : login, paiements, virements, cartes, cash-out, settlement, KYC, rails critiques, sécurité.

Selon criticité : step-up auth, justification, ticket/référence, maker-checker/four-eyes, second approbateur, cooling period éventuel, fenêtre de changement et audit immuable.

---

## 14. Emergency Kill Switch / Circuit Breaker

Désactivation d’urgence par produit, partenaire, rail, pays, surface ou capability. Modes possibles :

- `REJECT_NEW` ;
- `READ_ONLY` ;
- `SERVICING_ONLY` ;
- `DRAIN_IN_FLIGHT` ;
- `QUEUE_SAFELY` lorsque le domaine le permet.

Chaque override conserve auteur, motif, portée, date/heure, TTL optionnel, ticket incident, approbation selon politique et review post-incident. Il ne doit jamais supprimer ou corrompre des transactions déjà engagées.

---

## 15. Scheduling, rollout et expérimentation

Supporter : activation date/heure/fuseau, date de fin, rollout progressif, pourcentage, cohortes internes, bêta, canary, pays/segment, test users/orgs, sandbox, shadow mode et pause.

Les expérimentations A/B restent distinctes des business capabilities et des legal gates. Une expérience ne peut pas activer une fonctionnalité interdite.

---

## 16. Versioning et rollback

Lifecycle recommandé : `DRAFT -> REVIEW -> APPROVED -> PUBLISHED -> RETIRED`.

Chaque publication crée un snapshot immuable. Rollback prospectif uniquement. Historique permettant de reconstruire quelle configuration était active à l’instant d’une transaction.

Les release flags temporaires doivent avoir owner, review date et expiry ; un processus détecte et supprime les flags orphelins après migration contrôlée.

---

## 17. Compatibilité clients et Remote Config

Versionner le schéma de configuration. Un ancien client ne doit pas crasher sur une capability inconnue.

Prévoir : `minSupportedClientVersion`, `maxSupportedClientVersion` lorsque nécessaire, aliases/migrations de clés, defaults locaux sûrs, unknown-feature behavior, `lastKnownGood`, bundled fallback et dépréciation contrôlée.

Pour une capability financière sensible, config absente/corrompue => fail-safe pour les nouvelles opérations ; le servicing indispensable reste traité via règles explicites.

---

## 18. Cache, propagation et offline

Caches mobile/web/POS et backend avec version, ETag/checksum, TTL, invalidation contrôlée, événements de propagation et refresh forcé pour incident.

Définir des SLO de propagation selon criticité. Une désactivation critique ne peut pas dépendre d’un cache de plusieurs heures.

Un appareil offline ne doit pas exécuter au retour une opération devenue interdite sans réévaluation serveur. Les POS/TPE n’utilisent offline que des capabilities explicitement autorisées par une Offline Policy avec limites, fenêtre et mécanisme de resynchronisation.

---

## 19. Multi-environnements

Séparation stricte : `DEMO`, `SANDBOX`, `RECETTE`, `PREPROD`, `PROD`.

Activation en Sandbox != activation en Production. Prévoir promotion contrôlée de configuration, comparaison des environnements et approbation adaptée.

---

## 20. Partenaires et provider routing

Une capability partenaire est scopée par fournisseur, pays, rail, environnement et contrat. MANSA Control affiche readiness, santé, partenaire primaire/fallback et restrictions sans exposer de secret.

Le provider routing/failover est un mécanisme séparé et audité ; il ne doit pas transformer un simple ON/OFF en bascule financière opaque.

---

## 21. Application uniforme sur toutes les surfaces

Chaque surface doit réutiliser un composant/pattern `CapabilityGate` ou `AvailabilityBoundary` : loading config, disabled, maintenance, read-only, not eligible, upgrade required, partner unavailable, fallback.

Le backend reste l’autorité. La disparition visuelle d’un bouton ne constitue jamais un contrôle de sécurité.

Web public : distinguer `marketingVisible` de `transactionallyAvailable`; une page informative peut rester indexée si voulu, sans CTA trompeur.

Developer Portal/API : activer/désactiver produits API, scopes, versions/endpoints et onboarding par environnement/tenant/pays avec erreurs déterministes documentées.

Jini/Jini Voice : skills/tools/actions ont leurs propres capabilities. L’AI Action Firewall réévalue la capability avant toute action ; le LLM ne peut jamais contourner MANSA Control.

Support : afficher l’état effectif et la raison sans fournir automatiquement le droit de modification ou d’impersonation.

---

## 22. Crédit et Projets — règles officielles

Dans l’App Client, les cinq espaces officiels sont : `Accueil`, `Virements`, `Finances (Crédit & Projets)`, `Mansa+`, `Services`. `Crédit` reste un module métier stable sous `Finances`, sans onglet primaire distinct ; ses routes, analytics, permissions et API restent inchangés.

Le moteur Crédit est développé même s’il est OFF au lancement. Capabilities minimales :

`creditModule`, `newCreditApplications`, `creditSimulation`, `creditOffers`, `creditServicing`, `projects`, `projectCalculator`, `purchasePlanner`, `spendingCapacity`, `projectDeadlines`, `projectChecklist`, `projectSavingsLink`, `sharedProjects`, `jiniProject`, `creditComingSoonCard`.

`Projets` est permanent et indépendant. Il peut rester ON avec Crédit OFF ou ON. Il couvre : création de projet, catégorie (voiture, logement, études, voyage, mariage, business, équipement, urgence…), montant/date cible, progression, statut/priorité, contributions, historique, calculateur d’épargne, planificateur d’achat, capacité de dépense indicative non assimilée à une pré-approbation, grosses échéances, checklist, coffre lié, projets partagés et Jini Projet.

Si `newCreditApplications=false` et `creditServicing=true`, un utilisateur avec crédit actif garde : contrat, échéancier, prochaines échéances, remboursement, reçus, documents, support, litiges et historique.

---

## 23. Matrice globale obligatoire

Maintenir une matrice :

`Capability -> Surface -> Backend -> Admin owner -> Scope -> Country -> Partner -> Legal/Compliance -> Plan/Entitlement -> Pricing -> New operations -> Servicing -> Offline -> Min App Version -> Criticality -> Approval policy -> Observability -> Tests -> Effective status`.

Cette matrice complète les matrices globales MANSA et sert de référence production.

---

## 24. Observabilité et alertes

Dashboard : capabilities effectives, changements récents, propagation, stale clients, erreurs de décision, fallbacks, API refusées, dependency blocks, readiness partenaires, changements planifiés, emergency overrides.

Événements : `capability.configured`, `capability.approved`, `capability.published`, `capability.enabled`, `capability.disabled`, `capability.override.applied`, `capability.rollback`, `capability.evaluation.denied`, `capability.propagation.stale`.

Alertes : changement critique global, activation PROD, kill switch, tentative non autorisée, divergence config/backend, activation sans readiness requise, propagation trop lente, taux anormal de deny, conflit de règles.

---

## 25. Audit immuable

Enregistrer : acteur, rôle, session admin, ancienne/nouvelle valeur, scope, raison, ticket, approbateur(s), date d’effet, expiration, environnement, version, résultat de publication et informations device/IP seulement lorsque permis par la politique de sécurité/privacy.

Aucun acteur ne peut effacer son propre audit.

---

## 26. Sécurité

TLS ; auth service-to-service ; least privilege ; payloads versionnés et intégrité vérifiable ; aucune clé/secrets dans la config distribuée ; rate limiting Admin ; step-up actions critiques ; séparation des tâches ; sauvegardes ; anti-tampering ; journal append-only ; validation de schéma avant publication.

---

## 27. Business Continuity

Prévoir backup/restauration du registre, `lastKnownGood`, mode fail-safe, runbooks pour corruption config, indisponibilité du service, propagation partielle, divergence clients/serveurs et rollback d’urgence.

---

## 28. API interne conceptuelle

```text
GET  /capabilities/definitions
POST /capabilities/evaluate
POST /admin/capabilities/rules
POST /admin/capabilities/simulate
POST /admin/capabilities/publish
POST /admin/capabilities/rollback
POST /admin/capabilities/emergency-override
GET  /admin/capabilities/effective-config
GET  /admin/capabilities/dependencies
GET  /admin/capabilities/propagation
```

Toutes les mutations Admin sont protégées par RBAC/ABAC, validation, idempotence lorsque nécessaire, optimistic concurrency/revision, audit et maker-checker selon criticité.

---

## 29. Tests d’acceptation transverses

Couvrir au minimum : module ON/OFF ; sous-feature ON/OFF ; visible OFF/enabled ON ; visible ON/backend OFF ; country OFF ; partner not ready ; legal not ready ; compliance block ; pricing missing ; plan inéligible ; scheduling ; expiration ; rollback ; kill switch ; maker-checker ; Admin sans droit ; Country Admin hors scope ; ancienne app ; unknown flag ; config corrompue ; config service indisponible ; cache stale ; propagation critique ; offline TPE ; deep link ; API directe ; Jini action ; web CTA ; Developer API ; Pro/Agent/Services ; servicing existant ; bulk change ; dependency block ; environment mismatch ; partner failover ; audit ; recovery.

Invariants : aucune capability sensible OFF ne doit être contournable ; aucun servicing obligatoire ne disparaît ; les décisions sont déterministes ; chaque décision critique est traçable à une version de config ; une config corrompue n’est jamais partiellement appliquée.

---

## 30. Documents reliés

- `docs/06-applications/69-gouvernance-parametres-globaux-moteur-configuration-mansa.md` — moteur global de configuration ;
- `docs/03-plateforme-transverse/111-navigation-icon-configuration-engine-mansa.md` — navigation, labels et icônes ;
- `docs/06-applications/49-portail-admin-web-mansa-super-admin-operations-conformite-finance-securite-configuration-et-gouvernance.md` — expérience MANSA Control ;
- `docs/00-fondations/06-heritage-narrative-brand-bible-mansa.md` — héritage et identité ;
- documents Legal/Compliance/Readiness — hard gates ;
- documents Pricing, Entitlements, Partner, Security, Observability et Apps — règles spécialisées.

Aucun document spécialisé ne doit créer un second moteur de décision concurrent. Les surfaces consomment la décision du Capability Decision Engine et les services backend la font respecter.

---

## 31. Contrat d’implémentation, données et publication atomique

Le Control Center doit être implémenté comme un **control plane unique** et un **data plane d’évaluation distribué**, afin d’éviter qu’une application ou un service recrée sa propre logique de disponibilité. MANSA Control configure et publie ; le Capability Decision Engine évalue ; les services métier appliquent la décision au moment utile.

### 31.1 Modèles de données minimaux

`CapabilityDefinition` doit conserver, directement ou par références normalisées, au minimum : `id`, `key`, `version`, `domain`, `parentCapabilityId`, `ownerProduct`, `ownerTeam`, `criticality`, `flagType`, `surfaces[]`, `dependencies[]`, `fallbackPolicy`, `offlinePolicy`, `requiresBackendEnforcement`, `defaultDecision`, `reviewAt`, `expiresAt`, `status`.

`CapabilityRule` doit porter : `id`, `capabilityId`, `environment`, `countryCodes[]`, `regionCodes[]`, `surface`, `product`, `module`, `partnerIds[]`, `railIds[]`, `planIds[]`, `segmentIds[]`, `roleIds[]`, `organizationIds[]` ou `userIds[]` uniquement lorsque justifié, `minimumAppVersion`, `maximumAppVersion`, `scheduledFrom`, `scheduledUntil`, `rolloutPercent`, `cohortRef`, `visible`, `enabled`, `backendEnabled`, `newOperationsEnabled`, `servicingEnabled`, `maintenance`, `readOnly`, readiness requises, priorité, reason code, justification, owner, version et lifecycle.

`CapabilityDependency` doit préciser : capability source, dépendance cible, type `REQUIRED | SOFT | FALLBACK`, condition, comportement en panne et reason code produit.

`CapabilityConfigVersion` doit porter un snapshot immuable : numéro/version, hash/checksum, environnement, auteur, approbateurs, statut, date de publication, fenêtre d’effet, ticket/référence, parentVersion, rollbackFromVersion éventuel et signature/intégrité si architecture retenue.

`CapabilityEvaluationRecord` ne doit être persisté que lorsque nécessaire pour audit, support, décisions sensibles ou échantillonnage observabilité ; il contient contexte minimisé, décision, reason code, version de config, matched rules, dépendances bloquantes, latence et correlation ID, sans recopier inutilement des données personnelles.

### 31.2 Ordre déterministe d’évaluation

L’évaluation doit suivre un ordre documenté et testable :

1. valider environnement, schéma et version de config ;
2. appliquer les hard gates sécurité/legal/compliance non-waivable ;
3. appliquer emergency override/kill switch autorisé ;
4. résoudre global -> pays/région -> surface -> produit/module/sous-feature -> partenaire/rail -> plan/segment/rôle -> exception organisation/utilisateur justifiée ;
5. vérifier dépendances et readiness ;
6. vérifier fenêtre temporelle, rollout/cohorte et compatibilité app ;
7. calculer séparément visibilité, autorisation backend, nouvelles opérations et servicing ;
8. produire `decision`, `reasonCode`, `decisionTrace`, `configVersion` et expiration/cache hints.

Une règle plus spécifique ne peut pas contourner un hard deny non-waivable. À priorité égale, un conflit ambigu bloque la publication plutôt que de choisir silencieusement une règle.

### 31.3 Publication atomique et cohérence

Une configuration ne doit jamais être visible partiellement. La publication produit un snapshot immuable validé, puis bascule atomiquement la version active. Les consommateurs lisent une version cohérente identifiée par `configVersion` et checksum. Une mise à jour concurrente utilise optimistic locking/revision ; si la base a changé depuis le preview, l’Admin doit revoir le diff avant publication.

Le rollback publie une **nouvelle version** fondée sur une version saine antérieure ; il ne réécrit jamais l’historique. Toute transaction ou décision sensible doit pouvoir être reliée à la version qui s’appliquait à cet instant.

### 31.4 Contrat standard côté services et surfaces

Chaque backend métier sensible doit utiliser une primitive commune de type `assertCapability()` / `evaluateCapability()` avant création d’une nouvelle opération. Les fronts utilisent `CapabilityGate` uniquement pour l’UX ; ils ne remplacent jamais le contrôle serveur.

Contrat conceptuel :

```text
evaluate(capabilityKey, context) -> {
  allowed,
  visible,
  mode,
  reasonCode,
  configVersion,
  retryAfter?,
  userMessageKey?
}
```

Les erreurs API externes doivent être déterministes, stables et documentées, par exemple `CAPABILITY_DISABLED`, `COUNTRY_UNAVAILABLE`, `PARTNER_NOT_READY`, `PLAN_NOT_ELIGIBLE`, sans exposer les détails internes du decision trace.

### 31.5 Performance, résilience et SLO

Le Capability Decision Engine ne doit pas devenir un single point of failure sur chaque paiement. Les décisions fréquentes doivent pouvoir être évaluées depuis un cache serveur versionné et sûr, alimenté par publication/événements, avec revalidation adaptée à la criticité. Les SLO de propagation sont plus stricts pour `HIGH/CRITICAL` que pour contenu marketing.

En cas d’indisponibilité du control plane, le data plane utilise la dernière version saine connue tant qu’elle reste valide. En cas de config absente, invalide ou impossible à vérifier, les **nouvelles opérations financières fail-safe**, tandis que le servicing légalement/opérationnellement nécessaire suit une règle explicite de continuité. Un emergency shutdown critique doit disposer d’un canal de propagation prioritaire et observé.

### 31.6 Lifecycle de gouvernance obligatoire

Chaque flag/capability a un owner, un type, une raison, une date de review et, pour les release flags, une expiration. Les dashboards doivent signaler flags orphelins, overrides expirés, règles jamais matchées, clés dépréciées, dépendances cassées et capabilities sans tests ou sans propriétaire.

Aucun `release flag` temporaire ne doit devenir par inertie une règle métier permanente. Les business capabilities, entitlements, legal gates, partner readiness, maintenance, experiments et kill switches gardent des lifecycles distincts.

### 31.7 Critères supplémentaires d’acceptation

Ajouter aux tests transverses : publication atomique ; conflit de version lors d’un publish ; rollback créant une nouvelle version ; hard deny non contournable par règle utilisateur ; decision trace Admin cohérent ; API externe ne révélant pas de détail sensible ; service métier qui oublie le gate détecté par test/contract test ; control plane indisponible avec data plane sain ; dernière config saine expirée ; checksum/signature invalide ; règle orpheline ; release flag expiré ; latence d’évaluation sous charge ; propagation kill switch prioritaire ; corrélation entre transaction et `configVersion` historique.
