# 12 — API publiques & Portail développeurs

## 1. Objectif

Le module API publiques & Portail développeurs permet à des entreprises, commerçants, intégrateurs, administrations, fintechs partenaires et éditeurs logiciels d’intégrer les capacités MANSA de manière sécurisée, documentée, versionnée et contrôlable sans dépendre d’intégrations ad hoc codées au cas par cas.

Le principe directeur est : **aucun accès externe implicite**. Chaque organisation, application, environnement, clé, jeton, scope, quota, webhook, tarif et capacité est explicitement créé, limité, audité, révocable et gouverné par le Super Admin MANSA.

MANSA ne doit jamais exposer directement ses systèmes internes ou son ledger primaire. Les API publiques passent par une couche d’API Gateway dédiée, des contrats stables, des politiques de sécurité, de limitation, d’idempotence, de validation et de journalisation.

## 2. Périmètre fonctionnel

Le module couvre :

- portail développeurs MANSA ;
- création d’organisations développeurs ;
- applications clientes ;
- environnements `SANDBOX`, `STAGING/RECETTE` et `PRODUCTION` ;
- clés API et secrets ;
- OAuth2/OIDC lorsque pertinent ;
- authentification serveur-à-serveur ;
- scopes et permissions fines ;
- API REST publiques ;
- webhooks signés ;
- SDK officiels lorsque disponibles ;
- documentation interactive ;
- exemples de requêtes et réponses ;
- OpenAPI/Swagger publié ;
- catalogue de capacités ;
- quotas et rate limits ;
- idempotency keys ;
- versioning API ;
- journaux techniques ;
- métriques d’usage ;
- supervision des intégrations ;
- suspension/révocation ;
- gestion des incidents ;
- gestion des frais, commissions et abonnements API ;
- support développeurs ;
- tests de conformité avant passage en production.

Hors périmètre : exposition directe de credentials partenaires, accès illimité aux données utilisateur, accès au back-office interne, contournement du consentement, possibilité pour un partenaire de modifier librement des règles réglementaires, ou promesse d’une capacité dépendante d’un partenaire externe non contracté.

## 3. Acteurs

- `DEVELOPER_USER` : utilisateur développeur rattaché à une organisation.
- `DEVELOPER_ORG_ADMIN` : admin de l’organisation partenaire.
- `INTEGRATOR` : intégrateur technique autorisé.
- `PARTNER_APP` : application cliente enregistrée.
- `MANSA_API_ADMIN` : admin opérationnel des API.
- `MANSA_SECURITY_ADMIN` : sécurité, clés, incidents, blocages.
- `MANSA_BILLING_ADMIN` : tarifs, commissions, facturation API.
- `MANSA_COMPLIANCE` : validation conformité et périmètres sensibles.
- `SUPER_ADMIN` : contrôle global.

## 4. Parcours développeur

### 4.1 Création du compte développeur

Le partenaire crée ou reçoit une organisation développeur. Selon le niveau de risque, MANSA peut exiger KYB, documents société, domaine vérifié, contacts techniques, contact sécurité et bénéficiaire effectif.

États organisation : `DRAFT`, `PENDING_REVIEW`, `ACTIVE`, `RESTRICTED`, `SUSPENDED`, `REJECTED`, `CLOSED`.

### 4.2 Création d’une application

Une organisation crée une application avec :

- nom ;
- description ;
- type d’intégration ;
- environnement ;
- URL de redirection si OAuth ;
- domaines autorisés ;
- IP autorisées optionnelles ;
- scopes demandés ;
- webhooks ;
- contacts techniques ;
- pays d’usage ;
- cas d’usage déclaré.

États : `DRAFT`, `REVIEW_REQUIRED`, `SANDBOX_ACTIVE`, `PRODUCTION_PENDING`, `PRODUCTION_ACTIVE`, `SUSPENDED`, `REVOKED`.

### 4.3 Sandbox

La sandbox fonctionne avec des données fictives ou scénarios simulés. Aucun mouvement d’argent réel n’est possible. Elle doit pouvoir simuler succès, échec, timeout, doublon, webhook retardé, fraude, KYC requis et service partenaire indisponible.

### 4.4 Passage en production

Le passage en production peut nécessiter :

- KYB validé ;
- contrat actif ;
- conformité sécurité ;
- scopes validés ;
- tests d’intégration ;
- webhook vérifié ;
- limites définies ;
- grille tarifaire affectée ;
- responsable interne approbateur ;
- date d’effet.

Aucun passage en production ne doit être automatique pour un scope sensible.

## 5. Authentification et autorisation

Modes supportés selon le cas d’usage :

1. **API Key + secret** pour intégrations serveur-à-serveur simples, derrière TLS obligatoire.
2. **OAuth 2.1 / OIDC** pour applications nécessitant consentement utilisateur.
3. **Client Credentials** pour machine-to-machine.
4. **mTLS** optionnel pour partenaires à haut niveau de sécurité.
5. **JWT signé** pour certains échanges partenaires contractuels.

Les secrets ne sont affichés qu’à la création et stockés sous forme sécurisée. Rotation obligatoire ou recommandée selon criticité. Les logs ne doivent jamais contenir le secret complet.

Les scopes sont explicites, par exemple :

- `wallets:read` ;
- `payments:create` ;
- `payments:read` ;
- `refunds:create` ;
- `customers:read_limited` ;
- `kyc:status_read` ;
- `invoices:read` ;
- `invoices:pay` ;
- `passes:issue` ;
- `webhooks:manage` ;
- `transactions:read`.

Les scopes réels doivent rester alignés sur les modules disponibles et la réglementation du pays.

## 6. API Gateway publique

Architecture recommandée :

`Client externe -> WAF/API Gateway -> Auth -> Rate Limit -> Policy/Scopes -> Validation -> Service métier -> Ledger/Partenaire via service interne`

La gateway applique :

- TLS ;
- validation schéma ;
- tailles maximales ;
- rate limiting ;
- quotas ;
- protection DDoS/WAF ;
- idempotence ;
- correlation ID ;
- trace ID ;
- règles pays ;
- scopes ;
- feature flags ;
- journalisation ;
- masquage PII ;
- détection d’abus.

## 7. Idempotence et opérations financières

Toute API pouvant créer un effet financier exige un `Idempotency-Key` unique par intention métier.

MANSA conserve le résultat d’une requête idempotente pendant une durée configurable. Une répétition avec la même clé et le même payload retourne le même résultat logique. Une même clé avec payload différent est rejetée.

Une réponse HTTP `200` ou `201` ne doit jamais être l’unique preuve qu’un paiement est définitivement réglé : le statut métier est explicite.

États génériques : `CREATED`, `PENDING`, `PROCESSING`, `SUCCEEDED`, `FAILED`, `CANCELLED`, `REVERSED`, `EXPIRED`, `REQUIRES_ACTION`.

## 8. Modèle d’API et conventions

Conventions obligatoires :

- JSON UTF-8 ;
- timestamps ISO 8601 UTC ;
- montants en unité mineure entière (`amountMinor`) ;
- devise ISO 4217 ;
- IDs opaques non séquentiels ;
- pagination curseur ;
- filtres documentés ;
- erreurs normalisées ;
- version explicite ;
- `requestId` et `correlationId` ;
- champs extensibles sans casser les consommateurs.

Exemple d’erreur :

```json
{
  "error": {
    "code": "INSUFFICIENT_SCOPE",
    "message": "Le scope requis n'est pas autorisé pour cette application.",
    "requestId": "req_xxx"
  }
}
```

## 9. Versioning et compatibilité

Version majeure dans le chemin ou en-tête, par exemple `/v1/...`.

Règles :

- ajout de champ facultatif = compatible ;
- suppression/renommage/changement sémantique = nouvelle version majeure ;
- période de dépréciation documentée ;
- date de fin annoncée ;
- métriques sur consommateurs encore actifs ;
- blocage d’une vieille version uniquement après gouvernance adaptée, sauf urgence sécurité.

## 10. Webhooks

Les webhooks sont essentiels pour les événements asynchrones.

Chaque endpoint webhook possède :

- URL ;
- événements abonnés ;
- secret de signature ;
- statut ;
- environnement ;
- historique de livraisons ;
- politique de retry ;
- dead-letter logique ;
- possibilité de rejouer un événement autorisé.

Événements possibles :

- `payment.succeeded` ;
- `payment.failed` ;
- `payment.reversed` ;
- `refund.updated` ;
- `kyc.updated` ;
- `invoice.updated` ;
- `pass.used` ;
- `subscription.updated` ;
- `payout.updated`.

Signature HMAC ou mécanisme supérieur configuré. Le partenaire doit vérifier signature, timestamp et tolérance anti-replay.

MANSA ne garantit pas une livraison exactement une fois : modèle **at least once**, donc les consommateurs doivent être idempotents.

## 11. Portail développeurs

Le portail contient :

- tableau de bord ;
- applications ;
- clés et rotations ;
- scopes ;
- environnements ;
- webhooks ;
- logs récents ;
- statistiques ;
- quotas ;
- consommation ;
- facture/coûts ;
- documentation ;
- changelog ;
- statut des services ;
- tickets support ;
- demandes d’accès production.

Les secrets ne doivent jamais être récupérables en clair après création.

## 12. Documentation et SDK

Documentation publique/privée selon produit :

- démarrage rapide ;
- authentification ;
- erreurs ;
- pagination ;
- idempotence ;
- webhooks ;
- sécurité ;
- exemples ;
- recettes Sandbox ;
- OpenAPI téléchargeable ;
- changelog ;
- guides de migration.

SDK possibles : JavaScript/TypeScript, Python, Java/Kotlin, PHP ou autres selon demande réelle. Les SDK ne doivent être publiés que s’ils sont maintenus, testés et versionnés.

## 13. Modèles de données

### DeveloperOrganization

- `id`
- `legalName`
- `displayName`
- `countryCode`
- `kybStatus`
- `status`
- `riskTier`
- `billingAccountId`
- `createdAt`

### DeveloperApplication

- `id`
- `organizationId`
- `name`
- `environment`
- `status`
- `clientType`
- `allowedScopes[]`
- `allowedCountries[]`
- `redirectUris[]`
- `allowedOrigins[]`
- `allowedIps[]`
- `pricingPlanId`

### ApiCredential

- `id`
- `applicationId`
- `keyPrefix`
- `secretHashOrVaultRef`
- `status`
- `createdAt`
- `expiresAt`
- `lastUsedAt`
- `rotatedFromId`

### ApiUsageRecord

- `id`
- `applicationId`
- `endpoint`
- `method`
- `statusCode`
- `latencyMs`
- `requestId`
- `countryCode`
- `billableUnit`
- `pricingSnapshotId`
- `createdAt`

### WebhookEndpoint

- `id`
- `applicationId`
- `url`
- `events[]`
- `secretRef`
- `status`
- `failureCount`
- `lastDeliveryAt`

### WebhookDelivery

- `id`
- `endpointId`
- `eventId`
- `attempt`
- `status`
- `responseCode`
- `durationMs`
- `nextRetryAt`

## 14. RBAC / ABAC

RBAC définit les rôles ; ABAC complète avec :

- organisation ;
- application ;
- environnement ;
- pays ;
- scope ;
- niveau de risque ;
- statut KYB ;
- contrat ;
- heure/canal ;
- plafond ;
- IP ou origine si configurée.

Un admin d’une organisation A ne peut jamais voir les clés, logs ou applications de l’organisation B.

Toute élévation de scope sensible requiert approbation et audit.

## 15. Rate limits, quotas et anti-abus

Limites configurables par :

- application ;
- endpoint ;
- organisation ;
- pays ;
- environnement ;
- plan tarifaire ;
- niveau de risque.

Types : requêtes/seconde, requêtes/minute, transactions/jour, volume financier, nombre de webhooks, stockage logs, etc.

Réponse `429` documentée avec stratégie de retry/backoff.

Détection d’abus : pics anormaux, credential stuffing, scraping, scans, taux d’erreurs inhabituel, répétitions frauduleuses, tentatives hors scope.

## 16. Pricing & Commission Engine

La tarification des API est gérée par le moteur central MANSA, sans modification de code.

Paramètres possibles :

- abonnement fixe ;
- coût par appel ;
- coût par opération réussie ;
- pourcentage transactionnel ;
- fixe + pourcentage ;
- minimum/maximum ;
- paliers par volume ;
- quota gratuit ;
- opérations gratuites ;
- promotions ;
- pays ;
- devise ;
- endpoint ;
- produit ;
- partenaire ;
- type de client ;
- environnement ;
- commission MANSA ;
- commission partenaire ;
- commission apporteur ;
- taxes séparées ;
- date de début/fin.

Workflow : `DRAFT -> SIMULATED -> PENDING_APPROVAL -> SCHEDULED -> ACTIVE -> RETIRED`.

Chaque appel ou transaction facturable conserve un `pricingSnapshotId` immuable avec le détail réellement appliqué. Un changement futur ne modifie jamais les historiques.

L’administration doit permettre simulation d’impact avant activation, approbation des changements sensibles et audit complet.

## 17. Multi-pays et multi-devises

Chaque API et scope peut être activé/désactivé par pays. Les règles réglementaires, limites, fournisseurs disponibles et produits diffèrent selon juridiction.

La devise d’un montant est toujours explicite. Aucune conversion implicite. Une conversion éventuelle passe par le module Change/Multi-devises avec taux, frais et snapshot séparés.

## 18. Données personnelles et minimisation

- ne renvoyer que les champs requis par le scope ;
- masquer les données sensibles dans les logs ;
- ne jamais loguer secrets, PIN, CVV ou tokens complets ;
- durée de conservation configurable selon données et obligations ;
- export/suppression selon droits applicables et contraintes réglementaires ;
- chiffrement en transit et au repos ;
- séparation sandbox/production ;
- accès support justifié et audité.

## 19. Sécurité

Mesures minimales :

- TLS moderne ;
- WAF ;
- secrets en vault/KMS ;
- rotation ;
- signatures ;
- anti-replay ;
- CSRF/PKCE lorsque pertinents ;
- validation stricte des entrées ;
- protection SSRF pour URLs webhook ;
- allowlist réseau optionnelle ;
- journaux immuables des actions sensibles ;
- alertes sécurité ;
- revocation immédiate des credentials compromis ;
- scans de dépendances et tests sécurité continus.

## 20. Audit

Audit obligatoire pour :

- création/suppression d’application ;
- création/rotation/révocation de clé ;
- modification scopes ;
- passage production ;
- modification limites ;
- modification tarifs ;
- changement webhook ;
- rejouage d’événement ;
- suspension ;
- accès support ;
- action Super Admin.

Chaque entrée contient acteur, date, cible, action, justification éventuelle, ancienne/nouvelle valeur lorsque applicable et correlation ID.

## 21. Feature flags

Exemples :

- `developer_portal_enabled`
- `public_api_enabled`
- `oauth_enabled`
- `webhooks_enabled`
- `sdk_downloads_enabled`
- `production_self_service_request_enabled`
- `api_billing_enabled`
- `mTLS_enabled`

Flags évalués par pays, organisation, environnement et produit lorsque nécessaire.

## 22. Résilience et disponibilité

- timeouts explicites ;
- retries uniquement sur erreurs sûres ;
- circuit breakers ;
- queues pour webhooks ;
- backoff exponentiel ;
- dead-letter queues ;
- dégradation contrôlée ;
- statut service ;
- SLO/SLA configurés selon contrat ;
- pas de retry aveugle sur opération financière non idempotente.

Le portail peut être indisponible sans interrompre les transactions API déjà autorisées, tant que les composants critiques restent sains.

## 23. Observabilité

Mesures :

- RPS ;
- latence p50/p95/p99 ;
- taux 2xx/4xx/5xx ;
- 429 ;
- erreurs par application ;
- taux succès webhook ;
- retards webhook ;
- consommation quotas ;
- volume financier ;
- revenu API ;
- coûts partenaires ;
- anomalies sécurité.

Dashboards internes et vues limitées côté développeur.

## 24. Cas réseau faible

Les applications clientes doivent pouvoir gérer :

- timeout ;
- réponses différées ;
- reprise après coupure ;
- statut `PENDING` ;
- polling raisonné ;
- webhooks retardés ;
- idempotence après reconnexion.

Aucune intégration externe ne doit considérer une absence de réponse comme un échec définitif d’une opération financière.

## 25. Tests

### Fonctionnels

- création organisation/application ;
- clé sandbox ;
- scopes ;
- requête autorisée/interdite ;
- idempotence ;
- webhook ;
- rotation ;
- révocation ;
- passage production ;
- tarification ;
- quota.

### Sécurité

- secret invalide ;
- token expiré ;
- scope escalation ;
- replay ;
- SSRF webhook ;
- brute force ;
- injection ;
- cross-tenant ;
- fuite PII ;
- clé révoquée.

### Résilience/performance

- charge ;
- burst ;
- 429 ;
- timeout partenaire ;
- queue webhook saturée ;
- panne région ;
- retry ;
- duplicate delivery ;
- latence p95/p99.

## 26. Administration

Le Super Admin peut :

- créer/suspendre organisations ;
- valider production ;
- gérer scopes ;
- gérer produits API ;
- définir quotas ;
- définir plans tarifaires ;
- simuler tarifs ;
- voir consommation ;
- révoquer credentials ;
- surveiller webhooks ;
- bloquer un endpoint ou pays ;
- publier une dépréciation ;
- consulter audit et incidents.

Les actions à fort impact peuvent imposer une règle maker-checker.

## 27. Ordre de développement

1. Modèles DeveloperOrganization/Application/Credential.
2. API Gateway + auth + scopes + rate limits.
3. Sandbox.
4. Documentation OpenAPI.
5. Idempotence et erreurs normalisées.
6. Webhooks signés.
7. Portail développeurs.
8. Usage metering.
9. Pricing & Commission integration.
10. Production approval workflow.
11. Observabilité et sécurité avancée.
12. SDK officiels selon demande réelle.

## 28. Critères d’acceptation

Le module est accepté lorsque :

- une organisation peut créer une application sandbox ;
- les credentials sont générés, masqués, rotatifs et révocables ;
- les scopes empêchent l’accès non autorisé ;
- une opération financière est idempotente ;
- les webhooks sont signés, rejouables de façon contrôlée et résistants aux doublons ;
- les quotas/rate limits sont configurables ;
- le passage en production est gouverné ;
- les tarifs peuvent être modifiés sans changer le code ;
- chaque usage facturable conserve son snapshot tarifaire ;
- l’audit couvre toutes les actions sensibles ;
- sandbox et production sont strictement séparées ;
- aucune donnée sensible ou secret ne fuit dans les logs ;
- les API restent multi-pays, multi-devises et pilotées par feature flags ;
- la documentation correspond réellement aux contrats exposés ;
- les tests sécurité, résilience et charge critiques passent.

## 29. Contraintes partenaires

Toute API dépendant d’une banque, d’un opérateur Mobile Money, d’un acquéreur carte, d’un assureur, d’un courtier, d’un acteur crypto, d’un fournisseur de factures, d’un opérateur télécom ou d’une administration reste derrière un adaptateur interne.

La documentation publique MANSA ne doit annoncer comme disponible que ce qui est réellement activé dans l’environnement et le pays concernés. Un exemple ou une interface technique ne vaut jamais contrat commercial ni autorisation réglementaire.

## 30. Paiements marchands — architecture d’offre canonique

MANSA expose trois niveaux d’intégration marchande partageant les mêmes primitives backend, le même ledger, le même moteur de capabilities, le même moteur de pricing, le même moteur fraude/risque, les mêmes webhooks, le même settlement et la même reconciliation :

1. `Payment Links` pour les utilisateurs non techniques ou les intégrations minimales ;
2. `MANSA Checkout` hébergé pour la majorité des sites web, apps, ERP et marketplaces ;
3. `Payments API/SDK` pour les intégrations avancées et les expériences personnalisées.

Aucun de ces produits ne doit créer un silo financier distinct. Ils ne sont que trois surfaces différentes devant les mêmes services transactionnels canoniques.

## 31. Parcours Developer Portal complet

Parcours canonique :

`Créer organisation développeur -> créer Application -> choisir Sandbox -> obtenir credentials de test -> demander/obtenir scopes -> intégrer et tester -> demander Production -> revue KYB/contrat/sécurité si requise -> approbation -> credentials Production distincts -> monitoring/facturation/support`.

Le portail doit fournir au minimum : `Overview`, `Applications`, `Credentials/API Keys`, `OAuth`, `Webhooks`, `API Logs`, `Usage`, `Sandbox`, `Documentation`, `Team`, `Billing/Pricing`, `Support`, limites, quotas, statut Production et capabilities actives.

Les credentials Sandbox, Recette et Production sont strictement séparés. Un secret permanent ne doit jamais être embarqué dans un frontend web, une app mobile ou un dépôt public. Les credentials supportent rotation, révocation, expiration, `lastUsedAt`, scopes, restrictions IP/origine lorsque configurées et audit. Les actions sensibles du portail peuvent exiger un step-up d’authentification.

Pour les intégrations serveur-à-serveur, `OAuth2/OIDC Client Credentials` est privilégié lorsqu’il convient au produit ; les API keys restent autorisées uniquement pour les cas explicitement prévus ; mTLS peut être imposé selon sensibilité ou contrat.

## 32. Catégories d’API

- `Public API` : documentation publiable, accès toujours authentifié et limité par scopes/capabilities.
- `Partner API` : banques, Mobile Money, administrations, fintechs, assureurs, gros marchands et partenaires sous contrat ; exigences sécurité et gouvernance renforcées possibles.
- `Internal API` : réservée aux services MANSA ; jamais exposée comme produit externe.

La classification d’une route est une propriété de gouvernance et doit être contrôlable dans l’API Gateway.

## 33. MANSA Checkout hébergé

Flux canonique :

`marchand crée CheckoutSession -> MANSA calcule les méthodes réellement disponibles -> client choisit -> paiement traité -> retour navigateur/app -> webhook serveur -> marchand valide la commande à partir d’un état fiable`.

Le `successUrl` ou retour navigateur n’est jamais la seule preuve du paiement. La commande marchande doit s’appuyer sur le statut API et/ou un webhook signé.

Une `CheckoutSession` contient notamment : `id`, `merchantId`, `applicationId`, `amountMinor`, `currency`, `merchantReference`, `customerContext` minimal, `successUrl`, `cancelUrl`, `expiresAt`, `status`, `availablePaymentMethods[]`, `pricingSnapshotId`, `capabilitySnapshotId`, `riskDecisionId`, `createdAt`.

Exigences : validation stricte des URLs de retour et anti-open-redirect, idempotency key, expiration, polling raisonné, reprise après faible réseau, affichage explicite des statuts pending/failed/expired, et aucune fuite de secret marchand vers le navigateur.

## 34. Payment Methods & Capability Engine

Checkout et Payments API ne montrent que les rails réellement autorisés pour le contexte : pays, devise, marchand, application, environnement, contrat, partenaire prêt, niveau de risque, device/channel, plan et feature/capability flags.

Exemples de méthodes possibles uniquement si activées : `MANSA_PAY`, `CARD`, `MOBILE_MONEY`, `QR`, autre rail contracté.

Le `MANSA Capability & Feature Control Center` est la source centrale de vérité. Masquer un bouton dans l’UI ne suffit jamais : une requête directe à l’API doit être rejetée si la capability correspondante est désactivée.

## 35. Developer & API Management dans MANSA Control

MANSA Control doit fournir une vue `Developer & API Management` / `API Products` permettant de piloter par organisation/application/marchand :

- produits API ;
- méthodes de paiement ;
- scopes ;
- environnements ;
- pays/devises ;
- partenaires ;
- limites transactionnelles ;
- quotas/rate limits ;
- webhooks ;
- refunds ;
- settlement ;
- plans ;
- pricing/commissions ;
- dates d’effet.

Les changements sensibles sont versionnés, audités, peuvent exiger maker-checker, supportent preview/simulation et scheduling lorsque applicable.

## 36. Payments API canonique

Endpoints conceptuels :

- `GET /v1/payment-methods` : moyens réellement disponibles dans le contexte de l’application/marchand ;
- `POST /v1/payments` : créer une intention/opération de paiement ;
- `GET /v1/payments/{paymentId}` : lire statut et détails autorisés ;
- `POST /v1/payments/{paymentId}/cancel` : annuler lorsque l’état et le rail le permettent ;
- `POST /v1/payments/{paymentId}/capture` : uniquement si le produit utilise auth/capture ;
- `POST /v1/payments/{paymentId}/refunds` : remboursement total ou partiel ;
- `GET /v1/payments` : historique filtré et paginé.

Toute mutation financière exige idempotence. Les réponses contiennent un `requestId`, `correlationId`, statut métier, `reasonCode` lorsque nécessaire et références opaques. Les rails externes restent derrière des adaptateurs ; aucun endpoint public ne hardcode directement un opérateur particulier.

## 37. Webhooks paiements renforcés

Événements marchands minimums lorsque le produit correspondant existe :

- `payment.pending` ;
- `payment.succeeded` ;
- `payment.failed` ;
- `payment.refunded` ;
- `payment.partially_refunded` ;
- `payment.reversed` ;
- `checkout.completed` ;
- `settlement.created` / `settlement.completed` / `settlement.failed` lorsque ces données sont exposées au marchand.

Chaque événement possède `eventId`, type, timestamp, environnement, version et payload minimal. Signature forte, timestamp, fenêtre anti-replay, retries exponentiels, DLQ, logs de livraison et redelivery manuel contrôlé sont obligatoires. Le portail Sandbox permet un test de webhook. Un endpoint durablement défaillant peut être automatiquement suspendu selon politique documentée.

Les événements sont `at least once` et peuvent arriver dupliqués ou, selon les dépendances, hors ordre ; le consommateur doit être idempotent et se fier à l’état métier courant.

## 38. Payment Links

Créables depuis MANSA Pro, Developer Portal ou un back-office autorisé. Paramètres : montant fixe ou variable selon produit, devise, description, référence marchande, expiration, nombre maximal d’utilisations, informations client minimales, branding autorisé, QR associé et état actif/révoqué/expiré.

Le domaine de paiement doit être clairement officiel et protégé contre l’usurpation/phishing. Chaque lien peut être révoqué. Les analytics ne doivent pas exposer de données personnelles non nécessaires.

## 39. Sandbox paiements

La Sandbox simule sans argent réel : `success`, `failure`, `pending`, `timeout`, `refund`, remboursement partiel, webhook dupliqué, webhook retardé, partenaire indisponible, fraude/risk denial et chargeback simulé si le produit carte le nécessite.

Elle possède des credentials et données distincts de Production, un marquage visuel explicite et un reset contrôlé. L’utilisation de credentials Sandbox contre Production ou inversement doit échouer sans ambiguïté.

## 40. Accès Production

La demande Production collecte au minimum identité organisation/marchand, cas d’usage, pays, domaine/app, volumes estimés, méthodes de paiement demandées, scopes, contact technique et sécurité. Selon produit et juridiction : KYB, compliance review, contrat, security review, acceptation des conditions API et grille tarifaire peuvent être requis.

États : `PRODUCTION_DRAFT`, `PENDING_REVIEW`, `CHANGES_REQUIRED`, `APPROVED`, `REJECTED`, `SUSPENDED`. Un refus ou hold possède un `reasonCode` et un processus support. L’approbation n’active que les capabilities explicitement autorisées.

## 41. Pricing, commissions et coût du rail

La tarification marchande réutilise exclusivement le `Pricing & Commission Engine` central. Aucun pourcentage par défaut n’est hardcodé dans Checkout, Payment Links, SDK ou API.

Le moteur supporte : forfait gratuit, abonnement API, prix par appel, prix par transaction, pourcentage, fixe + pourcentage, minimum/maximum, prix négocié, paliers de volume, partenaire, pays, devise, méthode de paiement, produit, plan, campagne et dates d’effet.

Chaque transaction conserve un snapshot immuable comprenant au minimum la règle appliquée, frais facturés au client/marchand selon produit, coût partenaire/rail connu lorsque disponible, taxes/composantes réglementaires applicables et part MANSA. Un changement ultérieur de grille ne réécrit jamais l’historique.

## 42. Ledger, payable marchand, settlement et reconciliation

Un `payment.succeeded` ne signifie pas forcément que les fonds sont déjà définitivement settled chez le marchand. Le pipeline doit distinguer : paiement accepté/successful, écritures ledger, montant payable marchand, frais, remboursements/reversals, settlement batch, état du payout/settlement et reconciliation partenaire/bancaire.

Le Developer Portal ou MANSA Pro montre, lorsque le rôle l’autorise : transactions, brut, frais, remboursements, net dû, settlement batches, dates et statuts. Les vues sont cohérentes avec le ledger et le module canonique de reconciliation.

## 43. SDK et documentation

Les SDK officiels, lorsqu’ils existent, sont générés ou alignés sur OpenAPI, versionnés sémantiquement, testés et accompagnés d’un changelog et d’une politique de dépréciation. Aucune décision de sécurité critique ne repose uniquement sur le SDK client.

Guides obligatoires : `Quickstart`, `Authentication`, `Accept a payment`, `Hosted Checkout`, `Payment Links`, `Webhooks`, `Refunds`, `Errors`, `Idempotency`, `Going live`, `Sandbox`, `API versions`, `Rate limits`, `Security` et guidance de réduction du périmètre PCI sans prétendre constituer un avis de conformité définitif. Les exemples utilisent uniquement des données fictives.

## 44. Sécurité et confidentialité paiements

En complément du socle existant :

- anti-IDOR/BOLA/BFLA sur chaque ressource ;
- tenant isolation stricte ;
- contrôle serveur des scopes et capabilities ;
- tokenisation/provider abstraction pour les cartes ;
- aucun PAN/CVV/PIN/secret dans les logs ou payloads non nécessaires ;
- secret rotation ;
- WAF, rate limiting, quota, anti-abus ;
- webhook signature + replay protection ;
- input validation et secure headers ;
- audit immuable ;
- anomaly detection et playbooks incident ;
- rétention configurable et logs masqués ;
- consentement lorsque requis.

Le support peut diagnostiquer une application, ses capabilities, logs techniques et webhooks sans récupérer le secret complet du partenaire.

## 45. Observabilité développeur et interne

Pour chaque application : endpoint, méthode, status code, latence, request/correlation IDs, environnement, quota usage, erreurs normalisées, état des webhooks et consommation. En interne : partner/provider health, fraud/risk denials, coût/usage, settlement/reconciliation et anomalies.

Les dashboards exposés au partenaire sont filtrés à son tenant et ne contiennent jamais secrets, PAN, tokens complets ni PII non nécessaires.

## 46. Tests d’acceptation marchands supplémentaires

Les tests suivants complètent les tests généraux :

- création d’application Sandbox et rotation credentials ;
- scope insuffisant ;
- appel API direct malgré fonctionnalité UI masquée ;
- idempotency duplicate avec même payload ;
- rejet d’une même clé avec payload différent ;
- checkout success/failure/pending/expired ;
- retour navigateur reçu sans webhook ;
- webhook duplicate/replay/out-of-order ;
- endpoint webhook indisponible et retry/DLQ ;
- refund total et partiel ;
- méthode de paiement désactivée dans Control ;
- pays/devise non disponible ;
- partenaire `NOT_READY` ;
- pricing manquant ;
- demande Production refusée/hold ;
- credentials Sandbox utilisés en Production ;
- ancienne version API en dépréciation ;
- quota/rate limit ;
- payment succeeded mais settlement non final ;
- cross-tenant/IDOR ;
- absence de secrets dans logs ;
- faible réseau, timeout, polling et reprise ;
- failover partenaire uniquement s’il est prévu, compatible, audité et sans risque de double débit.

## 47. Règle finale de disponibilité

Une capacité technique dans le code ou dans un SDK ne constitue jamais une promesse commerciale. MANSA ne présente comme disponible à un marchand ou développeur que ce qui est simultanément autorisé par :

`produit + pays + réglementation + contrat + partenaire + environnement + capability + pricing + risque + statut organisation/application`.

Cette règle est évaluée côté serveur avant toute opération sensible.