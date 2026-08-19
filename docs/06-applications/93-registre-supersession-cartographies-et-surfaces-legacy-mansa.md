# 93 — Registre canonique de supersession des cartographies et surfaces legacy MANSA

> **STATUT : CANONIQUE — À LIRE AVEC `92-cartographie-produit-canonique-mansa-2026.md`**
>
> Ce registre empêche les anciennes nomenclatures d’être interprétées comme la structure produit courante. Lorsqu’un document historique contredit la cartographie 92, **la cartographie 92 prévaut**. Les contenus fonctionnels des documents historiques restent valides sauf contradiction explicite ; seul leur statut hiérarchique produit/surface est reclassé.

## 1. Source de vérité

La source de vérité courante pour la hiérarchie produit est :

- `docs/06-applications/92-cartographie-produit-canonique-mansa-2026.md`.

La source canonique complémentaire pour MANSA Control, entitlements, bundles cross-produits et pricing doit être utilisée conjointement lorsqu’une règle commerciale ou d’administration est concernée.

## 2. Cartographies historiques superseded

| Document historique | Ancien rôle déclaré | Statut courant | Règle de lecture |
|---|---|---|---|
| `docs/06-applications/70-architecture-globale-finale-cartographie-complete-ecosysteme-mansa.md` | « architecture globale finale » | `SUPERSEDED_FOR_PRODUCT_TAXONOMY` | conserver architecture/services utiles, ignorer sa liste d’apps comme source de vérité produit |
| `docs/82-referentiel-final-et-matrice-globale-mansa.md` | « référentiel final » | `SUPERSEDED_FOR_PRODUCT_TAXONOMY` | conserver matrices/capacités utiles, utiliser 92 pour produit/surface/parent |
| `docs/00-fondations/01-carte-complete-des-produits-et-modules.md` | inventaire officiel | `SUPERSEDED_FOR_PRODUCT_TAXONOMY` | conserver inventaire fonctionnel, utiliser 92 pour noms et parents actuels |

Aucun nouveau code, écran, package ou application ne doit être créé uniquement parce qu’un de ces documents utilise encore une ancienne appellation.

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

## 8. Product Registry et renommage

Les identifiants techniques restent stables :

- `mansa.client`
- `mansa.pro`
- `mansa.pay`
- `mansa.hub`
- `mansa.control`
- `mansa.services`
- `mansa.public-web`

Les noms commerciaux, `displayName`, `shortName`, descriptions, traductions, icônes métier, branding et métadonnées peuvent évoluer depuis MANSA Control avec permissions, versioning et audit. Un renommage ne modifie jamais API, ledger, permissions, analytics historiques ou contrats techniques.

## 9. Règle Codex / développement

Avant de créer une nouvelle app, un nouveau portail ou une nouvelle console, Codex doit vérifier :

1. si le besoin appartient déjà à l’un des produits de la cartographie 92 ;
2. si l’objet demandé est une surface, un workspace ou un module plutôt qu’un produit ;
3. si un document legacy existe déjà et doit être rattaché plutôt que dupliqué ;
4. si les `productId` et entitlements existants peuvent être réutilisés ;
5. si les hard gates Legal/Compliance/Security/Provider/Risk autorisent réellement la capacité.

## 10. Critères d’acceptation

- une lecture du README racine mène à la cartographie 92 avant les anciennes listes ;
- les trois anciennes cartographies listées en section 2 ne peuvent plus être utilisées comme source de vérité hiérarchique ;
- Agent est traité comme espace MANSA Pro ;
- TPE/SoftPOS/Tap to Pay sont traités comme surfaces/capacités MANSA Pay ;
- Admin Lite et les anciennes consoles sont traités comme surfaces/workspaces MANSA Control ;
- les portails sectoriels sont traités comme espaces MANSA Services ;
- aucune exigence fonctionnelle legacy utile n’est perdue ;
- tout nouveau document de cartographie référence explicitement la cartographie 92.