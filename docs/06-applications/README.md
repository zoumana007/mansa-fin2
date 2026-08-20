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

## Canons de domaine liés au Shared Commerce Core

`44-4` définit la cohérence **entre** domaines et surfaces. Les documents ci-dessous restent propriétaires du détail métier de leur domaine et doivent être lus avec lui, jamais comme des systèmes parallèles :

- `../03-plateforme-transverse/110-commerce-catalogue-stock-point-de-vente-mansa.md` : catalogue, stock et opérations commerce/POS ;
- `../03-plateforme-transverse/84-hub-annuaire-marketplace-reservations-mansa.md` : Hub, annuaire, marketplace et réservations ;
- `../02-architecture-financiere/10-architecture-du-ledger-financier-de-mansa.md` : vérité comptable et ledger ;
- `../03-plateforme-transverse/111-rapprochement-reglement-tresorerie-mansa.md` et `../85-partner-commissions-settlement-reconciliation-canonique.md` : settlement, rapprochement, trésorerie et obligations partenaires ;
- `../03-plateforme-transverse/90-api-publiques-portail-developpeur-ecosysteme-partenaires-mansa.md` : contrats API, intégrations et écosystème partenaire ;
- `../03-plateforme-transverse/98-litiges-chargebacks-reclamations-mansa.md` et `../03-plateforme-transverse/109-support-client-litiges-reclamations-mansa.md` : disputes, chargebacks, réclamations et cases ;
- `../03-plateforme-transverse/108-notifications-multicanales-mansa.md` et `../03-plateforme-transverse/12-systeme-global-de-notifications-et-communications-de-mansa.md` : routage des communications à partir d’événements autoritatifs ;
- `../03-plateforme-transverse/104-fraude-risque-transactionnel-mansa.md` : signaux de risque/fraude et décisions associées ;
- `../03-plateforme-transverse/106-analytics-reporting-mansa.md` : projections analytics et reporting, jamais source transactionnelle ;
- `../03-plateforme-transverse/91-observabilite-sre-resilience-incidents-continuite-mansa.md` : traces, SLO, incidents et continuité ;
- `../03-plateforme-transverse/112-capability-feature-control-center-mansa.md` : capabilities/gates qui déterminent ce qu’une surface peut exposer ;
- `44-1-extension-canonique-commerce-hub-catalogue-metier-booking-branding.md`, `44-2-extension-canonique-contenus-numeriques-marketplaces-affiliation-sourcing.md` et `44-3-extension-canonique-logistique-afrique-fulfillment-groupage-points-relais-last-mile.md` : spécialisations Commerce/Hub, marketplaces et fulfillment.

### Règle de précédence

Un canon de domaine peut détailler ses statuts, transitions, politiques et champs, mais il ne peut pas créer une seconde vérité concurrente pour un objet déjà possédé par un domaine du `44-4`. Toute exception réelle à la règle « une donnée métier = une source autoritative » exige une décision d’architecture explicite, la mise à jour du `44-4`, des contrats API/events, de la matrice d’ownership et des tests d’acceptation.

### Contrat minimal avant développement

Pour tout nouveau workflow cross-app, la conception doit identifier au minimum :

1. `aggregateId` / ID métier stable et domaine propriétaire ;
2. commande d’écriture autorisée et acteur/tenant ;
3. état avant/après et transition valide ;
4. clé d’idempotence et stratégie de déduplication ;
5. événement versionné produit (`eventId`, `schemaVersion`, `correlationId`, `causationId`) ;
6. consommateurs et read models/projections concernés ;
7. compensation/retry/reconciliation si provider externe ou transaction distribuée ;
8. règles RBAC/ABAC, masking et minimisation ;
9. freshness/cache policy pour les lectures ;
10. traces, métriques, audit et chemin Case Management en état `UNKNOWN` ou bloqué.

Une feature n’est pas considérée cross-app correctement conçue si l’un des fronts devient propriétaire implicite d’un stock, order, booking, payment, refund ou settlement.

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