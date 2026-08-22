# 91 — Benchmark Global Control & Merchant API Contracts MANSA

> Companion canonique des documents `88-benchmark-master-canonique-mansa.md`, `89-benchmark-delivery-reconciliation-mansa.md` et `90-benchmark-product-operating-contracts-mansa.md`.
>
> Objet : fermer les derniers écarts transversaux détectés après les vagues benchmark en reliant explicitement chaque capability aux contrôles globaux MANSA Control, aux APIs/Checkout marchands et aux règles de disponibilité réelle. Ce document ne remplace pas les cahiers spécialisés ; il impose les contrats de delivery qu’ils doivent satisfaire.

## 1. Règle de priorité

Les vagues benchmark validées dans 88/89/90 restent la source fonctionnelle. Le présent document ajoute les obligations transversales manquantes concernant :

- contrôle ON/OFF réel et disponibilité effective ;
- Developer Portal, API publiques/partenaires et paiements marchands ;
- Payment Links, MANSA Checkout et Payments API/SDK ;
- propagation cross-surface App/Web/Portails/POS/Jini ;
- sécurité serveur, servicing existant et non-contournement ;
- delivery status auditable.

Toute contradiction se résout en faveur de la règle la plus sûre et la plus explicite, sans réintroduire une fonctionnalité refusée.

## 2. Exclusion de sécurité irrévocable

Restent explicitement refusés et doivent rester `ABSENT` volontaire :

- Nubank-style `Mode Rue` ;
- Safe Places / Safe Contexts ;
- Trusted Wi-Fi / Trusted Networks utilisés pour modifier automatiquement limites ou permissions ;
- profils ou limites de sécurité fondés sur GPS, localisation, proximité, lieu ou réseau ;
- score/checklist visible de posture sécurité utilisateur ;
- surveillance géographique intrusive destinée à modifier automatiquement le comportement financier.

Restent obligatoires : appareils/sessions, passkeys/MFA, récupération, téléphone/SIM perdu, gel cartes, anti-arnaque, recipient verification lorsque disponible, bénéficiaires de confiance, alertes et limites non fondées sur la surveillance de localisation.

## 3. MANSA Capability & Feature Control Center — contrat transverse

MANSA Control est la source centrale de vérité pour la disponibilité réelle des capacités sur toutes les surfaces : App Client, MANSA Pro/Commerce, Agent, Services, POS/TPE, Admin Lite si conservé, site public, portail Pro, Developer Portal, Partner Portal, Help Center, checkout, mini-apps, État/Pass, Jini et Jini Voice.

Pour chaque capability, le modèle doit distinguer au minimum :

- `visible` ;
- `enabled` ;
- `backendEnabled` ;
- `countryEnabled` ;
- `segmentEnabled` / `audienceEnabled` ;
- `planEnabled` / entitlement ;
- `roleEnabled` ;
- `partnerReady` ;
- `legalReady` ;
- `complianceReady` ;
- `riskReady` lorsque pertinent ;
- `pricingReady` ;
- `maintenance` ;
- `readOnly` ;
- `newOperationsEnabled` ;
- `servicingEnabled` ;
- `scheduledFrom` / `scheduledUntil` ;
- `environment` ;
- `minimumAppVersion` ;
- `emergencyOverride` fortement sécurisé.

Un simple masquage UI ne sécurise jamais une fonction. Une capability sensible désactivée doit être refusée côté backend/API, y compris via ancienne version d’app, deep-link, URL directe, script client, SDK ancien ou appel API manuel.

### 3.1 Hiérarchie de configuration

Supporter au minimum :

`Global MANSA -> Pays -> Surface/App -> Produit -> Module -> Sous-feature -> Partenaire -> Plan/Segment -> Utilisateur/Organisation seulement si justifié`.

La décision finale doit être déterministe et explicable. Exemple : `Global ON + Mali ON + partnerReady=false = Effective OFF`.

MANSA Control doit exposer :

- état configuré ;
- état hérité ;
- état effectif ;
- dépendance bloquante ;
- reason code ;
- version de configuration ;
- date d’effet ;
- decision trace pour administrateur autorisé.

### 3.2 Reason codes minimum

Prévoir notamment :

- `ADMIN_DISABLED` ;
- `COUNTRY_UNAVAILABLE` ;
- `PARTNER_NOT_READY` ;
- `LEGAL_NOT_READY` ;
- `COMPLIANCE_BLOCK` ;
- `RISK_BLOCK` ;
- `PRICING_NOT_READY` ;
- `MAINTENANCE` ;
- `PLAN_NOT_ELIGIBLE` ;
- `KYC_LEVEL_INSUFFICIENT` ;
- `APP_VERSION_UNSUPPORTED` ;
- `EMERGENCY_SHUTDOWN` ;
- `SCHEDULE_NOT_STARTED` ;
- `SCHEDULE_ENDED` ;
- `DEPENDENCY_DISABLED`.

L’UX traduit ces raisons en messages utilisateur sûrs, sans exposer de détails internes sensibles.

### 3.3 Servicing distinct des nouvelles opérations

Une fermeture commerciale ne doit jamais faire disparaître une obligation existante. Exemples :

- crédit actif : échéancier, remboursement, contrat, support et litiges restent accessibles ;
- assurance active : police, sinistre, documents et obligations restent accessibles ;
- investissement existant : consultation/servicing selon droit applicable ;
- carte remplacée : refunds/disputes/historique continuent ;
- remboursement dû : il reste traitable ;
- documents/reçus/relevés : accès maintenu lorsque requis.

Le moteur doit distinguer `newOperationsEnabled=false` de `servicingEnabled=true` lorsque nécessaire.

## 4. Developer Portal — contrat de delivery

Le portail développeurs doit couvrir le parcours complet :

`Organisation développeur -> Application -> Sandbox -> Credentials de test -> Scopes -> Tests -> Demande Production -> KYB/contrat/sécurité/compliance si requis -> Approbation -> Credentials Production distincts -> Monitoring/Billing/Support`.

Surfaces minimales :

- Overview ;
- Applications ;
- Credentials / API Keys ;
- OAuth / Client Credentials ;
- Webhooks ;
- API Logs ;
- Usage / Quotas ;
- Sandbox ;
- Documentation ;
- Team / Roles ;
- Billing / Pricing ;
- Support ;
- Production Access.

Les secrets ne sont jamais récupérables en clair après création. Rotation, révocation, expiration, scopes, dernière utilisation et audit sont obligatoires.

## 5. Trois niveaux d’intégration marchande

### 5.1 Payment Links

Pour intégrations simples ou utilisateurs non techniques :

- montant fixe ou variable selon produit ;
- devise ;
- description et référence ;
- expiration ;
- limite d’utilisation ;
- QR associé ;
- partage de lien ;
- branding autorisé ;
- statut/analytics ;
- révocation ;
- domaine officiel et anti-phishing.

### 5.2 MANSA Checkout hébergé

Parcours canonique :

`Site marchand crée session -> MANSA affiche uniquement les moyens disponibles -> utilisateur paie -> retour navigateur/app -> webhook serveur -> commande validée sur événement fiable`.

Le retour navigateur ne doit jamais être la seule source de vérité.

Session checkout : amount, currency, reference, customer context minimal, `successUrl`, `cancelUrl`, expiry, idempotency key, signature/anti-open-redirect, status polling, retry UX et reprise faible réseau.

### 5.3 Payments API / SDK

Pour intégrations avancées :

- création paiement ;
- lecture statut ;
- capture lorsque auth/capture est supporté ;
- annulation lorsqu’autorisée ;
- refund total/partiel ;
- méthodes disponibles ;
- historique ;
- idempotence ;
- correlation IDs ;
- erreurs déterministes ;
- webhooks ;
- versioning.

Les SDK officiels restent des wrappers versionnés sur contrats API ; aucune sécurité critique ne doit exister uniquement côté SDK.

## 6. Moyens de paiement et orchestration

MANSA Checkout/API ne présentent que les moyens réellement activés pour le marchand selon :

- pays ;
- partenaire ;
- contrat ;
- devise ;
- plan ;
- risque ;
- canal/device ;
- limites ;
- capability flags ;
- maintenance.

Exemple possible : `Carte ON`, `MANSA Pay ON`, `Mobile Money OFF`.

La présence d’un rail dans le code ne signifie jamais disponibilité commerciale.

Les catégories à préserver :

- `Public API` : documentation publique, credentials requis pour appels réels ;
- `Partner API` : partenaires contractuels, scopes et contrôles renforcés ;
- `Internal API` : strictement interne, jamais exposée à l’extérieur.

## 7. Webhooks — contrat de fiabilité

Événements minimum selon produit :

- `payment.pending` ;
- `payment.succeeded` ;
- `payment.failed` ;
- `payment.reversed` ;
- `payment.refunded` ;
- `payment.partially_refunded` ;
- `checkout.completed` ;
- `settlement.*` lorsque exposé ;
- autres événements versionnés par domaine.

Obligations :

- signature forte ;
- timestamp ;
- protection anti-replay ;
- event ID ;
- modèle at-least-once ;
- consommateur idempotent ;
- retries exponentiels ;
- dead-letter ;
- logs de livraison ;
- redelivery manuel contrôlé ;
- test webhook en Sandbox ;
- désactivation contrôlée d’un endpoint durablement défaillant.

## 8. MANSA Control — Developer & API Management

MANSA Control doit permettre par organisation/application/merchant :

- API products ;
- scopes ;
- pays ;
- devises ;
- moyens de paiement ;
- environnements ;
- quotas ;
- rate limits ;
- refunds ;
- webhooks ;
- settlement visibility ;
- partenaire primaire/fallback lorsque prévu ;
- pricing/commissions ;
- dates d’effet ;
- suspension/révocation ;
- production access ;
- incident controls.

Les changements sensibles doivent supporter RBAC/ABAC, step-up, maker-checker, justification, preview, scheduling, versioning, rollback prospectif et audit immuable.

## 9. Pricing, frais et commissions

Le Pricing & Commission Engine central reste la seule source de vérité tarifaire. Aucun prix API ou taux marchand ne doit être hardcodé.

Supporter :

- abonnement ;
- forfait gratuit ;
- coût par appel ;
- coût par opération ;
- montant fixe ;
- pourcentage ;
- fixe + pourcentage ;
- minimum/maximum ;
- paliers de volume ;
- tarif négocié ;
- pays ;
- devise ;
- partenaire ;
- plan ;
- campagne ;
- date d’effet/fin.

Chaque transaction ou usage facturable conserve un snapshot immuable du pricing appliqué.

## 10. Ledger, merchant payable, settlement et reconciliation

Un paiement réussi ne signifie pas nécessairement fonds définitivement settled.

Chaîne minimale :

`Payment intent -> Payment status -> Ledger posting -> Merchant payable -> Settlement eligibility -> Settlement batch -> Payout instruction -> External confirmation -> Reconciliation`.

Le marchand doit pouvoir distinguer :

- ventes brutes ;
- refunds ;
- disputes ;
- frais ;
- taxes/retenues lorsque applicables ;
- réserves ;
- pending ;
- available ;
- settlement envoyé ;
- settlement reçu ;
- écarts de reconciliation.

Aucun système ne doit confondre solde affiché, payable comptable et mouvement bancaire réel.

## 11. Sécurité API obligatoire

Architecture :

`Client externe -> WAF/API Gateway -> Auth -> Rate Limit -> Scopes/Policy -> Validation -> Domain Service -> Ledger/Provider interne`.

Obligations :

- TLS ;
- OAuth2/OIDC/Client Credentials selon cas ;
- API key seulement lorsque appropriée ;
- mTLS pour cas sensibles si politique ;
- scopes fins ;
- rate limiting/quota ;
- WAF/DDoS ;
- anti-BOLA/IDOR/BFLA ;
- validation schéma ;
- idempotency key pour effets financiers ;
- secret rotation ;
- tenant isolation ;
- logs masqués ;
- détection d’abus ;
- audit immuable.

Aucun PAN complet, CVV, PIN, secret, token ou donnée sensible inutile ne doit apparaître dans logs ou payloads exposés.

## 12. Versioning, compatibilité et dépréciation

Prévoir :

- version API explicite ;
- semantic/version policy ;
- changelog ;
- deprecation notice ;
- sunset date ;
- migration guide ;
- métriques des consommateurs encore actifs ;
- compatibilité des anciennes apps/SDK ;
- blocage d’urgence uniquement pour raison de sécurité/risque clairement gouvernée.

Une nouvelle version ne casse pas silencieusement une intégration existante.

## 13. Propagation configuration cross-surface

Toutes les surfaces doivent consommer une décision cohérente de capability. Prévoir cache/version/TTL/invalidation, refresh forcé pour incident et fallback sûr.

Une désactivation critique ne doit pas attendre plusieurs heures à cause d’un cache obsolète. Les opérations offline remises en file sont réévaluées côté serveur avant effet financier final.

Le schéma remote config doit être versionné ; une ancienne app recevant une feature inconnue ne doit pas crasher.

## 14. Gouvernance des flags

Distinguer :

- release flag temporaire ;
- operational kill switch ;
- business capability ;
- entitlement ;
- experiment/A-B ;
- country availability ;
- partner readiness ;
- maintenance ;
- legal/compliance gate.

Chaque flag doit avoir owner, criticité, raison, scope, date de review/expiration et lifecycle. Détecter les flags orphelins/inutilisés.

## 15. Outils MANSA Control à exiger

- Effective Configuration Inspector ;
- Capability Simulator ;
- Config Diff ;
- Dependency Explorer ;
- Scheduled Changes Calendar ;
- Emergency Controls ;
- Propagation Monitor ;
- Stale Client Monitor ;
- Orphan/Unused Feature Flag Detector ;
- Ownership & Review Date ;
- Bulk Operations avec preview/approbation ;
- Clone Configuration entre environnements/pays avec diff obligatoire.

## 16. Matrice benchmark + contrôle + API

Maintenir la matrice suivante dans les audits :

`Capability -> Surface -> Canon Doc -> UX -> Backend -> Ledger -> MANSA Control -> API Product -> Country -> Partner -> Legal/Compliance -> Plan/Entitlement -> Pricing -> New Operations -> Servicing -> Offline -> Min App Version -> Criticality -> Approval Policy -> Observability -> Tests -> Delivery Status`.

Valeurs autorisées pour `Delivery Status` :

- `PRESENT_EXPLICIT`
- `PARTIAL`
- `ABSENT`
- `BACKEND_ONLY`
- `UX_INSUFFICIENT`
- `PARTNER_OR_REGULATION_DEPENDENT`

## 17. Reconciliation de couverture — extensions globales

| Capability | Couverture documentaire | Delivery par défaut | Done minimum |
|---|---|---|---|
| Capability & Feature Control Center | `PRESENT_EXPLICIT` | `PARTIAL` | décision effective UI+backend, scopes, reason codes, audit, rollback |
| Effective Config Inspector | `PRESENT_EXPLICIT` | `UX_INSUFFICIENT` | simulation profil/pays/app/plan/partner, decision trace |
| Emergency kill switch | `PRESENT_EXPLICIT` | `PARTIAL` | reject-new/read-only/allow-servicing, TTL, approbation, audit |
| Cross-surface propagation | `PRESENT_EXPLICIT` | `PARTIAL` | cache versionné, invalidation, stale-client monitor |
| Developer Portal | `PRESENT_EXPLICIT` | `PARTIAL` | app, sandbox, scopes, credentials, logs, billing, production access |
| Payment Links | `PRESENT_EXPLICIT` | `PARTIAL` | create/share/revoke/expire/QR/status/anti-phishing |
| MANSA Checkout | `PRESENT_EXPLICIT` | `PARTIAL` | session, rails effectifs, webhook source de vérité, retries |
| Payments API | `PRESENT_EXPLICIT` | `PARTIAL` | idempotence, statuses, refund, scopes, versioning |
| SDKs officiels | `PRESENT_EXPLICIT` | `PARTIAL` | generated/maintained/tested/versioned, no critical client-only logic |
| Webhooks | `PRESENT_EXPLICIT` | `PARTIAL` | signature, anti-replay, at-least-once, DLQ, redelivery |
| API Pricing/Billing | `PRESENT_EXPLICIT` | `PARTIAL` | moteur central, snapshot, negotiated plans |
| Merchant settlement visibility | `PRESENT_EXPLICIT` | `PARTIAL` | gross/fees/refunds/reserve/pending/settled/recon |
| API Production Access Gate | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | KYB/contract/security/compliance/readiness |

## 18. Tests d’acceptation obligatoires

Couvrir au minimum :

- module ON/OFF ;
- sous-feature ON/OFF ;
- visible OFF mais backend direct tenté ;
- deep-link direct ;
- ancienne app ;
- config corrompue ;
- cache stale ;
- partner not ready ;
- legal not ready ;
- pricing missing ;
- new operations OFF + servicing ON ;
- emergency shutdown ;
- scheduling/expiry/rollback ;
- admin hors scope ;
- Sandbox credentials en Production ;
- scope insuffisant ;
- idempotency duplicate ;
- checkout success/failure/pending ;
- retour navigateur sans webhook ;
- webhook duplicate/replay/out-of-order ;
- endpoint webhook indisponible ;
- refund total/partiel ;
- rate limit/quota ;
- moyen de paiement OFF dans MANSA Control ;
- settlement non final ;
- tenant isolation ;
- secrets absents des logs ;
- faible réseau/retry ;
- offline POS/TPE avec réévaluation serveur ;
- Jini tentant une capability OFF ;
- Developer API directe sur capability OFF.

## 19. Critères de clôture

Ce lot n’est considéré suffisamment documenté que si :

1. 88/89/90/91 restent cohérents ;
2. chaque capability benchmark possède surface, owner, backend, Control et tests ;
3. les fonctionnalités réglementées restent conditionnées par partenaire/pays/contrat/legal/compliance ;
4. UI et backend partagent la même décision de disponibilité ;
5. servicing existant est distingué des nouvelles opérations ;
6. Payment Links, Checkout et Payments API réutilisent les mêmes primitives finance/risk/capability ;
7. webhooks et idempotence sont obligatoires pour les flux asynchrones/financiers ;
8. ledger, payable, settlement et reconciliation ne sont jamais confondus ;
9. l’exclusion Mode Rue/Safe Contexts/Trusted Wi-Fi reste respectée ;
10. les deux dépôts contiennent un contenu fonctionnel identique et vérifié.
