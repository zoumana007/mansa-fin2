# MANSA Commerce / Pro — extension canonique plateforme professionnelle universelle

## 0. Statut, portée et relation aux documents existants

Ce document est une extension normative et additive de :

- `docs/06-applications/75-application-commercant-mansa.md` ;
- `docs/06-applications/77-portail-web-commercant-mansa.md` ;
- `docs/03-plateforme-transverse/110-commerce-catalogue-stock-point-de-vente-mansa.md` ;
- `docs/06-applications/44-application-commerce-mansa-gestion-entreprise-ventes-catalogue-stock-employes-paiements-et-reglements.md` ;
- `docs/06-applications/61-plateforme-intelligence-artificielle-jini-mansa-assistant-conversationnel-automatisations-outils-modeles-memoire-controlee-securite-gouvernance-et-supervision.md` ;
- `docs/06-applications/64-observabilite-supervision-gestion-incidents-techniques-mansa-logs-metriques-traces-alertes-sla-slo-centre-incidents-astreinte-communication-post-mortem-et-administration-centralisee.md` ;
- `docs/06-applications/67-gestion-versions-mises-a-jour-parc-appareils-mansa-applications-mobiles-web-tpe-dab-terminaux-agents-compatibilite-distribution-supervision-securite-et-administration-centralisee.md` ;
- `docs/03-plateforme-transverse/jini-voice-telephonie-intelligente.md`.

Il ne remplace aucune exigence valide déjà présente. En cas de chevauchement, la règle la plus stricte en matière de sécurité, conformité, isolation des données, audit, ledger, permissions, consentement et traçabilité prévaut.

L’objectif est de faire de MANSA Commerce / Pro une plateforme professionnelle universelle, modulaire, multi-écrans et multi-secteurs, exploitable par Codex sans dépendre d’un fournisseur externe particulier.

Aucune intégration partenaire, capacité fiscale, signature électronique, méthode de paiement, ERP, certification ou fonction réglementée ne doit être affichée comme disponible en production sans contrat, support technique, conformité et activation réelle.

---

# 1. Principes transverses obligatoires

1. Toute donnée financière ayant un impact monétaire doit être reliée à une référence immuable et, lorsque pertinent, au ledger MANSA.
2. Les opérations sensibles utilisent idempotence, contrôles de concurrence, audit et permissions explicites.
3. Les fonctions sont pilotées par `country`, `legalEntity`, `brand`, `site`, `channel`, `role`, `subscription`, `risk`, `featureFlag`, `providerCapability` et `effectiveDate`.
4. Les permissions combinent RBAC et ABAC ; les droits sont évalués à l’action et non seulement à l’ouverture d’un écran.
5. Le système est multi-pays, multi-devises, multi-langues et doit fonctionner sur réseau faible.
6. Les données de deux entités juridiques ne doivent jamais être mélangées par défaut.
7. Les consolidations multi-entités sont des vues de reporting autorisées, jamais une fusion des soldes, journaux ou données sources.
8. Les modèles utilisent des identifiants globaux stables, timestamps UTC, timezone métier explicite et historique de version.
9. Jini peut suggérer, résumer, préparer ou détecter ; il ne doit pas exécuter seul une action financière, destructrice, réglementaire ou à risque sans politique et confirmation appropriées.
10. Toute fonction décrite ci-dessous doit exposer états `loading`, `empty`, `error`, `permission_denied`, `offline`, `stale`, `sync_pending` lorsque pertinent.

---

# 2. Architecture UX multi-surfaces

## 2.1 Surfaces

### Mobile Pro

Navigation recommandée : `Accueil`, `Vendre/Encaisser`, `Activité`, `Clients`, `Plus`.

Priorités : actions rapides, alertes, ventes, commandes, caisse, stock, clients, rendez-vous, incidents. Les tableaux complexes utilisent cartes résumées puis drill-down. Les actions critiques ouvrent un écran dédié ou une bottom sheet avec confirmation et résumé d’impact.

### Tablette

Utilise navigation rail ou sidebar compacte. Deux panneaux autorisés pour catalogue/panier, commande/détail, planning/fiche client, stock/mouvement. Doit supporter portrait et paysage.

### POS / caisse tactile

Mode paysage prioritaire. Zones : catalogue/recherche, panier, client, prix/remise, actions commande, total, moyen d’encaissement, état caisse, périphériques. Cibles tactiles larges, très peu de texte, retour visuel immédiat, raccourcis clavier/scanner possibles.

### Web Desktop / PWA

Sidebar persistante, breadcrumbs, tables denses, filtres mémorisables, vues enregistrées, colonnes configurables, pagination/cursor pagination, bulk actions contrôlées, exports asynchrones, drawers de détail rapides et pages profondes pour configuration.

### Customer Display

Affiche uniquement données destinées au client : panier, prix, taxes, remises, total, QR/paiement, pourboire si activé, fidélité autorisée, statut. Aucun coût, marge, note interne, donnée employé sensible ou donnée d’un autre client.

## 2.2 États UX obligatoires

Chaque écran métier définit :

- `LOADING_INITIAL` ;
- `LOADING_MORE` ;
- `EMPTY_FIRST_USE` ;
- `EMPTY_FILTERED` ;
- `ERROR_RETRYABLE` ;
- `ERROR_BLOCKING` ;
- `OFFLINE_READ_ONLY` ;
- `OFFLINE_DRAFT_ALLOWED` ;
- `STALE_CACHE` ;
- `SYNC_PENDING` ;
- `PERMISSION_DENIED` ;
- `FEATURE_DISABLED` ;
- `PROVIDER_UNAVAILABLE`.

## 2.3 Recherche et filtres

Recherche globale autorisée sur produits, commandes, clients consentis, factures, projets, contrats, employés, fournisseurs et incidents selon droits. Les résultats doivent être isolés par entité/site. Les filtres sauvegardés doivent conserver contexte, propriétaire et visibilité.

---

# 3. Matrice sectorielle

| Secteur | Modules recommandés | Optionnels | Écrans/objets clés | KPIs principaux | Intégrations |
|---|---|---|---|---|---|
| Freelance / consultant | clients, devis, contrats, projets, temps, factures | abonnements, agenda | Project, Quote, Timesheet, Milestone | CA, marge, heures facturables, DSO | Jini, Jini Voice, Annuaire |
| Artisan / prestataire | devis, planning, interventions, stock pièces, factures | SAV, abonnements | WorkOrder, ServiceBooking, Deposit | marge chantier, délais, retours | Jini, TPE, Annuaire |
| Boutique | POS, catalogue, stock, fidélité, retours | gift cards, click&collect | Product, Sale, Return | CA, panier, marge, rupture | TPE, Annuaire |
| Supermarché | POS rapide, stock, lots, prix, promos, inventaires | balance, fidélité | SKU, Batch, PriceRule | débit caisse, casse, rupture | TPE, scanner, balance |
| Restaurant / café | tables, commandes, cuisine, réservations, pourboires | waitlist, livraison | Table, Ticket, Course, KDS | ticket moyen, rotation table, prep time | TPE, kitchen printer, Annuaire |
| Hôtel | réservation, chambres, dépôts, factures, services | memberships | Stay, Room, Folio, Deposit | ADR, occupation, revenu séjour | Annuaire, Jini Voice |
| Pharmacie / parapharmacie | lots, expiration, stock, série si requis | fidélité limitée | Batch, Expiry, Supplier | rupture, péremption, marge | scanner, conformité pays |
| Garage | rendez-vous, véhicule, VIN, devis, pièces, SAV | memberships | Vehicle, WorkOrder, VIN | marge intervention, temps atelier | Jini Voice, TPE |
| Salon / coiffure | agenda, ressources, services, waitlist, pourboires | packs séances | Booking, Service, StaffSlot | occupation, rebooking, CA/employé | Annuaire, Jini Voice |
| Clinique / cabinet | planning, services, facturation, consentements | waitlist | Appointment, ServiceInvoice | taux présence, créneaux, recettes | Jini Voice, conformité stricte |
| École / formation | inscriptions, abonnements, échéances, factures | memberships, QR accès | Enrollment, Plan, Invoice | recouvrement, renouvellement | Annuaire, Services |
| Station-service | POS, produits, unités, équipes, caisse | flotte, fidélité | Pump/TerminalRef, Sale | volumes, marge, écarts | TPE, périphériques |
| E-commerce | catalogue, commandes, stock, click&collect, API | marketplace connectors | Order, Fulfillment, Cart | conversion, AOV, retour | API, Annuaire, webhooks |
| Événementiel | billets/services, commandes programmées, dépôts | waitlist, QR | EventOrder, CapacitySlot | remplissage, revenu, no-show | Annuaire, QR |
| Association autorisée | membres, cotisations, factures/reçus | dons si autorisés | Membership, Contribution | recouvrement, membres actifs | paiements selon cadre |
| PME | ventes, achats, dépenses, comptes, employés | projets, API | LegalEntity, Approval | CA, marge, cash-flow | comptabilité, Jini |
| Grande entreprise | multi-entités, SSO, API, approvals, consolidation | white-label | Group, Entity, Policy | consolidation, SLA, risques | ERP/CRM via connecteurs |

La configuration sectorielle est un preset. Elle n’autorise jamais automatiquement une fonction réglementée.

---

# 4. Multi-entreprises, multi-enseignes et holding

## 4.1 Modèles

- `BusinessGroup`
- `LegalEntity`
- `Brand`
- `BusinessUnit`
- `Site`
- `SettlementAccountBinding`
- `EntitlementSet`
- `EntityMembership`
- `EntityContextSession`

Chaque `LegalEntity` possède son propre `country`, `taxProfile`, `ledgerScope`, `settlementAccounts`, `KYB`, `entitlements`, `retentionPolicy` et `dataBoundary`.

## 4.2 Règles

- Un utilisateur peut appartenir à plusieurs entités avec droits différents.
- Le contexte actif est toujours visible dans l’UI.
- Toute mutation transmet explicitement `legalEntityId` et, si nécessaire, `siteId`.
- Les exports consolidés indiquent les entités sources.
- Les règlements, fonds, journaux et documents fiscaux ne sont jamais fusionnés.
- Changer de contexte doit invalider caches non compatibles et recalculer permissions.

---

# 5. Franchise, siège et filiales

Modèles : `FranchiseNetwork`, `HeadOfficePolicy`, `LocalOverride`, `PolicyVersion`, `ConfigurationConflict`.

Une politique peut être `MANDATORY`, `RECOMMENDED`, `LOCAL_ALLOWED`, `LOCAL_FORBIDDEN`.

Peuvent être gérés centralement : catalogue, nomenclature, prix recommandés, prix imposés si juridiquement permis, promos, branding, procédures, checklist, rôles, objectifs, campagnes, formations.

Les exceptions locales enregistrent auteur, motif, date d’effet, approbateur et expiration. Les conflits ne sont jamais résolus silencieusement : l’UI affiche source, priorité et valeur finale.

---

# 6. Comptabilité opérationnelle

## 6.1 Modèles

- `AccountingCategory`
- `ChartOfAccountMapping`
- `OperationalJournal`
- `JournalEntryReference`
- `AccountingPeriod`
- `PeriodClose`
- `AccountingExportJob`
- `AccountingConnector`

Les ventes, achats, dépenses, frais, taxes, règlements, avoirs et corrections doivent être catégorisables. Une correction crée une nouvelle écriture ou note d’ajustement ; elle ne modifie jamais rétroactivement l’historique financier.

Connecteurs abstraits : API, fichier, SFTP, webhook ou import manuel. Aucun nom de fournisseur n’est requis dans le noyau.

États période : `OPEN`, `SOFT_CLOSED`, `CLOSED`, `REOPEN_REQUESTED`, `REOPENED`.

---

# 7. Contrats, devis signés et bons

Modèles : `CommercialDocument`, `DocumentVersion`, `Approval`, `SignatureEnvelopeRef`, `Attachment`, `DocumentLink`.

Types : `QUOTE`, `PURCHASE_ORDER`, `CONTRACT`, `DELIVERY_NOTE`, `GOODS_RECEIPT`, `AMENDMENT`, `CERTIFICATE`.

États : `DRAFT`, `IN_REVIEW`, `APPROVED`, `SENT`, `VIEWED`, `ACCEPTED`, `REJECTED`, `SIGNED`, `EXPIRED`, `CANCELLED`, `ARCHIVED`.

La signature électronique est un provider abstrait activé seulement si disponible et conforme. Chaque document conserve version, hash, auteur, approbations, pièces jointes et liens vers facture, paiement, projet ou commande.

---

# 8. Abonnements, memberships et packs vendus par le professionnel

Modèles : `MerchantSubscriptionPlan`, `MerchantSubscription`, `MerchantMembership`, `SessionPack`, `SubscriptionInvoice`, `EntitlementGrant`.

Gérer fréquence, prix, devise, essai, date d’effet, renouvellement, pause, reprise, résiliation, échéances, échec de paiement, relances, remboursements, droits d’accès, QR/badge et nombre de séances.

États abonnement : `DRAFT`, `TRIALING`, `ACTIVE`, `PAST_DUE`, `PAUSED`, `CANCEL_AT_PERIOD_END`, `CANCELLED`, `EXPIRED`.

Ne pas confondre l’abonnement vendu au client final avec l’abonnement logiciel MANSA du commerçant.

---

# 9. Acomptes et dépôts de garantie

Modèles : `CustomerDeposit`, `DepositApplication`, `DepositRelease`, `DepositRetentionReason`.

Types : acompte, réservation, caution, dépôt remboursable. Les fonds sont distingués comptablement lorsque requis. Une retenue exige motif, montant, preuve et permission. États : `REQUESTED`, `RECEIVED`, `PARTIALLY_APPLIED`, `FULLY_APPLIED`, `RELEASE_PENDING`, `RELEASED`, `PARTIALLY_RETAINED`, `RETAINED`, `DISPUTED`.

---

# 10. Retours, échanges et avoirs

Modèles : `ReturnRequest`, `ReturnLine`, `ExchangeOrder`, `CreditNote`, `RestockDecision`.

Gérer retour total/partiel, avec/sans reçu selon politique, échange, différence de prix, taxes, remise en stock, quarantaine, dommage, remboursement et avoir. Les retours manager-only utilisent approbation. Le stock final est dérivé d’un mouvement traçable.

---

# 11. Garanties, SAV et réparations

Modèles : `WarrantyPolicy`, `WarrantyInstance`, `ServiceCase`, `RepairJob`, `LoanerAsset`, `SupplierRMA`.

États SAV : `OPEN`, `DIAGNOSIS`, `WAITING_CUSTOMER`, `WAITING_PART`, `IN_REPAIR`, `READY`, `REPLACED`, `RETURNED_TO_SUPPLIER`, `CLOSED`, `CANCELLED`.

Support des numéros de série, IMEI, VIN, photos facultatives, coûts, facturation SAV, notifications et historique produit.

---

# 12. Projets, prestations et feuilles de temps

Modèles : `Project`, `ProjectMilestone`, `Task`, `Deliverable`, `ProjectBudget`, `TimeEntry`, `Timesheet`, `BillableRate`.

Facturation : temps, forfait, jalon, retainer ou mixte. Le projet suit client, devis, budget, dépenses, collaborateurs, statut, marge estimée et documents.

Time tracking : chronomètre, saisie manuelle, heures facturables/non facturables, approbation et correction auditable. Une correction ne supprime pas l’ancienne valeur ; elle enregistre `before`, `after`, `reason`, `actor`, `approvedBy`.

---

# 13. Workflows d’approbation internes

Modèles : `ApprovalPolicy`, `ApprovalRule`, `ApprovalRequest`, `ApprovalStep`, `ApprovalDecision`.

Cibles : achats, dépenses, remises, remboursements, prix, fournisseurs, compte de règlement, annulations majeures, write-off, campagnes, exports sensibles.

Conditions : montant, rôle, pays, secteur, site, risque, abonnement, devise, catégorie.

Modes : `SINGLE`, `MAKER_CHECKER`, `SEQUENTIAL_MULTI_LEVEL`, `PARALLEL_QUORUM`.

États : `DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`, `EXPIRED`, `SUPERSEDED`.

---

# 14. Connecteurs externes

Interface conceptuelle :

```ts
interface CommerceConnector {
  capabilities(): ConnectorCapability[];
  authorize(input: AuthorizationInput): Promise<AuthorizationResult>;
  pull(cursor?: string): Promise<SyncBatch>;
  push(batch: ChangeBatch): Promise<PushResult>;
  handleWebhook(event: SignedWebhook): Promise<WebhookResult>;
  health(): Promise<ConnectorHealth>;
}
```

Catégories : comptabilité, ERP, CRM, e-commerce, calendrier, marketplace, livraison, signature.

Sécurité : OAuth, API key, mTLS ou mécanisme fournisseur ; secrets chiffrés ; scopes minimaux ; rotation ; sandbox. Gérer mapping, sync directionnelle, retries, idempotence, webhooks, conflits et dead-letter queue.

États : `DISABLED`, `CONFIGURING`, `AUTHORIZING`, `ACTIVE`, `DEGRADED`, `ERROR`, `SUSPENDED`, `REVOKED`.

---

# 15. API Commerce publique / partenaire

Préfixe recommandé : `/v1/commerce/...`.

Domaines : catalogues, stocks, commandes, paiements, factures, clients consentis, réservations, reporting, webhooks.

Authentification : OAuth2 client credentials ou méthode approuvée. Scopes fins, rate limits, idempotency keys, signatures webhook, sandbox, versioning et journaux.

Exemples :

```http
GET    /v1/commerce/catalog/products
POST   /v1/commerce/catalog/products
PATCH  /v1/commerce/catalog/products/{id}
GET    /v1/commerce/inventory
POST   /v1/commerce/inventory/adjustments
POST   /v1/commerce/orders
GET    /v1/commerce/orders/{id}
POST   /v1/commerce/invoices
GET    /v1/commerce/customers/{id}
POST   /v1/commerce/bookings
POST   /v1/commerce/webhook-endpoints
GET    /v1/commerce/reports/jobs/{id}
```

---

# 16. White-label / branding Pro

Modèles : `MerchantBrandTheme`, `DomainBinding`, `DocumentBrandProfile`, `BrandApproval`.

Thèmes, logo, couleurs, documents, reçus, mini-sites et sous-domaines sont activés contractuellement. L’identité réglementaire MANSA, mentions obligatoires et informations de paiement ne peuvent pas être masquées. Preview Admin obligatoire avant publication.

---

# 17. Pricing avancé et historique des prix

Modèles : `MerchantPriceBook`, `MerchantPriceRule`, `PriceVersion`, `PriceSnapshot`, `PriceChangeAudit`.

Dimensions : magasin, canal, segment, B2B, quantité, horaire, jour, campagne, livraison, abonnement, devise, coût, marge minimum.

Chaque vente conserve un snapshot des règles appliquées. Les changements sont prospectifs. Les conflits utilisent priorité explicite et simulation avant publication.

Historique : ancienne valeur, nouvelle valeur, auteur, motif, date d’effet, site, canal, approbation.

---

# 18. Promotions complexes

Types : `BUY_X_GET_Y`, bundle, quantity break, menu, happy hour, produit offert, seuil panier, mix-and-match, coupon, segment, géolocalisation, canal, période.

Modèle `PromotionRuleSet` avec `stackingPolicy`, `cap`, `priority`, `eligibility`, `effectiveWindow`. Une simulation retourne prix avant/après, règles appliquées, règles rejetées et raison.

---

# 19. Prévision stock et réapprovisionnement

Modèles : `DemandForecast`, `ReorderSuggestion`, `SafetyStockPolicy`, `SupplierLeadTime`, `PurchaseOrderDraft`.

Entrées : historique, saisonnalité, promotions, commandes, lead time, stock de sécurité. Sorties : risque rupture, surstock, quantité suggérée, date recommandée et confiance.

Jini peut suggérer et expliquer ; aucune commande fournisseur n’est envoyée sans confirmation humaine et permissions.

---

# 20. Prévision ventes et trésorerie

Modèles : `SalesForecast`, `CashFlowForecast`, `ForecastScenario`, `ForecastQuality`.

Scénarios : `OPTIMISTIC`, `BASE`, `PRUDENT`. Inclure ventes attendues, règlements MANSA, factures clients/fournisseurs, abonnements, dépenses récurrentes, salaires, taxes et échéances. Toujours afficher horizon, date de calcul, sources et qualité des données. Ne jamais présenter une prévision comme certitude.

---

# 21. Détection d’anomalies et fraude interne

Signaux : remboursements inhabituels, remises excessives, écarts caisse, annulations répétées, stock anormal, changements prix fréquents, ventes hors horaires, appareil inhabituel.

Modèles : `CommerceRiskSignal`, `CommerceRiskAlert`, `InvestigationCase`, `EvidenceReference`.

États : `OPEN`, `TRIAGED`, `INVESTIGATING`, `ACTION_REQUIRED`, `RESOLVED`, `FALSE_POSITIVE`, `ESCALATED`.

Aucune suppression, licenciement, blocage financier ou accusation automatique à partir d’un score seul.

---

# 22. Commissions vendeurs et pourboires

## Commissions

Modèles : `SalesCommissionPlan`, `CommissionRule`, `CommissionAccrual`, `CommissionAdjustment`.

Dimensions : employé, équipe, site, produit, catégorie, objectif ; fixe, %, paliers, seuils, période. Les remboursements peuvent déclencher clawback. Validation manager configurable.

## Pourboires

Modèles : `TipAllocationPolicy`, `TipPool`, `TipShare`.

Répartition individuelle, pool, fixe, %, heures ou rôle. Historique et transparence employé. Les retenues ne sont permises que si le cadre local le permet et la configuration l’active.

---

# 23. Fidélité locale, MansaPoints et cartes cadeaux

`MerchantLoyaltyProgram` est distinct de MansaPoints.

Le programme local peut gérer points, stamps, niveaux, récompenses, expiration, exclusions et multi-sites. Synchronisation avec Annuaire/App Client uniquement avec consentement et activation.

Cartes cadeaux / bons d’achat : `GiftCardProgram`, `GiftCard`, `GiftCardLedgerEntry`. Émission, activation, solde, utilisation partielle, expiration, transfert et perte/vol selon politique. Ne jamais les représenter comme monnaie électronique universelle sans cadre approprié.

---

# 24. Listes d’attente, click & collect et commandes programmées

## Waitlist

`WaitlistEntry` : position, estimation, capacité, contact, notification, check-in, abandon, conversion réservation/table/créneau.

## Click & collect

`PickupOrder` : point retrait, créneau, préparation, prêt, code/QR, remise, no-show, retour.

## Scheduled orders

`ScheduledOrder` : date/heure, récurrence éventuelle, capacité, préparation différée, paiement immédiat/différé selon politique, cut-off modification/annulation.

---

# 25. Retours fournisseurs

Modèles : `SupplierReturn`, `SupplierReturnLine`, `SupplierRMAReference`, `SupplierCreditNoteReference`.

Motifs : défaut, surlivraison, lot expiré, erreur, rappel. L’action crée les ajustements stock appropriés et se rapproche de la facture fournisseur lorsque disponible.

---

# 26. Centre d’incidents magasin

Modèles : `StoreIncident`, `IncidentImpact`, `IncidentTimeline`, `IncidentWorkaround`, `IncidentEscalation`.

Types : caisse, TPE, imprimante, scanner, balance, réseau, électricité, stock, livraison, sécurité.

Champs : site, appareil, priorité, impact, SLA, propriétaire, workaround, fournisseur éventuel, historique. Les incidents techniques peuvent être corrélés à l’observabilité MANSA.

---

# 27. Mode dégradé par surface

| Surface | Lecture cache | Brouillons | Opérations financières | Synchronisation |
|---|---|---|---|---|
| Mobile Pro | oui, avec badge obsolète | oui | interdites sauf mécanisme explicitement approuvé | queue locale idempotente |
| Tablette | oui | oui | idem | reprise par lot |
| POS | catalogue/prix validés selon TTL | panier/commande locale | paiement offline uniquement si capacité fournisseur certifiée et activée | journal local + déduplication |
| Web/PWA | cache limité | brouillons selon module | pas d’action irréversible sans serveur | retry contrôlé |
| Customer Display | dernière session active uniquement | non | aucune initiation autonome | suit POS |

Chaque élément cache possède `cachedAt`, `sourceVersion`, `ttl`, `staleReason`.

---

# 28. Périphériques et parc POS

Modèles : `PeripheralDevice`, `PeripheralCapability`, `DeviceBinding`, `DeviceHealth`, `FleetDeployment`.

Périphériques : scanner, imprimante, tiroir, balance, customer display, terminal paiement, kitchen printer, badge reader, NFC.

Fonctions : capability detection, appairage, test, statut santé, fallback, configuration par site.

Fleet update : canary, rollout %, maintenance window, minimum version, forced update sécurité critique, rollback et compatibilité backend.

Supervision : uptime, batterie, stockage, réseau, dernière synchro, version, périphériques, erreurs, inventaire. Redémarrage/logs distants uniquement si permis techniquement et contractuellement.

---

# 29. Preuves photo/vidéo facultatives

Modèle `EvidenceMedia` avec `purpose`, `consentRef`, `capturedAt`, `retentionPolicy`, `watermark`, `accessPolicy`.

Usages : livraison, retour, casse, SAV, réception fournisseur. Jamais obligatoire si non nécessaire. Accès restreint, rétention minimale et suppression conforme.

---

# 30. Analytics avancés, benchmark interne, objectifs et budgets

Dimensions : employé, magasin, canal, produit, catégorie, heure, campagne, segment client, marge, stock, commandes, remboursements, Annuaire, préparation, satisfaction.

Drill-down autorisé selon permission. Comparaison périodes avec timezone et périmètre explicites.

Benchmark : uniquement entre sites d’une même organisation/enseigne autorisée. Aucun partage inter-marchands.

Modèles : `CommerceGoal`, `CommerceBudget`, `GoalProgress`, `InternalBenchmarkMetric`.

Objectifs : ventes, marge, dépenses, stock, équipe. Budget mensuel avec responsable, période, seuils et alertes.

---

# 31. Taxes locales par pays

Modèles : `TaxProfile`, `TaxCategory`, `TaxRule`, `TaxExemption`, `FiscalNumberingPolicy`, `EInvoicingConnectorRef`.

Gérer taxes incluses/exclues, exonérations, catégories, règles produit/service, numérotation et exports. E-invoicing uniquement si réglementation et partenaire réels. Aucune obligation fiscale universelle hardcodée.

---

# 32. Unités métier, services non stockables, packs et identifiants uniques

## Unités

`UnitOfMeasure` : kg, g, L, mL, m, m², m³, heure, jour, nuitée, séance, personne, carton, pièce, forfait, abonnement. Conversions explicites et versionnées.

## Services non stockables

`ServiceOffering` : durée, ressource, capacité, tarif, options, acompte, planning, taxe et facturation sans stock physique.

## Packs / bundles

`BundleDefinition` : composants, quantités, substitutions, prix, marge, disponibilité et décomposition reçu/facture.

## Série / IMEI / VIN

`UniqueTrackedItem` relie achat, réception, vente, retour, garantie et SAV. Visibilité selon rôle.

---

# 33. Traçabilité des secteurs réglementés

Modèles : `TraceabilityLot`, `TraceabilityEvent`, `RegulatedSectorProfile`.

Suivre lot, série, fournisseur, réception, vente, retour, documents. Activation uniquement par pays/secteur après validation. Les écrans non concernés ne doivent pas exposer cette complexité.

---

# 34. Restauration configuration métier

Modèles : `BusinessConfigurationSnapshot`, `ConfigurationDiff`, `ConfigurationRestoreRequest`.

Seuls paramètres non financiers peuvent être restaurés. Preview obligatoire avant restauration. Une restauration crée une nouvelle version ; elle ne réécrit jamais ventes, ledger ou audits.

---

# 35. Mode démonstration / formation et centre de formation employés

`TrainingTenant` ou `DemoMode` est isolé de la production, réinitialisable, données fictives uniquement, aucun impact caisse/stock/ledger réel.

`TrainingModule`, `Lesson`, `Quiz`, `RoleLearningPath`, `CompletionRecord` permettent tutoriels, procédures, vidéos/docs configurés, quiz, certification interne et onboarding par rôle.

---

# 36. Checklist ouverture / fermeture magasin

Modèles : `OperationalChecklistTemplate`, `ChecklistRun`, `ChecklistItemResult`.

Tâches : caisse, TPE, stock critique, sécurité, ménage, équipements. Chaque run conserve auteur, heure, exceptions, notes et validation.

---

# 37. Portail fournisseur optionnel futur

Modèles : `SupplierPortalAccount`, `SupplierPurchaseOrderView`, `ASN`, `SupplierInvoiceSubmission`, `SupplierDispute`.

Accès séparé, isolation stricte, commandes reçues, disponibilité, ASN/expédition, factures, retours, documents et litiges. Activation contractuelle uniquement.

---

# 38. Modèle de données consolidé à ajouter

Codex doit prévoir au minimum les entités suivantes, sans dupliquer celles déjà existantes :

```text
BusinessGroup
LegalEntity
Brand
BusinessUnit
EntityMembership
FranchiseNetwork
HeadOfficePolicy
LocalOverride
AccountingCategory
ChartOfAccountMapping
AccountingPeriod
PeriodClose
CommercialDocument
DocumentVersion
MerchantSubscriptionPlan
MerchantSubscription
MerchantMembership
SessionPack
CustomerDeposit
ReturnRequest
ExchangeOrder
CreditNote
WarrantyPolicy
ServiceCase
RepairJob
Project
ProjectMilestone
TimeEntry
Timesheet
ApprovalPolicy
ApprovalRequest
CommerceConnectorConfig
MerchantBrandTheme
MerchantPriceBook
MerchantPriceRule
PriceSnapshot
PromotionRuleSet
DemandForecast
ReorderSuggestion
CashFlowForecast
CommerceRiskAlert
SalesCommissionPlan
TipAllocationPolicy
MerchantLoyaltyProgram
GiftCard
WaitlistEntry
PickupOrder
ScheduledOrder
SupplierReturn
StoreIncident
PeripheralDevice
DeviceHealth
EvidenceMedia
CommerceGoal
CommerceBudget
TaxProfile
UnitOfMeasure
ServiceOffering
BundleDefinition
UniqueTrackedItem
TraceabilityLot
BusinessConfigurationSnapshot
TrainingModule
OperationalChecklistTemplate
SupplierPortalAccount
```

Chaque table multi-tenant doit porter les clés de périmètre nécessaires (`legalEntityId`, `siteId`, etc.) et appliquer les policies d’isolation.

---

# 39. États normalisés

Les objets utilisent des enums explicites. Toute transition non autorisée retourne un code métier stable. Les transitions critiques doivent être exécutées côté serveur avec optimistic concurrency/version.

Pattern minimal :

```text
DRAFT -> SUBMITTED -> APPROVED -> ACTIVE -> COMPLETED
                         |           |
                      REJECTED    CANCELLED
```

Les objets financiers, abonnements, retours, SAV, approvals, incidents et connecteurs utilisent les états détaillés définis plus haut.

---

# 40. Événements métier

Événements à prévoir lorsque pertinents :

```text
commerce.entity.context.changed
commerce.franchise.policy.published
commerce.accounting.period.closed
commerce.document.approved
commerce.document.signed
commerce.subscription.activated
commerce.subscription.payment_failed
commerce.deposit.received
commerce.deposit.released
commerce.return.created
commerce.return.completed
commerce.warranty.case.opened
commerce.repair.completed
commerce.project.milestone.completed
commerce.timesheet.approved
commerce.approval.requested
commerce.approval.completed
commerce.connector.sync_failed
commerce.price_rule.published
commerce.promotion.published
commerce.reorder.suggested
commerce.cashflow.risk_detected
commerce.risk.alert.created
commerce.commission.accrued
commerce.tip.allocated
commerce.loyalty.reward.redeemed
commerce.gift_card.used
commerce.waitlist.called
commerce.pickup.ready
commerce.order.scheduled
commerce.supplier_return.created
commerce.store_incident.opened
commerce.device.health_changed
commerce.training.completed
commerce.checklist.completed
```

Tous les événements ont `eventId`, `occurredAt`, `actor`, `tenantScope`, `correlationId`, `schemaVersion` et idempotence consommateur.

---

# 41. Permissions additionnelles

Exemples :

```text
commerce.group.read
commerce.entity.switch
commerce.entity.consolidated_reporting.read
commerce.franchise.policy.manage
commerce.accounting.read
commerce.accounting.period.close
commerce.document.manage
commerce.document.approve
commerce.subscription.manage
commerce.deposit.manage
commerce.return.create
commerce.return.approve
commerce.warranty.manage
commerce.project.manage
commerce.timesheet.submit
commerce.timesheet.approve
commerce.approval.policy.manage
commerce.connector.manage
commerce.api.manage
commerce.branding.manage
commerce.price.manage
commerce.price.approve
commerce.promotion.manage
commerce.forecast.read
commerce.risk.investigate
commerce.commission.manage
commerce.tip.manage
commerce.loyalty.manage
commerce.giftcard.manage
commerce.waitlist.manage
commerce.pickup.manage
commerce.supplier_return.manage
commerce.incident.manage
commerce.device.manage
commerce.evidence.read
commerce.goal.manage
commerce.tax.configure
commerce.traceability.manage
commerce.configuration.restore
commerce.training.manage
commerce.checklist.manage
commerce.supplier_portal.manage
```

Les permissions sont filtrées par entité/site/pays et contraintes ABAC.

---

# 42. MANSA Control / administration

MANSA Control doit permettre, selon rôle :

- activer/désactiver modules par pays, secteur, entité, abonnement ou partenaire ;
- administrer presets sectoriels ;
- voir entités, groupes, franchises et isolation ;
- gérer entitlements et limites ;
- publier politiques franchise ;
- gérer connecteurs et secrets par référence sécurisée ;
- gérer API clients, scopes, quotas et webhooks ;
- approuver branding ;
- gérer règles fiscales configurables ;
- superviser pricing/promo à risque ;
- visualiser incidents, parc POS et santé connecteurs ;
- consulter audits ;
- gérer feature flags et rollouts ;
- lancer/annuler exports asynchrones ;
- administrer rétention médias ;
- superviser démo/formation ;
- publier configuration avec preview et rollback prospectif.

Aucune page Admin ne doit permettre une modification directe de l’historique ledger.

---

# 43. Edge cases obligatoires

1. Utilisateur avec droits différents dans deux entités.
2. Changement de contexte pendant un formulaire non sauvegardé.
3. Prix modifié pendant qu’un panier existe.
4. Promotion expirée entre création panier et paiement.
5. Retour sur produit dont le prix a changé.
6. Remboursement après commission vendeur déjà provisionnée.
7. Dépôt partiellement consommé puis réservation annulée.
8. Abonnement en `PAST_DUE` avec entitlement temporaire.
9. Deux managers approuvent simultanément la même demande.
10. Connector webhook reçu deux fois ou dans le désordre.
11. POS offline avec catalogue devenu obsolète.
12. Synchronisation après reconnexion avec conflits.
13. Série/IMEI déjà vendue dans un autre site.
14. Lot mis en quarantaine après commande créée.
15. Franchise change une politique pendant qu’un site a une exception locale.
16. Clôture comptable puis événement tardif.
17. Customer display perd la connexion au POS.
18. Périphérique change de capacité après update.
19. Photo de preuve expirée par rétention mais ticket toujours ouvert.
20. Export sensible demandé puis permission révoquée avant génération.

---

# 44. Tests d’acceptation minimum

## UX / surfaces

- navigation mobile, tablette, POS paysage, desktop et customer display ;
- loading/empty/error/offline/stale/sync ;
- responsive et accessibilité ;
- changement d’entité visible et sûr.

## Métier

- au moins un scénario E2E pour chacun des 17 secteurs listés ;
- multi-entités et franchise ;
- comptabilité opérationnelle et clôture ;
- contrat/devis/bon ;
- abonnement/membership ;
- dépôt ;
- retour/échange/avoir ;
- SAV/réparation ;
- projet/timesheet ;
- approval maker-checker ;
- connecteur sandbox ;
- API partenaire ;
- pricing/promotion ;
- forecast ;
- anomalie interne ;
- commission/pourboire ;
- fidélité/gift card ;
- waitlist/click&collect/scheduled order ;
- retour fournisseur ;
- incident magasin ;
- périphériques/fleet ;
- taxes/unités/services/bundles/séries/lots ;
- config restore ;
- demo/training/checklist.

## Sécurité

- isolation tenant/entity/site ;
- ABAC/RBAC ;
- secrets connecteurs ;
- rate limiting API ;
- idempotence ;
- signatures webhook ;
- MFA pour actions sensibles ;
- export et médias ;
- révocation appareil ;
- audit immuable.

## Résilience

- réseau faible ;
- offline puis reprise ;
- provider down ;
- duplicate events ;
- out-of-order webhooks ;
- rollback de déploiement POS ;
- cache stale ;
- files de synchronisation ;
- conflit de version.

---

# 45. Critères de définition terminée pour Codex

Un bloc n’est pas considéré terminé tant que :

1. le modèle de données et migrations sont définis ;
2. les services métier et transitions d’état existent ;
3. les permissions sont appliquées côté serveur ;
4. les endpoints ou events requis sont documentés et testés ;
5. les écrans nécessaires existent sur les surfaces concernées ;
6. les états loading/empty/error/offline sont traités ;
7. l’audit et l’observabilité sont branchés ;
8. les opérations financières sont reliées au ledger lorsque nécessaire ;
9. l’idempotence et les retries sont testés ;
10. la configuration Admin/feature flag existe si la capacité est configurable ;
11. les tests d’acceptation et edge cases passent ;
12. aucune intégration externe n’est marquée disponible sans capability réelle.

---

# 46. Matrice de couverture des 53 compléments

| # | Complément | Couverture principale |
|---|---|---|
| 1 | architecture écran par écran | §2 |
| 2 | parcours métier par secteur | §3 |
| 3 | multi-entreprises / holding | §4 |
| 4 | franchise / siège / filiales | §5 |
| 5 | comptabilité opérationnelle | §6 |
| 6 | contrats / devis / bons | §7 |
| 7 | abonnements vendus aux clients | §8 |
| 8 | acomptes / garanties | §9 |
| 9 | retours / échanges / avoirs | §10 |
| 10 | garanties / SAV | §11 |
| 11 | projets / prestations | §12 |
| 12 | time tracking | §12 |
| 13 | approvals internes | §13 |
| 14 | connecteurs externes | §14 |
| 15 | API Commerce | §15 |
| 16 | white-label | §16 |
| 17 | pricing avancé | §17 |
| 18 | promotions complexes | §18 |
| 19 | prévision stock | §19 |
| 20 | prévision ventes / trésorerie | §20 |
| 21 | anomalies / fraude interne | §21 |
| 22 | commissions vendeurs | §22 |
| 23 | pourboires employés | §22 |
| 24 | fidélité propre | §23 |
| 25 | cartes cadeaux | §23 |
| 26 | memberships | §8 |
| 27 | listes d’attente | §24 |
| 28 | click & collect | §24 |
| 29 | commandes programmées | §24 |
| 30 | retours fournisseurs | §25 |
| 31 | incidents magasin | §26 |
| 32 | mode dégradé | §27 |
| 33 | périphériques | §28 |
| 34 | fleet update | §28 |
| 35 | supervision POS | §28 |
| 36 | preuves photo/vidéo | §29 |
| 37 | analytics avancés | §30 |
| 38 | benchmark interne | §30 |
| 39 | objectifs/budgets | §30 |
| 40 | prévision trésorerie approfondie | §20 |
| 41 | taxes locales | §31 |
| 42 | unités métier | §32 |
| 43 | services non stockables | §32 |
| 44 | packs/bundles | §32 |
| 45 | série/IMEI/VIN | §32 |
| 46 | traçabilité réglementée | §33 |
| 47 | historique prix | §17 |
| 48 | restauration configuration | §34 |
| 49 | démo/formation | §35 |
| 50 | centre formation employés | §35 |
| 51 | checklist ouverture/fermeture | §36 |
| 52 | franchise approfondie | §5 |
| 53 | portail fournisseur futur | §37 |

---

# 47. Règles finales de cohérence

- Ce document doit être implémenté comme extension des documents 75 et 77, pas comme troisième produit séparé.
- Mobile Pro, POS, tablette, web et customer display utilisent les mêmes domaines métier et contrats API lorsque pertinent.
- Toute fonctionnalité peut être masquée par entitlement ou configuration sans fork de code par secteur.
- Les presets sectoriels configurent l’expérience ; ils ne dupliquent pas le backend.
- Les consolidations ne contournent jamais les frontières juridiques et financières.
- Les partenaires externes restent derrière des interfaces abstraites avec capability checks.
- Les données financières, audits, snapshots de prix et décisions d’approbation sont historisées.
- Les fonctions sensibles doivent rester explicables, traçables et réversibles prospectivement lorsque possible.
