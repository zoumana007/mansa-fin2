# MANSA — Partner Portal & Travel Integration Map

**Statut : SPECIFIED / DOCUMENTED**  
**Portée : matrice de raccordement entre les canons 95/96/97 et les domaines historiques.**  
Ce document ne constitue pas une preuve d'implémentation ni de déploiement.

## 1. Objet

Ce document ferme les ambiguïtés restantes entre les nouveaux canons :

- `95-global-partner-portal-content-distribution-canonique-mansa.md` ;
- `96-travel-mobility-booking-canonique-mansa.md` ;
- `97-portal-travel-canonical-routing-and-migration.md` ;

et les domaines déjà documentés dans MANSA.

Il ne crée pas de nouveau produit web. Il confirme que le **site public** reste séparé et qu'une **seule Web App globale authentifiée** porte les workspaces Control/Admin, Partner, Government, Financial Institution, Merchant/Business, Developer, Support et futurs workspaces autorisés.

## 2. Règle de priorité

En cas de conflit :

1. les règles de sécurité, conformité, pays/entité légale, ledger, settlement/reconciliation et Production Readiness restent des hard gates ;
2. le document 95 fait autorité pour Partner Portal, workspaces, demandes de changement, promotions/nouveautés et distribution omnicanale ;
3. le document 96 fait autorité pour Travel/Mobility, booking, inventory, ticketing et provider abstraction Travel ;
4. le document 97 définit la migration des anciennes formulations de « portails » vers la Web App globale ;
5. le présent document indique où chaque capability doit se raccorder dans les domaines existants.

## 3. Matrice de raccordement fonctionnel

| Capability récente | Domaine/canon existant à réutiliser | Règle d'intégration |
|---|---|---|
| Partner organization / users | Identity, Organizations, RBAC/ABAC | un compte organisation, plusieurs capabilities ; isolation tenant stricte |
| Partner Change Request | Workflow/Rules + Audit | maker-checker adaptatif, before/after, evidence, scheduling, rollback |
| Government changes | Government/Institution + Legal/Compliance | aucun changement sensible auto-publié ; policy par risque |
| Promotion / réduction / nouveauté | Loyalty/Cashback + Campaign/CMS + Pricing | financeur explicite, budget/cap, eligibility, anti-abuse, reconciliation |
| Content Distribution | CMS/Banner/Feature Flags/Config | publication dynamique uniquement pour schémas UI déjà supportés |
| Partner Inbox | Notifications multicanales | in-app/email/push selon policy, acknowledgement, quiet hours, escalation |
| Partner support | Case Management / Support | message/email/appel/rappel alimentent un Case unique et auditable |
| Partner API | Provider Registry + API/Developer Portal | credentials hors client, sandbox/prod séparés, capabilities déclarées |
| Partner economics | Pricing/Commission + Settlement/Reconciliation | commission/revenue share contractuels, provider payable séparé |
| Partner Health | Observability + Provider Registry + Cases | score explicable, facteurs visibles, jamais décision opaque unique |
| Travel search | Search + Provider Router | multi-provider, freshness, source et country/legal eligibility |
| Travel availability | Inventory/Hold | authoritative source, holds expirables, locking/concurrency |
| Travel booking | Booking Orchestration | idempotence, provider reference, unknown-state recovery |
| Travel payment | Payments + Ledger | pricing snapshot, corrélation stable booking/payment |
| Travel refund | Refunds + Settlement/Reconciliation | statuts explicites, partial refund, breaks vers Case Management |
| Travel ticket | Mansa Pass / Wallet | QR/barcode/offline selon capability ; pas de faux boarding acceptance |
| Jini Travel | Jini + Search/Providers | aucune invention de prix, horaire, disponibilité ou statut live |
| Corporate Travel | MANSA Pro / Enterprise | budgets, policies, manager approval, cost centers, reporting |
| Multi-country Travel | Country/Legal Entity/Capability Engines | service visible seulement si pays/provider/contrat autorisés |
| Multi-currency Travel | FX/Pricing | snapshot devise/taux/spread/frais avant confirmation |
| No-API provider | Partner Portal / Imports | saisie structurée ou import contrôlé avec source/freshness/version |

## 4. Portail global : workspaces et capabilities

La Web App globale peut exposer les workspaces logiques suivants sans créer plusieurs produits web :

```text
CONTROL
PARTNER
GOVERNMENT_INSTITUTION
FINANCIAL_INSTITUTION
MERCHANT_BUSINESS
BUSINESS
DEVELOPER
EDUCATION
CASE_SUPPORT
```

Les fonctions Finance, Risk/Fraud, Data Governance, Compliance et Operations sont des capabilities internes de Control, pas des web apps indépendantes par défaut.

Un utilisateur peut appartenir à une organisation multi-rôle, mais ses droits restent bornés par :

- rôle ;
- attributs ;
- contrat ;
- pays ;
- entité légale ;
- environment ;
- certification ;
- feature flag ;
- capability ;
- policy de sécurité.

## 5. Partner Portal : objets transversaux minimum

Objets logiques à réutiliser ou implémenter dans le socle commun :

- `PartnerOrganization` ;
- `PartnerUser` ;
- `PartnerCapability` ;
- `PartnerChangeRequest` ;
- `PartnerActionRequest` ;
- `PartnerNotification` ;
- `PartnerCaseRef` ;
- `PartnerDocument` ;
- `PartnerContractRef` ;
- `PartnerSettlementRef` ;
- `PartnerHealthSnapshot` ;
- `ContentDistributionItem` ;
- `PromotionCampaign`.

Ces objets doivent éviter de dupliquer les sources de vérité Identity, Contract, Case, Provider Registry, Pricing, Settlement ou Audit. Ils portent des références stables vers les domaines autoritatifs.

## 6. Promotions, nouveautés et publication omnicanale

Workflow minimum :

`DRAFT -> SUBMITTED -> IN_REVIEW -> APPROVED | CHANGES_REQUESTED | REJECTED -> SCHEDULED -> ACTIVE -> EXPIRED | PAUSED | REVOKED`

Avant activation :

- financeur identifié ;
- budget/cap connu ;
- audience/pays définis ;
- placements demandés distincts des placements approuvés ;
- copy/assets validés ;
- legal terms présents lorsque requis ;
- eligibility et anti-abuse définis ;
- dates et timezones normalisées ;
- deep links testés ;
- preview effectuée sur surfaces pertinentes.

Surfaces possibles selon capability : Accueil, Services, Travel/Bus, Hub, Search, Banner, Push, Email, site public, espaces professionnels.

L'expiration, la pause, la révocation et le rollback doivent invalider proprement les caches et retirer le contenu des surfaces concernées.

## 7. Travel & Mobility : contrat normalisé

Le moteur Travel doit exposer un contrat stable aux apps, indépendant des providers réels.

Interfaces logiques :

```text
BusProvider
HotelProvider
FlightProvider
RailProvider
MobilityProvider
ActivityProvider
InsuranceTravelProvider
EsimTravelProvider
```

Capabilities possibles :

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

Une capability non déclarée n'est ni simulée ni exposée à l'utilisateur.

## 8. Modes provider Travel

### API directe

Connector server-side, sandbox/prod séparés, idempotence, webhooks signés, observabilité, secrets dans Vault/KMS.

### Partner Portal

Pour un opérateur sans API : gestion structurée des routes/établissements, horaires, prix, inventory, sièges/chambres, réservations, annulations, remboursements, fermetures, promotions et nouveautés.

### Import/back-office assisté

CSV/fichier/saisie contrôlée avec validation, version, source, freshness, audit et statut d'import.

La migration d'un mode à un autre ne doit pas obliger les apps clientes à changer leur modèle métier.

## 9. Booking et inventory : invariants

- aucune réservation dupliquée sur retry ;
- aucune confirmation locale si le provider autoritatif n'a pas confirmé ;
- hold avec expiration ;
- inventory versionné et sourcé ;
- contrôle de concurrence pour éviter surbooking ;
- référence MANSA et provider séparées ;
- timeout après soumission -> `UNKNOWN`/`PENDING_PROVIDER`, jamais nouveau booking aveugle ;
- reprise par query/webhook/reconciliation ;
- corrélation booking/payment/refund/settlement stable.

Cycle minimum :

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

## 10. Bus : point d'entrée client

Le parcours canonique reste :

`Services -> Bus -> départ -> destination -> date -> voyageurs -> résultats multi-compagnies -> sélection -> options -> voyageurs -> prix final -> paiement -> confirmation provider -> billet/voucher -> Mansa Pass`

Le résultat identifie l'opérateur réel et n'affiche que les informations sourcées : horaires, prix, availability/freshness, classe, siège, bagages, conditions, point d'embarquement et options.

## 11. Mansa Pass et offline

Un booking `CONFIRMED` peut produire un artefact Pass contenant au minimum :

- référence MANSA ;
- référence provider ;
- opérateur ;
- voyageur ;
- trajet/séjour/activité ;
- date/heure ;
- siège/chambre si applicable ;
- QR/barcode/signature selon capability ;
- conditions ;
- statut ;
- données minimales offline.

Le mode offline ne transforme jamais un état pending en confirmation et ne prouve pas à lui seul qu'un QR est accepté par le partenaire.

## 12. Notifications, support et incidents

Événements Partner/Travel à router vers Notification + Case Management lorsque pertinent :

- action partenaire requise ;
- document/certificat expirant ;
- changement approuvé/rejeté ;
- campagne activée/expirée ;
- provider outage ;
- booking inconnu ;
- paiement sans confirmation provider ;
- annulation provider ;
- remboursement en retard ;
- settlement/reconciliation break ;
- incident sécurité/compliance.

Les notifications ne remplacent jamais la source de vérité du Case ou du domaine métier.

## 13. Economics et settlement

Pour chaque booking/promotion/transaction partenaire, séparer au minimum :

- montant client ;
- taxes ;
- frais ;
- remise ;
- financeur de la remise ;
- commission/revenue share MANSA ;
- montant dû au provider ;
- devise ;
- FX/spread si applicable ;
- refund ;
- settlement status ;
- reconciliation status.

Aucune API n'est présumée gratuite. Aucune commission MANSA n'est présumée acquise sans contrat.

## 14. Security gates

Le portail et Travel doivent respecter au minimum :

- tenant isolation ;
- RBAC/ABAC ;
- MFA/passkeys sur actions sensibles ;
- session/device controls ;
- secrets hors browser/client ;
- Vault/KMS ;
- maker-checker ;
- attachment scanning ;
- safe links/anti-phishing ;
- rate limiting ;
- signed webhooks/callbacks ;
- PII minimization ;
- encryption transit/at-rest ;
- audit tamper-evident ;
- séparation Sandbox/Production.

## 15. Acceptance matrix consolidée

### Portal / Partner

- partner submits change -> Control reçoit l'alerte ;
- critical change cannot self-approve ;
- government regulated tariff follows required approval chain ;
- simple hotel content follows lighter policy only if configured ;
- request changes round-trip preserves history ;
- rejected item never publishes ;
- scheduled publication activates at correct local time ;
- expiration removes content from every approved placement ;
- pause/revoke propagates ;
- partner message creates or enriches a Case ;
- unanswered urgent request escalates ;
- multi-role organization sees only authorized modules ;
- cross-tenant access fails ;
- new content represented by an existing UI schema does not require app release ;
- unsupported experience returns `DEVELOPMENT_REQUIRED`.

### Travel

- Bus search aggregates multiple providers without losing provider identity ;
- no-API company can manage controlled inventory through Partner Portal ;
- import validates source/version/freshness ;
- expired hold releases inventory ;
- concurrent booking does not overbook ;
- duplicate submission remains idempotent ;
- provider timeout yields `UNKNOWN`, not false confirmation ;
- successful payment + rejected booking triggers compensation/reconciliation ;
- cancellation and full/partial refund follow provider policy ;
- offline ticket is readable but cannot mutate booking state ;
- Jini cannot invent trip data ;
- stale live status displays freshness warning ;
- country/legal capability can hide a service ;
- multi-currency quote preserves FX snapshot ;
- commission and provider payable reconcile ;
- provider replacement does not require redesign of the client app when normalized contract remains stable.

## 16. Documentation routing

Lire avec :

- `82-referentiel-final-et-matrice-globale-mansa.md` ;
- `83-production-readiness-canonique-mansa.md` ;
- `84-matrice-globale-operationnelle-mansa.md` ;
- `85-partner-commissions-settlement-reconciliation-canonique.md` ;
- `95-global-partner-portal-content-distribution-canonique-mansa.md` ;
- `96-travel-mobility-booking-canonique-mansa.md` ;
- `97-portal-travel-canonical-routing-and-migration.md` ;
- les documents Identity/RBAC, Provider Registry, API/Developer Portal, Workflow/Rules, Case Management, Notifications, Loyalty/Cashback, Security, Multi-country, Legal/Compliance, Payments/Ledger, FX et Mansa Pass présents dans le dépôt.

Le fait qu'un domaine soit référencé ici signifie **raccordement fonctionnel requis**, pas implémentation démontrée.

## 17. Statut de réalisation

- `SPECIFIED / DOCUMENTED` : règles et raccordements définis dans les documents 95–98.
- `PARTIAL` : seulement si un sous-ensemble du code existant est inspecté, testé et relié à ces contrats.
- `IMPLEMENTED` : code + tests + comportement vérifié pour le périmètre annoncé.
- `DEPLOYMENT_VERIFICATION_REQUIRED` : code présent mais environnement réel non vérifié.
- `PRODUCTION_VERIFIED` : preuves runtime, sécurité, provider readiness, settlement/reconciliation et observabilité disponibles.

À ce stade, ce document ne doit pas être utilisé comme preuve de disponibilité Production.