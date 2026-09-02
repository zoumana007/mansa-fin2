# 94 — MANSA Control : modèle opératoire, entitlements, bundles et pricing canoniques

> **STATUT : CANONIQUE — COMPLÉMENT DU DOCUMENT 92**
>
> Ce document formalise le fonctionnement opérationnel de MANSA Control pour administrer les produits, fonctionnalités, offres, prix, droits, pays, partenaires, versions et exceptions sans multiplier les back-offices ni recoder les applications à chaque changement métier.

## 1. Principe directeur

MANSA Control est le produit d’administration unique de l’écosystème. Il expose plusieurs vues sur une même source de configuration : par produit, par équipe/domaine, par pays/organisation et par environnement.

Les anciennes surfaces Admin Lite, Portail Admin Web, Finance, Fraud/Risk, Security, Support, Data/Analytics, Legal/Privacy, Compliance, Provider Ops, Country Ops et autres consoles internes sont des **surfaces ou workspaces de MANSA Control**, pas des produits autonomes.

MANSA Control doit permettre d’éviter au maximum le recodage futur. Une fonctionnalité déjà développée doit pouvoir changer de disponibilité commerciale, pays, plan, quota, prix, canal, segment, partenaire ou période sans nouvelle release, sauf lorsqu’un changement de code est réellement requis.

## 2. Sources de vérité séparées

Les moteurs suivants coopèrent mais ne doivent jamais être fusionnés :

- **Product Registry** : identité technique et métadonnées commerciales des produits ;
- **Capability Engine** : disponibilité technique/opérationnelle réelle ;
- **Entitlement Engine** : droit d’usage d’un utilisateur ou d’une organisation ;
- **Subscription & Bundle Engine** : composition des offres et état des abonnements ;
- **Pricing & Commission Engine** : prix, frais, commissions, taxes et règles économiques ;
- **Limits & Quotas Engine** : plafonds, quotas, compteurs et restrictions ;
- **Country/Jurisdiction Rules** : disponibilité réglementaire et règles locales ;
- **Provider Capability Matrix** : capacités réellement supportées par fournisseur/acquéreur/partenaire ;
- **RBAC/ABAC** : permissions d’administration et d’usage ;
- **Promotions/Coupons/Trials** : avantages temporaires ;
- **Organization Overrides** : contrats ou exceptions négociées ;
- **Rollout/Scheduling** : dates, cohortes, versions et déploiements progressifs ;
- **Audit/Maker-Checker** : gouvernance des changements ;
- **Usage/Analytics** : mesure de consommation et efficacité.

Un entitlement commercial ne peut jamais contourner un hard gate Legal, Compliance, Security, Risk, Provider ou Country.

## 3. Product Registry global

Chaque produit officiel dispose au minimum de :

- `productId` technique immuable ;
- `displayName` administrable ;
- `shortName` ;
- descriptions localisées ;
- labels et traductions ;
- icônes métier ;
- branding et métadonnées commerciales ;
- type de produit ;
- surfaces et plateformes ;
- audience ;
- ownerTeam ;
- documents canoniques ;
- statut actif/retired ;
- dépendances.

Les changements de nom commercial n’altèrent jamais les IDs techniques, références ledger, permissions, contrats API, événements ou analytics historiques.

## 4. Vues MANSA Control

### 4.1 Vue par produit

Au minimum :

- MANSA ;
- MANSA Pro ;
- MANSA Pay ;
- MANSA Hub ;
- MANSA Services ;
- Site public MANSA.

Chaque page produit affiche ses surfaces, capabilities, plans, bundles, pricing, pays, providers, incidents, versions, health, coûts, dépendances et changements programmés.

### 4.2 Vue par équipe/domaine

Au minimum :

- Direction / Super Admin ;
- Product / UX ;
- Pricing / Revenue ;
- Marketing / Growth ;
- Merchant Ops ;
- Hub / Marketplace ;
- Payments ;
- Agents / Cash ;
- Cards ;
- Credit ;
- Investment / Crypto ;
- Insurance ;
- Open Banking ;
- Jini / AI / Voice ;
- Developer / API ;
- Support ;
- Risk / Fraud ;
- Compliance / KYC / KYB / AML ;
- Legal / Privacy ;
- Security ;
- Finance / Treasury ;
- Reconciliation / Ledger Ops ;
- Provider Ops ;
- Country Ops ;
- Content / Localization ;
- Notifications / Communications ;
- Data / Analytics ;
- SRE / Technical Ops ;
- Audit / Governance.

Chaque équipe voit uniquement les réglages et actions autorisés par RBAC/ABAC et scope.

### 4.3 Vue pays / organisation / tenant

Permet de voir la configuration effective d’un pays, d’une organisation ou d’un tenant, sans dupliquer les sources de vérité.

Doit afficher : valeur globale, héritage, override local, raison finale, version, date d’effet, owner et approbations.

## 5. Effective Configuration Engine

Pour toute capability, MANSA Control doit pouvoir calculer et expliquer l’état final :

`GLOBAL -> COUNTRY -> REGION -> PRODUCT -> SURFACE -> PROVIDER -> PLAN -> SEGMENT -> ORGANIZATION -> USER`

La priorité exacte doit être déterministe, documentée et visible dans un **decision trace**.

Exemple : Global ON + Mali ON + plan autorisé + `providerReady=false` = effective OFF.

L’Admin doit voir pourquoi, et pas seulement un toggle final.

## 6. Modes commerciaux supportés

Toute fonctionnalité commercialisable doit pouvoir être configurée, lorsque pertinent, comme :

- `FREE` ;
- `PLAN_REQUIRED` ;
- `ADD_ON` ;
- `ONE_TIME_PURCHASE` ;
- `POINTS` ;
- `FREE_OR_PAID` ;
- `INCLUDED_QUOTA` ;
- `USAGE_BASED` ;
- `PROMOTION` ;
- `TRIAL` ;
- `INVITATION` ;
- `CUSTOM_CONTRACT` ;
- `UNAVAILABLE`.

Aucun nom de plan ni prix n’est codé en dur comme vérité produit.

## 7. Global Entitlements et bundles cross-produits

Un abonnement acheté dans une surface peut donner des droits à plusieurs produits.

Exemples configurables :

- une offre MANSA peut inclure Hub, Pro ou Pay ;
- une offre MANSA Pro peut inclure Hub, Pay, API ou modules spécifiques ;
- une organisation Enterprise peut recevoir un bundle contractuel spécifique.

### 7.1 Résolution de droits

Le moteur résout au minimum :

- droits directs ;
- droits hérités d’un plan ;
- bundles ;
- add-ons ;
- promotions ;
- trials ;
- grants administratifs autorisés ;
- organization overrides ;
- contrats négociés ;
- expiration ;
- grandfathering ;
- migration de plan.

La résolution doit éviter :

- double facturation incohérente ;
- perte silencieuse de droits ;
- droit dupliqué avec plusieurs sources sans trace ;
- création automatique d’un faux business.

### 7.2 Activation d’un espace Pro depuis MANSA

Si un particulier reçoit un droit MANSA Pro :

1. le droit peut rendre visible le parcours d’activation ;
2. l’utilisateur choisit/crée son activité ou réutilise une organisation existante ;
3. KYB/licence/verification sont exécutés si nécessaires ;
4. les hard gates pays/legal/provider/risk restent prioritaires ;
5. seulement après activation valide, l’espace Pro correspondant devient utilisable.

Le système ne crée jamais automatiquement une boutique fictive juste parce qu’un entitlement existe.

## 8. Agent intégré à MANSA Pro

`agent.access` reste un entitlement indépendant.

- Agent-only : interface Agent uniquement ;
- Commerce-only : aucun menu Agent ;
- Commerce + Agent : switch d’espace explicite ;
- l’intégration UX ne fusionne jamais les fonds.

Les domaines financiers restent séparés :

- merchant operating funds ;
- merchant revenues ;
- agent float ;
- agent commissions ;
- agent settlement/payable.

Toute projection UI respecte cette séparation ledger/comptable.

## 9. MANSA Pay dans les offres

Une offre peut inclure :

- accès MANSA Pay ;
- TPE Android ;
- SoftPOS ;
- Tap to Pay ;
- QR ;
- multi-device ;
- terminal physique ;
- remote management ;
- support/maintenance ;
- quotas ;
- hardware/device/channel entitlements ;
- frais/commissions ;
- options de settlement ;
- capabilities fournisseur/acquéreur.

L’accès commercial ne suffit jamais à activer une fonction non supportée par le pays, le provider, l’OS/NFC, l’acquéreur, le KYB, Risk, Security ou Legal.

## 10. Pricing, frais et commissions

Le moteur central supporte :

- montant fixe ;
- pourcentage ;
- fixe + pourcentage ;
- minimum ;
- maximum ;
- paliers ;
- gratuité ;
- quota/opérations gratuites ;
- volume ;
- pays ;
- devise ;
- canal ;
- plan ;
- partenaire ;
- utilisateur/organisation ;
- marge fournisseur ;
- commissions MANSA ;
- commissions Agent ;
- commissions Commerçant ;
- commissions Partenaire ;
- commissions Apporteur ;
- taxes séparées ;
- promotions ;
- dates d’effet et de fin ;
- simulation ;
- approbation ;
- versioning ;
- snapshot historique.

Règle absolue : **Pricing/Commission ≠ Ledger ≠ Settlement ≠ Reconciliation**.

## 11. Lifecycle et publication

Une configuration sensible suit au minimum :

`DRAFT -> REVIEW -> APPROVED -> SCHEDULED/PUBLISHED -> RETIRED`

Selon criticité :

- justification obligatoire ;
- step-up auth ;
- maker-checker ;
- seconde approbation ;
- ticket/incident/reference ;
- date d’effet ;
- auto-expiry ;
- rollback prospectif ;
- audit immuable.

Une configuration historique utilisée pour une transaction reste reconstructible.

## 12. Outils MANSA Control obligatoires

- Product Registry ;
- Universal Search ;
- Feature Ownership ;
- Dependency Graph ;
- Effective Configuration Inspector ;
- Config Simulator ;
- Impact Preview ;
- Bulk Config avec preview ;
- Templates ;
- Inheritance Viewer ;
- Override Inspector ;
- Change Diff ;
- Approval Matrix ;
- Scheduled Changes ;
- Auto Expiry ;
- Emergency Kill Switch ;
- Read-only Emergency Mode ;
- Environment Compare ;
- Drift Detection ;
- Config Backup/Restore ;
- Release Center ;
- App Version Compatibility ;
- Country Launch Checklist ;
- Provider Launch Checklist ;
- Product Health ;
- Cost/Margin View ;
- Entitlement/Policy Conflict Detector ;
- Sunset/Deprecation Center ;
- Migration/Grandfathering Manager ;
- Tenant Overrides ;
- `Voir comme…` sécurisé pour support/admin autorisé.

## 13. Emergency controls

Une action d’urgence peut cibler : produit, capability, pays, provider, rail, version ou surface.

Modes possibles selon domaine :

- reject new ;
- read-only ;
- servicing-only ;
- maintenance ;
- drain ;
- queue safely.

Un kill switch ne doit jamais supprimer des transactions déjà engagées ni empêcher les obligations existantes qui doivent continuer à être servies.

## 14. App Version Compatibility

Chaque règle peut spécifier :

- min app version ;
- max app version pour migration contrôlée ;
- schema version ;
- fallback sûr ;
- comportement client obsolète ;
- obligation d’upgrade si réellement nécessaire.

Une ancienne app ou un deep link ne peut pas contourner un deny serveur.

## 15. Propagation et temps réel

Flux cible :

`Admin publie -> version immuable -> event -> backend applique -> caches invalidés -> surfaces refresh -> état effectif observé`.

Les désactivations critiques utilisent propagation prioritaire. Les opérations sensibles vérifient toujours côté serveur la décision effective, même si l’UI possède une config ancienne.

## 16. Contrôles de cohérence avant publication

Bloquer ou alerter selon criticité lorsque :

- capability requise absente ;
- provider non ready ;
- legal/compliance gate non valide ;
- pricing obligatoire manquant ;
- plan référence une feature inexistante ;
- bundle crée une boucle ;
- quota invalide ;
- date contradictoire ;
- override impossible ;
- traduction/label critique manquant ;
- version app incompatible ;
- conflit de policies ;
- changement global hors scope de l’admin.

## 17. Observabilité

MANSA Control mesure :

- délai publication -> backend effectif ;
- délai backend -> refresh clients ;
- configs stale ;
- taux de deny par capability ;
- entitlement conflicts ;
- provider readiness ;
- incidents ;
- scheduled changes ;
- emergency overrides ;
- coûts/marges ;
- adoption par plan ;
- quota consumption ;
- clients sur anciennes versions.

## 18. Sécurité et gouvernance

Exigences minimales :

- RBAC/ABAC ;
- least privilege ;
- scopes pays/produit/organisation/provider ;
- step-up pour changements sensibles ;
- maker-checker ;
- audit immuable ;
- secrets hors remote config ;
- aucune donnée sensible inutile dans les logs ;
- séparation des rôles Finance, Product, Legal, Security, Compliance et Ops selon policy ;
- aucune impersonation permettant de contourner une règle métier.

## 19. Critères d’acceptation

1. Une fonctionnalité existante peut changer de plan sans recoder l’app.
2. Un prix peut changer à date future et l’historique conserve l’ancien snapshot.
3. Un bundle cross-produit donne les bons droits sans double facturation.
4. Un entitlement Pro ne crée pas automatiquement un business.
5. `agent.access` expose l’espace Agent sans fusionner les fonds.
6. MANSA Pay respecte les provider/country/legal gates même si inclus dans un plan.
7. Un Country Admin ne modifie pas un autre pays.
8. Un hard gate non-waivable reste prioritaire sur un override commercial.
9. Le Config Simulator explique la décision effective.
10. Les changements critiques sont maker-checker et audités.
11. Les clients anciens ne contournent pas les règles via cache/deep link/API.
12. Un kill switch bloque les nouvelles opérations ciblées sans effacer le servicing nécessaire.
13. Les workspaces Finance/Fraud/Security/Support/Data restent des espaces MANSA Control et non des produits séparés.

## 20. Workspaces internes canoniques MANSA Control

MANSA Control doit matérialiser des workspaces spécialisés sur une même plateforme et une même gouvernance, sans créer de consoles-produit parallèles. Les workspaces minimaux sont :

- Finance / Treasury / Reconciliation ;
- Fraud / Risk / Investigations ;
- Security / Privacy ;
- KYC / KYB / AML / Compliance ;
- Support / Customer Operations ;
- Data / BI / Analytics ;
- Devices / Fleet / Hardware ;
- Partners / Providers ;
- Product / Capabilities / Entitlements ;
- Pricing / Commissions / Bundles ;
- Countries / Jurisdictions ;
- Notifications / Communications ;
- Campaigns / QR / Growth Governance ;
- Commerce / Business Operations ;
- Incidents / War Room ;
- AI / Jini Governance ;
- Releases / Readiness / Environments ;
- Public Services / MANSA Services review.

Chaque workspace est une projection RBAC/ABAC et scope-aware du même Control. Un utilisateur interne ne voit que ses domaines, pays, organisations, providers, environnements et actions autorisés.

## 21. MANSA Pro Business Control : frontière entre Control et le patron

Le **Store Operations Center** et le **Business Cockpit** appartiennent à `MANSA Pro -> Business` : le patron ou le siège d’une entreprise y supervise ses propres magasins, caisses, KDS, kiosques, imprimantes, stocks, employés, alertes, incidents, dépenses et revenus selon ses droits.

MANSA Control ne doit pas dupliquer cette interface métier. Control administre les politiques qui rendent cette expérience possible : capabilities, règles d’alertes, seuils autorisés, templates, mécanismes d’escalade, device classes, intégrations, country gates, plans, quotas, provider readiness et hard gates.

Principe :

`MANSA Control configure/gouverne -> moteurs canoniques évaluent -> MANSA Pro exécute l’expérience entreprise -> événements/audit/metrics remontent selon scope`.

Les équipes internes MANSA ne doivent pas obtenir automatiquement un accès aux données d’une entreprise. Tout accès support, fraude, conformité ou incident doit être purpose-based, scope-limité, audité et soumis aux règles de confidentialité applicables.

## 22. Business Alert, Approval et Incident governance

Le Business Alert & Action Layer de MANSA Pro réutilise les moteurs centraux de Notifications, Risk, Approval, Audit et Incident Management. Control doit permettre, selon droits :

- activer/désactiver une classe d’alerte par pays/produit/plan/organisation ;
- définir limites minimales/maximales et hard gates non contournables ;
- publier des templates de sévérité et d’escalade ;
- définir les canaux autorisés et politiques anti-spam ;
- administrer les méthodes d’approbation compatibles : in-app, PIN, passkey, biométrie, badge/NFC/RFID, QR professionnel, appareil approuvé, maker-checker ;
- définir les opérations qui peuvent exiger un manager override ;
- contrôler les règles de création automatique d’incident ;
- suivre taux d’alertes, faux positifs, délais de prise en charge, escalades et résolutions ;
- appliquer des restrictions de sécurité/compliance que le patron ne peut pas désactiver.

Une organisation peut configurer ses propres seuils dans l’enveloppe autorisée par MANSA Control. Une organisation ne peut jamais assouplir un hard gate de sécurité, conformité, pays, provider ou réglementation.

## 23. Contrôles avancés, simulation et AI Action Firewall

Les contrôles avancés déjà décrits dans l’écosystème doivent être exposés dans Control de manière cohérente :

- **Policy Simulation** : simuler une décision effective sans modifier la production ;
- **Fraud Simulation Lab / Shadow Mode** : évaluer une règle ou un modèle en observation avant activation bloquante ;
- **Anomaly-to-Action** : relier anomalie, alerte, dossier, owner, SLA, action, preuve et clôture ;
- **AI Action Firewall / Human Approval Gateway** : toute action Jini/IA sensible passe par permissions, policy, risk, approval et audit avant exécution ;
- **Financial Control Tower** : vision interne des flux, rapprochements, settlements, liquidité, écarts et risques selon scope ;
- **Provider Health Center** : santé, SLA, coûts, capacité, incidents, fallback et readiness ;
- **Device Fleet Center** : parc TPE/POS/kiosques/KDS/périphériques, versions, health et conformité ;
- **Operational Calendar** : maintenances, changements planifiés, expirations, événements pays, échéances provider et releases.

Les résultats de simulation ne doivent jamais être confondus avec une décision de production. Toute promotion d’une règle de simulation vers production suit le lifecycle de publication, les approbations et l’audit.

## 24. Gouvernance universelle des nouvelles capabilities

Toute nouvelle capability MANSA configurable doit, avant production, déclarer au minimum :

- owner fonctionnel et technique ;
- produit(s) et surface(s) consommatrices ;
- capability ID stable ;
- pays/juridictions ;
- provider dependencies ;
- entitlement/plan/bundle éventuel ;
- pricing/commission éventuel ;
- limits/quotas ;
- RBAC/ABAC et scopes ;
- règles de notification/alerting ;
- audit events ;
- kill switch/fallback ;
- observabilité/SLO ;
- version compatibility ;
- data classification/retention ;
- release/readiness checks.

Une capability ne doit pas être hardcodée indépendamment dans MANSA, MANSA Pro, MANSA Pay, Hub ou Services lorsqu’une configuration métier centrale suffit. Les apps consomment la décision effective du moteur concerné.

## 25. Critères d’acceptation complémentaires Control

14. Aucun nouveau back-office interne autonome n’est créé pour une capability déjà administrable dans Control.
15. Le Business Cockpit d’un patron reste dans MANSA Pro et n’est pas dupliqué dans Control.
16. Une règle Business Alert peut être héritée Global -> Country -> Product -> Organization avec decision trace.
17. Une entreprise peut durcir ses propres seuils sans contourner les hard gates MANSA.
18. Un manager override est audité avec demandeur, approbateur, méthode, terminal, site, ressource, motif et résultat.
19. Un workflow Jini sensible ne peut pas contourner l’AI Action Firewall/Human Approval Gateway.
20. Une règle Fraud en shadow mode peut être mesurée avant activation bloquante.
21. Environment Compare détecte un drift entre Démo/Recette/Prod sans copier automatiquement un secret.
22. Une nouvelle capability configurable ne passe pas en production sans owner, scopes, audit, kill switch, observabilité et readiness définis.
