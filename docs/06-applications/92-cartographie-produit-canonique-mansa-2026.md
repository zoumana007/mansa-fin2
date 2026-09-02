# 92 — Cartographie produit canonique MANSA 2026

> **STATUT : CANONIQUE — SOURCE DE VÉRITÉ COURANTE**
>
> Ce document prévaut sur toute ancienne cartographie qui présente encore Application Agent, Application Commerce, Application TPE, Admin Lite, Portail Admin Web, consoles Finance/Fraude/Data/Security/Support ou les anciens portails sectoriels comme produits autonomes. Les anciennes spécifications restent utiles comme sous-spécifications fonctionnelles, mais leur hiérarchie produit est `SUPERSEDED` lorsqu’elle contredit ce document.

## 1. Règle de lecture obligatoire

MANSA distingue explicitement :

- **produit** : marque/ligne de produit officielle stable ;
- **surface** : expérience d’un produit sur mobile, web, terminal ou autre canal ;
- **app native** : client mobile installé ;
- **web app / portail** : surface web authentifiée ;
- **workspace / espace** : espace interne spécialisé dans un produit ;
- **module** : capacité fonctionnelle réutilisable ;
- **module backend** : service technique sans statut de produit commercial ;
- **site public** : surface publique de marque et d’information.

Une même marque produit peut exposer plusieurs surfaces, espaces et modules sans devenir plusieurs produits. Le principe directeur est : **peu de produits de premier niveau, beaucoup de capabilities et workspaces adaptatifs**.

## 2. Produits et surfaces canoniques

| Nom commercial | productId stable | Type | Surfaces principales | Audience | Parent |
|---|---|---|---|---|---|
| MANSA | `mansa.client` | produit client | mobile, web/deep links autorisés | particuliers | — |
| MANSA Pro | `mansa.pro` | produit professionnel | mobile, web, tablette/POS métier | indépendants, commerçants, entreprises, agents autorisés | — |
| MANSA Pay | `mansa.pay` | produit paiement/acceptation | TPE Android, SmartPOS, SoftPOS, Tap to Pay, QR, checkout/canaux autorisés | commerces/entreprises | — |
| MANSA Hub | `mansa.hub` | produit découverte/marketplace locale | mobile, web public/embarquable, recherche/API autorisée | particuliers et professionnels | — |
| MANSA Control | `mansa.control` | produit d’administration interne | web + mobile/admin opérationnel | équipes MANSA autorisées | — |
| MANSA Services | `mansa.services` | produit portail web multi-espace | web authentifié | gouvernements, institutions, banques, écoles, entreprises partenaires, développeurs, partenaires | — |
| Site public MANSA | `mansa.public-web` | site public | web | public | marque MANSA |

Les `productId` sont techniques et stables. Les noms commerciaux, short names, descriptions, labels, traductions, icônes métier, branding et métadonnées commerciales sont administrables, versionnés et audités ; leur modification ne change jamais les IDs, contrats API, permissions, références ledger ou analytics historiques.

## 3. Reclassification obligatoire des anciennes surfaces

| Ancien nom / document | Nouveau parent | Nouveau statut |
|---|---|---|
| Application Commerce / Application Commerçant | MANSA Pro | espace/surface Commerce-POS |
| Portail Web Commerçant | MANSA Pro | surface web professionnelle |
| Mansa Entreprise / B2B / Enterprise Banking | MANSA Pro | espace Business / capabilities avancées |
| Application Agent | MANSA Pro | workspace/espace Agent |
| Application TPE / POS paiement / SoftPOS | MANSA Pay | surface/capacité de paiement |
| Admin Lite | MANSA Control | surface mobile/opérationnelle |
| Portail Admin Web | MANSA Control | surface web principale |
| Back-office Finance | MANSA Control | workspace Finance/Treasury |
| Back-office Fraude/Risk | MANSA Control | workspace Risk/Fraud |
| Console Security | MANSA Control | workspace Security |
| Support Console | MANSA Control | workspace Support |
| Data/Analytics Console | MANSA Control | workspace Data/Analytics |
| Portail Gouvernement/Institutions | MANSA Services | espace Gouvernement/Institutions |
| Portail Banques/partenaires financiers | MANSA Services | espace Banque/Finance partenaire |
| Portail Écoles/Universités | MANSA Services | espace Éducation |
| Portail Entreprises/Employeurs — fonctions internes de gestion de l’entreprise | MANSA Pro | espace Business ; voir §4.3 et §7.1 |
| Portail Entreprises/Employeurs — workflows externes avec MANSA | MANSA Services | espace Entreprises partenaires ; voir §7.1 |
| Developer Portal/API | MANSA Services | espace Développeurs/API ; les APIs restent capacités techniques/commerciales |
| Partner Portal | MANSA Services | espace Partenaires |

Aucune spécification métier utile ne doit être supprimée : elle doit pointer vers son nouveau produit parent. Lorsqu’un document historique mélange plusieurs responsabilités, sa **propriété fonctionnelle est scindée sans dupliquer les moteurs ni les données**.

## 4. MANSA Pro — enveloppe professionnelle commune

MANSA Pro regroupe les expériences professionnelles autorisées : indépendant, freelance, boutique, supermarché, restaurant, artisan, pharmacie lorsque autorisée, hôtel, salon, prestataire, garage, PME, grande entreprise, groupe multi-entités, franchise et autres catégories administrables.

L’onboarding est piloté par type d’activité et par entitlements. Un indépendant ou petit commerce ne voit pas les fonctions complexes inutiles ; une organisation plus avancée voit les modules autorisés par son plan, son pays, son rôle, ses scopes et ses capabilities. Aucun nom de plan, prix, quota ou module commercial n’est hardcodé.

Un même compte peut gérer plusieurs organisations, enseignes, établissements ou activités avec isolation stricte des données et des fonds. Une organisation peut évoluer progressivement d’un mode simple vers des équipes, sites, budgets, trésorerie ou capabilities Business **sans changer d’application ni recréer l’organisation**.

### 4.1 Espace Indépendant

L’espace Indépendant cible les professionnels seuls ou très petites structures : revenus/dépenses pro, compte professionnel autorisé, carte, factures/devis, liens de paiement, encaissement et analytics simples. L’activation ultérieure d’équipes, sites ou contrôles avancés bascule l’expérience vers les capabilities Business nécessaires sans migration de produit.

### 4.2 Espace Commerce / POS

L’espace Commerce/POS couvre notamment catalogue, stock, commandes, ventes, retours, fournisseurs, CRM, fidélité, promotions, réservation, caisse, POS, restaurant/KDS, bornes self-service, périphériques, offline, inventaire, multi-site et capabilities sectorielles. MANSA Pay reste responsable des surfaces et capacités d’acceptation de paiement ; MANSA Pro reste responsable de l’OS métier.

### 4.3 Espace Business

**Business n’est pas un produit ni une application séparée.** La hiérarchie canonique est :

`MANSA Pro -> Business`

L’espace Business regroupe, selon entitlements/pays/rôle :

- comptes et sous-comptes professionnels ;
- équipes, rôles, permissions et délégations ;
- cartes employés, budgets et centres de coûts ;
- approbations et maker-checker ;
- fournisseurs, factures fournisseurs et paiements ;
- dépenses, notes de frais, remboursements ;
- paie, avantages et workflows RH opérationnels lorsque autorisés ;
- trésorerie, cash-flow, rapprochement et reporting ;
- multi-sites, multi-entités, groupes et franchises ;
- connectivité bancaire, ERP/API et intégrations ;
- analytics, alertes, incidents et contrôles opérationnels.

Le **Business Cockpit** est réservé au propriétaire/patron et aux rôles explicitement autorisés. L’appartenance à une entreprise ne donne jamais automatiquement la vue propriétaire.

### 4.4 Expérience employé et contrôle d’accès

MANSA Pro génère l’expérience effective depuis identité + rôles + RBAC/ABAC + scopes + policies. Les menus non autorisés doivent être absents de l’interface, pas seulement désactivés.

Exemples non exhaustifs :

- caissier : caisse, ventes et stock strictement nécessaires ; pas de trésorerie/marges globales ;
- serveur : tables, commandes et paiements utiles au service ; pas de comptes bancaires ;
- vendeur : catalogue, prix de vente et commandes autorisés ; prix d’achat/coût/marge peuvent être masqués ;
- stock manager : inventaire, mouvements et fournisseurs selon scope ;
- comptable : comptes, dépenses, factures et exports selon permissions ;
- manager : son équipe/site et seuils autorisés ; pas automatiquement toute l’entreprise ;
- employé avec carte/budget : uniquement son disponible, ses limites, ses dépenses et opérations autorisées.

Les contrôles peuvent dépendre simultanément du rôle, de l’action, du type de donnée, du montant, du site, de l’équipe, du sous-compte, de l’appareil, de l’horaire, du pays, du niveau de risque et du contexte.

### 4.5 Espace Agent dans MANSA Pro

`agent.access` est un entitlement indépendant d’un abonnement Pro classique.

- Agent-only : MANSA Pro affiche uniquement Accueil Agent, Dépôt, Retrait, Liquidité, Commissions, Historique, Support et fonctions Agent autorisées.
- Commerçant-only : aucun menu Agent.
- Commerçant + Agent : changement d’espace explicite.

L’intégration UX ne fusionne jamais les comptes financiers : float Agent, commissions Agent, fonds/revenus/caisse Commerce restent séparés dans le ledger et les projections métier.

## 5. MANSA — produit particulier et espaces internes

MANSA (`mansa.client`) est le shell principal du particulier. Les fonctions personnelles ne deviennent pas automatiquement des applications séparées.

Les espaces/modules internes peuvent inclure selon pays, âge, éligibilité, partenaire et entitlement :

- compte, wallet, cartes, transferts, paiements et factures ;
- épargne, coffres, objectifs, budgets et abonnements ;
- crédit/financement et assurance autorisés ;
- **Jeunes/Ados/famille** avec supervision parent/tuteur, limites, carte, demandes d’argent, épargne, éducation financière et transition vers l’offre adulte selon règles locales ;
- **Crypto** comme module/espace interne lorsqu’autorisé, jamais comme `mansa.crypto` par défaut ;
- **Invest** comme module/espace interne lorsqu’autorisé, jamais comme `mansa.invest` par défaut ;
- services publics, obligations/échéances et dossier véhicule ;
- mobilité/transport ;
- fidélité/cashback ;
- support et Jini.

Crypto, Invest et Jeunes peuvent avoir une atmosphère visuelle/navigation interne distinctive tout en restant dans le produit MANSA et en réutilisant identité, sécurité, conformité, ledger/projections autorisées, notifications et moteurs transverses.

## 6. MANSA Pay — produit parent des surfaces de paiement

MANSA Pay couvre, selon pays/partenaire/contrat/certification :

- TPE Android / SmartPOS ;
- POS paiement ;
- SoftPOS ;
- Tap to Pay ;
- NFC ;
- QR ;
- checkout et autres capacités d’acceptation autorisées.

MANSA Pay ne crée jamais un second ledger ni un second OS métier. Il réutilise Payment Orchestration, Pricing & Commission, Ledger, Settlement et Reconciliation. La gestion complète du commerce, des équipes, du stock ou de la trésorerie reste dans MANSA Pro.

Les offres peuvent inclure accès logiciel, terminal physique, multi-device, remote management, support/maintenance, quotas, hardware/device/channel entitlements et pricing. Aucun entitlement commercial ne contourne les hard gates provider/acquirer, pays, OS/NFC, KYB, Risk, Security, Legal ou Compliance.

## 7. MANSA Services — portail web unique multi-espace

MANSA Services est le produit web externe unique pour :

- Gouvernement/collectivités ;
- institutions ;
- banques/partenaires financiers ;
- écoles/universités ;
- entreprises/employeurs **en tant qu’organisations partenaires ou participantes à des workflows externes MANSA** ;
- développeurs/API ;
- partenaires ;
- autres catégories activées.

Chaque espace garde onboarding, contrat, navigation, permissions, dashboards, workflows, branding contextuel et APIs propres si nécessaire, tout en partageant identité/SSO, design system, sécurité, audit et moteurs transverses.

### 7.1 Frontière MANSA Pro Business / MANSA Services Entreprises

La frontière canonique est obligatoire :

**MANSA Pro Business = l’entreprise gère son propre business.**

Cela comprend notamment : organisation interne, employés, paie, cartes pro, dépenses, notes de frais, budgets, centres de coûts, fournisseurs, paiements fournisseurs, trésorerie, comptes/sous-comptes, approbations, reporting, multi-sites et opérations internes.

**MANSA Services Entreprises = l’entreprise interagit avec MANSA ou une institution via un workflow externe.**

Cela peut comprendre : onboarding partenaire, contrats, intégrations, programmes employeur, soumissions, échanges de données autorisés, dossiers institutionnels, demandes/validations externes, API et suivi d’un workflow avec MANSA.

Un même groupe peut donc utiliser MANSA Pro pour ses opérations internes et MANSA Services pour ses relations externes avec l’écosystème MANSA, avec la même identité organisationnelle lorsque pertinent, mais sans dupliquer l’OS Business.

Le document historique `53-portail-entreprises-employeurs-...` reste une source fonctionnelle utile, mais sa propriété est désormais scindée selon cette règle.

## 8. MANSA Control — un produit, plusieurs vues et workspaces

MANSA Control est le produit d’administration interne unique avec surfaces web et mobile. Il expose la même source de configuration selon plusieurs vues :

- **par produit** : MANSA, MANSA Pro, MANSA Pay, MANSA Hub, MANSA Services, site public ;
- **par équipe/domaine** : Direction/Super Admin, Product/UX, Pricing/Revenue, Marketing/Growth, Merchant/Business Ops, Hub/Marketplace, Payments, Agents/Cash, Cards, Credit, Investment/Crypto, Insurance, Open Banking, Jini/AI/Voice, Developer/API, Support, Risk/Fraud, Compliance/KYC/KYB, Legal/Privacy, Security, Finance/Treasury, Reconciliation/Ledger Ops, Provider Ops, Country Ops, Content/Localization, Notifications/Communications, Campaigns/QR, Devices/Fleet, Incidents/War Room, Public Services/Services Review, Data/Analytics, SRE/Technical Ops, Audit/Governance ;
- **par pays/organisation/tenant** lorsque le scope le permet.

Les anciennes consoles Finance/Fraude/Security/Data/Support sont des workspaces spécialisés de Control, pas une gamme de produits séparés.

### 8.1 Control plane administrable

Toute fonctionnalité commercialisable ou administrable doit être pilotable, lorsque pertinent, par :

Product Registry + Capability Engine + Entitlement Engine + Subscription/Bundle Engine + Pricing & Commission Engine + Limits & Quotas + Country/Jurisdiction Rules + Provider Capability Matrix + RBAC/ABAC + Purpose-Based Access lorsque pertinent + Promotions/Campaign Governance + Organization Overrides + Rollout/Scheduling + Audit/Maker-Checker + Usage/Analytics.

Supporter ON/OFF, visible/hidden, free, plan-required, add-on, one-time purchase, points, quota, usage-based, promo, invitation, custom contract, pays, devise, canal, segment, utilisateur/organisation, provider, dates d’effet/fin, environnement et version d’app.

Les hard gates Legal/Compliance/Security/Provider/Risk sont non contournables.

### 8.2 Outils Control attendus

Product Registry, Feature Ownership, Dependency Graph, Effective Configuration Inspector, Config Simulator, Impact Preview, Bulk Config, Templates, Inheritance, Override Inspector, Change Diff, Approval Matrix, Scheduled Changes, Auto Expiry, Emergency Kill Switch, Read-only Emergency Mode, Feature Flags/Rollout, Environment Compare, Drift Detection, Config Backup/Restore, Release Center, App Version Compatibility, Country/Provider Launch Checklist, Readiness, Product Health, Cost/Margin, Entitlement/Policy Conflict Detector, Sunset/Deprecation, Migration/Grandfathering, Tenant/Organization Overrides, Provider/Dependency Alerts, Operational Calendar, `Voir comme…` sécurisé et Universal Search.

Le calcul effectif suit l’ordre explicable :

`GLOBAL -> COUNTRY -> REGION -> PRODUCT -> SURFACE -> PROVIDER -> PLAN -> SEGMENT -> ORGANIZATION -> USER`

avec priorité aux règles légales, sécurité, risque, provider et conformité non contournables.

### 8.3 Distinction Control / cockpit client

MANSA Control administre les politiques et supervise l’écosystème MANSA. Il ne remplace pas les écrans opérationnels du client professionnel.

- le **Store Operations Center** d’une chaîne appartient à MANSA Pro Business et ne montre que ses propres sites selon permissions ;
- MANSA Control voit la supervision interne MANSA, la santé plateforme, les providers, devices/fleet, incidents, risques et configurations selon scope interne ;
- les politiques Business Alert/Approval/Incident sont configurables depuis Control lorsque pertinent, mais sont exécutées et consommées dans l’expérience MANSA Pro de l’entreprise.

## 9. Site public MANSA

Le site public MANSA est une surface publique de marque distincte de MANSA Services et MANSA Control. Il peut être administré via Control/CMS pour contenu, SEO, campagnes et disponibilité, mais ne devient jamais un portail interne authentifié.

## 10. Entitlements et bundles cross-produits

Un abonnement acheté dans une surface peut attribuer des droits à d’autres produits/surfaces : MANSA peut inclure Hub/Pro/Pay ; MANSA Pro peut inclure Hub/Pay/API, etc.

Règles obligatoires :

- identité MANSA/SSO commune ;
- réutilisation de `Organizations/Spaces` existants ;
- un business déjà connu réutilise son organisation ;
- un particulier recevant un entitlement Pro doit créer/activer son activité avant usage : aucun faux commerce auto-créé ;
- résolution déterministe des bundles, droits directs, promotions, overrides et chevauchements ;
- éviter double paiement incohérent ;
- versioning, date d’effet, date de fin, migration et grandfathering.

## 11. Pricing, commissions et vérité financière

Le moteur doit supporter fixe, pourcentage, fixe+%, min/max, paliers, gratuité, quotas/opérations gratuites, volumes, pays, devise, canal, plan, partenaire, utilisateur/organisation, marge fournisseur, commissions MANSA/Agent/Commerçant/Partenaire/Apporteur, taxes séparées, promotions, dates, simulation, approbation, versioning et snapshot historique.

**Pricing/Commission ≠ Ledger ≠ Settlement ≠ Reconciliation.**

## 12. Temps réel transverse

`MANSA Real-Time Platform` relie MANSA, MANSA Pro/Agent, MANSA Pay, MANSA Hub, MANSA Control et MANSA Services.

Exemple : paiement MANSA Pay/TPE → vente Pro → mise à jour stock → dashboard patron → alertes/anomalies éventuelles → monitoring Control → événements de commission autorisés.

Réservations, commandes, retraits Agent, abonnements, entitlements, approbations et incidents utilisent le même backbone événementiel. Le temps réel n’est pas la vérité comptable finale : Ledger → Commission → Settlement → Reconciliation reste autoritatif.

## 13. Gouvernance documentaire et supersession

À partir de ce document :

- toute ancienne cartographie listant Agent, TPE, Admin Lite ou les anciens portails comme produits autonomes est `SUPERSEDED` pour la hiérarchie produit ;
- toute ancienne cartographie présentant Business comme produit autonome est `SUPERSEDED` : Business est un espace de MANSA Pro ;
- Crypto, Invest et Jeunes/Ados sont des espaces/modules internes de MANSA par défaut, pas de nouveaux `productId` ;
- le Portail Entreprises/Employeurs historique est scindé fonctionnellement entre MANSA Pro Business et MANSA Services Entreprises selon §7.1 ;
- ses exigences fonctionnelles restent valides sauf contradiction explicite ;
- les nouveaux documents doivent référencer les `productId` stables ci-dessus ;
- Codex et les développeurs doivent utiliser ce document lorsqu’une ancienne spec emploie une nomenclature historique.

Les documents historiques `70 — Architecture globale finale…`, `82 — Référentiel final…` et `00-fondations/01-carte-complete-des-produits-et-modules.md` doivent être lus comme héritage fonctionnel jusqu’à insertion de leur bandeau `SUPERSEDED`, jamais comme liste produit courante.

Le complément canonique `102-mansa-pro-business-alerts-approvals-incidents-retail-controls-canonique.md` détaille les contrôles Business/Commerce récents sans modifier cette hiérarchie produit.

## 14. Critères d’acceptation

1. Une recherche documentaire de la cartographie courante aboutit à ce document.
2. Aucun nouveau code ne crée une app autonome Agent, Admin Lite, Business, Inventory, Kitchen ou TPE uniquement à cause d’une ancienne nomenclature.
3. `agent.access` masque/affiche l’espace Agent sans fusion financière.
4. MANSA Pay réutilise le socle financier commun et ne devient pas l’OS métier du commerce.
5. MANSA Services route les utilisateurs vers leur espace selon rôle/organisation sans dupliquer MANSA Pro Business.
6. MANSA Control présente les mêmes règles par vues Produit, Équipe et Pays/Organisation.
7. Les display names peuvent évoluer sans changer `productId`.
8. Les bundles cross-produits sont résolus côté serveur et versionnés.
9. Les hard gates non-waivable restent prioritaires sur les offres commerciales.
10. Les anciennes specs restent consultables mais ne redeviennent pas source de vérité hiérarchique.
11. Un employé MANSA Pro n’hérite jamais automatiquement de la vue propriétaire.
12. Crypto, Invest et Jeunes restent des espaces internes de MANSA sauf décision produit future explicitement canonisée.
13. Les fonctions internes du document Entreprises/Employeurs sont rattachées à MANSA Pro Business ; ses workflows externes sont rattachés à MANSA Services Entreprises.