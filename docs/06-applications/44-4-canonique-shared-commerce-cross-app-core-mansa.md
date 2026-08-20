# 44.4 — Canonique Shared Commerce & Cross-App Core MANSA

## Statut

**SPECIFIED / DOCUMENTED.** Ce document définit le contrat transverse entre MANSA Client, MANSA Pro/Commerce, Hub/Annuaire, MANSA Pay/TPE, Partner Portal, Control et les moteurs de réservation. Il complète notamment `42-application-client-mansa-architecture-navigation-fonctionnalites-securite-et-experience-utilisateur.md`, `44-application-commerce-mansa-gestion-entreprise-ventes-catalogue-stock-employes-paiements-et-reglements.md`, `44-1-extension-canonique-commerce-hub-catalogue-metier-booking-branding.md`, `44-2-extension-canonique-contenus-numeriques-marketplaces-affiliation-sourcing.md`, `44-3-extension-canonique-logistique-afrique-fulfillment-groupage-points-relais-last-mile.md`, `45-application-tpe-mansa-softpos-et-terminaux-android.md`, le canon Hub/Annuaire, les canons Payment/Ledger, Settlement/Reconciliation, Partner/Provider Registry, Promotions/CMS, Case Management et Architecture Constitution.

Ce document n’affirme pas que les services ci-dessous sont déjà implémentés. Toute mise en production exige preuve code, migrations, tests, observabilité, sécurité et validation de déploiement.

## 1. Principe fondamental : une donnée métier, une source autoritative

Aucune application front n’est propriétaire de la donnée métier. Les surfaces montrent des vues adaptées d’objets partagés et identifiés par des IDs stables.

- Identity/Organization : identité et organisation officielles.
- Partner Registry : partenaire/provider officiel, contrat, pays, capabilities et références externes.
- Catalog Service : `Product`, `Service`, `Package`, `Offer` et métadonnées commerciales officielles.
- Inventory Service : stock/capacité/availability officiels.
- Pricing/Promotion Engine : prix effectif, taxes, remises, eligibility et snapshots.
- Cart/Order Service : panier et commande officiels.
- Booking/Reservation Engine : réservation autoritative pour les verticales concernées.
- Payment/Ledger : état financier autoritatif ; aucune UI ne peut décider seule qu’une opération est `PAID`, `REFUNDED` ou `SETTLED`.
- Fulfillment/Delivery : exécution logistique autoritative.
- Settlement/Reconciliation : obligation partenaire, payable, settlement et rapprochement.
- Case/Dispute : support, litige et exception opérationnelle.

Hub, Client, Pro, Pay/TPE, Partner Portal et Control consomment ces domaines selon RBAC/ABAC, tenant, pays, finalité et besoin UX. Deux copies indépendantes d’un même produit, stock, order ou payment sont interdites.

## 2. Parcours cross-app canonique

Parcours de référence :

`Client -> Hub/Annuaire -> fiche commerce -> produit/service -> panier -> Order -> MANSA Pay -> confirmation`.

Une seule `Order` backend est créée. MANSA Client affiche montant, lignes, livraison/retrait, paiement, reçu, support et annulation/remboursement selon policy. MANSA Pro affiche cette même commande avec préparation, stock, fulfillment, paiement dû/reçu, commissions, taxes, settlement et litiges autorisés. Pay/TPE référence `orderId`, `bookingId` ou `invoiceId` ; il ne recrée jamais la commande. Control corrèle order, payment, refund, provider refs, settlement, fraud/risk signals, cases et audit. Hub reste une couche de découverte et de projection, jamais un second order store.

## 3. Catalogue unique, projections et recherche

Une publication depuis MANSA Pro/Commerce met à jour le Catalog Service. Hub/Annuaire et Client lisent le même objet ou une projection dérivée versionnée. Prix, stock et availability ne sont jamais maintenus manuellement dans plusieurs apps.

Le Search Index est une projection dérivée de Catalog, Business Directory, Travel, Accommodation et autres domaines indexables. Il n’est jamais source de vérité. Chaque projection conserve `sourceRevision`, `indexedAt`, `freshness`, et supporte reindex/recovery. Une recherche stale peut afficher un résultat indicatif, mais toute action engageante revalide côté source autoritative.

Hub supporte à la fois :
- recherche par business/marque/marketplace ;
- recherche directe par produit/service ;
- résultats de type business, product, service, accommodation, travel, activity et autres capabilities autorisées.

## 4. Inventaire et cohérence concurrente

Inventory Service gère stock, capacité, réservations/holds, expiration, restock, cancellation recovery et audit. Les opérations sont idempotentes. Selon le domaine, utiliser version/optimistic lock, verrou transactionnel ou mécanisme équivalent.

Exemple obligatoire : stock `5` -> commande confirmée et allocation réussie -> stock `4` -> événement -> projections Client/Hub/Pro mises à jour. Un double clic, retry ou webhook dupliqué ne peut jamais décrémenter deux fois.

Pour les réservations, un hold temporaire a `expiresAt`; l’expiration libère atomiquement la capacité. Aucun overbooking implicite n’est autorisé.

## 5. Order Orchestrator, OrderGroup et SupplierOrder

Le modèle supporte un panier UX consolidé et plusieurs obligations fournisseurs.

Entités minimales conceptuelles :
- `Cart` ;
- `OrderGroup` ;
- `Order`/`SupplierOrder` ;
- `OrderLine` ;
- `PaymentIntent`/`Payment` ;
- `Refund` ;
- `Fulfillment` ;
- `SettlementLine` ;
- `PromotionSnapshot` ;
- `ExternalProviderReference` ;
- `Booking`/`Reservation` lorsque pertinent.

Un panier contenant plusieurs vendeurs/providers peut produire un `OrderGroup` unique pour l’utilisateur et plusieurs `SupplierOrder`. Chaque sous-commande conserve seller, provider, pays, legal entity, fulfillment, payment, commission, refund et settlement. Une défaillance d’un fournisseur ne corrompt pas les autres ; partial success, partial cancellation et partial refund sont supportés.

## 6. Source/provider metadata et marketplaces externes

Chaque ligne/commande conserve les références nécessaires, par exemple : `source`, `sellerId`, `partnerId`, `providerType`, `providerOrderId`, `providerOfferId`, `paymentProvider`, `fulfillmentProvider`, `country`, `legalEntity`, `contractVersion` et `externalReferences`.

Pour Amazon, Alibaba, AliExpress ou tout futur marketplace, l’intégration est capability-driven et contract-driven. Exemples de capabilities : `CATALOG_READ`, `PRICE_READ`, `STOCK_READ`, `PRODUCT_SEARCH`, `CART`, `CHECKOUT`, `ORDER_CREATE`, `ORDER_CANCEL`, `ORDER_TRACKING`, `RETURNS`, `REFUNDS`.

Si le partenaire autorise seulement catalogue/prix/link-out, Hub peut afficher l’offre avec disclosure et redirection mais MANSA ne simule jamais un checkout interne. Si `ORDER_CREATE`/checkout sont réellement supportés et contractuellement autorisés, Order Orchestrator crée/synchronise la commande, mappe les statuts et traite webhooks/callbacks de manière idempotente.

Le vendeur/opérateur réel reste visible ; aucune UI MANSA ne doit masquer une responsabilité contractuelle ou logistique réelle.

## 7. Hébergement / Airbnb-like / Travel

Un logement, hôtel ou location courte durée peut être découvert dans Hub/Annuaire, mais la réservation autoritative appartient à Accommodation/Travel Booking Engine. Paiement via MANSA Pay si capability disponible ; confirmation et billet/voucher dans Client/Mansa Pass ; host/agence voit la même réservation dans Partner/Merchant workspace ; Control corrèle booking/payment/provider/settlement/case.

Même principe pour bus, train, avion, activités et autres verticales : Hub découvre, Booking Engine réserve, Pay finance, Partner Portal opère la part partenaire, Control supervise.

## 8. State machines séparées

Chaque domaine possède son lifecycle. Ne jamais fusionner les statuts.

Order peut utiliser conceptuellement `CREATED`, `AWAITING_PAYMENT`, `PAID`, `ACCEPTED`, `IN_FULFILLMENT`, `COMPLETED`, `CANCELLED`, `FAILED`, `UNKNOWN`.

Payment peut utiliser `CREATED`, `REQUIRES_ACTION`, `AUTHORIZED`, `CAPTURED`, `FAILED`, `CANCELLED`, `UNKNOWN`.

Refund peut utiliser `REQUESTED`, `APPROVED`, `PROCESSING`, `SUCCEEDED`, `FAILED`, `UNKNOWN`.

Fulfillment peut utiliser `PENDING`, `READY`, `PICKED_UP`, `IN_TRANSIT`, `DELIVERED`, `FAILED`, `RETURNING`, `RETURNED`.

Settlement possède son propre lifecycle défini par le canon Settlement/Reconciliation. Booking possède son lifecycle propre défini dans les canons booking/travel.

`PAID` ne signifie pas `DELIVERED`. `DELIVERED` ne signifie pas `SETTLED`. Une transition cross-domain est déclenchée uniquement par une commande ou un événement validé venant de la source autoritative.

## 9. Event-driven sync

Les apps ne s’appellent pas directement entre elles pour maintenir des copies. Les domaines publient des événements versionnés, avec `eventId`, `eventType`, `schemaVersion`, `aggregateId`, `aggregateType`, `occurredAt`, `correlationId`, `causationId`, tenant/org/pays et métadonnées minimales.

Événements conceptuels minimum : `PRODUCT_CREATED`, `PRODUCT_UPDATED`, `PRICE_CHANGED`, `STOCK_CHANGED`, `ORDER_CREATED`, `ORDER_ACCEPTED`, `ORDER_READY`, `PAYMENT_COMPLETED`, `PAYMENT_FAILED`, `ORDER_CANCELLED`, `REFUND_COMPLETED`, `DELIVERY_STARTED`, `DELIVERY_COMPLETED`, `BOOKING_CONFIRMED`, `PROMOTION_ACTIVATED`, `PROMOTION_EXPIRED`.

Les producteurs utilisent outbox ou mécanisme équivalent lorsque cohérence DB+event l’exige. Les consommateurs sont idempotents et supportent replay, doublon, délai, ordre non garanti, inbox/dedup et DLQ/recovery.

Exemple `PAYMENT_COMPLETED` : Payment/Ledger confirme l’état financier ; Order applique sa transition si autorisée ; Client reçoit confirmation ; Merchant voit le paiement ; Notification Engine route le message ; Loyalty attribue si eligible ; Analytics consomme ; Settlement calcule le payable ; Fraud/Risk enrichit les signaux ; Audit conserve la trace. Aucun consumer ne recrée une transaction financière concurrente.

## 10. Idempotency et transactions distribuées

Doivent être idempotents : create order, reserve/release stock, initiate/authorize/capture payment, refund, cancel, fulfill, settle, webhooks/provider callbacks et actions sensibles Partner Portal.

Chaque commande supporte une clé d’idempotence ou identifiant métier stable. Les callbacks externes sont dédupliqués via provider/event reference et état courant.

Aucune transaction DB unique n’est supposée possible entre MANSA et des providers externes. Utiliser saga/orchestration/compensation, states `PENDING`/`UNKNOWN`, retries bornés, reconciliation et Case Management. Une indisponibilité provider après paiement ne donne jamais lieu à une fausse confirmation.

## 11. Pricing, promotions et snapshots économiques

Chaque commande/réservation capture un snapshot historique : prix unitaire, quantités, taxes, remise/promotion, frais, shipping, FX si applicable, commission MANSA, partner share et règle/version appliquée. Un changement futur de prix ou commission ne modifie jamais rétroactivement l’historique.

Les promotions approuvées via Partner Portal/Control sont évaluées par Pricing/Promotion Engine. Hub, Client et Merchant affichent la même eligibility et le même discount effectif. Une promotion sponsorisée/centrale ne peut pas être réécrite localement par une app front.

## 12. Fulfillment, livraison, retour et litige

Fulfillment abstrait au minimum `PICKUP`, `MERCHANT_DELIVERY`, `PARTNER_DELIVERY`, `EXTERNAL_MARKETPLACE_FULFILLMENT`, `DIGITAL_DELIVERY`, `TRAVEL_TICKET`. Chaque type expose capabilities, provider refs et lifecycle.

Flow retour/remboursement canonique : demande client -> policy/Order/Dispute -> décision merchant/provider si applicable -> Refund via Payment/Ledger -> inventory/restock si applicable -> settlement adjustment -> notifications -> audit. Aucun remboursement “visuel” ne peut exister sans état financier autoritatif.

## 13. Avis vérifiés

Hub peut accepter un avis `VERIFIED_PURCHASE`/`VERIFIED_BOOKING` uniquement si une commande/réservation éligible existe. L’avis référence l’ID métier sans exposer les détails financiers. Anti-abuse, moderation, droit de réponse partenaire, suppression/appeal et policy pays s’appliquent.

## 14. Offline et réseaux faibles

MANSA Pro peut autoriser certaines opérations offline via file locale signée/isolée et synchronisation ultérieure. Une action offline ne peut jamais inventer un paiement final ni garantir un stock global non vérifié. Les conflits utilisent version/revision et policy explicite. Les reçus/billets déjà confirmés peuvent être lus offline quand cela est sûr.

Le mode offline doit afficher clairement `EN ATTENTE DE SYNCHRONISATION` ou équivalent lorsqu’une vérité serveur n’est pas disponible.

## 15. Notifications et deep links

Notification Engine consomme les événements métier autoritatifs. Templates, préférences et canaux sont centralisés ; les apps n’implémentent pas chacune leur propre logique concurrente.

Deep links utilisent des IDs stables : Hub -> Client checkout ; Merchant -> order detail ; Control -> order/payment/case ; Partner Portal -> request/campaign/order/booking. Toute résolution est autorisée côté serveur ; un lien invalide ou non autorisé ne révèle pas l’existence de la ressource.

## 16. Universal history et receipts

Client peut présenter un historique consolidé commandes, réservations et paiements, mais chaque entrée garde `sourceDomain`, `sourceId`, provider et statut autoritatif. Merchant voit uniquement son périmètre. Control peut effectuer une recherche transverse selon rôle, finalité, pays et masking.

Le reçu n’est jamais la source du paiement : il est généré à partir des états financiers et pricing snapshots validés.

## 17. Partner Portal et services État/utilities

Partner Portal permet au partenaire de consulter/agir uniquement sur ses orders, bookings, promotions, services, documents et settlements. Une action produit une commande métier ou événement vers le core ; le portail n’écrit jamais directement une copie locale de la donnée source.

Même philosophie pour État, eau, électricité et services institutionnels : Hub/Services découvre ; Client initie ; le service/provider engine possède l’état métier ; Pay/Ledger possède l’état financier ; Partner Portal gère la part partenaire ; Control supervise et audite.

## 18. Data ownership matrix

| Domaine | Source autoritative | Écritures principales | Lecteurs principaux |
|---|---|---|---|
| Identity | Identity | onboarding/identity workflows | toutes surfaces autorisées |
| Organization | Organization | admins org / Control | Pro, Portal, Control |
| Partner | Partner Registry | Partner Ops/Control | connectors, Portal, Control |
| Catalog | Catalog Service | Pro/Partner command APIs | Hub, Client, Search, Control |
| Inventory | Inventory Service | Pro/Provider/Order allocation | Hub, Client, Pro, Control |
| Pricing | Pricing Engine | config/contract/promotion workflows | Order, Booking, Hub, Client |
| Cart | Cart Service | Client commands | Client, Order |
| Order | Order Service | Order Orchestrator | Client, Pro, Pay, Control, Portal |
| Booking | Booking Engine | booking commands/providers | Client, Pro/Portal, Pay, Control |
| Payment/Ledger | Payment/Ledger | payment rails/ledger commands | Client, Pro, Control, Settlement |
| Settlement | Settlement Engine | settlement/reconciliation | Partner, Pro, Control, Finance |
| Loyalty | Loyalty Engine | rules/events | Client, Control |
| Promotion | Promotion Engine | approved workflow | Hub, Client, Pro, Pricing |
| Notification | Communication Engine | event consumers/preferences | Client, Pro, Portal, Control |
| Case/Dispute | Case Management | support/risk/ops | Client/Partner/Control selon scope |
| Review | Review Service | verified review workflow | Hub, Pro/Partner, Control |
| Analytics | Analytics projections | events/ETL | Control/Partner dashboards selon scope |

## 19. API contracts et backward compatibility

Les fronts et connectors utilisent APIs/contracts versionnés. Aucun front ne lit directement les tables d’un autre domaine. Les shared-types/schema-registry peuvent être utilisés pour les contrats stables, mais ne doivent pas créer un monolithe de couplage.

Toute évolution breaking doit avoir stratégie de compatibilité, version de schema/event, dépréciation et migration. Les providers externes utilisent adapters anti-corruption pour mapper leurs statuts/IDs sans contaminer le modèle interne.

## 20. Cache et freshness

Catalog/business/search peuvent être cachés selon TTL et invalidation événementielle. Inventory, payment, order final state et réservation engageante exigent une revalidation autoritative selon policy. La UI peut afficher `syncing`, `last updated` ou équivalent lorsqu’une projection n’est pas fraîche.

Une valeur cache/search ne peut jamais écraser la source autoritative.

## 21. Sécurité et privacy

Règles minimales : least privilege, isolation tenant/org, RBAC/ABAC server-side, field-level masking, purpose limitation, no cross-merchant customer leakage, no secrets/provider credentials dans les clients, anti-IDOR, audit des lectures sensibles, rate limits, signed webhooks, replay protection et rotation des secrets.

Le commerçant ne reçoit que les données client nécessaires à la commande/réservation. Control n’affiche que les données nécessaires au rôle. Analytics et avis n’exposent pas les détails financiers ou PII inutiles.

## 22. Observabilité

Chaque workflow transverse conserve `correlationId` et références métier. Les dashboards/alerts suivent au minimum : latency, success/failure/unknown, retries, duplicate events, DLQ, stuck orders/bookings, provider callback lag, inventory conflicts, reconciliation breaks, payment/order mismatch et settlement mismatch.

Une timeline opérationnelle Control doit pouvoir corréler `OrderGroup -> SupplierOrder -> Payment -> Fulfillment -> Refund -> Settlement -> Case` sans modifier les données sources.

## 23. UX consistency

Un même `orderId` peut être rendu différemment selon l’app, mais les statuts critiques gardent un vocabulaire cohérent et un mapping central. L’UX Client reste simple ; MANSA Pro masque les concepts internes inutiles ; Control expose le niveau opérationnel nécessaire ; Partner Portal expose seulement le scope partenaire.

## 24. Critères d’acceptation obligatoires

1. Merchant crée un produit une seule fois ; Hub/Client le voient sans resaisie.
2. Modification prix/catalogue se propage par revision/event ; ancienne projection n’écrase pas la nouvelle.
3. Stock 5 + une allocation confirmée -> 4 partout.
4. Duplicate payment webhook n’entraîne ni double fulfillment ni double ledger effect.
5. Client et Merchant voient le même `orderId` avec vues adaptées.
6. Pay/TPE référence la même order/booking ; il ne crée pas une commande parallèle.
7. Control corrèle order, payment, refund, fulfillment et settlement.
8. Panier multi-seller -> une UX groupée + supplier orders séparés.
9. Échec d’un fournisseur -> état partiel sans corruption des autres.
10. Marketplace catalog-only -> checkout MANSA interdit ; link-out/disclosure seulement.
11. Marketplace full-order -> mapping create/status/cancel/return/tracking idempotent.
12. Hébergement découvert dans Hub -> même booking visible Client, host/Portal, Pay et Control.
13. Avis vérifié impossible sans order/booking éligible.
14. Search index stale ne remplace jamais Catalog/Inventory truth.
15. Offline Pro ne fabrique jamais `PAID` ni une confirmation stock non vérifiée.
16. Refund réussi met à jour Payment/Order/Settlement et restock selon policy.
17. Cross-tenant access est refusé côté serveur.
18. Event rejoué plusieurs fois reste sans effet dupliqué.
19. Provider `UNKNOWN` déclenche retry/reconciliation/case plutôt qu’une fausse réussite.
20. Promotion centrale affiche la même eligibility/discount dans Hub, Client et Pro.

## 25. Production readiness gates

Pour passer de **SPECIFIED/DOCUMENTED** à **PARTIAL/IMPLEMENTED**, fournir preuves : code/migrations, contrats API/events, idempotency tests, concurrency tests stock/booking, payment/order invariants, provider sandbox tests, cross-tenant security tests, observability dashboards, DLQ/replay, reconciliation, rollback, runbooks et CI verte.

Pour déclarer **IMPLEMENTED**, les chemins critiques doivent être présents dans les applications et services concernés avec tests vérifiables. Pour déclarer **DEPLOYMENT_VERIFICATION_REQUIRED**, le code doit être poussé mais l’environnement réel, secrets, migrations, providers, webhooks, observabilité ou smoke tests production restent à confirmer.

## Décision canonique

MANSA est une plateforme à domaines partagés, pas une collection d’applications qui recopient leurs données. Client, Pro, Hub, Pay/TPE, Partner Portal et Control sont des surfaces différentes sur des sources métier autoritatives communes. Toute nouvelle intégration doit respecter cette règle avant d’être exposée en production.