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

## 2. Cartographies et navigations historiques superseded

| Document historique | Ancien rôle déclaré | Statut courant | Règle de lecture |
|---|---|---|---|
| `docs/06-applications/70-architecture-globale-finale-cartographie-complete-ecosysteme-mansa.md` | « architecture globale finale » | `SUPERSEDED_FOR_PRODUCT_TAXONOMY` | conserver architecture/services utiles, ignorer sa liste d’apps comme source de vérité produit |
| `docs/82-referentiel-final-et-matrice-globale-mansa.md` | « référentiel final » | `SUPERSEDED_FOR_PRODUCT_TAXONOMY` | conserver matrices/capacités utiles, utiliser 92 pour produit/surface/parent |
| `docs/00-fondations/01-carte-complete-des-produits-et-modules.md` | inventaire officiel | `SUPERSEDED_FOR_PRODUCT_TAXONOMY` | conserver inventaire fonctionnel, utiliser 92 pour noms et parents actuels |
| `docs/06-applications/42-application-client-mansa-architecture-navigation-fonctionnalites-securite-et-experience-utilisateur.md` | navigation client historique `Accueil / Paiements / Cartes / Hub / Profil` | `SUPERSEDED_FOR_PRIMARY_NAVIGATION` | conserver ses exigences fonctionnelles ; remplacer uniquement la navigation principale par les six espaces canon 94 |

Aucun nouveau code, écran, package ou application ne doit être créé uniquement parce qu’un de ces documents utilise encore une ancienne appellation ou une ancienne navigation.

### 2.1 Navigation principale client obligatoire

Toute implémentation de l’application MANSA doit utiliser exactement les six espaces principaux suivants comme structure canonique :

1. `Accueil`
2. `Virements`
3. `Finances`
4. `Crédit`
5. `MANSA+`
6. `Services`

`Paiements`, `Cartes`, `Hub`, `Profil`, un fournisseur, un organisme public, un rail de paiement, un contenu ou un partenaire peuvent être des écrans, destinations, raccourcis, sous-espaces, surfaces ou deep links selon la cartographie, mais ne remplacent pas ces six espaces principaux sans nouvelle décision canonique explicite.

La visibilité interne des capacités peut varier selon pays, KYC, segment, entitlement, disponibilité provider et feature flags, mais un feature flag ne doit pas silencieusement redéfinir la taxonomie principale.

## 3. Reclassification obligatoire des anciennes apps et portails

| Ancien nom / surface historique | Produit parent courant | Type courant | Statut |
|---|---|---|---|
| Mansa Client / Application Client | MANSA | app/surface client | `CURRENT_AS_SURFACE` |
| Application Commerce | MANSA Pro | surface professionnelle | `RECLASSIFIED` |
| Application Commerçant | MANSA Pro | surface/spécialisation métier | `RECLASSIFIED` |
| Portail Web Commerçant | MANSA Pro | surface web professionnelle | `RECLASSIFIED` |
| Mansa Entreprise / Enterprise | MANSA Pro | spécialisation professionnelle | `RECLASSIFIED` |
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
| Portail Entreprises/Employeurs | MANSA Services | espace Entreprises | `RECLASSIFIED` |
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

MANSA Control est un produit unique avec surfaces web et mobile. Finance, Risk/Fraud, Security, Support, Data/Analytics, Compliance, Legal/Privacy, Pricing/Revenue, Product, Marketing/Growth, Provider Ops, Country Ops, SRE/Technical Ops, Audit/Governance et autres équipes sont des **workspaces**, pas des produits autonomes.

La même configuration doit être navigable :

- par produit ;
- par équipe/domaine ;
- par pays/organisation/tenant lorsque autorisé.

## 7. Règles MANSA Services

MANSA Services est un produit web multi-espace unique. Les anciens portails sectoriels deviennent des espaces spécialisés qui conservent leur onboarding, RBAC/ABAC, workflows, dashboards, contrats, APIs et branding contextuel.

Ils partagent identité/SSO, design system, sécurité, audit et moteurs transverses lorsque pertinents.

L’univers Gouvernement/Institutions dans MANSA Services ou l’univers Services publics dans l’application client n’est pas propriétaire de l’identité MANSA. L’identité MANSA reste transverse ; les attributs ne sont partagés avec un organisme que selon base légale/consentement, permissions, minimisation, finalité et règles du canon 94.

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
3. si le besoin doit être routé dans l’un des six espaces client du canon 94 ;
4. si un document legacy existe déjà et doit être rattaché plutôt que dupliqué ;
5. si les `productId` et entitlements existants peuvent être réutilisés ;
6. si les hard gates Legal/Compliance/Security/Provider/Risk autorisent réellement la capacité ;
7. si une intégration ou un partenariat est réellement actif ou seulement `PLANNED/MOCK/SANDBOX/PILOT`.

## 11. Critères d’acceptation

- une lecture du README racine mène à la cartographie 92 et au canon 94 avant les anciennes listes ;
- les anciennes cartographies listées en section 2 ne peuvent plus être utilisées comme source de vérité hiérarchique ;
- la navigation historique du document 42 ne peut plus être utilisée comme navigation principale ;
- les six espaces `Accueil / Virements / Finances / Crédit / MANSA+ / Services` sont préservés ;
- Agent est traité comme espace MANSA Pro ;
- TPE/SoftPOS/Tap to Pay sont traités comme surfaces/capacités MANSA Pay ;
- Admin Lite et les anciennes consoles sont traités comme surfaces/workspaces MANSA Control ;
- les portails sectoriels sont traités comme espaces MANSA Services ;
- l’identité MANSA n’est pas reclassée sous Gouvernement ;
- PI-SPI/BCEAO reste un rail sous-jacent sauf nécessité d’affichage ;
- aucune exigence fonctionnelle legacy utile n’est perdue ;
- tout nouveau document de cartographie référence explicitement la cartographie 92 et, pour navigation/services/identité/routing, le canon 94.