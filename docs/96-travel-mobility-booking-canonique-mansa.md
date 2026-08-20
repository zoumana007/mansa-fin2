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

Résultats minimum lorsque disponibles : compagnie réelle, origine/destination, départ/arrivée, durée, prix total, disponibilité/freshness, classe, amenities, bagages, conditions d'annulation, point d'embarquement et siège si capability supportée.

Après confirmation : référence MANSA, référence provider, voyageur, itinéraire, siège/classe si applicable, QR/barcode/signature selon provider, conditions, Mansa Pass et Wallet si compatible. L'opérateur réel doit être clairement identifié.

## 3. Provider abstraction

Interfaces logiques : `BusProvider`, `HotelProvider`, `FlightProvider`, `RailProvider`, `MobilityProvider`, `ActivityProvider`, `InsuranceTravelProvider`, `EsimTravelProvider`.

Les apps clientes n'appellent jamais directement un provider externe. Chaque connector déclare ses capabilities réelles : `SEARCH`, `LIVE_AVAILABILITY`, `HOLD`, `BOOK`, `SEAT_MAP`, `BAGGAGE`, `MODIFY`, `CANCEL`, `REFUND`, `WEBHOOKS`, `TICKET_QR`, `LIVE_STATUS`, `LOYALTY`, `CORPORATE_BOOKING`. Une capability absente est masquée/désactivée.

## 4. Modes d'intégration partenaire

1. **API directe** : API/WebSocket/webhook/fichiers avec connector normalisé.
2. **Partner Portal MANSA** : opérateur sans API gère routes/établissements, horaires, tarifs, inventory, sièges/chambres, réservations, annulations, remboursements, fermetures, promotions et nouveautés.
3. **Import/back-office assisté** : CSV/fichier/saisie contrôlée avec validation, idempotence, audit et statut d'import.

La migration Portal/import -> API doit préserver le contrat fonctionnel client.

## 5. Inventory et availability

Entités normalisées : `InventoryItem`, `AvailabilitySnapshot`, `Hold`, `Booking`.

Règles : freshness horodatée, source identifiée, holds expirables, concurrence/locking, protection overbooking, idempotence, prévention doublons, référence provider, reprise après timeout et état `UNKNOWN` quand la vérité provider n'est pas connue. MANSA ne doit jamais afficher `CONFIRMED` sur la seule base d'un état local si le provider autoritatif n'a pas confirmé.

## 6. Booking lifecycle

États minimum : `SEARCHED`, `HELD`, `PENDING_PAYMENT`, `PAID`, `PENDING_PROVIDER`, `CONFIRMED`, `MODIFICATION_PENDING`, `CANCEL_REQUESTED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`, `PARTIAL_REFUND`, `FAILED`, `UNKNOWN`, `EXPIRED`, `NO_SHOW`.

Chaque transition est auditable et liée aux événements provider/paiement/settlement.

## 7. Idempotence et unknown-state recovery

Toute réservation/paiement/annulation/remboursement externe utilise une clé d'idempotence stable. Après timeout : ne pas recréer aveuglément ; passer `UNKNOWN`/`PENDING_PROVIDER` ; interroger le provider ou attendre son événement ; réconcilier ; notifier selon policy ; escalader après SLA.

## 8. Pricing snapshot

Avant paiement conserver base fare/rate, taxes, fees, options, discount, commission MANSA, provider payable, FX rate/spread si applicable, devise, expiration quote et source. Le client voit le prix final avant confirmation.

## 9. Paiement, settlement et reconciliation

Le moteur se relie aux paiements MANSA. Aucun argent réel si le provider n'est pas contractuellement et techniquement prêt. Booking/payment ont des IDs corrélés ; provider payable est séparé des revenus MANSA ; commission issue du Pricing/Commission Engine ; taxes/frais explicites ; refund lié au booking/paiement ; settlement contractuel ; reconciliation des bookings/paiements/refunds/commissions/provider statements ; breaks créent des cases.

## 10. Annulations, modifications et remboursements

Supporter fenêtre gratuite, frais d'annulation, non-remboursable, partial refund, provider cancellation, reschedule, changement voyageur si autorisé, no-show, incident majeur et compensation si contractuelle. Ne pas promettre de remboursement sans règle vérifiable.

## 11. Mansa Pass et billet offline

Les réservations confirmées peuvent produire billet/voucher, QR/barcode, référence, données essentielles offline, signature/anti-tamper, anti-replay lorsque MANSA valide, et Wallet mobile si supporté. Le mode offline ne transforme jamais un booking `PENDING` en `CONFIRMED`.

## 12. Boarding / validation

Si partenaire autorisé : scan QR/barcode, vérification signature, statut billet, anti-replay, horodatage, audit device/operator, fallback offline contrôlé et sync ultérieure.

## 13. Assistance voyage

Favoris, trajets habituels, profils voyageurs, group booking, partage itinéraire, rappel expiration documents, check-in/departure reminders, waitlist, price alerts, support pendant voyage, timeline `Taxi -> Bus/Vol -> Hôtel -> Activité -> Retour`. Les données temps réel ne sont fiables que si source autoritative avec `updatedAt/source`.

## 14. Jini Travel

Jini peut interpréter des demandes voyage, mais uniquement à partir des moteurs/providers MANSA ou sources autorisées. Il ne doit jamais inventer horaires, prix, place, hôtel disponible ou policy d'annulation. Réservation et paiement passent par le workflow déterministe normal avec confirmation utilisateur appropriée.

## 15. Corporate Travel

MANSA Pro peut ajouter voyageurs employés, policies budget/classes, approbation manager, cost centers, limites, factures/reçus centralisés, reporting et audit.

## 16. Promotions et loyalty

Travel consomme le `Content Distribution Engine` et le moteur Loyalty/Promotions. Chaque offre conserve financeur, budget, conditions, dates, audience, inventory, cap, commission/revenue share, attribution et reconciliation. Points MANSA et programme partenaire coexistent uniquement selon contrat/capabilities.

## 17. Provider routing et qualité

Le router peut considérer disponibilité, prix total client, freshness, qualité, taux d'annulation, remboursements, API health, SLA, contraintes contractuelles, commission/revenue share MANSA et country/legal eligibility. Ne pas tromper le client ; placements sponsorisés disclosed lorsque requis.

## 18. Search et filtres

Selon vertical : destination, dates, voyageurs, budget, horaires, durée, classe, amenities, flexibilité annulation, rating de source autorisée, accessibilité, bagages, quartier/localisation, type d'hébergement/transport. Documenter pagination, cache, freshness et source.

## 19. Multi-pays et multi-devises

Le moteur suit Country Engine, Legal Entity Engine, Capability Engine, provider eligibility, currency/FX, langues, timezones, data residency, taxes et règles locales. Un service peut être visible dans un pays et indisponible dans un autre selon contrat/policy.

## 20. Sécurité et données

PII minimisée, encryption transit/at-rest, RBAC/ABAC partenaires, secrets provider uniquement serveur/Vault, anti-abuse, rate limiting, audit, secure webhooks, signed callbacks, protection documents voyage, consentements/retention et isolation tenant.

## 21. Observabilité

Mesurer search latency, provider latency, availability freshness, hold success, booking success, payment-to-confirmation latency, unknown-state count, cancellation/refund SLA, reconciliation breaks, provider uptime, webhook lag, duplicate prevention events.

## 22. Acceptance tests

Recherche Bus multi-provider ; compagnie sans API gère inventory via Partner Portal ; import CSV audité ; hold expiry ; concurrence sans overbooking ; duplicate booking idempotent ; timeout provider -> `UNKNOWN`, pas faux `CONFIRMED` ; paiement réussi/provider rejeté -> compensation/reconciliation ; cancellation/refund complet et partiel ; provider cancellation ; billet offline non mutable ; QR anti-replay si MANSA valide ; Jini n'invente pas ; live status périmé affiche freshness warning ; country capability masque service interdit ; FX snapshot ; commission/provider payable réconciliés ; promotion expirée disparaît ; provider remplacé sans refaire l'app si contrat normalisé.

## 23. Économie partenaire

Le modèle commercial est contractuel : revenue share, commission par réservation/client, hybride, zéro frais fixe, setup fee, minimum mensuel, frais variables, marketing sponsorisé. Aucune API n'est présumée gratuite. Aucune commission MANSA n'est présumée acquise sans contrat.

## 24. Statuts de réalisation

- **SPECIFIED/DOCUMENTED** : ce canon et ses règles.
- **PARTIAL** : seulement lorsque du code existant est relié et testé pour une partie du périmètre.
- **IMPLEMENTED** : preuve de code + tests + comportement observable.
- **DEPLOYMENT_VERIFICATION_REQUIRED** : preuve de runtime obligatoire pour Production.

Les anciennes docs transport public/cartes, Hub booking et Mansa Pass restent pertinentes pour leurs sous-domaines mais ne remplacent pas ce canon Travel & Mobility.