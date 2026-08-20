# MANSA — Suivi universel, commandes, réservations, cartes et fulfilment

## Statut

`SPECIFIED / DOCUMENTED`

Ce document définit le moteur transversal de suivi MANSA. Il ne doit pas être interprété comme une preuve d’implémentation ou de déploiement.

## 1. Objectif

MANSA doit fournir un centre de suivi universel pour toute opération qui continue après la création, le paiement ou la réservation : carte physique, commande Hub/commerce/marketplace, livraison, colis, réservation bus/train/avion, hôtel/hébergement, location, Mansa Pass, documents physiques, SIM/eSIM lorsqu’un fulfilment existe, retours, remboursements, SAV et certains dossiers administratifs lorsque leur fournisseur expose un cycle de traitement.

Le principe est : une référence MANSA stable, une timeline unifiée, une source autoritative par domaine et aucune position/statut inventé.

## 2. Surfaces

### MANSA Client
- espace `Mes suivis` ;
- accès depuis la transaction, commande, réservation, carte, billet, dossier ou notification concernée ;
- recherche par référence MANSA, référence partenaire, numéro de commande/réservation autorisé ou scan QR ;
- timeline, ETA, actions disponibles, support et preuve de livraison lorsque pertinente.

### MANSA Pro
Le commerçant/agent/professionnel voit uniquement les fulfilments de son organisation : préparation, remise transporteur, retrait magasin, livraison, annulation, retour et incidents selon ses capabilities.

### MANSA Hub
Hub affiche le suivi des commandes/réservations initiées depuis ses catalogues et fiches, sans créer une copie indépendante de l’état.

### MANSA Services
Transporteurs, hôtels, banques, fabricants de cartes, logisticiens et autres partenaires mettent à jour les éléments autorisés via API/webhooks ou workspace partenaire. Ils ne peuvent modifier que leurs objets et transitions autorisées.

### MANSA Control
Control fournit recherche transverse, timeline technique, provider references, erreurs, SLA, incidents, reconciliation, support/cases, audit et actions contrôlées.

## 3. Références

Chaque objet suivi reçoit un identifiant interne immuable et une référence client lisible, par exemple `MNS-CARD-8F42K9`. Une ou plusieurs `ExternalTrackingReference` peuvent être associées sans remplacer l’identifiant MANSA.

Ne jamais exposer un identifiant interne sensible lorsque la référence publique suffit. Les références publiques doivent être non prédictibles et protégées contre l’énumération.

## 4. Modèle conceptuel

- `TrackingCase`
- `TrackingSubject` : CARD_ORDER, COMMERCE_ORDER, MARKETPLACE_ORDER, SHIPMENT, BUS_BOOKING, RAIL_BOOKING, FLIGHT_BOOKING, ACCOMMODATION_BOOKING, RENTAL, PASS, DOCUMENT, REFUND, RETURN, SERVICE_CASE, OTHER
- `TrackingEvent`
- `TrackingStatus`
- `TrackingProvider`
- `ExternalTrackingReference`
- `Shipment`
- `Fulfilment`
- `ETA`
- `TrackingLocation` lorsqu’une source autorisée existe
- `DeliveryProof`
- `TrackingShareToken`
- `TrackingSubscription`
- `TrackingException`

Les objets Order, Booking, CardOrder, Payment, Refund, Delivery et Case restent autoritatifs dans leurs domaines. Tracking agrège/projette leurs événements ; il ne devient pas un second ledger ni un second Order Service.

## 5. Timelines par vertical

Les statuts ne doivent pas être forcés dans une machine d’état universelle unique. Chaque vertical possède son mapping canonique vers une timeline client.

### Carte physique
`ORDER_CONFIRMED -> PERSONALIZATION/FABRICATION -> READY_TO_SHIP -> SHIPPED -> IN_TRANSIT -> OUT_FOR_DELIVERY/PICKUP_READY -> DELIVERED -> ACTIVATION_PENDING/ACTIVE`

Les étapes exactes dépendent du fabricant, de l’émetteur et du transporteur. Si une étape n’est pas disponible, elle n’est pas simulée.

### Commerce / marketplace
`ORDER_RECEIVED -> ACCEPTED -> PREPARING -> SHIPPED/READY_FOR_PICKUP -> IN_TRANSIT -> OUT_FOR_DELIVERY -> DELIVERED`

Branches : `CANCELLED`, `DELIVERY_FAILED`, `RETURN_REQUESTED`, `RETURN_IN_TRANSIT`, `RETURNED`, `REFUND_PENDING`, `REFUNDED`, `PARTIAL_REFUND`, `UNKNOWN`.

### Bus / transport
`RESERVATION_CONFIRMED -> PAYMENT_CONFIRMED -> TICKET_ISSUED -> CHECKIN/BOARDING_AVAILABLE -> BOARDED -> DEPARTED -> IN_TRIP -> ARRIVED` lorsque les données existent.

Afficher compagnie, gare/terminal, siège, classe, QR/billet, heure, quai/porte et retard uniquement si les sources sont fiables.

### Hôtel / hébergement
`REQUESTED` si applicable, `CONFIRMED -> CHECKIN_AVAILABLE -> STAY_IN_PROGRESS -> CHECKOUT/COMPLETED`, avec `CANCELLED`, `NO_SHOW`, `MODIFIED`, `REFUND_PENDING`, `REFUNDED` selon provider.

### Remboursement / retour
Le client doit pouvoir suivre une demande financière sans confondre acceptation commerciale et remboursement financier : `REQUESTED -> UNDER_REVIEW -> APPROVED/REJECTED -> REFUND_INITIATED -> REFUND_PROCESSING -> REFUNDED/FAILED/UNKNOWN`.

## 6. Provenance et vérité

Chaque `TrackingEvent` conserve :
- source (`MANSA_DOMAIN`, `PARTNER_API`, `PARTNER_WEBHOOK`, `PARTNER_PORTAL`, `OPERATOR`, `DEVICE`, etc.) ;
- provider et external reference ;
- timestamp événement et timestamp réception ;
- pays/legal entity ;
- niveau de confiance/freshness lorsque nécessaire ;
- correlationId/causationId ;
- payload brut chiffré ou référence d’archive lorsque légalement et techniquement nécessaire ;
- version de mapping.

MANSA ne doit jamais inventer une position, un retard, une ETA, un quai, une disponibilité ou un statut. Si le provider ne fournit qu’un statut, MANSA affiche le statut. Une carte temps réel n’est affichée que si une donnée de localisation fiable et contractuellement autorisée existe.

## 7. Tracking Provider Adapter

Interface abstraite par provider/capability :
- `getTracking(reference)` ;
- `subscribeWebhook()` lorsque supporté ;
- `getShipment()` ;
- `getETA()` ;
- `getLocation()` uniquement si capability ;
- `requestRedelivery()` ;
- `selectPickupPoint()` ;
- `cancel()` ;
- `getProofOfDelivery()` ;
- `openProviderSupport()`.

Les apps clientes ne connaissent jamais directement les secrets/API providers.

Capabilities possibles : `STATUS`, `EVENT_HISTORY`, `ETA`, `LIVE_LOCATION`, `PROOF_OF_DELIVERY`, `REDIRECT`, `PICKUP_POINT`, `RESCHEDULE`, `CANCEL`, `RETURN`, `SUPPORT`, `WEBHOOKS`.

## 8. Ingestion et synchronisation

Priorité : webhook signé > polling API contrôlé > mise à jour Partner Portal autorisée > import contrôlé pour partenaires sans API.

Exigences : signature webhook, replay protection, idempotency, event deduplication, out-of-order handling, versioned schemas, retry/backoff, dead-letter/recovery, provider rate limits, circuit breaker, stale detection et reconciliation périodique.

Un événement ancien reçu après un événement récent ne doit pas faire régresser naïvement le statut.

## 9. UX Client

`Mes suivis` regroupe les éléments actifs et récents avec filtres : Tout, Commandes, Cartes, Voyages, Hébergements, Retours/Remboursements, Autres.

Une fiche affiche au minimum :
- titre et fournisseur/opérateur réel ;
- référence MANSA ;
- référence partenaire si utile ;
- état courant ;
- timeline ;
- dernière mise à jour ;
- ETA/fenêtre estimée si fiable ;
- origine/destination ou point de retrait lorsque pertinent ;
- actions contextuelles ;
- accès reçu/billet/QR ;
- support/signaler un problème.

Les informations sensibles de localisation ne doivent pas être affichées inutilement.

## 10. Recherche universelle

Recherche serveur par référence publique MANSA ou référence partenaire autorisée. QR/deep link peut ouvrir directement le suivi. Protection contre brute force/énumération : références non séquentielles, rate limiting, auth lorsque nécessaire, contrôle ownership/entitlement côté serveur et réponse générique en cas d’accès interdit.

## 11. Notifications

Tracking émet des événements vers le Communication/Notification Center :
- carte expédiée ;
- commande prête ;
- colis en livraison ;
- livraison échouée ;
- billet émis ;
- embarquement/check-in ouvert ;
- départ proche ;
- retard ou changement fiable ;
- arrivée ;
- retour reçu ;
- remboursement initié/terminé ;
- action requise.

Préférences utilisateur, quiet hours, priorité, anti-spam/dedup et canaux configurables. Les alertes critiques liées à une action nécessaire suivent les règles réglementaires et contractuelles applicables.

## 12. Jini

Jini peut répondre à `Où est ma carte ?`, `Où est ma commande ?`, `Quand part mon bus ?` ou `Mon remboursement en est où ?` en interrogeant Tracking et les domaines autoritatifs. Jini ne fabrique jamais un statut ou une ETA et indique lorsque l’information partenaire est indisponible ou ancienne.

Toute action sensible demandée via Jini (annuler, reprogrammer, changer adresse, retour) passe par le workflow métier normal avec authentification/confirmation requise.

## 13. Live Activities / surfaces système

Lorsque la plateforme et le cas d’usage le justifient : Live Activities / notifications persistantes, Dynamic Island/équivalent, complications/widgets très limités et Apple/Google Wallet pour billets/passes. Ne jamais exposer solde, adresse complète ou PII sur écran verrouillé sans politique explicite et réglage utilisateur.

## 14. Partage temporaire

L’utilisateur peut partager un suivi si la policy du vertical l’autorise. Utiliser un token opaque, scoped, read-only, avec expiration et révocation. Masquer PII/adresse/numéro de téléphone et ne jamais donner accès au compte MANSA.

## 15. Livraison et preuve

Selon provider : photo, signature, OTP/PIN de remise, nom du point relais ou preuve partenaire. Stocker uniquement les éléments nécessaires avec durée de conservation et accès restreints. Une preuve de livraison ne remplace pas automatiquement la résolution d’un litige.

## 16. Actions de livraison

Si capability provider : reprogrammation, changement point relais, instructions, redirection, annulation avant seuil, retour. Toujours afficher éventuels frais, contraintes et caractère définitif avant confirmation. Une action est `PENDING` tant que le provider ne l’a pas confirmée.

## 17. Exceptions et support proactif

Créer des `TrackingException` : `STALE`, `DELAYED`, `DELIVERY_FAILED`, `PROVIDER_UNAVAILABLE`, `STATUS_CONFLICT`, `LOST_SUSPECTED`, `CUSTOMS_HOLD`, `CANCELLED_BY_PROVIDER`, `UNKNOWN`.

Règles configurables peuvent ouvrir automatiquement un Case MANSA, alerter Support/Partner Ops ou demander une action au partenaire. Le client voit un message utile sans détails techniques internes.

## 18. ETA

Conserver `etaSource`, `estimatedAt`, intervalle plutôt qu’une fausse heure précise, confidence/freshness lorsque disponible. Ne pas remplacer l’ETA provider par une prédiction interne opaque. Un futur modèle MANSA peut produire une estimation secondaire clairement étiquetée et auditée, jamais présentée comme garantie.

## 19. Offline / réseau faible

Le dernier suivi connu peut être consulté offline avec `Dernière mise à jour : ...`. Billets/QR autorisés peuvent rester accessibles offline. Les actions modifiant un fulfilment ne sont jamais présentées comme confirmées avant synchronisation serveur/provider.

## 20. Multi-pays / multi-devises / fuseaux

Dates affichées dans le fuseau pertinent avec indication claire lors d’un voyage transfrontalier. Provider eligibility, localisation, conservation, données transfrontalières et capabilities sont contrôlés par Country/Legal Entity/Capability Engines. Tracking ne convertit pas de prix : il référence les snapshots Order/Booking/Payment.

## 21. Sécurité et confidentialité

- RBAC/ABAC et ownership sur toutes les lectures/actions ;
- tenant isolation ;
- secrets providers dans Vault/Secret Manager, jamais dans app/client ;
- chiffrement en transit/au repos ;
- webhook signatures et anti-replay ;
- rate limiting ;
- audit des actions opérateur ;
- minimisation des données de localisation ;
- rétention par type de donnée ;
- URLs de partage expirables ;
- pas d’adresse exacte dans analytics ;
- pièces/preuves scannées et accès restreints.

## 22. Observabilité

Mesurer : webhook latency, polling latency, freshness, stale cases, provider availability, mapping failures, duplicate/out-of-order events, unknown statuses, delivery success/failure, ETA accuracy lorsque mesurable, support cases, refund tracking duration et SLA par provider/pays.

Control doit pouvoir identifier un provider dont les données sont devenues obsolètes avant que des milliers de clients voient un mauvais suivi.

## 23. Analytics et qualité provider

Les données agrégées peuvent alimenter Provider Health : taux de livraison, retards, annulations, tracking freshness, échecs, support SLA, retours et qualité des webhooks. Le score doit rester explicable et ne doit pas être l’unique base d’une décision critique.

## 24. Anti-fraude

Signaux possibles : répétition d’échecs de livraison, changement d’adresse anormal, nombreuses demandes de retour, preuves contradictoires, token partagé abusé, scans QR impossibles, provider/operator anomalies. Ces signaux alimentent Fraud/Risk sans bloquer automatiquement un utilisateur sur un signal isolé.

## 25. Reconciliation

Tracking n’est pas la vérité financière. Les événements `DELIVERED`, `CANCELLED` ou `RETURNED` peuvent déclencher des contrôles de settlement/refund, mais Ledger/Payment/Reconciliation déterminent l’état financier. Conserver external IDs/correlation IDs pour rapprocher Order, Booking, Payment, Shipment, Refund et provider statements.

## 26. Cas sans API

Un partenaire local sans API peut utiliser MANSA Services pour mettre à jour les étapes autorisées ou importer un fichier contrôlé. Chaque mise à jour conserve auteur, organisation, timestamp et audit. Pour les statuts sensibles, maker-checker ou evidence peuvent être requis. Le système doit permettre une migration future vers API sans changer l’expérience Client.

## 27. Configuration dans Control

Administrable sans code lorsque le schéma existe : providers actifs, capabilities, mappings de statuts, libellés/traductions, icônes, délais stale, règles de notification, règles d’exception, actions permises, rétention, partage, polling, SLA, feature flags, pays et verticals.

Les hard gates de sécurité/compliance ne sont jamais désactivables par une simple configuration métier.

## 28. Événements

Exemples :
`TRACKING_CREATED`, `TRACKING_EVENT_RECEIVED`, `TRACKING_STATUS_CHANGED`, `TRACKING_STALE`, `ETA_CHANGED`, `LOCATION_UPDATED`, `SHIPMENT_DISPATCHED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `DELIVERY_FAILED`, `BOARDING_OPENED`, `TRIP_DELAYED`, `TRIP_DEPARTED`, `TRIP_ARRIVED`, `RETURN_STARTED`, `RETURN_RECEIVED`, `REFUND_TRACKING_UPDATED`, `TRACKING_EXCEPTION_CREATED`, `TRACKING_SHARE_CREATED`, `TRACKING_SHARE_REVOKED`.

Consumers idempotents avec correlation/causation IDs.

## 29. Accessibilité et design

Timeline lisible sans dépendre uniquement de la couleur ; labels explicites ; gros touch targets ; VoiceOver/TalkBack ; textes dynamiques ; skeleton/loading ; empty/error/stale states ; faible réseau ; RTL/localisation si futur pays l’exige. Le design suit le Design System MANSA et reste cohérent sur téléphone/tablette/web.

## 30. Tests d’acceptation minimum

1. commande carte -> référence MANSA -> fabrication -> expédition -> livraison ;
2. provider ne fournit pas GPS -> aucune carte temps réel inventée ;
3. bus retardé via webhook signé -> timeline et notification mises à jour ;
4. webhook dupliqué -> aucun événement métier dupliqué ;
5. événements reçus hors ordre -> pas de régression incorrecte ;
6. marketplace externe -> référence provider conservée ;
7. partenaire sans API -> mise à jour portail auditée ;
8. utilisateur A ne peut pas consulter la référence privée de B ;
9. token partagé expire et masque les PII ;
10. ETA obsolète affiche freshness/indisponibilité ;
11. livraison échouée ouvre les actions provider autorisées ;
12. refund `APPROVED` n’est pas affiché `REFUNDED` avant confirmation financière ;
13. suivi consultable en faible réseau avec dernière donnée connue ;
14. désactivation provider conserve l’historique ;
15. Control retrouve Order/Payment/Shipment/Case via correlation ID ;
16. changement de mapping est versionné ;
17. notification est dédupliquée ;
18. Jini ne fabrique pas une ETA absente ;
19. preuve de livraison est protégée par permissions/rétention ;
20. action de reprogrammation reste pending jusqu’à confirmation provider.

## 31. Idées complémentaires retenues

- Inbox `Mes suivis` universelle plutôt qu’un suivi isolé dans chaque module ;
- recherche/scan QR universels ;
- suivi multi-colis : une commande peut contenir plusieurs shipments ;
- suivi multi-vendeur : OrderGroup -> SupplierOrders -> Shipments ;
- centre `Action requise` pour douane, adresse incorrecte, paiement complémentaire autorisé, check-in ou reprogrammation ;
- préférences de livraison/point relais lorsque provider le supporte ;
- calendrier : ajout départ/check-in/livraison estimée ;
- partage temporaire famille/entreprise ;
- corporate travel dans MANSA Pro avec suivi voyageurs selon permissions ;
- SLA et health score providers ;
- détection automatique de tracking bloqué ;
- deep links stables depuis notifications, reçus et Wallet ;
- historique archivé après fin du suivi selon rétention ;
- export de justificatifs pertinents ;
- support contextuel prérempli avec trackingId/orderId/bookingId sans obliger le client à tout retaper.

## 32. Non-objectifs / garde-fous

- Tracking ne remplace pas Order, Booking, Payment, Ledger ou Case Management.
- Aucun faux GPS ou fausse ETA.
- Aucun accès public par simple numéro séquentiel.
- Aucun partenaire ne peut modifier arbitrairement un état financier.
- Aucun statut `livré` ne déclenche seul une écriture financière irréversible sans règles du domaine concerné.
- Aucun nouveau provider ne devient actif en Production uniquement parce qu’une clé API a été saisie : onboarding, sécurité, contrat, capabilities et readiness restent requis.

## 33. Dépendances

À relier aux documents canoniques : Architecture globale, Design System, MANSA Client, MANSA Pro, MANSA Hub, MANSA Control, MANSA Services, cartes physiques, Mansa Pass, Travel & Mobility, Orders/Marketplace, Payments/Ledger, Pricing, Notifications, Case Management, Provider Registry, API/Webhooks, Security, Fraud/Risk, Reconciliation/Settlement et multi-pays.
