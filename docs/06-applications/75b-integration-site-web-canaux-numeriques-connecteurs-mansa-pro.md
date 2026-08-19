# 75b — MANSA Pro : intégration d’un site web existant, e-commerce, canaux numériques et connecteurs externes

## 1. Statut et portée canonique

Ce document complète les spécifications historiques `75-application-commercant-mansa.md`, `77-portail-web-commercant-mansa.md`, `75a-integration-recus-facturation-communications-mansa-pro.md`, la plateforme d’intégration/API et la cartographie produit canonique 92–95.

Il ne crée ni nouveau produit, ni nouveau ledger, ni deuxième catalogue, ni moteur de paiement parallèle.

La règle canonique est : **un commerçant, indépendant ou business peut connecter à MANSA Pro son site web, son e-commerce ou ses canaux numériques déjà existants sans être obligé de les remplacer par un mini-site MANSA**.

Le mini-site MANSA reste une surface optionnelle pour les organisations qui en ont besoin. Un business qui possède déjà son propre site, domaine, boutique ou système de commande doit pouvoir conserver son identité numérique et connecter uniquement les capacités MANSA qu’il choisit et auxquelles il est réellement éligible.

En cas de divergence :

- la taxonomie produit 92–95 prévaut sur les anciens noms Commerce/Portail Commerçant ;
- les moteurs centraux Capability, Entitlement, Subscription/Billing, Pricing, Country/Legal, Provider Capability, Payments, Ledger, Settlement et Reconciliation restent autoritatifs ;
- ce document est la source de vérité de surface pour l’intégration `MANSA Pro <-> site/canaux existants`.

---

## 2. Objectifs

MANSA Pro doit permettre à un business de :

- conserver son site web actuel ;
- connecter son domaine et vérifier qu’il le contrôle ;
- synchroniser catalogue, produits, variantes, prix et disponibilité lorsque souhaité ;
- synchroniser stock et réservations de stock selon une source de vérité configurée ;
- recevoir des commandes créées depuis un site externe ;
- initier un checkout ou paiement MANSA depuis le site lorsque la capacité est disponible ;
- recevoir les statuts de paiement autoritatifs par API/webhook ;
- synchroniser clients uniquement dans le périmètre autorisé et avec minimisation/consentement appropriés ;
- synchroniser livraisons, retraits, réservations ou rendez-vous lorsque les modules sont activés ;
- connecter CRM, ERP, caisse, comptabilité, marketplace, calendrier ou autre système via connecteurs abstraits ;
- gérer imports/exports et migration sans verrouillage artificiel ;
- choisir entre intégration légère, intégration API complète ou mini-site MANSA.

---

## 3. Modes d’intégration

### 3.1 `LINK_ONLY`

Pour un business qui veut uniquement relier son site existant à MANSA :

- lien depuis fiche Hub/Pro ;
- bouton `Visiter le site` ;
- QR vers le domaine vérifié ;
- deep-link vers une page produit/commande autorisée ;
- aucun accès technique à des données MANSA sans credential/scopes.

### 3.2 `WIDGET_OR_BUTTON`

MANSA peut fournir des composants embarquables contrôlés, par exemple :

- bouton `Payer avec MANSA` ;
- bouton `Réserver` ;
- bouton `Voir la disponibilité` ;
- bouton `Suivre ma commande` ;
- QR de paiement ;
- lien de paiement ;
- widget de disponibilité ou de catalogue limité.

Les widgets doivent être versionnés, isolés, sécurisés, compatibles CSP et ne jamais exposer de secret serveur dans le navigateur.

### 3.3 `HOSTED_CHECKOUT`

Le site externe crée une session de checkout puis redirige vers une surface MANSA hébergée ou ouvre une expérience compatible.

Flux minimum :

`Site business -> création CheckoutSession -> affichage des moyens réellement disponibles -> paiement -> redirect UX -> webhook serveur -> commande marquée payée uniquement après confirmation autoritative`.

Le retour navigateur n’est jamais la source unique de vérité.

### 3.4 `API_SDK`

Pour les intégrations avancées :

- API catalogue ;
- API inventory ;
- API orders ;
- API checkout/payments ;
- API refunds lorsque autorisée ;
- API customers limitée/scopée ;
- API fulfillment ;
- webhooks ;
- SDK officiels lorsque disponibles ;
- versioning et politique de dépréciation.

### 3.5 `CONNECTOR_MANAGED`

Connecteur vers système tiers : ERP, CMS/e-commerce, CRM, comptabilité, marketplace, calendrier, livraison ou caisse.

Aucun fournisseur ne doit être codé en dur comme dépendance universelle. Chaque intégration concrète est un adapter derrière une interface générique et reste `PARTNER_OR_PROVIDER_DEPENDENT` jusqu’à activation réelle.

### 3.6 `MANSA_MINISITE`

Le mini-site MANSA reste une option :

- activable/désactivable ;
- non obligatoire ;
- utile pour un business sans site ;
- peut réutiliser le même catalogue, stock, commandes, branding et données autorisées ;
- ne doit pas créer un second catalogue ou une seconde logique de commande.

---

## 4. Onboarding d’un site existant

Parcours recommandé :

1. `MANSA Pro -> Paramètres -> Canaux & intégrations` ;
2. `Ajouter un canal` ;
3. choisir `Site existant`, `API/SDK`, `Widget`, `Connecteur`, `Marketplace`, `Calendrier`, `Autre` ;
4. renseigner domaine/URL ou système ;
5. vérifier propriété du domaine si nécessaire ;
6. choisir données/fonctions à synchroniser ;
7. choisir source de vérité par domaine de données ;
8. choisir environnement `DEMO/SANDBOX`, `RECETTE` ou `PRODUCTION` selon disponibilité ;
9. générer/configurer credentials/scopes si requis ;
10. tester la connexion ;
11. lancer validation de mapping ;
12. simuler import/synchronisation ;
13. afficher erreurs et conflits ;
14. demander activation Production lorsque requis ;
15. activer et superviser.

Aucune activation Production ne doit être automatique si KYB, contrat, legal, provider, security ou risk review reste requise.

---

## 5. Vérification domaine et identité de marque

Le business doit pouvoir déclarer :

- domaine principal ;
- sous-domaines autorisés ;
- nom de marque ;
- logo et assets autorisés ;
- URLs de retour ;
- URLs webhook ;
- liens sociaux/canaux ;
- domaine d’envoi si un provider connecté le permet.

La vérification de domaine peut utiliser des méthodes standards adaptées à l’architecture retenue, par exemple DNS ou fichier/meta de vérification.

Interdire :

- open redirects ;
- domaines non vérifiés utilisés comme redirect Production ;
- domaines ressemblant à MANSA destinés au phishing ;
- URLs avec schémas dangereux ;
- redirections vers domaines retirés ou compromis.

Toute modification sensible de domaine/redirect/webhook en Production doit être auditée et peut nécessiter step-up/maker-checker.

---

## 6. Source de vérité par donnée

Une synchronisation bidirectionnelle sans règle claire est interdite.

Pour chaque domaine, définir `sourceOfTruth` :

- `MANSA` ;
- `EXTERNAL_SYSTEM` ;
- `MERGED_WITH_RULES` uniquement lorsque le modèle supporte explicitement la résolution de conflits ;
- `READ_ONLY_FROM_MANSA` ;
- `READ_ONLY_FROM_EXTERNAL`.

Domaines concernés :

- produits ;
- variantes ;
- prix ;
- promotions ;
- stock ;
- commandes ;
- clients ;
- réservations ;
- fulfillment ;
- remboursements ;
- statuts ;
- documents ;
- points/fidélité si autorisés.

MANSA Control/Pro doit expliquer la source effective et les éventuels conflits.

---

## 7. Catalogue, produits et prix

Supporter :

- import complet initial ;
- import incrémental ;
- synchronisation événementielle ;
- synchronisation planifiée ;
- export ;
- mapping SKU/externalId/productId ;
- variantes ;
- catégories ;
- unités ;
- images ;
- taxes configurées par règles légales applicables ;
- prix par canal ;
- dates d’effet ;
- promotions ;
- produits archivés ;
- produits supprimés logiquement sans casser historique de commande.

Ne jamais écraser un prix autoritatif sans règle de priorité/versioning.

Les commandes historiques conservent leur snapshot de prix, taxe, remise et description nécessaire.

---

## 8. Stock et disponibilité

Le stock externe peut être :

- `LIVE` ;
- `RECENTLY_SYNCED` ;
- `MERCHANT_DECLARED` ;
- `ESTIMATED` ;
- `UNKNOWN`.

Le site/Hub/Pro ne doit jamais présenter une disponibilité obsolète comme live.

Prévoir :

- stock par établissement/entrepôt ;
- réservation temporaire ;
- expiration de réservation ;
- concurrence multi-canaux ;
- backorders uniquement si configurés ;
- stock de sécurité ;
- conflits de synchronisation ;
- reprise idempotente ;
- compteur de fraîcheur ;
- alertes de dérive.

Un petit commerce peut utiliser un mode simple `AVAILABLE / LOW / UNAVAILABLE` sans inventaire détaillé.

---

## 9. Commandes externes

Une commande créée sur le site du marchand peut être importée dans MANSA Pro avec :

- `externalOrderId` ;
- canal ;
- client minimisé ;
- lignes ;
- prix snapshot ;
- taxes/frais ;
- mode fulfillment ;
- statut paiement ;
- statut commande ;
- références de livraison/retrait ;
- timestamps ;
- correlationId ;
- idempotencyKey.

Statuts commande et paiement restent séparés.

Exemple : `ORDER_ACCEPTED` ne signifie pas `PAYMENT_SUCCEEDED`.

Un paiement réussi ne signifie pas automatiquement que le commerçant a accepté, préparé ou livré la commande.

---

## 10. Paiements, checkout et remboursements

Toutes les capacités de paiement externes réutilisent MANSA Pay/Payment Orchestration et les moteurs centraux.

Le site ne peut proposer qu’un moyen qui passe toutes les conditions effectives :

`Capability && Entitlement && Subscription && PricingReady && CountryReady && LegalReady && ComplianceReady && RiskReady && ProviderReady && MerchantEligible`.

Exemples :

- carte ;
- MANSA Pay ;
- Mobile Money ;
- QR ;
- virement ;
- autre rail réellement activé.

Les remboursements :

- sont idempotents ;
- ont permissions et limites ;
- suivent le rail d’origine ou une règle autorisée ;
- génèrent événements et documents ;
- ne réécrivent pas l’historique ;
- passent par Ledger/Settlement/Reconciliation.

---

## 11. Webhooks

Chaque endpoint webhook doit gérer :

- HTTPS ;
- secret/signature ;
- timestamp ;
- replay protection ;
- eventId unique ;
- retries avec backoff ;
- événements hors ordre ;
- doublons ;
- endpoint temporairement indisponible ;
- DLQ ou mécanisme équivalent ;
- redelivery manuel contrôlé ;
- rotation secret ;
- désactivation/révocation ;
- logs de livraison sans données sensibles inutiles.

Événements conceptuels possibles :

- `catalog.product.updated` ;
- `inventory.changed` ;
- `order.created` ;
- `order.updated` ;
- `checkout.completed` ;
- `payment.pending` ;
- `payment.succeeded` ;
- `payment.failed` ;
- `payment.refunded` ;
- `fulfillment.updated` ;
- `connector.sync.failed`.

Les noms définitifs doivent suivre le registre d’événements central.

---

## 12. Clients, CRM et consentements

Ne synchroniser que les données client nécessaires au cas d’usage autorisé.

Prévoir :

- externalCustomerId ;
- déduplication contrôlée ;
- identité MANSA séparée de l’identité CRM externe ;
- consentements marketing distincts du traitement de commande ;
- opt-out ;
- suppression/anonymisation selon règles ;
- rétention ;
- données mineurs renforcées si applicable ;
- droits d’accès/export/correction selon juridiction ;
- aucune fusion inter-marchands.

Un commerçant ne peut jamais accéder aux données d’un autre tenant.

---

## 13. Réseaux sociaux et canaux externes

MANSA Pro peut préparer l’architecture pour connecter, lorsqu’une intégration officielle et autorisée existe :

- réseaux sociaux ;
- messageries business ;
- marketplaces ;
- plateformes de réservation ;
- canaux publicitaires ;
- moteurs locaux de commerce.

Par défaut, une simple URL publique peut être enregistrée sans prétendre qu’une API officielle est connectée.

Chaque canal connecté possède :

- providerType ;
- connectionMode ;
- scopes ;
- credentials vaultés ;
- statut ;
- dernière synchro ;
- erreurs ;
- quotas ;
- ownership ;
- country/provider capability ;
- revoke.

---

## 14. Connecteurs et abstraction fournisseur

Créer une interface conceptuelle `CommerceConnector` ou équivalent :

- `connect()` ;
- `testConnection()` ;
- `pullCatalog()` ;
- `pushCatalog()` ;
- `pullInventory()` ;
- `pushInventory()` ;
- `pullOrders()` ;
- `pushOrderStatus()` ;
- `pullCustomers()` uniquement si autorisé ;
- `subscribeWebhooks()` ;
- `health()` ;
- `revoke()`.

Les implémentations concrètes sont isolées par provider.

Aucun fournisseur réel ne doit être marqué `AVAILABLE` sans contrat, credentials, tests et capability active.

---

## 15. Environnements

Séparation stricte :

- `DEMO` : données fictives, aucun mouvement réel ;
- `SANDBOX`/`RECETTE` : tests techniques et scénarios ;
- `PRODUCTION` : données et flux réels autorisés.

Credentials, webhooks, URLs, quotas, logs et configurations sont séparés par environnement.

Interdire l’utilisation d’un secret Sandbox en Production.

La promotion d’une config peut être assistée mais doit afficher un diff et ne jamais copier automatiquement des secrets.

---

## 16. Import, export et migration

Le business doit pouvoir entrer et sortir de l’écosystème sans lock-in artificiel.

Supporter selon entitlement/capability :

- CSV ;
- XLSX si module export partagé le permet ;
- JSON ;
- API ;
- fichiers structurés ;
- export catalogue ;
- export stock ;
- export commandes ;
- export clients autorisés ;
- export factures/documents ;
- export mapping IDs.

Un import doit proposer :

1. upload ;
2. scan sécurité ;
3. mapping colonnes ;
4. validation ;
5. preview ;
6. détection doublons ;
7. estimation impact ;
8. confirmation ;
9. traitement par batch ;
10. rapport succès/échec ;
11. reprise partielle ;
12. audit.

---

## 17. RBAC / ABAC

Permissions fines, par exemple :

- `integration.view` ;
- `integration.create` ;
- `integration.edit` ;
- `integration.rotate_credentials` ;
- `integration.production_enable` ;
- `integration.webhook_manage` ;
- `integration.import` ;
- `integration.export` ;
- `integration.customer_data_sync` ;
- `integration.payment_manage` ;
- `integration.refund`.

Scopes ABAC :

- organizationId ;
- legalEntityId ;
- storeId ;
- country ;
- environment ;
- provider ;
- channel ;
- dataClass.

Les changements Production, credentials, domaines, webhooks, customer-data sync et paiements peuvent exiger step-up/maker-checker selon criticité.

---

## 18. Capability / Entitlement / Subscription / Pricing / Country / Legal / Provider

Ces moteurs restent séparés.

Exemples de capabilities :

- `ExternalWebsiteLink` ;
- `DomainVerification` ;
- `HostedCheckout` ;
- `PaymentLinks` ;
- `CommerceAPI` ;
- `CommerceWebhooks` ;
- `CatalogSync` ;
- `InventorySync` ;
- `OrderSync` ;
- `CustomerSync` ;
- `ExternalConnector` ;
- `MiniSite` ;
- `CustomDomain` ;
- `ExternalChannelIntegration`.

Chacune peut être :

- techniquement présente mais non commercialisée ;
- incluse dans un plan ;
- add-on ;
- quota ;
- usage-based ;
- custom contract ;
- indisponible dans un pays ;
- bloquée par provider/legal/security/risk.

Aucun prix, quota, nom de plan ou provider n’est hardcodé dans la surface.

---

## 19. Offline, idempotence et conflits

L’intégration distante ne doit pas prétendre fonctionner online lorsqu’Internet est absent.

La surface MANSA Pro peut :

- afficher dernière synchro ;
- montrer données cached clairement datées ;
- préparer certains brouillons ;
- mettre en file certaines actions non financières et rejouables.

Toute opération distante utilise :

- idempotency key ;
- correlationId ;
- retry policy ;
- optimistic concurrency/version ;
- conflict detection ;
- dead-letter/review queue si besoin.

Jamais de double commande, double paiement, double remboursement ou double import à cause d’un retry.

---

## 20. Gestion des erreurs et santé connecteurs

Statuts conceptuels :

- `NOT_CONFIGURED` ;
- `CONNECTING` ;
- `HEALTHY` ;
- `DEGRADED` ;
- `AUTH_EXPIRED` ;
- `RATE_LIMITED` ;
- `SYNC_DELAYED` ;
- `FAILED` ;
- `SUSPENDED` ;
- `REVOKED`.

Chaque erreur expose :

- reasonCode ;
- message utilisateur sûr ;
- timestamp ;
- provider correlation si disponible ;
- nextRetryAt ;
- action recommandée ;
- lien support si nécessaire.

Ne jamais exposer token, secret, stack trace interne ou détail facilitant une attaque.

---

## 21. Observabilité

MANSA Control et MANSA Pro doivent pouvoir suivre :

- état de connexion ;
- dernière synchro ;
- lag ;
- volumes import/export ;
- taux succès/erreur ;
- webhooks en échec ;
- retries ;
- conflits ;
- stale stock ;
- auth expirée ;
- provider health ;
- quota ;
- coût si pertinent ;
- erreurs par version connector ;
- drift entre source et projection MANSA.

Aucun dashboard partenaire/marchand ne doit exposer des données d’un autre tenant.

---

## 22. Sécurité

Obligatoire :

- OAuth2/OIDC ou mécanisme adapté ;
- client credentials côté serveur ;
- API keys uniquement pour cas appropriés ;
- mTLS lorsque requis ;
- scopes minimum ;
- secrets en vault/KMS ;
- rotation/revoke ;
- TLS ;
- signature webhook ;
- anti-replay ;
- rate limiting ;
- WAF/API gateway ;
- validation stricte inputs ;
- anti-SSRF ;
- anti-open-redirect ;
- tenant isolation ;
- anti-IDOR/BOLA/BFLA ;
- malware scanning uploads ;
- audit immuable ;
- redaction logs ;
- data classification ;
- allowlist de domaines/redirects selon besoin.

---

## 23. UX écran par écran

### Écran `Canaux & intégrations`

Afficher :

- Site existant ;
- Mini-site MANSA ;
- API & Webhooks ;
- Connecteurs ;
- Marketplaces/canaux externes réellement supportés ;
- état de chaque connexion ;
- dernière synchro ;
- alertes.

### Écran `Site existant`

- URL/domaine ;
- statut vérification ;
- branding ;
- checkout ;
- widgets/liens ;
- catalogue sync ;
- stock sync ;
- commandes ;
- clients ;
- environnements ;
- logs ;
- déconnecter.

### Écran `Source de vérité`

Table par domaine :

`Catalogue | Stock | Prix | Commandes | Clients | Fulfillment -> source -> direction sync -> fréquence -> dernière sync -> conflits`.

### Écran `API & credentials`

- applications ;
- environnement ;
- scopes ;
- credential status ;
- date rotation ;
- dernière utilisation ;
- revoke/rotate ;
- jamais afficher à nouveau un secret complet si le modèle ne le permet pas.

### Écran `Webhooks`

- endpoint ;
- événements ;
- statut ;
- secret rotation ;
- tests ;
- derniers événements ;
- erreur ;
- redelivery contrôlé.

### Écran `Synchronisations`

- jobs ;
- progression ;
- records réussis/échoués ;
- conflits ;
- retry ;
- export rapport ;
- filtres.

Tous les écrans doivent gérer loading, empty, error, offline, permission denied, entitlement required, country unavailable, provider unavailable et stale data.

---

## 24. Tests d’acceptation

Tester au minimum :

- business avec site existant et mini-site OFF ;
- business sans site et mini-site ON ;
- domaine vérifié/non vérifié/retiré ;
- redirect non allowlisté ;
- API scope insuffisant ;
- Sandbox credential en Prod ;
- checkout success/pending/failure ;
- retour navigateur sans webhook ;
- webhook duplicate/out-of-order/replay ;
- webhook down puis retry ;
- catalogue import initial ;
- import doublon ;
- mapping SKU conflict ;
- stock stale ;
- deux ventes concurrentes sur dernier article ;
- source de vérité externe vs MANSA ;
- order sync retry idempotent ;
- customer sync sans consentement approprié -> refus lorsque requis ;
- tenant isolation ;
- connector auth expired ;
- provider rate limit ;
- revoke connector ;
- export ;
- migration ;
- mini-site désactivé n’impacte pas site externe ;
- capability OFF masque et bloque serveur ;
- entitlement absent ;
- country/legal/provider gate OFF ;
- RBAC caissier vs owner/admin ;
- rotation secret ;
- erreur sans fuite de secret ;
- offline/reconnect ;
- reconciliation paiement/commande ;
- remboursement idempotent.

---

## 25. Critères de conformité documentaire et non-duplication

Une implémentation est conforme seulement si :

1. le site existant reste une option de premier rang ;
2. le mini-site MANSA est facultatif ;
3. aucun second catalogue/ledger/pricing/payment engine n’est créé ;
4. chaque intégration dépend de capabilities/entitlements/provider/country/legal effectifs ;
5. les données ont une source de vérité explicite ;
6. les retries sont idempotents ;
7. les statuts paiement/commande restent séparés ;
8. les secrets ne sont pas exposés ;
9. les environnements sont séparés ;
10. l’isolation tenant est vérifiée ;
11. les imports/exports sont auditables ;
12. les connecteurs concrets restent des adapters abstraits ;
13. aucune marque/provider externe n’est annoncée comme disponible sans activation réelle ;
14. MANSA Control peut superviser capabilities, plans, pricing, providers et incidents sans recoder la surface ;
15. les anciennes spécifications Commerce/Portail ne doivent pas être lues comme imposant le remplacement du site du commerçant.
