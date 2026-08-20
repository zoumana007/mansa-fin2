# MANSA — Travel & Mobility Booking Canon

**Statut : SPECIFIED / DOCUMENTED**  
Ce document définit le produit, les contrats fonctionnels et les garde-fous. Il ne prouve pas une implémentation ni un déploiement.

## 1. Objet

`MANSA Travel & Mobility Engine` est le moteur de réservation accessible principalement depuis **Services**. Il doit fonctionner en architecture multi-provider, capability-driven et multi-pays.

Périmètre possible selon partenaires et droit applicable :

- bus/autocar ;
- train ;
- avion ;
- transport urbain ;
- taxi/VTC/moto-taxi ;
- navettes ;
- location de voiture ;
- ferry/bateau ;
- hôtels/hébergements ;
- excursions/activités ;
- voyages groupes/scolaires/entreprises/religieux ;
- packages Bus+Hôtel, Vol+Hôtel, Transport+Activité ;
- assurance voyage partenaire ;
- eSIM/data partenaire ;
- options bagages, repas, lounge ou premium quand le provider les supporte.

Le moteur doit se relier aux canons Mansa Pass & Control, paiements, pricing/commissions, settlement/reconciliation, notifications, Jini, multi-pays/multi-devises et Global Partner Portal.

## 2. UX canonique Bus

Parcours :

`Services -> Bus -> départ -> destination -> date -> voyageurs -> recherche -> résultats multi-compagnies -> sélection -> options -> voyageurs -> prix final -> paiement -> confirmation -> billet`

Résultats minimum lorsque disponibles :

- compagnie réelle ;
- origine/destination ;
- départ/arrivée ;
- durée ;
- prix total ;
- disponibilité/freshness ;
- classe ;
- amenities ;
- politique bagages ;
- conditions d'annulation ;
- point d'embarquement ;
- possibilité de choisir le siège si capability supportée.

Après confirmation :

- référence MANSA ;
- référence provider ;
- voyageur ;
- itinéraire ;
- siège/classe si applicable ;
- QR/barcode/signature selon provider ;
- conditions ;
- accès Mansa Pass ;
- Wallet si compatible.

L'opérateur réel doit être clairement identifié.

## 3. Provider abstraction

Interfaces logiques :

- `BusProvider` ;
- `HotelProvider` ;
- `FlightProvider` ;
- `RailProvider` ;
- `MobilityProvider` ;
- `ActivityProvider` ;
- `InsuranceTravelProvider` ;
- `EsimTravelProvider`.

Les apps clientes n'appellent jamais directement un provider externe. Elles appellent les services MANSA normalisés.

Chaque connector déclare ses capabilities réelles, par exemple :

```text
SEARCH
LIVE_AVAILABILITY
HOLD
BOOK
SEAT_MAP
BAGGAGE
MODIFY
CANCEL
REFUND
WEBHOOKS
TICKET_QR
LIVE_STATUS
LOYALTY
CORPORATE_BOOKING
```

Une capability absente doit être masquée ou désactivée proprement.

## 4. Modes d'intégration partenaire

MANSA supporte trois niveaux :

### 4.1 API directe
Provider API/WebSocket/webhook/fichiers, avec connector normalisé.

### 4.2 Partner Portal MANSA
Pour un opérateur sans API, le partenaire peut gérer dans le portail :

- routes/établissements ;
- horaires ;
- tarifs ;
- inventory ;
- sièges/chambres ;
- réservations ;
- annulations ;
- remboursements ;
- fermetures exceptionnelles ;
- promotions ;
- nouveautés.

### 4.3 Import / back-office assisté
CSV/fichier/saisie contrôlée avec validation, idempotence, audit et statut d'import.

La migration Portal/import -> API doit préserver le contrat fonctionnel client.

## 5. Inventory et availability

Entités normalisées : `InventoryItem`, `AvailabilitySnapshot`, `Hold`, `Booking`.

Règles :

- freshness horodatée ;
- source identifiée ;
- holds expirables ;
- concurrence/locking ;
- protection contre overbooking ;
- idempotence ;
- prévention doublons ;
- référence provider ;
- reprise après timeout ;
- état `UNKNOWN` quand la vérité provider n'est pas connue.

MANSA ne doit jamais afficher `CONFIRMED` sur la seule base d'un état local si le provider est autoritatif et n'a pas confirmé.

## 6. Booking lifecycle

États minimum :

```text
SEARCHED
HELD
PENDING_PAYMENT
PAID
PENDING_PROVIDER
CONFIRMED
MODIFICATION_PENDING
CANCEL_REQUESTED
CANCELLED
REFUND_PENDING
REFUNDED
PARTIAL_REFUND
FAILED
UNKNOWN
EXPIRED
NO_SHOW
```

Chaque transition est auditable et liée aux événements provider/paiement/settlement.

## 7. Idempotence et unknown-state recovery

Toute création/réservation/paiement/annulation/remboursement externe doit utiliser une clé d'idempotence stable.

En cas de timeout après soumission :

1. ne pas recréer aveuglément ;
2. placer le booking en `UNKNOWN` ou `PENDING_PROVIDER` ;
3. interroger le provider ou attendre l'événement ;
4. réconcilier ;
5. notifier le client selon policy ;
6. escalader si SLA dépassé.

## 8. Pricing snapshot

Avant paiement, conserver un snapshot :

- base fare/rate ;
- taxes ;
- fees ;
- options ;
- discount ;
- commission MANSA ;
- provider payable ;
- FX rate/spread si applicable ;
- devise ;
- expiration du quote ;
- source.

Le client voit le prix final avant confirmation.

## 9. Paiement, settlement et reconciliation

La réservation financière doit se relier au moteur de paiements MANSA.

Règles :

- aucun argent réel si le provider n'est pas contractuellement/techniquement prêt ;
- booking et payment corrélés par identifiants stables ;
- provider payable séparé des revenus MANSA ;
- commission contractuelle calculée par Pricing/Commission Engine ;
- taxes et frais explicités ;
- remboursement lié à la réservation et au paiement ;
- settlement par batch/transaction selon contrat ;
- reconciliation des bookings, paiements, refunds, commissions et provider statements ;
- breaks avec Case Management.

## 10. Annulations, modifications et remboursements

La policy réelle du provider fait autorité dans les limites du droit applicable.

Le système doit supporter :

- fenêtre gratuite ;
- frais d'annulation ;
- non-remboursable ;
- partial refund ;
- provider cancellation ;
- reschedule ;
- changement de voyageur si autorisé ;
- no-show ;
- incident majeur ;
- compensation partenaire si contractuelle.

Aucune promesse de remboursement ne doit être affichée sans règle vérifiable.

## 11. Mansa Pass et billet offline

Les réservations confirmées peuvent générer un artefact Mansa Pass :

- billet ;
- voucher ;
- QR/barcode ;
- référence ;
- données essentielles offline ;
- signature/anti-tamper lorsque possible ;
- anti-replay si MANSA contrôle l'embarquement ;
- Wallet mobile si supporté.

Le mode offline ne change jamais un booking `PENDING` en `CONFIRMED`.

## 12. Boarding / validation

Si le partenaire l'autorise, MANSA peut fournir une app/endpoint de validation :

- scan QR/barcode ;
- vérification signature ;
- statut billet ;
- anti-replay ;
- horodatage ;
- device/operator audit ;
- fallback offline contrôlé ;
- sync ultérieure.

## 13. Assistance voyage

Fonctions possibles :

- favoris ;
- trajets habituels ;
- profils voyageurs ;
- réservation groupe ;
- partage d'itinéraire ;
- rappel expiration document ;
- check-in/departure reminders ;
- waitlist ;
- price alerts ;
- support pendant le voyage ;
- timeline `Taxi -> Bus/Vol -> Hôtel -> Activité -> Retour`.

Les données temps réel (retard, terminal, quai, annulation) ne s'affichent comme fiables que si une source autoritative existe et avec `updatedAt/source`.

## 14. Jini Travel

Jini peut interpréter des demandes telles que :

- « trouve un bus Bamako-Ségou demain matin » ;
- « moins de 8 000 FCFA » ;
- « hôtel avec annulation flexible ».

Jini doit uniquement utiliser des résultats issus des moteurs/providers MANSA ou sources explicitement autorisées. Il ne doit jamais inventer :

- horaire ;
- prix ;
- place ;
- hôtel disponible ;
- policy d'annulation.

Réservation et paiement passent toujours par le workflow déterministe normal, avec confirmation utilisateur appropriée.

## 15. Corporate Travel

MANSA Pro peut ajouter :

- voyageurs employés ;
- politiques de budget ;
- classes autorisées ;
- approbation manager ;
- cost centers ;
- limites ;
- factures/reçus centralisés ;
- reporting ;
- audit.

## 16. Promotions et loyalty

Travel consomme le `Content Distribution Engine` et le moteur Loyalty/Promotions.

Une offre voyage doit conserver :

- financeur ;
- budget ;
- conditions ;
- dates ;
- audience ;
- inventory ;
- cap ;
- commission/revenue share ;
- attribution ;
- reconciliation.

Les points MANSA et programmes partenaires peuvent coexister uniquement selon contrat et capabilities.

## 17. Provider routing et qualité

Quand plusieurs providers servent le même besoin, le router peut considérer :

- disponibilité ;
- prix total client ;
- freshness ;
- qualité ;
- taux d'annulation ;
- remboursements ;
- API health ;
- SLA ;
- contractual constraints ;
- commission/revenue share MANSA ;
- country/legal eligibility.

Le routing commercial ne doit pas tromper le client. Les contenus sponsorisés ou placements payants doivent être disclosed lorsque requis.

## 18. Search et filtres

Filtres possibles selon vertical :

- destination ;
- dates ;
- voyageurs ;
- budget ;
- horaires ;
- durée ;
- classe ;
- amenities ;
- flexibilité d'annulation ;
- rating provenant d'une source autorisée ;
- accessibilité ;
- bagages ;
- quartier/localisation ;
- type d'hébergement/transport.

Search doit documenter pagination, cache, freshness et source.

## 19. Multi-pays et multi-devises

Le moteur suit :

- Country Engine ;
- Legal Entity Engine ;
- Capability Engine ;
- provider eligibility ;
- currency/FX ;
- langues ;
- timezones ;
- données et résidence ;
- taxes/règles locales.

Une route ou un hôtel peut être visible dans un pays et indisponible dans un autre selon contrat/policy.

## 20. Sécurité et données

Minimum :

- PII minimisée ;
- encryption transit/at-rest ;
- RBAC/ABAC côté partenaires ;
- secrets provider uniquement serveur/Vault ;
- anti-abuse ;
- rate limiting ;
- audit ;
- secure webhooks ;
- signed callbacks ;
- protection des documents voyage ;
- consentements et retention ;
- isolation tenant.

## 21. Observabilité

Métriques :

- search latency ;
- provider latency ;
- availability freshness ;
- hold success ;
- booking success ;
- payment-to-confirmation latency ;
- unknown-state count ;
- cancellation/refund SLA ;
- reconciliation breaks ;
- provider uptime ;
- webhook lag ;
- duplicate prevention events.

## 22. Acceptance tests

Minimum :

- recherche Bus multi-provider ;
- compagnie sans API gère horaires/prix/inventory via Partner Portal ;
- import CSV validé et audité ;
- hold expire et libère l'inventory ;
- concurrent booking ne surbooke pas ;
- duplicate booking reste idempotent ;
- timeout provider -> `UNKNOWN`, pas faux `CONFIRMED` ;
- paiement réussi/provider rejeté -> workflow compensation/reconciliation ;
- cancellation/refund complet ;
- partial refund ;
- provider cancellation ;
- offline ticket lisible mais non mutable ;
- QR anti-replay lorsque MANSA valide ;
- Jini n'invente pas de voyage ;
- live status périmé montre freshness warning ;
- country capability masque un service interdit ;
- multi-currency affiche snapshot FX ;
- commission et provider payable se réconcilient ;
- promotion expirée disparaît automatiquement ;
- provider retiré n'oblige pas à refaire l'app si le contrat normalisé existe.

## 23. Économie partenaire

Le modèle commercial est contractuel. MANSA peut négocier :

- revenue share ;
- commission par réservation ;
- commission par client ;
- modèle hybride ;
- zéro frais fixe ;
- setup fee ;
- minimum mensuel ;
- frais variables ;
- marketing sponsorisé.

Aucune API n'est présumée gratuite. Aucune commission MANSA n'est présumée acquise sans contrat.

## 24. Statuts de réalisation

- **SPECIFIED/DOCUMENTED** : ce canon et ses règles.
- **PARTIAL** : seulement lorsque du code existant est relié et testé pour une partie du périmètre.
- **IMPLEMENTED** : preuve de code + tests + comportement observable.
- **DEPLOYMENT_VERIFICATION_REQUIRED** : preuve de runtime obligatoire pour Production.

Les anciennes docs transport public/cartes, Hub booking et Mansa Pass restent pertinentes pour leurs sous-domaines mais ne remplacent pas ce canon Travel & Mobility.