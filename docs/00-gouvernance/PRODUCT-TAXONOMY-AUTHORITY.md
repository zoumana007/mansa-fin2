# Autorité de taxonomie produit MANSA

Date de référence : 2026-08-19.

## Statut

Ce document est **CANONICAL_FOR_PRODUCT_TAXONOMY**. Il gouverne la manière dont Codex, les développeurs, les designers et les équipes produit doivent interpréter les anciens cahiers des charges lorsque plusieurs générations de cartographie coexistent.

Il ne remplace pas les spécifications fonctionnelles détaillées déjà présentes. Il détermine uniquement **quel produit parent possède quelle surface, quel workspace, quel portail et quel module**.

En cas de conflit de hiérarchie produit, la règle la plus récente et explicite de ce document prévaut sur les anciennes listes qui présentent encore Commerce, Agent, TPE, Admin Lite, Admin Web ou plusieurs portails sectoriels comme produits autonomes.

## 1. Produits et surfaces canoniques

La structure actuelle à utiliser est :

1. **MANSA** — application Client pour particuliers et usages personnels autorisés.
2. **MANSA Pro** — enveloppe professionnelle commune pour commerçants, indépendants, entreprises et autres profils professionnels autorisés ; elle contient aussi l’**Espace Agent** lorsque `agent.access` est accordé.
3. **MANSA Pay** — produit d’encaissement et de paiement couvrant TPE Android, POS paiement, SoftPOS, Tap to Pay, QR et autres canaux autorisés.
4. **MANSA Hub** — annuaire, découverte locale, recherche commerces/produits/services, réservation et marketplace locale selon capabilities.
5. **MANSA Control** — produit d’administration MANSA, avec surfaces web/mobile et workspaces internes par équipe.
6. **MANSA Services** — portail web multi-espace pour Gouvernement/collectivités, institutions, banques/partenaires financiers, écoles/universités, entreprises/employeurs, développeurs/API, partenaires et autres catégories autorisées.
7. **Site public MANSA** — surface publique de marque et d’information, distincte de MANSA Services et MANSA Control.

Une marque produit peut exposer plusieurs surfaces techniques sans devenir plusieurs produits. Exemple : MANSA Pro peut avoir mobile et web ; MANSA Pay peut avoir terminal Android, SoftPOS et Tap to Pay ; MANSA Control peut avoir web et mobile.

## 2. Reclassification obligatoire des anciens noms

Les anciens noms restent exploitables comme références documentaires, mais leur statut hiérarchique est le suivant :

- `Application Commerce`, `Application Commerçant`, `Portail Web Commerçant`, capacités Enterprise/Business pertinentes -> **MANSA Pro**.
- `Application Agent` -> **MANSA Pro / Espace Agent**.
- `Application TPE`, `POS/TPE`, `SoftPOS`, `Tap to Pay` -> **MANSA Pay**.
- `Admin Lite`, `Portail Admin Web`, `Back-office Finance`, `Back-office Fraude`, `Back-office Data`, `Console Sécurité`, `Console Conformité`, `Support Console`, autres consoles internes -> **MANSA Control / workspaces internes**.
- `Portail Institutions/Gouvernement`, `Portail Banques`, `Portail Écoles`, `Portail Entreprises`, `Developer Portal`, `Partner Portal` et portails assimilés -> **MANSA Services / espaces métier**.
- `Site vitrine`, `Site public officiel` -> **Site public MANSA**.

Le contenu métier de ces documents ne doit pas être supprimé. Il doit être lu comme une spécification de surface/module/workspace du produit parent indiqué ci-dessus.

## 3. Agent dans MANSA Pro

`agent.access` est un entitlement indépendant d’un abonnement MANSA Pro classique.

- utilisateur `agent-only` : ouvre MANSA Pro et ne voit que les fonctions Agent autorisées ;
- utilisateur `merchant-only` : ouvre MANSA Pro sans menus Agent ;
- utilisateur `merchant + agent` : peut changer d’espace ;
- les fonds du commerce, le float Agent et les commissions Agent restent comptablement séparés ;
- l’intégration UX ne doit jamais fusionner les ledgers, soldes ou responsabilités financières.

## 4. MANSA Services comme portail unique multi-espace

MANSA Services partage identité/SSO, design system, sécurité, audit et moteurs transverses, mais chaque espace conserve son onboarding, contrat, navigation, RBAC/ABAC, dashboards, workflows et branding contextuel lorsque nécessaire.

Les APIs peuvent rester des produits/capacités techniques ou commerciales. Leur expérience de gestion développeur peut vivre dans `MANSA Services / Développeurs` sans transformer le Developer Portal en produit officiel séparé.

## 5. MANSA Control comme cockpit unique

Finance, Fraud/Risk, Security, Support, Data/Analytics, Legal/Privacy, Compliance, Pricing/Revenue, Product/UX, Marketing/Growth, Merchant Ops, Hub/Marketplace, Payments, Agents/Cash, Cards, Credit, Investment/Crypto, Insurance, Open Banking, Jini/AI/Voice, Developer/API, Reconciliation/Ledger Ops, Provider Ops, Country Ops, Content/Localization, Notifications/Communications, SRE/Technical Ops et Audit/Governance sont des **workspaces** ou domaines d’équipe de MANSA Control, pas des produits autonomes.

MANSA Control doit permettre au minimum des vues par :

- produit/surface ;
- équipe/domaine ;
- pays/juridiction ;
- organisation/tenant lorsque autorisé ;
- environnement ;
- provider/partenaire lorsque pertinent.

Ces vues travaillent sur la même source de configuration autoritative.

## 6. Product Registry

Chaque produit officiel possède un `productId` technique stable. Le `productId` ne change pas lors d’un renommage commercial.

Les champs commerciaux et UX peuvent être administrables selon permission : `displayName`, `shortName`, descriptions, labels, traductions, icônes métier, branding et métadonnées commerciales.

Un renommage commercial ne doit jamais casser :

- API ;
- ledger ;
- analytics ;
- événements ;
- permissions ;
- entitlements ;
- références historiques.

## 7. Distinction de types obligatoire

Toute documentation et tout registre doivent distinguer :

- `PRODUCT` : produit officiel de l’écosystème ;
- `NATIVE_APP` : application installable d’un produit ;
- `WEB_APP_PORTAL` : surface web authentifiée ;
- `SURFACE` : point d’expérience d’un produit ;
- `WORKSPACE` : espace d’équipe ou métier dans un produit ;
- `BACKEND_MODULE` : service ou domaine backend ;
- `PUBLIC_SITE` : surface publique non assimilée à un portail interne.

Une console interne, un module backend ou un portail sectoriel ne doit pas être promu automatiquement au rang de produit.

## 8. Entitlements et offres cross-produits

Un abonnement ou contrat acheté depuis une surface peut ouvrir des droits sur plusieurs produits. Exemples configurables : MANSA peut inclure Hub/Pro/Pay ; MANSA Pro peut inclure Hub/Pay/API.

Les règles obligatoires sont :

- même identité MANSA/SSO ;
- réutilisation des `Organizations/Spaces` existants ;
- aucun faux commerce créé automatiquement lorsqu’un utilisateur reçoit un droit Pro ;
- activation métier/KYB nécessaire avant usage professionnel lorsque requis ;
- résolution déterministe des droits directs, bundles, promotions, overrides, grandfathering et dates d’effet ;
- aucun double paiement incohérent dû à des entitlements qui se chevauchent.

## 9. Moteurs transverses à ne pas confondre

- Capability Engine = disponibilité technique/opérationnelle ;
- Entitlement Engine = droit d’usage ;
- Subscription/Bundle Engine = offre/abonnement/pack actif ;
- Pricing & Commission Engine = prix, frais, commissions et économie ;
- Ledger = vérité comptable ;
- Settlement = règlement réel ;
- Reconciliation = rapprochement avec les mouvements externes.

Aucun moteur commercial ne contourne un hard gate `Legal`, `Compliance`, `Security`, `Risk`, `Provider`, `Country/Jurisdiction` ou autre gate non-waivable.

## 10. MANSA Pay

MANSA Pay est le produit parent de TPE Android, POS paiement, SoftPOS, Tap to Pay, QR et autres capacités d’encaissement autorisées.

Les offres peuvent contrôler : app/access, terminal physique, multi-device, remote management, hardware/channel entitlements, quotas, support, maintenance, frais/commissions, provider/acquirer, pays, OS/NFC et requirements KYB/risk/legal.

MANSA Pay ne crée pas de second ledger ou second moteur de settlement. Il réutilise Payment Orchestration, Ledger, Pricing/Commission, Settlement et Reconciliation.

## 11. Temps réel transverse

Les produits MANSA, MANSA Pro/Agent, MANSA Pay, MANSA Hub, MANSA Control et MANSA Services doivent converger vers le même backbone temps réel lorsque cela apporte une valeur opérationnelle.

Exemple : paiement TPE -> vente Pro -> stock -> dashboard professionnel -> monitoring Control -> événements/commissions autorisés.

Le temps réel n’est jamais la vérité comptable finale : la chaîne Ledger -> Commission -> Settlement -> Reconciliation reste autoritative.

## 12. Politique de supersession documentaire

Les documents historiques qui utilisent des titres tels que `architecture finale`, `référentiel final`, `application Agent`, `application TPE`, `Admin Lite`, `Portail Admin Web` ou portails sectoriels restent consultables pour leurs exigences détaillées mais sont **SUPERSEDED_FOR_PRODUCT_TAXONOMY** dès lors qu’ils contredisent cette autorité.

Codex doit :

1. lire d’abord cette autorité ;
2. appliquer la cartographie produit actuelle ;
3. réutiliser les exigences métier des anciens documents sous leur nouveau produit parent ;
4. ne jamais ressusciter un ancien produit autonome uniquement parce qu’un ancien fichier le nomme ainsi ;
5. signaler toute contradiction restante plutôt que choisir arbitrairement une vieille carte.

## 13. Critère d’acceptation

Une nouvelle feature ou documentation respecte cette taxonomie si :

- le produit parent est explicite ;
- le type (`PRODUCT`, `SURFACE`, `WORKSPACE`, etc.) est explicite ;
- le `productId` reste stable ;
- les entitlements/pricing/capabilities utilisent les moteurs communs ;
- les hard gates ne sont pas contournés ;
- aucun ledger/settlement parallèle n’est créé ;
- aucune ancienne cartographie obsolète n’est utilisée comme source de vérité actuelle.
