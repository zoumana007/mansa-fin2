# 25 — Architecture des intégrations partenaires, banques, Mobile Money, réseaux cartes et services externes de Mansa

## 1. Objet du document

Ce document définit l'architecture officielle des intégrations externes de Mansa.

Il couvre :

- les banques ;
- les établissements de monnaie électronique ;
- les opérateurs Mobile Money ;
- Visa ;
- Mastercard ;
- les processeurs de paiement ;
- les prestataires KYC/KYB ;
- les fournisseurs AML ;
- les services SMS ;
- les services e-mail ;
- les notifications Push ;
- les fournisseurs de taux de change ;
- les services gouvernementaux ;
- les APIs partenaires ;
- les webhooks ;
- les certificats ;
- les environnements ;
- les stratégies de reprise ;
- les contrats d'intégration.

L'objectif est de construire une plateforme capable d'intégrer facilement de nouveaux partenaires sans modifier le cœur métier.

---

# 2. Principes fondamentaux

## 2.1 Architecture découplée

Le code métier ne doit jamais dépendre directement d'un partenaire spécifique.

Toutes les intégrations passent par une couche d'abstraction.

---

## 2.2 Chaque partenaire est interchangeable

Le remplacement d'un partenaire doit nécessiter le moins de modifications possible.

Exemples :

- changement de fournisseur SMS ;
- changement de banque ;
- ajout d'un nouvel opérateur Mobile Money ;
- ajout d'un nouveau fournisseur KYC.

---

## 2.3 Aucun partenaire n'est une source de vérité unique

Les données critiques restent contrôlées par Mansa.

Exemples :

- ledger ;
- utilisateurs ;
- historique ;
- audit ;
- permissions.

---

## 2.4 Isolation des erreurs

Une panne chez un partenaire ne doit pas bloquer toute la plateforme.

Les intégrations utilisent :

- retries ;
- circuit breaker ;
- timeout ;
- fallback ;
- statut UNKNOWN ;
- files d'attente.

---

# 3. Architecture générale

```text
Applications
        │
 API Gateway
        │
Integration Service
        │
──────────────────────────────────────
│
├── Banking Connector
├── Mobile Money Connector
├── Card Network Connector
├── KYC Connector
├── AML Connector
├── FX Connector
├── SMS Connector
├── Email Connector
├── Push Connector
├── Government Connector
├── Merchant Connector
└── Generic REST Connector
```

---

# 4. Couche d'abstraction

Chaque connecteur expose une interface métier standardisée.

Exemple :

```text
authorizePayment()

capturePayment()

refundPayment()

checkStatus()

cancelPayment()
```

Le reste du backend ignore l'API spécifique du partenaire.

---

# 5. Types de partenaires

Catégories :

- banques ;
- Mobile Money ;
- réseaux cartes ;
- KYC ;
- KYB ;
- AML ;
- SMS ;
- e-mail ;
- Push ;
- signature électronique ;
- taux de change ;
- stockage documentaire ;
- services publics ;
- assurances ;
- partenaires commerciaux.

---

# 6. Environnements

Chaque partenaire peut disposer de plusieurs environnements :

- Sandbox ;
- Test ;
- Préproduction ;
- Production.

Les identifiants et certificats sont séparés par environnement.

---

# 7. Gestion des identifiants

Chaque intégration possède :

- Partner ID ;
- Client ID ;
- Secret ;
- Certificat ;
- Clé API ;
- Version ;
- Date d'expiration.

Les secrets sont stockés dans un gestionnaire sécurisé.

---

# 8. Authentification partenaire

Méthodes possibles :

- OAuth2 ;
- API Key ;
- JWT signé ;
- HMAC ;
- mTLS ;
- certificat client.

---

# 9. Rotation des secrets

Le système doit permettre :

- rotation automatique ;
- coexistence ancienne/nouvelle clé ;
- révocation ;
- audit ;
- alerte avant expiration.

---

# 10. Version des APIs partenaires

Chaque partenaire possède :

- version supportée ;
- version cible ;
- date de retrait ;
- historique.

Une migration doit être planifiée avant la fin de support.

---

# 11. Banking Connector

Fonctions possibles :

- ouverture de compte ;
- consultation ;
- virement ;
- règlement ;
- confirmation ;
- rapprochement ;
- rejet ;
- annulation.

---

# 12. Mobile Money Connector

Fonctions :

- paiement ;
- cash-in ;
- cash-out ;
- transfert ;
- confirmation ;
- vérification ;
- annulation ;
- rapprochement.

---

# 13. Card Network Connector

Fonctions :

- autorisation ;
- capture ;
- annulation ;
- remboursement ;
- tokenisation ;
- provisioning wallet ;
- consultation.

---

# 14. KYC Connector

Fonctions :

- vérification document ;
- OCR ;
- selfie ;
- preuve de vie ;
- contrôle fraude documentaire ;
- vérification identité.

---

# 15. AML Connector

Fonctions :

- sanctions ;
- PEP ;
- adverse media ;
- scoring ;
- surveillance continue.

---

# 16. Notification Connectors

SMS :

- OTP ;
- alertes ;
- notifications.

Email :

- reçus ;
- support ;
- sécurité.

Push :

- paiement ;
- promotions ;
- sécurité.

---

# 17. FX Connector

Fonctions :

- récupération des taux ;
- historique ;
- validation ;
- fournisseur ;
- date de validité.

---

# 18. Government Connector

Exemples :

- paiement d'amendes ;
- bourses ;
- taxes ;
- cartes étudiantes ;
- services administratifs.

---

# 19. Timeouts

Chaque partenaire possède :

- timeout connexion ;
- timeout lecture ;
- timeout global.

Les valeurs sont configurables.

---

# 20. Retry

Politique configurable :

- nombre maximal ;
- backoff exponentiel ;
- jitter ;
- erreurs réessayables.

---

# 21. Circuit Breaker

Le Circuit Breaker protège contre :

- partenaire indisponible ;
- latence excessive ;
- erreurs répétées.

États :

- Closed ;
- Open ;
- Half-Open.

---

# 22. Rate Limiting

Chaque partenaire peut avoir :

- limite par minute ;
- limite par heure ;
- limite journalière.

Le système adapte son débit.

---

# 23. Idempotence

Les appels critiques utilisent :

- idempotency key ;
- external reference ;
- correlation ID.

---

# 24. Journalisation

Chaque appel enregistre :

- partenaire ;
- endpoint ;
- requête (masquée si sensible) ;
- réponse ;
- durée ;
- statut ;
- erreur ;
- corrélation.

---

# 25. Webhooks

Les partenaires peuvent envoyer :

- confirmations ;
- annulations ;
- remboursements ;
- changements de statut.

Les webhooks doivent être :

- signés ;
- validés ;
- idempotents ;
- journalisés.

---

# 26. Réconciliation

Le rapprochement compare :

- ledger ;
- partenaire ;
- banque ;
- Mobile Money ;
- réseau carte.

Toute divergence crée une alerte.

---

# 27. Modèles

- Partner
- PartnerEnvironment
- PartnerCredential
- PartnerEndpoint
- PartnerCertificate
- PartnerCapability
- PartnerRequest
- PartnerResponse
- PartnerWebhook
- PartnerReconciliation
- PartnerIncident
- ExchangeRate
- PartnerAudit

---

# 28. Permissions

```text
partner.read
partner.manage
partner.credentials.rotate
partner.webhook.manage
partner.reconciliation.run
partner.audit.read
partner.incident.manage
```

---

# 29. API internes

```http
GET    /partners
GET    /partners/{id}

GET    /partners/{id}/health
GET    /partners/{id}/metrics

POST   /partners/{id}/rotate-secret
POST   /partners/{id}/test

GET    /partners/reconciliation
POST   /partners/reconciliation/run
```

---

# 30. Règles métier

1. Toutes les intégrations passent par l'Integration Service.
2. Aucun partenaire n'est directement appelé par les applications.
3. Les secrets sont stockés hors du code.
4. Les partenaires sont versionnés.
5. Les appels critiques sont idempotents.
6. Les retries sont limités.
7. Les Circuit Breakers protègent les partenaires.
8. Les webhooks sont signés.
9. Les rapprochements sont obligatoires pour les opérations financières.
10. Les environnements sont totalement séparés.
11. Les erreurs partenaires sont journalisées.
12. Les certificats sont surveillés.
13. Les taux de change sont datés.
14. Les intégrations sont testables individuellement.
15. Les permissions administratives sont contrôlées.

---

# 31. Analytics

```text
partner_request_started
partner_request_completed
partner_request_failed
partner_timeout
partner_retry
partner_circuit_open
partner_circuit_closed
partner_webhook_received
partner_reconciliation_completed
partner_secret_rotated
```

---

# 32. Tests

- tests Sandbox ;
- tests d'authentification ;
- tests OAuth ;
- tests mTLS ;
- tests timeout ;
- tests retry ;
- tests circuit breaker ;
- tests webhook ;
- tests rapprochement ;
- tests Mobile Money ;
- tests banques ;
- tests cartes ;
- tests FX ;
- tests KYC ;
- tests AML ;
- tests charge.

---

# 33. Critères d'acceptation

L'architecture des intégrations est validée lorsque :

- les partenaires sont isolés ;
- les secrets sont sécurisés ;
- les retries fonctionnent ;
- les Circuit Breakers sont actifs ;
- les webhooks sont validés ;
- les rapprochements fonctionnent ;
- les APIs partenaires sont versionnées ;
- les environnements sont séparés ;
- les métriques sont disponibles ;
- les tests sont validés.

---

# 34. Extension normative 2026 — Provider Integration Control Plane

Cette section complète et durcit les règles précédentes. En cas de conflit, elle prévaut pour toute nouvelle intégration ou évolution d'une intégration existante. Elle constitue la source canonique du **Provider Integration Control Plane** de MANSA et doit être appliquée par MANSA Control, le Capability Engine, les services métier, le Developer Portal, la sécurité, la réconciliation et le Cost Architecture.

Le périmètre est transversal : banques, Mobile Money, cartes, KYC/KYB/AML, SMS/e-mail/push, Jini Voice/téléphonie, IA, maps, utilities eau/électricité, factures, assurance, crédit, investissement, crypto, marketplace/e-commerce, services publics, transport/billetterie et futurs partenaires.

## 34.1 Provider / Integration Registry

MANSA Control expose `Integrations > Providers` comme registre central. Un enregistrement provider porte au minimum :

- `providerId`, nom commercial, raison sociale et legal entity contractante ;
- catégorie et sous-catégorie ;
- pays/régions autorisés ;
- capacités déclarées ;
- environnements `SANDBOX`, `RECETTE`, `PREPROD`, `PROD` ;
- statut `DRAFT`, `TESTING`, `APPROVED`, `ACTIVE`, `DEGRADED`, `SUSPENDED`, `REVOKED` ;
- owner métier et owner technique ;
- références contrat, DPA, SLA, certificats et assurances lorsque applicables ;
- métadonnées de coût, modèle de facturation et engagements minimums ;
- classification des données ;
- dates d'effet, expiration, renouvellement et sunset ;
- dépendances ;
- preuves d'approbation et journal d'audit.

Un provider `ACTIVE` n'est pas synonyme de « toutes les fonctions autorisées » : seules les capabilities explicitement approuvées dans le scope pays/legal entity/environnement peuvent être routées.

## 34.2 Credential Management

Les schémas d'authentification supportés incluent, selon l'API externe : `API_KEY`, `CLIENT_ID_SECRET`, `OAUTH2`, `JWT`, `BASIC` uniquement lorsque le fournisseur l'impose et que la sécurité l'accepte, `HMAC`, certificats/mTLS, webhook secrets, signing keys et schémas équivalents approuvés.

Règles obligatoires :

- les valeurs secrètes sont conservées dans un Secret Manager/Vault/KMS approprié, jamais en clair en base métier ;
- aucun secret n'est écrit dans logs, traces, analytics, exports, tickets ou captures ;
- après saisie, l'UI ne réaffiche jamais la valeur complète ; elle montre uniquement un masque/fingerprint non réversible ;
- les accès suivent le least privilege et sont audités ;
- les secrets sont séparés par environnement, pays ou legal entity lorsque le contrat ou le risque l'exige ;
- les secrets Production sont inaccessibles aux applications clientes mobiles/web et ne transitent jamais par elles ;
- rotation planifiée, alerte d'expiration, révocation d'urgence et dual-key overlap sont supportés lorsque le fournisseur le permet ;
- le départ d'un collaborateur ne doit pas imposer de changer une clé partagée connue humainement : les secrets sont servis aux workloads par mécanisme machine-to-machine contrôlé.

## 34.3 Configuration administrable

Une connexion supportée peut être configurée dans Control sans release des applications :

- base URLs et endpoints non secrets ;
- version API ;
- timeouts ;
- retry/backoff/jitter ;
- rate limits/quotas ;
- webhook URLs et événements ;
- pays, devises, actifs, produits et capabilities ;
- limites transactionnelles ;
- métadonnées de prix/coût ;
- priorité/poids de routage ;
- fallback autorisé ;
- fenêtres de maintenance ;
- feature flags et activation scopes ;
- effective dates et expiration.

Toute configuration est versionnée. Les changements critiques disposent d'un preview d'impact, d'un diff, d'un rollback et d'un maker-checker lorsque le risque l'exige.

## 34.4 Contrat Connector / Adapter

Les applications appellent les services MANSA (`PaymentService`, `IdentityService`, `CryptoService`, `NotificationService`, `InvestmentService`, `TelephonyService`, etc.) et jamais directement un SDK ou endpoint de provider.

Chaque provider implémente un contrat MANSA normalisé et annonce ses capabilities. Exemple :

```text
PaymentProvider: INITIATE_PAYMENT, GET_PAYMENT_STATUS, REFUND
IdentityProvider: KYC_VERIFY, KYB_VERIFY, AML_SCREEN
CryptoProvider: CRYPTO_QUOTE, CRYPTO_BUY, CRYPTO_SELL, CRYPTO_WITHDRAW
NotificationProvider: SEND_SMS, SEND_EMAIL, SEND_PUSH
```

Changer de provider déjà supporté est une opération de configuration/routage, pas une release des apps, tant que le contrat fonctionnel et le schéma UI nécessaires existent déjà.

## 34.5 Règle « No Magic API »

Une API inconnue ne devient **jamais** intégrée parce qu'un administrateur colle une clé.

Un nouveau provider exige soit :

1. un connector/adapter codé, testé, revu et certifié ; soit
2. un connector déclaratif réellement compatible avec les limites du moteur de mapping MANSA.

Une connexion qui retourne HTTP `200` n'est pas une preuve d'intégration fonctionnelle, de sécurité, de conformité, de settlement ou de readiness Production.

## 34.6 Custom Provider / Declarative Connector

Pour les API simples, Control peut proposer `Add custom provider` avec :

- import OpenAPI/Swagger lorsque compatible ;
- base URL ;
- schéma auth supporté ;
- mapping endpoints ;
- mapping requête/réponse ;
- mapping statuts et erreurs ;
- pagination ;
- mapping webhooks ;
- transformations déclaratives limitées ;
- timeout/retry/idempotency ;
- tests Sandbox ;
- génération d'une configuration versionnée.

Interdictions et gates :

- aucun code arbitraire ou template exécutable non sandboxé depuis Control ;
- les opérations de mouvement d'argent, custody, crypto custody, identité officielle, données hautement sensibles ou logique complexe exigent revue développeur + sécurité + conformité selon criticité ;
- un connector déclaratif ne peut pas contourner les contrôles de pays, legal entity, settlement, ledger, KYC/AML ou permissions.

## 34.7 Connection Test Center

Control expose un Test Center par connexion :

- `Test credentials` ;
- health/auth check ;
- test read-only ou transaction Sandbox selon capability ;
- test webhook ;
- mesure de latence ;
- validation schéma ;
- vérification signature ;
- test idempotence ;
- test timeout/retry ;
- test de rate limit lorsque possible.

Les résultats sont audités et n'exposent jamais les secrets. Le bouton `Activate Production` reste bloqué tant que la checklist adaptée à la criticité n'est pas satisfaite.

## 34.8 Webhook Platform

Chaque provider/environnement dispose d'une configuration webhook contrôlée. La plateforme applique selon le contrat :

- signature/HMAC/mTLS ;
- timestamp et fenêtre anti-replay ;
- idempotence/déduplication ;
- mapping vers événements MANSA normalisés ;
- conservation protégée du raw payload avec politique de rétention ;
- retries et DLQ ;
- ordering lorsque nécessaire ;
- correlation IDs ;
- métriques et traces ;
- manual replay autorisé uniquement avec permissions, reason code et audit.

Un webhook dupliqué, hors ordre ou rejoué ne doit jamais dupliquer un mouvement financier.

## 34.9 Provider Router et fallback

Le Provider Router ne considère que les connexions `APPROVED/ACTIVE` compatibles avec :

- pays et legal entity ;
- capability ;
- devise/actif ;
- santé du provider ;
- coûts et engagements ;
- success rate et latence ;
- SLA ;
- risque ;
- contraintes contractuelles et réglementaires.

Le fallback est autorisé seulement si la sémantique métier et financière reste équivalente. Aucun fallback silencieux ne peut modifier le prix, le spread FX, la custody, le settlement, la finalité, le risque ou une obligation de consentement utilisateur.

## 34.10 Providers crypto

Après connector supporté et approbations, Control peut configurer :

- actifs et réseaux autorisés ;
- `BUY`, `SELL`, `SWAP`, `DEPOSIT`, `WITHDRAW`, `CUSTODY` ;
- politiques wallet/adresse ;
- nombre de confirmations ;
- min/max ;
- network fees et pricing ;
- webhooks ;
- modèle de custody ;
- settlement/reconciliation ;
- capabilities AML/KYT/Travel Rule lorsque applicables ;
- sanctions/risk controls ;
- pays autorisés.

Une authentification réussie ou un HTTP `200` ne suffit jamais à activer la crypto en Production. Legal, Compliance, Security et Partner Approval sont des hard gates.

## 34.11 Capability Matrix

Le registry conserve une matrice explicite, par exemple : `READ_BALANCE`, `INITIATE_PAYMENT`, `REFUND`, `KYC_VERIFY`, `KYB_VERIFY`, `SEND_SMS`, `SEND_EMAIL`, `CRYPTO_BUY`, `CRYPTO_WITHDRAW`, `MARKET_DATA_READ`, `UTILITY_BILL_LOOKUP`, `UTILITY_BILL_PAY`, `TICKET_BOOK`, etc.

L'UI, les API publiques et le routing consomment cette matrice. Une capability absente ou désactivée est masquée/bloquée ; aucune surface ne doit promettre une fonction que le provider ne sait pas exécuter réellement dans le scope courant.

## 34.12 Partner Onboarding Workflow

Workflow canonique pour provider critique :

```text
DRAFT
→ contract/legal review
→ security review
→ technical sandbox
→ reconciliation/settlement test (si financier)
→ compliance review
→ business approval
→ production credentials
→ limited rollout
→ monitoring
→ ACTIVE
```

Les étapes sont risk-based : un provider de contenu simple n'est pas soumis aux mêmes contrôles qu'une banque, un processeur de paiement ou un crypto custody provider.

## 34.13 Rotation, révocation et incident

La plateforme supporte : rotation sans downtime lorsque possible, overlap ancienne/nouvelle clé, expiration planifiée, révocation d'urgence, invalidation des sessions/tokens concernés, rattachement à un incident, audit complet et notification de l'owner.

## 34.14 Health & Observability

Pour chaque provider/connexion :

- success/error rate ;
- latence ;
- auth failures ;
- webhook lag ;
- rate-limit usage ;
- incidents ;
- dernier appel réussi ;
- expiration secrets/certificats ;
- statut provider ;
- coût/usage ;
- reconciliation breaks.

Ces signaux alimentent Alert Center, Case Management et runbooks.

## 34.15 Cost / FinOps / Provider Economics

Les intégrations se relient au Cost Architecture avec : coût/appel, coût/transaction, coût/verified user, SMS/e-mail/minute/GB/etc., tiers de volume, minimum commitments, crédits, budget, anomalies et modèle `BUILD | OSS | BUY | PARTNER`.

Le routeur économique ne sélectionne jamais automatiquement le moins cher si cela dégrade sécurité, conformité, qualité, finalité financière ou expérience client. Les revenue shares, commissions, rebates et coûts indirects doivent être modélisés séparément des coûts techniques.

## 34.16 Reconciliation & Settlement

Tout provider financier possède :

- external IDs ;
- MANSA correlation IDs ;
- lien vers le ledger immuable ;
- settlement records ;
- reconciliation adapter ;
- workflow `matched/unmatched/break` ;
- retries idempotents ;
- evidence exploitable en audit.

Lorsque settlement/reconciliation est requis mais non prêt, l'activation réelle reste bloquée.

## 34.17 Data & Privacy

Le registry décrit pour chaque provider :

- catégories de données transmises ;
- finalité ;
- pays de traitement/hébergement lorsque connus ;
- rétention ;
- subprocessors/contract metadata ;
- base légale/consentement lorsque nécessaire ;
- règles de minimisation/redaction ;
- exigences de data residency.

Un provider ne reçoit jamais plus de données que nécessaire à la capability appelée.

## 34.18 Permissions et séparation des responsabilités

Permissions minimales à compléter dans le RBAC :

```text
provider.read
provider.create
provider.configure
provider.credentials.write
provider.credentials.rotate
provider.test.sandbox
provider.test.production
provider.approve
provider.activate
provider.suspend
provider.routing.manage
provider.webhooks.manage
provider.audit.read
```

Les rôles support/marketing ne voient jamais les secrets. Les changements critiques et activations exigent maker-checker lorsque configuré. Toute action sensible génère un audit avec acteur, portée, diff, reason code et timestamp.

## 34.19 Isolation des environnements

Sandbox/Recette/Preprod/Prod sont séparés. Les clés Production ne peuvent pas être consommées par les environnements de test. Les endpoints Prod sont protégés par policy et permissions dédiées. Les transactions synthétiques sont clairement marquées. Toute copie manuelle non contrôlée de secrets Prod est interdite.

## 34.20 Developer Experience — Connector SDK

MANSA maintient un connector SDK/template interne avec :

- interfaces typées ;
- contract tests ;
- mock provider ;
- fixtures Sandbox ;
- schémas OpenAPI lorsque disponibles ;
- taxonomie d'erreurs normalisée ;
- conventions d'idempotence ;
- helpers de vérification webhook ;
- hooks observability ;
- guide onboarding/certification.

L'objectif est de rendre l'ajout d'un connector rapide sans supprimer les contrôles.

## 34.21 Versioning, dépréciation et exit plan

Le registry suit versions provider et connector, compatibilité, date de sunset, migration, rollback et plan de sortie. Un dual-run/shadow compare peut être utilisé lorsqu'il est sûr et ne crée pas de double effet financier. Toute dépréciation critique déclenche alertes et plan de migration avant échéance.

## 34.22 MANSA Control UX

Écrans minimum :

```text
Providers
Connections
Credentials
Capabilities
Routing
Webhooks
Health
Costs
Contracts
Audit
```

Actions : `Add connection`, `Test`, `Request approval`, `Activate`, `Suspend`, `Rotate secret`, `View health`, `Rollback config`. Recherche et filtres : pays, catégorie, capability, environnement, status, owner. Toute activation affiche un preview de l'impact et les blockers.

## 34.23 Dynamic App Placement

Lorsqu'un partenariat correspond à une expérience déjà modélisée, Control peut configurer :

- surfaces autorisées ;
- logo/assets ;
- pays/audience ;
- section navigation/service ;
- banner/card ;
- deep link ;
- ordre/priorité ;
- dates de visibilité.

Ce mécanisme permet d'activer par exemple un service eau/électricité, contenu, assurance ou transport sans release lorsque capability + UI schema existent. Un nouveau type d'expérience complexe exige du développement : MANSA ne promet aucune UI universelle « magique ».

## 34.24 Security Hard Gates

Tout custom endpoint/provider applique :

- protection SSRF ;
- domain allowlist et vérification de propriété/contrat selon criticité ;
- protections DNS rebinding et plages IP interdites ;
- contrôles egress ;
- validation TLS ;
- certificate pinning seulement lorsque approprié et opérable ;
- validation schéma input/output ;
- limites de taille de réponse ;
- rate limiting ;
- circuit breakers ;
- secret scanning ;
- aucun code arbitraire non sandboxé ;
- revue supply-chain des SDK tiers.

Les URLs custom ne peuvent pas atteindre metadata services cloud, loopback, réseaux privés non autorisés ou endpoints internes de confiance.

## 34.25 Failure Modes obligatoires

Chaque connector définit le comportement pour :

- clé expirée ;
- secret incorrect ;
- timeout ;
- rate limit ;
- réponse malformée ;
- schema drift ;
- webhook dupliqué ou hors ordre ;
- outage provider ;
- transaction partielle ;
- état final inconnu ;
- mismatch de reconciliation ;
- certificat expiré ;
- contrat expiré.

Pour chaque cas : statut MANSA, retry autorisé/interdit, procédure de reprise, notification, escalade et evidence attendue sont définis. Un `UNKNOWN` financier ne doit jamais être transformé arbitrairement en `FAILED` ou `SUCCESS` sans preuve autoritative.

## 34.26 Critères d'acceptation normatifs

Le Provider Integration Control Plane doit démontrer au minimum :

1. ajout d'un provider déjà supporté depuis Control sans release d'app ;
2. secret masqué après sauvegarde ;
3. secret Prod inaccessible au client mobile/web ;
4. isolation Sandbox/Prod ;
5. échec propre d'un test de credentials invalides ;
6. capability du connector contrôlant réellement UI + routing ;
7. provider inconnu impossible à activer par simple API key ;
8. connector déclaratif simple fonctionnel en Sandbox ;
9. connector financier/custom critique exigeant revue ;
10. webhook signé valide accepté, signature invalide rejetée ;
11. protection replay et duplicate ;
12. retry idempotent ;
13. outage provider et règle de fallback conforme ;
14. crypto bloquée sans approbation Compliance/Legal/Security ;
15. restrictions actif/réseau/pays appliquées ;
16. reconciliation mismatch créant un case/break ;
17. alerte d'expiration et rotation de secret ;
18. maker-checker sur activation critique ;
19. URL SSRF/private metadata bloquée ;
20. rollback de configuration provider ;
21. placement/deep-link visible uniquement lorsque surface + capability sont supportées ;
22. aucun fallback ne change silencieusement prix/FX/custody/settlement ;
23. audit complet des changements critiques ;
24. révocation d'urgence désactivant immédiatement la connexion concernée.

---

# 35. Autorité documentaire et statut de réalisation

Ce document est la source normative pour la **configuration et l'orchestration des providers externes**. Les documents spécialisés restent autorités de domaine et doivent consommer ces règles, notamment :

- `docs/03-plateforme-transverse/90-api-publiques-portail-developpeur-ecosysteme-partenaires-mansa.md` et le Developer Portal pour l'exposition API ;
- `docs/01-gouvernance-securite/34-gestion-des-partenaires-contrats-sla-certification-et-gouvernance-des-integrations-de-mansa.md` pour contrats/SLA/certification ;
- `docs/modules/crypto/04-crypto-bitcoin-avance.md` pour les règles métier crypto ;
- `docs/security/key-management-kms-hsm-secrets.md` et le Security Master Plan pour la gestion cryptographique ;
- `docs/04-exploitation/88-cost-architecture-build-oss-buy-partner-mansa.md` pour coûts/FinOps ;
- `docs/03-plateforme-transverse/112-capability-feature-control-center-mansa.md` pour capabilities, surfaces et activation ;
- `docs/03-plateforme-transverse/111-rapprochement-reglement-tresorerie-mansa.md` et `docs/85-partner-commissions-settlement-reconciliation-canonique.md` pour settlement/reconciliation ;
- `docs/06-applications/49-portail-admin-web-mansa-super-admin-operations-conformite-finance-securite-configuration-et-gouvernance.md` pour l'UX MANSA Control.

**Statut au niveau de ce dépôt : `SPECIFIED/DOCUMENTED`.** La présence de cette spécification ne prouve pas que les écrans Control, Vault, routers, adapters, webhooks, tests, policies ou workflows sont déjà exécutables en runtime. Chaque composant ne peut passer à `PARTIAL` ou `IMPLEMENTED` qu'avec preuve de code, tests et comportement observable ; toute activation réelle reste `DEPLOYMENT_VERIFICATION_REQUIRED` tant que l'environnement cible n'a pas été vérifié.
