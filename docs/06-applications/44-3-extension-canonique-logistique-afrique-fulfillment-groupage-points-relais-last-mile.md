# 44-3 — Extension canonique MANSA : logistique Afrique, fulfillment, groupage, points relais et dernier kilomètre

## 1. Objet et positionnement canonique

Ce document formalise la couche **MANSA Logistics Platform** commune à MANSA Hub / Annuaire, MANSA Pro, MANSA Agent, MANSA Control et aux connecteurs de marketplaces internationales.

MANSA Logistics Platform n'impose pas que MANSA devienne transporteur, transitaire ou entrepôt. Le socle orchestre des partenaires, capacités, contrats, coûts, statuts, preuves et règles de conformité. Un provider ne peut être activé en production que si ses capacités réelles, son contrat, ses territoires et ses obligations légales sont connus.

Le parcours international de référence est :

```text
Vendeur / Marketplace
-> transport origine
-> éventuel entrepôt de consolidation
-> transport international
-> arrivée pays
-> douane / broker
-> hub ou logisticien local
-> dernier kilomètre ou point relais
-> client / commerçant
```

Le même moteur doit supporter logistique nationale, retours et reverse logistics.

---

## 2. Principes non négociables

1. Aucun provider, SLA, tarif, partenariat ou droit d'importation ne doit être inventé.
2. Les intégrations Alibaba, AliExpress, SHEIN et futures restent des adaptateurs `contract-required` tant qu'un accord réel n'existe pas.
3. Les états `DELIVERED`, `PAID`, `REFUNDED` et `SETTLED` sont distincts.
4. Le statut financier autoritatif vient du Payment/Ledger, jamais du transporteur.
5. Les estimations de délai, douane, taxes, FX et transport restent explicitement des estimations tant qu'elles ne sont pas finales.
6. Les adresses africaines ne sont jamais réduites au modèle rue + numéro.
7. Toute création de colis, booking, webhook, scan, preuve de remise, réception stock et retour doit être idempotente.
8. Les données de localisation sont minimisées, protégées et conservées selon policy.
9. Les marchandises interdites, réglementées, dangereuses ou sanctionnées sont bloquées par hard gates.
10. Le mode manuel reste possible quand un provider n'a pas d'API, mais il doit être audité.

---

## 3. Modes de fulfillment

Enum conceptuel `FulfillmentMode` :

- `SELLER_SHIPPING`
- `MARKETPLACE_LOGISTICS`
- `MANSA_LOGISTICS_PARTNER`
- `MERCHANT_FORWARDER`
- `PICKUP_POINT`
- `LOCAL_LAST_MILE`
- `CARRIER_AGENCY_PICKUP`
- `DESTINATION_HUB_PICKUP`
- `MERCHANT_DELIVERY`
- `OTHER_PROVIDER_MODE`

Le moteur choisit ou propose les modes selon : pays, zone, produit, poids, volume, dimensions, catégorie, marchandises réglementées, contrat, provider, SLA, coût, capacité, client particulier/professionnel et règles Control.

Aucun écran ne doit présenter un mode indisponible comme garanti.

---

## 4. MANSA Hub — particuliers

Au checkout ou avant confirmation de livraison, Hub peut proposer selon les capacités réelles :

- livraison à domicile ;
- point relais ;
- retrait agence transporteur ;
- retrait hub ;
- livraison coordonnée par téléphone.

### MANSA Address

Le parcours réutilise le référentiel MANSA Address :

- pin GPS ;
- pays ;
- région/cercle/commune ou structure locale équivalente ;
- ville/village/quartier ;
- repère libre ;
- téléphone ;
- instructions ;
- photo facultative de l'entrée ;
- position live temporaire ;
- code adresse sécurisé.

Le repère et le téléphone sont des champs first-class. La position live doit être temporaire, révocable, strictement limitée à la livraison concernée et non utilisée comme tracking permanent du client.

L'UX peut proposer : appeler le livreur, partager temporairement ma position, choisir/changer de point relais lorsque l'état de commande et la policy le permettent.

---

## 5. MANSA Pro — professionnels et approvisionnement

MANSA Pro doit supporter, selon provider :

- express aérien ;
- fret aérien ;
- maritime + terrestre ;
- cargo ;
- groupage ;
- consolidation ;
- transitaire choisi par le commerçant ;
- transitaire/logisticien partenaire ;
- retrait entrepôt/hub.

Le système gère : cartons, palettes, lots, poids réel, poids volumétrique, dimensions, volume, valeur, fournisseur, Incoterm si contractuellement disponible, documents import/export, restrictions pays et contraintes provider.

L'interface Pro sépare clairement `Vendre` et `S'approvisionner`.

---

## 6. Landed Cost / coût rendu

Modèle conceptuel `LandedCostSnapshot` :

```text
marchandise
+ transport origine
+ consolidation/groupage
+ fret international
+ assurance éventuelle
+ douane / droits / taxes estimés ou finaux
+ broker / dossier
+ transport destination / last-mile
+ FX
+ autres frais contractuellement autorisés
= landed cost
```

Chaque composant porte : montant, devise, source, provider, statut `ESTIMATED | CONFIRMED | FINAL | ADJUSTED`, date de calcul, hypothèses et version.

Une estimation douanière ne doit jamais être affichée comme montant garanti.

À réception, le coût final peut être ventilé sur les SKU/variantes reçus afin de calculer coût de revient et marge dans MANSA Pro. La méthode de ventilation doit être versionnée et auditable : quantité, valeur, poids, volume ou règle contractuelle configurable.

---

## 7. Groupage et consolidation

Le système doit supporter :

1. plusieurs fournisseurs ;
2. plusieurs commandes ;
3. réception dans un entrepôt d'origine ;
4. scans de custody ;
5. pesée et mesure ;
6. photos/preuves si le provider le permet ;
7. split/merge colis ;
8. consolidation ;
9. manifeste ;
10. départ international ;
11. ventilation des coûts ;
12. déconsolidation à destination.

États normalisés possibles :

`ORDERED -> SUPPLIER_PREPARING -> ORIGIN_WAREHOUSE -> CONSOLIDATING -> CONSOLIDATED -> DISPATCHED -> IN_TRANSIT -> CUSTOMS -> DESTINATION_HUB -> READY_FOR_PICKUP | OUT_FOR_DELIVERY -> DELIVERED`.

Exceptions : `ON_HOLD`, `CUSTOMS_BLOCKED`, `FAILED_DELIVERY`, `PARTIALLY_DELIVERED`, `DAMAGED`, `LOST`, `REFUSED`, `RETURNING`, `RETURNED`, `CANCELLED`.

Les événements raw du provider sont conservés séparément de l'état normalisé MANSA.

---

## 8. Logistics Provider Engine

Interface conceptuelle `LogisticsProvider` :

```text
capabilities()
health()
quote()
createShipment()
bookPickup()
getShipment()
getTracking()
getCustomsMilestones()
getLabelOrDocuments()
cancelShipment()
createReturn()
getReturn()
createClaim()
getClaim()
```

La `ProviderCapabilityMatrix` indique par provider/pays/version/contrat :

- quotation ;
- booking ;
- pickup ;
- labels/docs ;
- tracking ;
- webhooks ;
- customs milestones ;
- point relais ;
- proof of delivery ;
- returns ;
- claims ;
- COD ;
- insurance ;
- groupage ;
- consolidation ;
- air/sea/road ;
- API/manual portal ;
- SLA ;
- rate limits ;
- kill switch.

Le mode manuel doit créer les mêmes objets métier et journaux d'audit que l'API.

---

## 9. Dernier kilomètre adapté au contexte africain

Modes de transport configurables : marche, vélo, moto, voiture, camionnette, camion, autres modes autorisés.

La sélection tient compte du poids, volume, distance, zone, accessibilité, sécurité, SLA et coût.

Le dernier kilomètre doit supporter :

- GPS ;
- repère ;
- téléphone ;
- appel client ;
- instructions locales ;
- point relais ;
- code/QR de remise ;
- preuve offline synchronisable ;
- tentative de livraison ;
- reprogrammation ;
- nouvelle tentative ;
- délégation autorisée à un autre destinataire.

En faible réseau, les événements sont stockés localement avec identifiant unique, horodatage, anti-replay, statut de synchronisation et résolution de conflit déterministe.

---

## 10. Réseau de points relais

Un Agent MANSA ou un commerce MANSA Pro n'est **jamais automatiquement** point relais.

Modèle conceptuel `PickupPoint` :

- id ;
- organisation liée ;
- type ;
- pays/zone ;
- MANSA Address ;
- coordonnées ;
- horaires ;
- capacité ;
- tailles/poids acceptés ;
- capacité de stockage ;
- catégories refusées ;
- contact ;
- KYC/KYB ;
- contrat ;
- SLA ;
- statut ;
- suspension ;
- score risque/qualité ;
- dates d'effet.

Candidats possibles : Agents MANSA, commerces, boutiques, pharmacies, stations-service et autres partenaires validés.

Le relais doit pouvoir refuser un colis lorsque capacité, sécurité, dimensions ou catégorie dépassent ses règles.

---

## 11. Commissions points relais et partenaires logistiques

Toute rémunération passe par Pricing & Commission Engine.

Événements commissionnables selon contrat :

- réception colis ;
- stockage ;
- remise ;
- retour ;
- collecte ;
- poids/volume ;
- SLA ;
- zone ;
- volume mensuel.

La règle peut être fixe, %, fixe + %, par palier, min/max, pays, zone, partenaire, contrat et période.

États financiers : `EARNED -> PAYABLE -> SETTLED -> RECONCILED`, avec `HELD`, `DISPUTED`, `REVERSED` ou clawback contractuel si nécessaire.

Chaque événement conserve un snapshot de tarification immuable.

---

## 12. Point relais bidirectionnel et reverse logistics

Parcours supportés :

```text
International -> relais -> client
Commerce local -> relais -> client
Client -> relais -> retour vendeur/logisticien
```

Le retour peut utiliser QR/code, label, pickup ou dépôt relais selon provider.

Le système suit chaîne de responsabilité, consolidation des retours, statut, inspection et remise au vendeur/provider.

Un remboursement n'est créé qu'après décision métier/financière autorisée ; `RETURNED` ne signifie pas automatiquement `REFUNDED`.

---

## 13. Tracking unifié

Objet conceptuel `ShipmentTrackingEvent` :

- shipmentId ;
- provider ;
- rawStatus ;
- normalizedStatus ;
- timestamp source ;
- receivedAt ;
- location approximative si autorisée ;
- milestone ;
- source webhook/poll/manual ;
- idempotency key ;
- confidence ;
- metadata minimisée.

Une timeline MANSA présente les étapes compréhensibles tout en conservant le raw status pour support/audit.

L'ETA est toujours identifié comme estimé sauf engagement contractuel explicite.

Notifications : push, in-app, email, SMS, WhatsApp seulement via providers/canaux autorisés et configuration pays. Déduplication, préférences et rate limiting sont obligatoires.

---

## 14. Preuve de remise

Méthodes configurables :

- QR ;
- code court ;
- confirmation destinataire ;
- signature ;
- photo ;
- scan point relais ;
- autre preuve provider autorisée.

Protection : expiration, nombre d'essais, anti-bruteforce, anti-replay, device/session binding lorsque pertinent, journal d'audit.

Les photos/signatures sont soumises aux règles de privacy/rétention et ne sont pas obligatoires partout.

Pour COD/paiement à réception, la preuve logistique et la confirmation financière sont deux événements séparés.

---

## 15. Douane, import et conformité

Données possibles : HS code, description, valeur déclarée, origine, destination, quantité, poids, documents, facture commerciale, packing list, broker, inspection, droits/taxes estimés, statut douane.

Règles :

- aucun contournement douanier ;
- aucune sous-déclaration frauduleuse ;
- Country Rules obligatoires ;
- sanctions/embargos/restrictions appliqués ;
- marchandises interdites ou dangereuses bloquées ;
- contrôles supplémentaires pour catégories réglementées ;
- possibilité de suspendre une route/provider/catégorie.

---

## 16. Assurance et claims

L'assurance transport est facultative et uniquement proposée si un provider/contrat réel la permet.

Claims : perdu, endommagé, vol, partiellement reçu, retard contractuellement indemnisable, refus, autre incident.

Objet `LogisticsClaim` : shipment, items, valeur, responsabilité présumée, preuves, photos, documents, montant demandé, montant accepté, devise, provider, état, échéances et settlement.

Ne jamais promettre une indemnisation avant validation du provider/assureur.

---

## 17. Retours et remboursements

La politique source reste celle du vendeur/marketplace/provider/contrat applicable.

Flux : demande -> eligibility -> autorisation -> label/code/pickup -> transport retour -> réception -> inspection -> décision -> éventuel remboursement financier.

Le remboursement passe par Payment/Ledger avec idempotence et rapprochement.

---

## 18. Fraude et risque logistique

Signaux à détecter :

- faux POD ;
- faux colis ;
- collusion livreur/relais/client ;
- claims répétés ;
- poids/dimensions incohérents ;
- substitution produit ;
- brute-force code retrait ;
- double remise ;
- COD fraud ;
- adresse abusive ;
- marchandise interdite ;
- manipulation des scans ;
- kilométrage/route anormale ;
- faux événement provider.

Mesures : risk score, velocity limits, device/account signals, review manuelle, blocage temporaire, maker-checker, preuves, audit et incident response.

---

## 19. Réception MANSA Pro -> stock -> Hub

À réception professionnelle :

1. scanner/saisir l'arrivée ;
2. lier shipment/order ;
3. enregistrer reçu total/partiel/endommagé ;
4. mapper SKU/variant ;
5. quantité acceptée/rejetée ;
6. landed cost final/estimé ;
7. créer ou enrichir article ;
8. augmenter stock de manière idempotente ;
9. calculer coût de revient ;
10. proposer prix/marge ;
11. publier vers Hub seulement si le commerçant l'autorise et si les gates le permettent.

Une même réception ne peut pas doubler le stock lors d'un retry ou webhook en double.

---

## 20. MANSA Control

Control administre avec versioning/audit :

- providers ;
- pays/zones/routes ;
- capabilities ;
- fulfillment modes ;
- SLA ;
- horaires ;
- tarifs ;
- commissions ;
- points relais ;
- capacité/poids/dimensions ;
- restrictions produits ;
- douane ;
- assurance ;
- COD ;
- preuve de remise ;
- rétention ;
- notifications ;
- rollout ;
- kill switch ;
- failover ;
- contrats ;
- quotas ;
- plans/add-ons.

Les hard gates Legal/Security/Risk/Provider/Country ne peuvent pas être contournés par une promotion commerciale.

---

## 21. Capacités avancées à prévoir sans les rendre obligatoires

Le modèle doit rester compatible avec :

- multi-colis ;
- multi-leg ;
- split shipment ;
- partial delivery ;
- locker abstraction future ;
- delivery windows ;
- failed delivery/re-attempt policy ;
- recipient delegation ;
- accessibility ;
- cold-chain/temperature capability ;
- chain-of-custody ;
- parcel custody scans ;
- warehouse capacity ;
- route/dispatch integration ;
- geofencing prudent ;
- carbon/vehicle metrics optionnels ;
- support/escalation ;
- SLA breach monitoring ;
- cost anomaly detection ;
- provider scorecards ;
- rapprochement factures transporteurs ;
- disputes providers ;
- payout relais/livreurs partenaires ;
- webhook replay/dead-letter ;
- observability/SLO ;
- business continuity ;
- manual fallback.

---

## 22. Lacunes connexes fermées par cette extension

### 22.1 Multi-leg orchestration
Un `Shipment` peut contenir plusieurs `ShipmentLeg` avec provider, origine, destination, mode, responsabilité, SLA et coûts distincts.

### 22.2 Chain of custody
Chaque transfert physique peut produire `CustodyEvent` : remise fournisseur, réception entrepôt, consolidation, handoff carrier, douane, hub destination, relais, dernier kilomètre, destinataire.

### 22.3 Provider billing reconciliation
Les factures transporteurs sont rapprochées aux bookings/shipments/quotes. Les écarts de poids, surcharge, zone, carburant, stockage, douane ou correction doivent être explicités, approuvés et audités.

### 22.4 Capacity management
Hub, entrepôt et relais doivent exposer capacité max et occupation lorsque disponible afin d'éviter d'envoyer des colis vers un site saturé.

### 22.5 Failed delivery policy
Après échec : motif -> preuve -> contact -> nouvelle tentative/relais/retour selon règle. Le nombre de tentatives n'est pas hardcodé.

### 22.6 Privacy location minimization
La position live disparaît à expiration. Les historiques précis de déplacement du client ne sont pas conservés sans justification. Les équipes support n'accèdent qu'au niveau nécessaire.

### 22.7 Support & escalation
Chaque shipment peut ouvrir un case support lié au provider, avec SLA, timeline, preuves, propriétaire, escalade, résolution et lien financier éventuel.

---

## 23. Modèle conceptuel minimal

- `LogisticsProvider`
- `ProviderCapability`
- `FulfillmentOption`
- `Shipment`
- `ShipmentLeg`
- `Parcel`
- `ShipmentItem`
- `ShipmentTrackingEvent`
- `CustodyEvent`
- `PickupPoint`
- `DeliveryAttempt`
- `ProofOfDelivery`
- `LogisticsQuote`
- `LandedCostSnapshot`
- `Consolidation`
- `WarehouseReceipt`
- `CustomsCase`
- `ReturnShipment`
- `LogisticsClaim`
- `ProviderInvoice`
- `ProviderInvoiceLine`
- `LogisticsReconciliationCase`
- `PickupPointCommissionEvent`

Chaque modèle multi-tenant porte les identifiants organisationnels nécessaires et respecte RBAC/isolation.

---

## 24. Événements métier

Exemples versionnés :

- `logistics.quote.created.v1`
- `shipment.created.v1`
- `shipment.leg.dispatched.v1`
- `shipment.tracking.updated.v1`
- `shipment.customs.blocked.v1`
- `shipment.ready_for_pickup.v1`
- `shipment.out_for_delivery.v1`
- `shipment.delivery_failed.v1`
- `shipment.delivered.v1`
- `shipment.return.created.v1`
- `shipment.claim.opened.v1`
- `pickup_point.parcel.received.v1`
- `pickup_point.parcel.released.v1`
- `pro.inventory.receipt.created.v1`

Webhooks externes : signature si possible, replay protection, idempotency key, dead-letter queue, retries bornés, raw payload sécurisé, mapping provider versionné.

---

## 25. Acceptation minimale

Le système/documentation est considéré complet seulement si les cas suivants sont couverts :

1. livraison directe marketplace ;
2. transitaire client ;
3. transitaire partenaire ;
4. groupage multi-fournisseurs ;
5. adresse sans rue formelle ;
6. point relais ;
7. relais plein/fermé ;
8. position live expirée ;
9. changement de relais ;
10. replay code retrait refusé ;
11. colis perdu ;
12. colis endommagé ;
13. livraison partielle ;
14. blocage douane ;
15. estimation douane différente du montant final ;
16. poids volumétrique ;
17. COD séparé du POD ;
18. retour via relais ;
19. remboursement séparé du retour ;
20. commission relais ;
21. provider API indisponible avec fallback manuel ;
22. webhook dupliqué ;
23. POD offline synchronisé ;
24. ajout stock idempotent ;
25. isolation multi-tenant ;
26. permissions/RBAC ;
27. faible réseau ;
28. split shipment ;
29. multi-leg ;
30. rapprochement facture provider ;
31. failed delivery et re-attempt ;
32. claim et assurance facultative.

---

## 26. Règle finale

MANSA doit donner une expérience logistique cohérente sans masquer la réalité opérationnelle africaine : diversité d'adressage, faible réseau, téléphone comme canal essentiel, groupage, transitaires, douane, points relais et multiplicité des acteurs.

L'architecture doit permettre de remplacer un provider, d'en ajouter un nouveau, de basculer API -> manuel ou inversement, et de désactiver une route sans refaire Hub ou Pro.

Toute fonctionnalité externe reste `MOCK`, `ADAPTER_READY` ou `CONTRACT_REQUIRED` jusqu'à preuve d'une intégration et d'un accord réellement utilisables.