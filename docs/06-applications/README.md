# Applications et surfaces MANSA — point d’entrée canonique

> **SOURCE DE VÉRITÉ COURANTE**
>
> Avant de lire ou modifier les anciennes spécifications d’applications, utiliser dans cet ordre :
>
> - `92-cartographie-produit-canonique-mansa-2026.md` pour la hiérarchie produit/surface ;
> - `93-mansa-hub-commerce-local-adressage-livraison-et-onboarding-canonique.md` pour MANSA Hub, achat local, livraison, adressage et onboarding métier ;
> - `93-registre-supersession-cartographies-et-surfaces-legacy-mansa.md` pour la reclassification des anciennes apps/portails ;
> - `94-mansa-control-operating-model-entitlements-pricing-canonique.md` pour MANSA Control, entitlements, bundles et pricing ;
> - `95-contrats-surfaces-mansa-pro-pay-services-et-reclassification-legacy.md` pour les contrats canoniques de surfaces MANSA Pro, MANSA Pay, MANSA Services et la migration legacy ;
> - `44-4-canonique-shared-commerce-cross-app-core-mansa.md` pour la source autoritative unique, le catalogue/stock/order/booking/payment partagés, l’Order Orchestrator, les événements cross-app, l’idempotence, le multi-seller/provider, les marketplaces externes, les promotions, fulfillment, refunds, Partner Portal et la cohérence Client/Pro/Hub/Pay/Control ;
> - `75a-integration-recus-facturation-communications-mansa-pro.md` pour les bindings MANSA Pro vers reçus, facturation et communications partagés ;
> - `75b-integration-site-web-canaux-numeriques-connecteurs-mansa-pro.md` pour l’intégration d’un site/e-commerce existant, API/SDK/widgets, webhooks, connecteurs, imports/exports et canaux externes sans obligation d’utiliser le mini-site MANSA.

## Cartographie courante

- `MANSA` (`mansa.client`) : produit client ;
- `MANSA Pro` (`mansa.pro`) : produit professionnel, incluant Commerce/Entreprise et l’espace Agent lorsqu’un `agent.access` effectif l’autorise ;
- `MANSA Pay` (`mansa.pay`) : TPE Android, POS paiement, SoftPOS, Tap to Pay, QR et autres capacités d’acceptation autorisées ;
- `MANSA Hub` (`mansa.hub`) : découverte, recherche locale, annuaire, réservation et marketplace locale ;
- `MANSA Control` (`mansa.control`) : administration web + mobile et workspaces internes ;
- `MANSA Services` (`mansa.services`) : portail web unique multi-espace Gouvernement/Institutions/Banques/Écoles/Entreprises/Développeurs/Partenaires ;
- site public `MANSA` (`mansa.public-web`) : surface publique de marque.

## Règle cross-app obligatoire

Les produits ci-dessus sont des expériences distinctes mais ne possèdent pas chacun leur copie de la donnée métier. Le contrat transverse `44-4-canonique-shared-commerce-cross-app-core-mansa.md` impose notamment :

- une source autoritative unique par domaine (`Identity`, `Partner Registry`, `Catalog`, `Inventory`, `Pricing`, `Order`, `Booking`, `Payment/Ledger`, `Fulfillment`, `Settlement/Reconciliation`, `Case/Dispute`) ;
- des IDs stables et des vues adaptées par surface plutôt que des objets concurrents ;
- des événements versionnés et consommateurs idempotents plutôt qu’un couplage app-to-app direct ;
- aucune vérité financière déduite d’une UI, d’un cache ou d’un index de recherche ;
- aucune commande dupliquée entre Hub, Client, Pro, Pay, Partner Portal et Control ;
- aucune transaction distribuée fictive entre MANSA et un provider externe : saga/compensation, états pending/unknown, reconciliation et Case Management sont obligatoires lorsque nécessaire.

Toute nouvelle feature commerce, marketplace, réservation, paiement, livraison, promotion, retour/remboursement ou intégration partenaire doit vérifier ce canon avant de créer un nouveau store, modèle ou workflow.

## Règle legacy

Les fichiers historiques `43 Application Agent`, `44/75 Application Commerce/Commerçant`, `45/76 TPE`, `46 Admin Lite`, `49 Admin Web`, les anciennes consoles internes et les anciens portails sectoriels restent des **spécifications fonctionnelles utiles**, mais ils ne définissent plus des produits autonomes lorsqu’ils contredisent la cartographie 92.

Les documents historiques `70-architecture-globale-finale-cartographie-complete-ecosysteme-mansa.md`, `82-referentiel-final-et-matrice-globale-mansa.md` et `../00-fondations/01-carte-complete-des-produits-et-modules.md` sont `SUPERSEDED_FOR_PRODUCT_TAXONOMY`. Conserver leurs briques architecturales et fonctionnelles utiles, mais ne jamais utiliser leurs listes historiques comme cartographie produit actuelle.

## Règles de développement

Avant de créer une app, un portail ou une console, vérifier si le besoin est déjà :

1. une surface d’un produit existant ;
2. un workspace interne ;
3. un module métier/backend partagé ;
4. une capacité pilotée par Capability/Entitlement/Pricing plutôt qu’un nouveau produit.

Avant de créer une base, table, projection ou modèle métier, vérifier également si le domaine possède déjà une source autoritative dans le canon `44-4`. Une projection UI, search index, cache ou read model ne devient jamais une nouvelle source de vérité.

Aucun renommage commercial ne doit modifier les `productId`, IDs métier, contrats API, références ledger, permissions ou analytics historiques. Aucun ancien nom (`Application Agent`, `Application TPE`, `Admin Lite`, portail sectoriel, console Finance/Fraude/Data/Security/Support) ne justifie à lui seul la création d’un produit, d’un ledger ou d’un moteur commercial parallèle.