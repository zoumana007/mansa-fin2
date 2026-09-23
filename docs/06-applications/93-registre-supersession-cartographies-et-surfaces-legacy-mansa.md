# 93 — Registre canonique de supersession des cartographies et surfaces legacy MANSA

> **STATUT : CANONIQUE — À LIRE AVEC `92-cartographie-produit-canonique-mansa-2026.md` ET LE CANON 94**
>
> Ce registre empêche les anciennes nomenclatures d’être interprétées comme la structure produit courante. Lorsqu’un document historique contredit la cartographie 92 ou les règles UX/services/identité/routing du canon 94, **92 et 94 prévalent**. Les contenus fonctionnels des documents historiques restent valides sauf contradiction explicite ; seul leur statut hiérarchique produit/surface/navigation est reclassé.

## 1. Sources de vérité

La source de vérité courante pour la hiérarchie produit est :

- `docs/06-applications/92-cartographie-produit-canonique-mansa-2026.md`.

La source de vérité complémentaire pour l’UX client, l’identité MANSA, les services publics configurables, l’accueil dynamique et le rôle des rails de paiement est :

- `docs/06-applications/94-services-publics-identite-mansa-paiement-routing-pispi-canonique.md`.

La source canonique complémentaire pour MANSA Control, entitlements, bundles cross-produits et pricing doit être utilisée conjointement lorsqu’une règle commerciale ou d’administration est concernée.

Le complément canonique `docs/06-applications/102-mansa-pro-business-alerts-approvals-incidents-retail-controls-canonique.md` doit également être utilisé pour les contrôles Business/Commerce, les alertes patron, les approbations, les incidents métier, le retail RFID/EAS, les opérations magasin et la séparation patron/employés.

## 2. Cartographies et navigations historiques superseded

| Document historique | Ancien rôle déclaré | Statut courant | Règle de lecture |
|---|---|---|---|
| `docs/06-applications/70-architecture-globale-finale-cartographie-complete-ecosysteme-mansa.md` | « architecture globale finale » | `SUPERSEDED_FOR_PRODUCT_TAXONOMY` | conserver architecture/services utiles, ignorer sa liste d’apps comme source de vérité produit |
| `docs/82-referentiel-final-et-matrice-globale-mansa.md` | « référentiel final » | `SUPERSEDED_FOR_PRODUCT_TAXONOMY` | conserver matrices/capacités utiles, utiliser 92 pour produit/surface/parent |
| `docs/00-fondations/01-carte-complete-des-produits-et-modules.md` | inventaire officiel | `SUPERSEDED_FOR_PRODUCT_TAXONOMY` | conserver inventaire fonctionnel, utiliser 92 pour noms et parents actuels |
| `docs/06-applications/42-application-client-mansa-architecture-navigation-fonctionnalites-securite-et-experience-utilisateur.md` | navigation client historique `Accueil / Paiements / Cartes / Hub / Profil` | `SUPERSEDED_FOR_PRIMARY_NAVIGATION` | conserver ses exigences fonctionnelles ; remplacer uniquement la navigation principale par les cinq espaces canon 94 |
| `docs/06-applications/53-portail-entreprises-employeurs-mansa-gestion-rh-paie-depenses-cartes-professionnelles-budgets-avantages-et-administration-complete.md` | portail entreprise unique mélangeant OS interne et relation externe | `SPLIT_BY_CANONICAL_OWNERSHIP` | conserver toutes les capacités utiles mais répartir leur ownership entre MANSA Pro Business et MANSA Services Entreprises selon la section 7.1 |
| `docs/06-applications/78-site-web-public-mansa.md` | vitrine publique présentant Client, Commerce, Agent, TPE et Admin Lite comme produits/applications distincts | `SUPERSEDED_FOR_PUBLIC_PRODUCT_NAMING` | conserver l’intégralité de ses exigences fonctionnelles de site public, CMS, support, SEO, sécurité, analytics, formulaires, carrières, investisseurs, statut et contenu ; remplacer sa taxonomie publique, ses téléchargements, ses catégories produit et ses surfaces d’administration par les règles de la section 7.2 |

Aucun nouveau code, écran, package ou application ne doit être créé uniquement parce qu’un de ces documents utilise encore une ancienne appellation ou une ancienne navigation.

### 2.1 Navigation principale client obligatoire

Toute implémentation de l’application MANSA doit utiliser exactement les cinq espaces principaux suivants comme structure canonique :

1. `Accueil`
2. `Virements`
3. `Finances (Crédit & Projets)`
4. `MANSA+`
5. `Services`

`Crédit`, `Projets`, `Paiements`, `Cartes`, `Hub`, `Profil`, un fournisseur, un organisme public, un rail de paiement, un contenu ou un partenaire peuvent être des écrans, destinations, raccourcis, sous-espaces, surfaces ou deep links selon la cartographie, mais ne remplacent pas ces cinq espaces principaux sans nouvelle décision canonique explicite.

La visibilité interne des capacités peut varier selon pays, KYC, segment, entitlement, disponibilité provider et feature flags, mais un feature flag ne doit pas silencieusement redéfinir la taxonomie principale.

## 3. Reclassification obligatoire des anciennes apps et portails

| Ancien nom / surface historique | Produit parent courant | Type courant | Statut |
|---|---|---|---|
| Mansa Client / Application Client | MANSA | app/surface client | `CURRENT_AS_SURFACE` |
| Application Commerce | MANSA Pro | surface professionnelle | `RECLASSIFIED` |
| Application Commerçant | MANSA Pro | surface/spécialisation métier | `RECLASSIFIED` |
| Portail Web Commerçant | MANSA Pro | surface web professionnelle | `RECLASSIFIED` |
| Mansa Entreprise / Enterprise | MANSA Pro | espace Business/spécialisation professionnelle | `RECLASSIFIED` |
| Application Agent | MANSA Pro | workspace/espace Agent | `RECLASSIFIED` |
| Application TPE | MANSA Pay | surface terminal | `RECLASSIFIED` |
| POS/TPE | MANSA Pay | surface/capacité de paiement | `RECLASSIFIED` |
| SoftPOS | MANSA Pay | surface/capacité de paiement | `RECLASSIFIED` |
| Tap to Pay | MANSA Pay | capacité/canal | `RECLASSIFIED` |
| Admin Lite | MANSA Control | surface mobile/opérationnelle | `RECLASSIFIED` |
| Portail Admin Web | MANSA Control | surface web principale | `RECLASSIFIED` |
| Back-office Finance | MANSA Control | workspace Finance/Treasury | `RECLASSIFIED` |
| Back-office Fraude/Risk | MANSA Control | workspace Risk/Fraud | `RECLASSIFIED` |
| Console Security | MANSA Control | workspace Security | `RECLASSIFIED` |
| Centre/Console Support | MANSA Control | workspace Support | `RECLASSIFIED` |
| Back-office Data/Analytics | MANSA Control | workspace Data/Analytics | `RECLASSIFIED` |
| Console Observabilité/SRE | MANSA Control | workspace SRE/Technical Ops | `RECLASSIFIED` |
| Console Conformité | MANSA Control | workspace Compliance | `RECLASSIFIED` |
| Portail Institutions/Gouvernement | MANSA Services | espace Gouvernement/Institutions | `RECLASSIFIED` |
| Portail Banques/partenaires financiers | MANSA Services | espace Banque/Finance partenaire | `RECLASSIFIED` |
| Portail Éducation/Écoles/Universités | MANSA Services | espace Éducation | `RECLASSIFIED` |
| Portail Entreprises/Employeurs — fonctions internes entreprise | MANSA Pro | espace Business | `SPLIT_RECLASSIFIED_TO_PRO_BUSINESS` |
| Portail Entreprises/Employeurs — workflows externes/partenaires | MANSA Services | espace Entreprises | `SPLIT_RECLASSIFIED_TO_SERVICES` |
| Portail Développeurs/API | MANSA Services | espace Développeurs/API | `RECLASSIFIED` |
| Portail Partenaires | MANSA Services | espace Partenaires | `RECLASSIFIED` |
| Annuaire | MANSA Hub | ancienne appellation fonctionnelle | `RENAMED_PARENT_CANONICAL` |
| Site vitrine / site officiel | Site public MANSA | site public | `CURRENT_AS_PUBLIC_SURFACE` |

Les APIs restent des **capacités techniques/commerciales** même si leur expérience de gestion est exposée dans l’espace Développeurs de MANSA Services.

## 4. Règles Agent

L’ancienne `Application Agent` ne doit plus être développée comme produit autonome.

- produit parent : `MANSA Pro` (`mansa.pro`) ;
- entitlement : `agent.access` indépendant d’un abonnement Pro classique ;
- Agent-only : ne voit que les écrans Agent autorisés ;
- Commerçant-only : aucun menu Agent ;
- Commerçant + Agent : changement d’espace explicite ;
- float Agent, commissions Agent et fonds/revenus Commerce restent comptablement séparés.

L’intégration UX ne fusionne jamais les comptes financiers.

## 5. Règles MANSA Pay

`MANSA Pay` (`mansa.pay`) est le parent officiel de TPE Android, POS paiement, SoftPOS, Tap to Pay, QR et autres capacités d’acceptation autorisées.

Les anciennes specs TPE/POS restent utiles comme sous-spécifications techniques. Elles ne doivent jamais créer un second ledger, un second moteur de pricing ou un second moteur de settlement. MANSA Pay réutilise :

`Payment Orchestration -> Pricing & Commission -> Ledger -> Settlement -> Reconciliation`.

## 6. Règles MANSA Control

MANSA Control est un produit unique avec surfaces web et mobile. Finance, Risk/Fraud, Security, Support, Data/Analytics, Compliance, Legal/Privacy, Pricing/Revenue, Product, Marketing/Growth, Provider Ops, Country Ops, SRE/Technical Ops, Audit/Governance, Devices/Fleet, Partners, Notifications/Communications, Campaigns/QR, Commerce/Business Operations, Incidents/War Room, AI/Jini Governance, Releases/Readiness et Services external review sont des **workspaces**, pas des produits autonomes.

La même configuration doit être navigable :

- par produit ;
- par équipe/domaine ;
- par pays/organisation/tenant lorsque autorisé.

MANSA Control administre les politiques, capacités, entitlements, limites, pricing/commissions, providers, organisations, rollouts, alertes globales et règles d’approbation. Il ne remplace pas le cockpit métier du patron dans MANSA Pro. Le `Store Operations Center` d’une entreprise appartient à MANSA Pro Business pour les propres sites de cette entreprise ; MANSA Control conserve la supervision interne de la plateforme MANSA et les fonctions d’administration multi-tenant autorisées.

Toute nouvelle capacité configurable de MANSA doit être raccordée à Control lorsque pertinent, plutôt que codée en dur dans chaque surface produit.

## 7. Règles MANSA Services

MANSA Services est un produit web multi-espace unique. Les anciens portails sectoriels deviennent des espaces spécialisés qui conservent leur onboarding, RBAC/ABAC, workflows, dashboards, contrats, APIs et branding contextuel lorsqu’ils correspondent à une relation externe avec MANSA ou avec un service institutionnel.

Ils partagent identité/SSO, design system, sécurité, audit et moteurs transverses lorsque pertinents.

L’univers Gouvernement/Institutions dans MANSA Services ou l’univers Services publics dans l’application client n’est pas propriétaire de l’identité MANSA. L’identité MANSA reste transverse ; les attributs ne sont partagés avec un organisme que selon base légale/consentement, permissions, minimisation, finalité et règles du canon 94.

### 7.1 Règle obligatoire — Entreprises/Employeurs : Pro Business vs Services

L’ancien document `53-portail-entreprises-employeurs-...` mélange deux responsabilités qui doivent désormais être séparées sans perte fonctionnelle.

**MANSA Pro -> Business** est propriétaire des outils que l’entreprise utilise pour gérer son propre fonctionnement interne, notamment :

- structure organisationnelle, filiales, sites, départements, équipes, centres de coûts et projets ;
- employés, managers et rôles internes ;
- paie opérationnelle, avances, acomptes, primes, indemnités et avantages ;
- cartes professionnelles et politiques de dépenses ;
- notes de frais, dépenses, budgets et centres de coûts ;
- fournisseurs et paiements fournisseurs ;
- comptes/sous-comptes, trésorerie, rapprochement, reporting et analytics métier ;
- validations hiérarchiques, maker-checker et approbations internes ;
- audit métier, alertes patron, incidents Business et contrôles internes ;
- intégrations RH/comptables/ERP utilisées pour exploiter l’entreprise ;
- API métier de l’organisation lorsque celles-ci servent l’OS Business.

**MANSA Services -> Espace Entreprises** est propriétaire des interactions externes entre une organisation et MANSA ou un programme/institution connecté, notamment :

- onboarding institutionnel ou partenaire ;
- contrats, conventions et habilitations externes ;
- soumissions de dossiers ou données autorisées vers MANSA/une institution ;
- programmes employeur reliés à MANSA ;
- échanges de données réglementés/consentis ;
- workflows d’intégration, de validation ou de publication avec les équipes MANSA ;
- accès aux APIs/credentials partenaires lorsque le contexte est celui d’une relation externe ;
- suivi de demandes, statuts, rejets, demandes de correction et communications institutionnelles.

Une même entreprise peut donc utiliser simultanément MANSA Pro Business et MANSA Services Entreprises avec la même identité organisationnelle, mais les deux surfaces n’ont ni le même objectif, ni les mêmes menus, ni les mêmes permissions.

Aucune migration de cette classification ne doit créer un second ledger, un second modèle d’organisation, un second moteur RBAC/ABAC ou un second moteur d’approbation.

### 7.2 Règle obligatoire — Site public MANSA : produits, téléchargement, statut et administration

Le document `78-site-web-public-mansa.md` reste la spécification fonctionnelle détaillée du site public, mais ses anciennes listes de produits et d’applications sont **superseded** par la taxonomie canonique.

Le site public doit présenter en premier niveau :

- `MANSA` — particuliers ;
- `MANSA Pro` — professionnels, avec espaces Indépendant, Commerce/POS, Business et Agent selon profil/entitlement ;
- `MANSA Pay` — acceptation et surfaces de paiement : TPE, SmartPOS, SoftPOS, Tap to Pay, NFC, QR, checkout et terminaux autorisés ;
- `Mansa Hub` — découverte, annuaire, marketplace, réservations, proximité et promotions ;
- `MANSA Services` — espaces externes Institutions, Banques/Finance partenaire, Éducation, Entreprises partenaires, Développeurs/API et Partenaires ;
- le site public lui-même comme `mansa.public-web`.

`Mansa Control` est un produit interne et ne doit pas être présenté comme une application grand public à télécharger. Une page institutionnelle peut expliquer la gouvernance, la sécurité ou l’exploitation MANSA sans exposer les outils internes, URLs sensibles, workspaces, permissions ou détails opérationnels.

Les anciennes mentions publiques sont remappées comme suit :

- `Application Client` -> `MANSA` ;
- `Application Commerce` / `Application Commerçant` / `Portail Web Commerçant` -> `MANSA Pro` avec contextualisation Commerce/POS ;
- `Application Agent` -> espace Agent de `MANSA Pro` ;
- `Application TPE` / `TPE` comme produit -> `MANSA Pay`, le TPE restant un terminal/surface/capacité ;
- `Admin Lite` / `Portail Admin` -> `Mansa Control`, **jamais dans la page Télécharger publique** ;
- `Mansa Business` comme app autonome -> espace Business de `MANSA Pro` ;
- `Crypto`, `Invest`, `Jeunes/Ados/famille` -> modules/espaces internes de `MANSA`, pas applications autonomes par défaut.

La page **Télécharger** ne doit proposer que les artefacts réellement distribués au public ou aux professionnels autorisés, avec disponibilité par pays, OS, entitlement et canal officiel. Elle ne doit jamais recréer artificiellement une application distincte uniquement parce qu’un ancien document en portait le nom.

La page **Statut des services** doit regrouper les composants par produit/surface canonique et peut détailler des sous-composants techniques sans les élever au rang de produit. Par exemple `MANSA Pro > Agent`, `MANSA Pro > Commerce/POS`, `MANSA Pay > TPE`, `MANSA Pay > SoftPOS`, `MANSA > Cartes`, `MANSA > Virements`.

Les pages **Tarifs**, **Offres**, **Pays**, **Disponibilité**, **Partenaires**, **Promotions** et **Téléchargements** doivent consommer des données approuvées depuis les moteurs canoniques de configuration et de gouvernance. Les valeurs configurables ne doivent pas être dupliquées ou hardcodées dans le CMS lorsque MANSA Control/Product Registry/Pricing/Entitlements/Country Rules en sont déjà propriétaires.

Le CMS et les workflows éditoriaux du site peuvent rester spécifiques au site public, mais leurs rôles, approbations et publications critiques doivent s’intégrer à la gouvernance Mansa Control : maker-checker, audit immuable, droits par scope, pays, environnement, publication planifiée et rollback prospectif lorsqu’applicable.

Les capacités fonctionnelles historiques du document 78 restent valides : SEO, CMS, contenus, investisseurs, carrières, presse, support, formulaires, sécurité, multi-pays, multi-langues, accessibilité, réseau faible, analytics, CRM, statut public, incidents publics et pages légales. La supersession porte sur la **taxonomie, l’ownership et la gouvernance**, pas sur la suppression de ces fonctions.

## 8. PI-SPI, BCEAO et autres rails

Les noms PI-SPI, BCEAO, banque, Mobile Money, réseau cartes et futurs rails ne doivent pas devenir des produits ou espaces principaux simplement parce qu’ils transportent un paiement.

L’UX reste MANSA ; le `Payment Routing Engine` sélectionne un rail selon les règles, accès et capacités réellement disponibles. Le rail est exposé au client uniquement si utile ou requis par transparence/réglementation. Toute ancienne formulation présentant MANSA comme participant direct d’un rail sans preuve est `SUPERSEDED_BY_REAL_ACCESS_STATUS`.

## 9. Product Registry et renommage

Les identifiants techniques restent stables :

- `mansa.client`
- `mansa.pro`
- `mansa.pay`
- `mansa.hub`
- `mansa.control`
- `mansa.services`
- `mansa.public-web`

Les noms commerciaux, `displayName`, `shortName`, descriptions, traductions, icônes métier, branding et métadonnées peuvent évoluer depuis MANSA Control avec permissions, versioning et audit. Un renommage ne modifie jamais API, ledger, permissions, analytics historiques ou contrats techniques.

## 10. Règle Codex / développement

Avant de créer une nouvelle app, un nouveau portail, une nouvelle console, un nouvel espace de navigation ou un nouveau bouton rail, Codex doit vérifier :

1. si le besoin appartient déjà à l’un des produits de la cartographie 92 ;
2. si l’objet demandé est une surface, un workspace, un module, un service ou un placement plutôt qu’un produit ;
3. si le besoin doit être routé dans l’un des cinq espaces client du canon 94 ;
4. si un document legacy existe déjà et doit être rattaché plutôt que dupliqué ;
5. si les `productId` et entitlements existants peuvent être réutilisés ;
6. si les hard gates Legal/Compliance/Security/Provider/Risk autorisent réellement la capacité ;
7. si une intégration ou un partenariat est réellement actif ou seulement `PLANNED/MOCK/SANDBOX/PILOT` ;
8. si une fonction entreprise relève de l’OS interne MANSA Pro Business ou d’un workflow externe MANSA Services Entreprises ;
9. si une appellation publique/téléchargement/statut issue du document 78 respecte le mapping de la section 7.2.

## 11. Critères d’acceptation

- une lecture du README racine mène à la cartographie 92 et au canon 94 avant les anciennes listes ;
- les anciennes cartographies listées en section 2 ne peuvent plus être utilisées comme source de vérité hiérarchique ;
- la navigation historique du document 42 ne peut plus être utilisée comme navigation principale ;
- les cinq espaces `Accueil / Virements / Finances (Crédit & Projets) / MANSA+ / Services` sont préservés ;
- Agent est traité comme espace MANSA Pro ;
- Business est traité comme espace MANSA Pro, jamais comme application autonome ;
- les fonctions internes du document 53 sont rattachées à MANSA Pro Business ;
- les workflows externes/partenaires du document 53 sont rattachés à MANSA Services Entreprises ;
- TPE/SoftPOS/Tap to Pay sont traités comme surfaces/capacités MANSA Pay ;
- Admin Lite et les anciennes consoles sont traités comme surfaces/workspaces MANSA Control ;
- les autres portails sectoriels sont traités comme espaces MANSA Services ;
- le site public ne présente plus Client/Commerce/Agent/TPE/Admin Lite comme une famille d’applications autonomes ;
- la page Télécharger publique n’expose jamais Mansa Control/Admin Lite et respecte les artefacts réellement distribués ;
- la page Statut regroupe les composants sous les produits canoniques sans transformer un sous-composant en produit ;
- les tarifs, entitlements, pays, disponibilité et offres publiques réutilisent les moteurs de configuration canoniques plutôt qu’une duplication CMS ;
- les fonctions historiques SEO/CMS/support/presse/investisseurs/carrières/formulaires du document 78 sont conservées ;
- l’identité MANSA n’est pas reclassée sous Gouvernement ;
- PI-SPI/BCEAO reste un rail sous-jacent sauf nécessité d’affichage ;
- aucune exigence fonctionnelle legacy utile n’est perdue ;
- tout nouveau document de cartographie référence explicitement la cartographie 92 et, pour navigation/services/identité/routing, le canon 94.
