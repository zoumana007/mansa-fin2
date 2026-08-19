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
- **workspace** : espace interne spécialisé dans un produit ;
- **module** : capacité fonctionnelle réutilisable ;
- **module backend** : service technique sans statut de produit commercial ;
- **site public** : surface publique de marque et d’information.

Une même marque produit peut exposer plusieurs surfaces sans devenir plusieurs produits.

## 2. Produits et surfaces canoniques

| Nom commercial | productId stable | Type | Surfaces principales | Audience | Parent |
|---|---|---|---|---|---|
| MANSA | `mansa.client` | produit client | mobile, web/deep links autorisés | particuliers | — |
| MANSA Pro | `mansa.pro` | produit professionnel | mobile, web, tablette/POS métier | commerçants, indépendants, entreprises, agents autorisés | — |
| MANSA Pay | `mansa.pay` | produit paiement/acceptation | TPE Android, SoftPOS, Tap to Pay, QR, checkout/canaux autorisés | commerces/entreprises | — |
| MANSA Hub | `mansa.hub` | produit découverte/marketplace locale | mobile, web public/embarquable, recherche/API autorisée | particuliers et professionnels | — |
| MANSA Control | `mansa.control` | produit d’administration interne | web + mobile/admin opérationnel | équipes MANSA autorisées | — |
| MANSA Services | `mansa.services` | produit portail web multi-espace | web authentifié | gouvernements, institutions, banques, écoles, entreprises, développeurs, partenaires | — |
| Site public MANSA | `mansa.public-web` | site public | web | public | marque MANSA |

Les `productId` sont techniques et stables. Les noms commerciaux, short names, descriptions, labels, traductions, icônes métier, branding et métadonnées commerciales sont administrables, versionnés et audités ; leur modification ne change jamais les IDs, contrats API, permissions, références ledger ou analytics historiques.

## 3. Reclassification obligatoire des anciennes surfaces

| Ancien nom / document | Nouveau parent | Nouveau statut |
|---|---|---|
| Application Commerce / Application Commerçant | MANSA Pro | surface/spécialisation métier |
| Portail Web Commerçant | MANSA Pro | surface web |
| Application Agent | MANSA Pro | workspace/espace Agent |
| Application TPE / POS/TPE / SoftPOS | MANSA Pay | surface/capacité de paiement |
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
| Portail Entreprises/Employeurs | MANSA Services | espace Entreprises |
| Developer Portal/API | MANSA Services | espace Développeurs/API ; les APIs restent capacités techniques/commerciales |
| Partner Portal | MANSA Services | espace Partenaires |

Aucune spécification métier utile ne doit être supprimée : elle doit pointer vers son nouveau produit parent.

## 4. MANSA Pro — enveloppe professionnelle commune

MANSA Pro regroupe les expériences professionnelles autorisées : boutique, supermarché, restaurant, artisan, pharmacie, hôtel, salon, prestataire, freelance, PME, grande entreprise et autres catégories administrables.

L’onboarding est piloté par type d’activité et par entitlements. Un petit commerce ne voit pas les fonctions ERP complexes inutiles ; une organisation plus avancée voit les modules autorisés par son plan, son pays, son rôle et ses capabilities. Aucun nom de plan, prix, quota ou module commercial n’est hardcodé.

Un même compte peut gérer plusieurs organisations, enseignes, établissements ou activités avec isolation stricte des données et des fonds.

### 4.1 Espace Agent dans MANSA Pro

`agent.access` est un entitlement indépendant d’un abonnement Pro classique.

- Agent-only : MANSA Pro affiche uniquement Accueil Agent, Dépôt, Retrait, Liquidité, Commissions, Historique, Support et fonctions Agent autorisées.
- Commerçant-only : aucun menu Agent.
- Commerçant + Agent : changement d’espace explicite.

L’intégration UX ne fusionne jamais les comptes financiers : float Agent, commissions Agent, fonds/revenus/caisse Commerce restent séparés dans le ledger et les projections métier.

## 5. MANSA Pay — produit parent des surfaces de paiement

MANSA Pay couvre, selon pays/partenaire/contrat/certification :

- TPE Android ;
- POS paiement ;
- SoftPOS ;
- Tap to Pay ;
- QR ;
- checkout et autres capacités d’acceptation autorisées.

MANSA Pay ne créee jamais un second ledger. Il réutilise Payment Orchestration, Pricing & Commission, Ledger, Settlement et Reconciliation.

Les offres peuvent inclure accès logiciel, terminal physique, multi-device, remote management, support/maintenance, quotas, hardware/device/channel entitlements et pricing. Aucun entitlement commercial ne contourne les hard gates provider/acquirer, pays, OS/NFC, KYB, Risk, Security, Legal ou Compliance.

## 6. MANSA Control — un produit, plusieurs vues et workspaces

MANSA Control est un produit unique avec surfaces web et mobile. Il expose la même source de configuration selon plusieurs vues :

- **par produit** : MANSA, MANSA Pro, MANSA Pay, MANSA Hub, MANSA Services, site public ;
- **par équipe/domaine** : Direction/Super Admin, Product/UX, Pricing/Revenue, Marketing/Growth, Merchant Ops, Hub/Marketplace, Payments, Agents/Cash, Cards, Credit, Investment/Crypto, Insurance, Open Banking, Jini/AI/Voice, Developer/API, Support, Risk/Fraud, Compliance, Legal/Privacy, Security, Finance/Treasury, Reconciliation/Ledger Ops, Provider Ops, Country Ops, Content/Localization, Notifications/Communications, Data/Analytics, SRE/Technical Ops, Audit/Governance ;
- **par pays/organisation/tenant** lorsque le scope le permet.

Les anciennes consoles Finance/Fraude/Security/Data/Support sont des workspaces spécialisés de Control, pas une gamme de produits séparés.

### 6.1 Control plane administrable

Toute fonctionnalité commercialisable doit être pilotable, lorsque pertinent, par :

Capability Engine + Entitlement Engine + Subscription/Bundle Engine + Pricing & Commission Engine + Limits & Quotas + Country/Jurisdiction Rules + Provider Capability Matrix + RBAC/ABAC + Promotions/Coupons/Trials + Organization Overrides + Rollout/Scheduling + Audit/Maker-Checker + Usage/Analytics.

Supporter ON/OFF, visible/hidden, free, plan-required, add-on, one-time purchase, points, quota, usage-based, promo, invitation, custom contract, pays, devise, canal, segment, utilisateur/organisation, provider, dates d’effet/fin, environnement et version d’app.

Les hard gates Legal/Compliance/Security/Provider/Risk sont non contournables.

### 6.2 Outils Control attendus

Product Registry, Feature Ownership, Dependency Graph, Impact Preview, Config Simulator, Bulk Config, Templates, Inheritance, Override Inspector, Change Diff, Approval Matrix, Scheduled Changes, Auto Expiry, Emergency Kill Switch, Read-only Emergency Mode, Environment Compare, Drift Detection, Config Backup/Restore, Release Center, App Version Compatibility, Country/Provider Launch Checklist, Product Health, Cost/Margin, Entitlement/Policy Conflict Detector, Sunset/Deprecation, Migration/Grandfathering, Tenant Overrides, `Voir comme…` sécurisé et Universal Search.

## 7. MANSA Services — portail web unique multi-espace

MANSA Services est le produit web unique pour :

- Gouvernement/collectivités ;
- institutions ;
- banques/partenaires financiers ;
- écoles/universités ;
- entreprises/employeurs ;
- développeurs/API ;
- partenaires ;
- autres catégories activées.

Chaque espace garde onboarding, contrat, navigation, permissions, dashboards, workflows, branding contextuel et APIs propres si nécessaire, tout en partageant identité/SSO, design system, sécurité, audit et moteurs transverses.

## 8. Site public MANSA

Le site public MANSA est une surface publique de marque distincte de MANSA Services et MANSA Control. Il peut être administré via Control/CMS pour contenu, SEO, campagnes et disponibilité, mais ne devient jamais un portail interne authentifié.

## 9. Entitlements et bundles cross-produits

Un abonnement acheté dans une surface peut attribuer des droits à d’autres produits/surfaces : MANSA peut inclure Hub/Pro/Pay ; MANSA Pro peut inclure Hub/Pay/API, etc.

Règles obligatoires :

- identité MANSA/SSO commune ;
- réutilisation de `Organizations/Spaces` existants ;
- un business déjà connu réutilise son organisation ;
- un particulier recevant un entitlement Pro doit créer/activer son activité avant usage : aucun faux commerce auto-créé ;
- résolution déterministe des bundles, droits directs, promotions, overrides et chevauchements ;
- éviter double paiement incohérent ;
- versioning, date d’effet, date de fin, migration et grandfathering.

## 10. Pricing, commissions et vérité financière

Le moteur doit supporter fixe, pourcentage, fixe+%, min/max, paliers, gratuité, quotas/opérations gratuites, volumes, pays, devise, canal, plan, partenaire, utilisateur/organisation, marge fournisseur, commissions MANSA/Agent/Commerçant/Partenaire/Apporteur, taxes séparées, promotions, dates, simulation, approbation, versioning et snapshot historique.

**Pricing/Commission ≠ Ledger ≠ Settlement ≠ Reconciliation.**

## 11. Temps réel transverse

`MANSA Real-Time Platform` relie MANSA, MANSA Pro/Agent, MANSA Pay, MANSA Hub, MANSA Control et MANSA Services.

Exemple : paiement TPE → vente Pro → mise à jour stock → dashboard patron → monitoring Control → événements de commission autorisés.

Réservations, commandes, retraits Agent, abonnements, entitlements et incidents utilisent le même backbone événementiel. Le temps réel n’est pas la vérité comptable finale : Ledger → Commission → Settlement → Reconciliation reste autoritatif.

## 12. Gouvernance documentaire et supersession

À partir de ce document :

- toute ancienne cartographie listant Agent, TPE, Admin Lite ou les anciens portails comme produits autonomes est `SUPERSEDED` pour la hiérarchie produit ;
- ses exigences fonctionnelles restent valides sauf contradiction explicite ;
- les nouveaux documents doivent référencer les `productId` stables ci-dessus ;
- Codex et les développeurs doivent utiliser ce document lorsqu’une ancienne spec emploie une nomenclature historique.

Les documents historiques `70 — Architecture globale finale…`, `82 — Référentiel final…` et `00-fondations/01-carte-complete-des-produits-et-modules.md` doivent être lus comme héritage fonctionnel jusqu’à insertion de leur bandeau `SUPERSEDED`, jamais comme liste produit courante.

## 13. Critères d’acceptation

1. Une recherche documentaire de la cartographie courante aboutit à ce document.
2. Aucun nouveau code ne crée une app autonome Agent, Admin Lite ou TPE uniquement à cause d’une ancienne nomenclature.
3. `agent.access` masque/affiche l’espace Agent sans fusion financière.
4. MANSA Pay réutilise le socle financier commun.
5. MANSA Services route les utilisateurs vers leur espace selon rôle/organisation.
6. MANSA Control présente les mêmes règles par vues Produit, Équipe et Pays/Organisation.
7. Les display names peuvent évoluer sans changer `productId`.
8. Les bundles cross-produits sont résolus côté serveur et versionnés.
9. Les hard gates non-waivable restent prioritaires sur les offres commerciales.
10. Les anciennes specs restent consultables mais ne redeviennent pas source de vérité hiérarchique.
