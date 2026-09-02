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
> - `102-mansa-pro-business-alerts-approvals-incidents-retail-controls-canonique.md` pour le Business Cockpit, alertes/actions, manager override, incidents, contrôle retail/RFID, opérations magasin, KDS/workflows, kiosques, reçus/campagnes et QR sous MANSA Pro ;
> - `44-4-canonique-shared-commerce-cross-app-core-mansa.md` pour la source autoritative unique, le catalogue/stock/order/booking/payment partagés, l’Order Orchestrator, les événements cross-app, l’idempotence, le multi-seller/provider, les marketplaces externes, les promotions, fulfillment, refunds, Partner Portal et la cohérence Client/Pro/Hub/Pay/Control ;
> - `75a-integration-recus-facturation-communications-mansa-pro.md` pour les bindings MANSA Pro vers reçus, facturation et communications partagés ;
> - `75b-integration-site-web-canaux-numeriques-connecteurs-mansa-pro.md` pour l’intégration d’un site/e-commerce existant, API/SDK/widgets, webhooks, connecteurs, imports/exports et canaux externes sans obligation d’utiliser le mini-site MANSA ;
> - `78-site-web-public-mansa.md` reste le cahier fonctionnel détaillé du site public, mais ses anciens libellés `Application Client/Commerce/Agent/TPE`, `Admin Lite`, `Portail Commerce` ou équivalents doivent être interprétés selon la cartographie ci-dessous et ne recréent aucun produit autonome ;
> - `80-architecture-technique-finale-mansa.md` reste une spécification technique utile pour les services, le ledger, les événements, la sécurité, l’observabilité, la résilience, le multi-pays et l’infrastructure, mais sa liste historique d’applications/back-offices et son modèle « Super Admin » ne définissent plus la taxonomie produit ni la structure d’administration courante.

## Cartographie courante

- `MANSA` (`mansa.client`) : produit client ; Jeunes/Ados/famille, Crypto et Invest sont des espaces/modules internes lorsqu’ils sont activés, pas des applications séparées par défaut ;
- `MANSA Pro` (`mansa.pro`) : produit professionnel unique, incluant les espaces adaptatifs Indépendant, Commerce/POS, Business et Agent lorsqu’un entitlement effectif l’autorise ; `Business` n’est jamais un produit autonome ;
- `MANSA Pay` (`mansa.pay`) : acceptation/paiement sur TPE Android, SmartPOS, POS paiement, SoftPOS, Tap to Pay, NFC, QR, checkout et terminaux dédiés ; il ne duplique pas l’OS business de MANSA Pro ;
- `MANSA Hub` (`mansa.hub`) : découverte, recherche locale, annuaire, réservation, proximité, promotions et marketplace locale ;
- `MANSA Control` (`mansa.control`) : unique cockpit interne d’administration, configuration, supervision, sécurité, finance, fraude, support, data, opérations et gouvernance ;
- `MANSA Services` (`mansa.services`) : portail web unique multi-espace Gouvernement/Institutions/Banques/Écoles/Entreprises/Développeurs/Partenaires pour les workflows externes autorisés ;
- site public `MANSA` (`mansa.public-web`) : surface publique de marque, acquisition, information, support public, statut et orientation vers les produits ci-dessus.

## Règle de présentation du site public et des contenus marketing

Le site public, les pages de support, les campagnes, les stores et toute communication externe doivent utiliser la taxonomie canonique ci-dessus. Les catégories métier peuvent rester visibles pour aider l’utilisateur à s’orienter, mais elles ne doivent pas être présentées comme de nouvelles applications.

Mapping obligatoire des anciens libellés :

- `Application Client` → `MANSA` ;
- `Application Commerce`, `Application Commerçant`, `Portail Web Commerce` → `MANSA Pro`, espace Commerce/POS ou Business selon le besoin ;
- `Application Agent` → `MANSA Pro`, espace Agent ;
- `Application TPE`, `TPE Mansa`, `Mansa TPE` → `MANSA Pay` pour l’acceptation/paiement, avec fonctions de gestion métier dans MANSA Pro ;
- `Admin Lite`, `Portail Admin Web`, consoles Finance/Fraude/Data/Security/Support → `MANSA Control` selon workspace et permissions ;
- anciens portails Entreprises/Employeurs → `MANSA Pro Business` pour l’OS interne de l’entreprise et `MANSA Services Entreprises` uniquement pour les workflows externes/partenaires ;
- portails Éducation/Institutions/Développeurs/Partenaires → espaces de `MANSA Services` ;
- `Mansa Crypto`, `Mansa Invest`, `Mansa Jeunes` → modules/espaces internes de `MANSA` par défaut.

En conséquence, une page publique peut conserver des entrées de navigation comme « Commerçants », « Agents », « TPE », « Entreprises », « Éducation » ou « Institutions » pour le SEO et la compréhension, mais les CTA doivent orienter vers le bon produit canonique. La page de téléchargement ne doit jamais proposer `Application Commerce`, `Application Agent`, `Admin Lite` ou une ancienne app autonome comme si elles étaient encore des produits distincts.

Les tarifs publics doivent suivre la même règle : un tarif peut être segmenté par usage (`commerce`, `agent`, `TPE`, `business`, etc.), mais le segment ne devient pas un `productId`. Les prix, disponibilités, pays, plans, entitlements et promotions affichés publiquement doivent provenir des configurations approuvées et administrées via MANSA Control, avec date d’effet et source vérifiable.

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

## Règle d’interprétation de l’architecture technique 80

Le document `80-architecture-technique-finale-mansa.md` est conservé comme référence d’architecture **technique** et de résilience. Son contenu sur API Gateway, services métier, Event Bus, Schema Registry, DLQ, idempotence, ledger double entrée, bases isolées, sécurité Zero Trust, HSM, CI/CD, observabilité, SLI/SLO, haute disponibilité, PRA/RTO/RPO et multi-pays reste applicable lorsqu’il ne contredit pas un canon plus récent.

En revanche, sa section historique « Applications concernées » et ses formulations d’administration sont `SUPERSEDED_FOR_PRODUCT_TAXONOMY_AND_CONTROL_OWNERSHIP` :

- `Application Client` se lit `MANSA` ;
- `Application Commerce` et `Portail Commerçant` se lisent comme surfaces de `MANSA Pro` ;
- `Application Agent` se lit comme workspace Agent de `MANSA Pro` ;
- `Application TPE` se lit comme surface/capacité de `MANSA Pay` ;
- `Application Admin Lite`, `Portail Admin Web`, `Back-office Finance`, `Back-office Fraude`, `Back-office Data` et autres consoles internes se lisent comme surfaces/workspaces de `MANSA Control` ;
- `Portail Développeurs`, `Portail Entreprises`, `Portail Éducation` et `Portail Institutions` se lisent selon `MANSA Services`, avec la séparation Pro Business vs Services Entreprises déjà définie ;
- le `Site Public` se lit `mansa.public-web`.

Les noms techniques `Merchant Service`, `Agent Service`, `TPE Service`, `Fraud Service`, etc. peuvent rester des **bounded contexts/services backend** lorsqu’ils sont justifiés par la responsabilité technique ; leur nom ne crée pas un produit front séparé. De même, la séparation microservice n’implique jamais une duplication du ledger, du pricing, des entitlements, du RBAC/ABAC, de l’identité organisationnelle ou des moteurs de configuration.

La section « Administration centrale / Super Admin » de 80 doit être interprétée comme une vue technique historique de capacités aujourd’hui gouvernées par `MANSA Control`. Les changements de pays, capacités, providers, pricing/commissions, limites, feature flags, organisations, releases, incidents, appareils/fleet et politiques doivent suivre le modèle Control canonique, ses scopes, maker-checker, audit immuable, effective-policy viewer, simulation/impact preview, rollout et règles de priorité.

## Règle legacy

Les fichiers historiques `43 Application Agent`, `44/75 Application Commerce/Commerçant`, `45/76 TPE`, `46 Admin Lite`, `49 Admin Web`, `78 Site Web Public` lorsqu’il utilise ses anciens noms, les anciennes consoles internes et les anciens portails sectoriels restent des **spécifications fonctionnelles utiles**, mais ils ne définissent plus des produits autonomes lorsqu’ils contredisent la cartographie 92.

Les documents historiques `70-architecture-globale-finale-cartographie-complete-ecosysteme-mansa.md`, `80-architecture-technique-finale-mansa.md`, `82-referentiel-final-et-matrice-globale-mansa.md` et `../00-fondations/01-carte-complete-des-produits-et-modules.md` sont `SUPERSEDED_FOR_PRODUCT_TAXONOMY` pour toute liste d’apps, de surfaces ou de consoles qui contredit les canons courants. Conserver leurs briques architecturales et fonctionnelles utiles, mais ne jamais utiliser leurs listes historiques comme cartographie produit actuelle.

## Règles de développement

Avant de créer une app, un portail ou une console, vérifier si le besoin est déjà :

1. une surface d’un produit existant ;
2. un workspace interne ;
3. un module métier/backend partagé ;
4. une capacité pilotée par Capability/Entitlement/Pricing plutôt qu’un nouveau produit.

Avant de créer une base, table, projection ou modèle métier, vérifier également si le domaine possède déjà une source autoritative dans le canon `44-4`. Une projection UI, search index, cache ou read model ne devient jamais une nouvelle source de vérité.

Aucun renommage commercial ne doit modifier les `productId`, IDs métier, contrats API, références ledger, permissions ou analytics historiques. Aucun ancien nom (`Application Agent`, `Application TPE`, `Admin Lite`, portail sectoriel, console Finance/Fraude/Data/Security/Support) ne justifie à lui seul la création d’un produit, d’un ledger ou d’un moteur commercial parallèle.