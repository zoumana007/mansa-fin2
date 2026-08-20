# MANSA Security Master Plan

## 1. Statut, portée et règle de preuve

Ce document est le plan directeur canonique de sécurité de MANSA. Il relie les documents spécialisés existants sans les remplacer. Toute exigence plus stricte déjà définie dans `SECURITY.md`, `MANSA-SECURITY-TRUST-ARCHITECTURE.md`, les documents IAM, chiffrement, API/edge, mobile/device trust, incident response, fraude, AML, ledger, partenaires, IA/Jini, paiements, TPE/Agents, données, architecture et opérations reste applicable.

La sécurité MANSA couvre : applications client/mobile/web, MANSA Control, API/backend, bases de données, ledger, paiements, cartes, TPE/POS, Agents, commerçants, partenaires, secteur public, Jini/IA, contenus/médias, cloud, réseau, CI/CD, supply chain, employés, support, données, résilience et conformité.

### Statuts de preuve

Chaque contrôle doit être classé selon preuve réelle :

- `IMPLEMENTED` : contrôle visible dans code/config/infrastructure et vérifiable.
- `PARTIAL` : contrôle présent mais incomplet, limité à certains produits/environnements ou non entièrement testé.
- `DOCUMENTED_ONLY` : contrôle spécifié mais sans preuve d'implémentation.
- `ABSENT` : aucune preuve et aucune spécification suffisante.
- `DEPLOYMENT_VERIFICATION_REQUIRED` : code/config existe peut-être, mais l'état réel en production doit être vérifié.

Une documentation ne constitue jamais une preuve d'activation en production.

## 2. Phasage de maturité

### Phase A — MVP obligatoire

Avant toute exposition publique sérieuse : secrets hors Git/client, auth robuste, server-side authorization, isolation tenant, input validation, rate limits login/API, logs sûrs, erreurs prod masquées, HTTPS, CORS maîtrisé, CI sécurité, dépendances verrouillées/scannées, sauvegardes, idempotence des mutations financières, journal d'audit, webhooks signés lorsqu'ils existent, secure mobile storage, hard gates réglementaires et sécurité admin de base.

### Phase B — Avant lancement argent réel

Avant paiements réels, cartes, wallet, crédit, investissement, crypto, cash agent ou settlement : KMS/secret manager, step-up/MFA Control, maker-checker, ledger double entrée immuable, reconciliation, fraud/AML monitoring, transaction state machine incluant états inconnus, device trust, partner due diligence, encrypted backups + restore tests, incident response, kill switches, strong webhook replay protection, security testing négatif, séparation de tâches, production network isolation, least privilege, security evidence minimale.

### Phase C — Croissance

À mesure que le volume augmente : PAM/JIT, SIEM progressif, DLP, CSPM, runtime/container controls, SBOM/signature d'artefacts, advanced fraud graph, bot management, brand abuse monitoring, vendor concentration risk, multi-region DR, security posture dashboards, continuous control monitoring, insider-risk controls, advanced AI red teaming, MDM/EDR employés, stronger data governance.

### Phase D — Grande fintech / banque

Selon licences, partenaires et exposition : HSM, PCI avancé, SOC structuré, active-active ciblé, air-gapped/immutable backup avancé, confidential computing/PETs si utile, red/purple team régulière, enhanced PAM/session recording, formal control assurance, continuous compliance/evidence automation, cryptographic inventory + post-quantum migration readiness.

## 3. Secrets, Vault, KMS, HSM et crypto-agility

Aucun secret réel ne doit être stocké dans code, Git, client mobile/web, documentation, logs, tickets ou fichiers `.env` permanents de production. Les secrets sont injectés à l'exécution depuis un Secret Manager/Vault ou mécanisme équivalent. API keys, DB credentials, webhook secrets, certificats, tokens partenaires, clés IA/provider et identifiants machine sont versionnés, auditables, rotables et révocables.

Les credentials courts et identités de workload sont préférés aux secrets statiques. Les environnements sont séparés. Break-glass : accès rare, fortement authentifié, à durée limitée, tracé, notifié et revu.

KMS protège les clés de chiffrement avec séparation données/clés, envelope encryption et hiérarchie de clés. HSM est réservé aux cas qui le justifient : PIN/PCI, clés cryptographiques critiques, signing réglementé ou contraintes contractuelles. MANSA maintient un inventaire cryptographique et la crypto-agility afin de permettre changements d'algorithmes et migrations futures.

Secret scanning : historique Git, pre-commit si adopté, CI et réponse d'incident. Un secret exposé est considéré compromis même si le commit est supprimé : rotation/révocation obligatoire.

## 4. Chiffrement, tokenisation et certificats

TLS est obligatoire en transit. mTLS ou identité service-to-service est appliquée lorsque le niveau de risque l'exige. DB, stockage, backups et données sensibles au repos sont chiffrés. Données très sensibles peuvent utiliser field-level encryption/tokenisation. PAN et identifiants carte sensibles doivent être minimisés/tokenisés ; données d'authentification carte interdites ne sont jamais conservées.

Cycle de vie certificats : inventaire, owner, émission, expiration, rotation, révocation, alertes, test de renouvellement. Les domaines critiques utilisent protection registrar, expiration automatique, surveillance certificats et DNS sécurisé lorsque pertinent.

## 5. IAM, Zero Trust et privilèges

IAM couvre clients, employés, admins, partenaires, services et machines. Modèle : RBAC + ABAC + least privilege + default deny. L'autorisation combine rôle, tenant, pays, entité juridique, produit, niveau de risque, device/session trust, capability et contexte.

JIT/JEA/PAM est utilisé pour privilèges élevés selon maturité. Aucun compte partagé. Onboarding/offboarding et expiration des accès contractuels doivent être automatiques autant que possible. Les revues d'accès identifient comptes zombies et privilèges excessifs.

Les actions critiques appliquent séparation de tâches et maker-checker. Les sessions privilégiées sont plus fortement authentifiées, limitées dans le temps et enregistrées/auditées selon criticité.

## 6. Authentification, sessions et anti-abus

Passkeys/FIDO2 sont préférés lorsqu'ils sont disponibles ; MFA est obligatoire pour MANSA Control et comptes critiques. Step-up/risk-based auth pour : nouvel appareil, récupération, changement coordonnées, bénéficiaire, limites, export, rôle, payout, opérations inhabituelles ou critiques.

Sessions : expiration adaptée au risque, refresh-token rotation, révocation, logout global, device/session management et alertes nouvel appareil. La récupération de compte est protégée contre social engineering et SIM-swap ; le téléphone ne doit jamais être l'unique preuve pour un rétablissement critique.

Login/OTP : rate limiting distribué, brute force, credential stuffing, anti-enumeration, velocity rules, device/IP reputation, challenge adaptatif, OTP pumping/cost controls, cooling-off pour changements critiques.

## 7. Autorisation serveur et isolation multi-tenant

Toutes les décisions critiques sont côté serveur. Le client ne décide jamais des droits. Les contrôles vérifient objet, tenant, owner, rôle, scope, pays, entitlement, statut, hard gates réglementaires et règles métier.

Tests obligatoires : BOLA/IDOR, accès cross-tenant, mass assignment, privilege escalation, negative authorization, object ownership et changements de rôle. RLS est utilisé lorsqu'approprié comme défense supplémentaire, jamais comme unique protection.

## 8. Base de données et intégrité des données

DB production non publique par défaut, segmentation réseau, rôles DB distincts, accès humains exceptionnels et temporaires, query auditing pour actions privilégiées, migrations revues et rollback possible.

Backups automatiques chiffrés, PITR si nécessaire, restore tests réguliers et evidence. Les historiques financiers critiques sont append-only/tamper-evident. Les environnements dev/test utilisent données synthétiques ou anonymisées ; vraies données client interdites sans procédure exceptionnelle approuvée.

## 9. Input, API et edge security

Validation DTO/schema serveur : type, format, enum, range, normalisation, taille. Protection contre SQL/NoSQL injection, command injection, traversal, deserialization, XXE, SSRF et open redirect. Pagination/export limits et GraphQL depth/complexity si utilisé.

API inventory et versioning obligatoires. Gateway/edge applique authentification, scopes, quotas, rate limiting, IP/device/country policies selon besoin, WAF, DDoS/bot management, circuit breakers et observabilité.

## 10. Upload et média

Tout upload est non fiable jusqu'à validation. Contrôles : taille max, MIME réel, extension, dimensions, scan malware, quarantaine/sandbox si nécessaire, safe processing, metadata policy, URLs signées à expiration, isolation tenant, idempotence/retry.

Contenus commerciaux/médias : provenance, modération, droits/licences, takedown et policy de rétention. Aucun fichier non vérifié n'est servi comme trusted content.

## 11. Web security

CORS strict par environnement. CSP robuste, anti-CSRF selon cookies/session, XSS prevention/sanitization/escaping, cookies `HttpOnly`, `Secure`, `SameSite`, protection clickjacking/frame-ancestors, Referrer Policy, Permissions Policy et HSTS lorsque applicable.

## 12. Logs, erreurs, observabilité et audit

Les clients ne reçoivent jamais stack traces/secrets/détails internes en production. Les erreurs utilisent messages sûrs + correlation IDs. Les logs structurés appliquent redaction ; aucun secret ni donnée sensible inutile. Les audit logs sont distincts des logs techniques.

Les traces sensibles nécessitant forte preuve utilisent intégrité/WORM/immutabilité selon criticité. Observabilité : metrics, logs, traces, SLO, anomalies et timelines incident.

## 13. Webhooks

Chaque webhook critique utilise signature, timestamp, fenêtre anti-replay, idempotence/déduplication, secret/cert rotation, validation de schéma, retry/queue/DLQ, correlation IDs et gestion des duplications/out-of-order.

Les destinations de webhook et custom URLs sont protégées contre SSRF via allowlist/validation DNS/IP/egress. mTLS ou autres protections sont appliquées lorsque partenaire/risque l'exige.

## 14. Mobile, app integrity et contenu sensible

Secrets serveurs interdits dans l'app. Tokens et secrets locaux dans Keychain/Android Keystore/Secure Enclave lorsque possible. Secure local storage, signed builds, app-store signing, anti-tamper, attestation/app integrity, runtime/hooking/debug signals, deep/universal-link validation, clipboard/overlay/tapjacking protections.

Root/jailbreak est un signal de risque, pas un blocage aveugle universel. Certificate pinning seulement avec stratégie de rotation/fallback opérable.

Sensitive Screen Policy configurable : `ALLOW`, `DETECT_ONLY`, `MASK_FIELDS`, `SAFE_SHARE`, `BLOCK` lorsque OS/contrat le permettent. DRM, watermark dynamique/forensic, device/download limits et signed media URLs sont séparés de la sécurité transactionnelle.

## 15. TPE/POS/Agents

Chaque terminal possède identité unique, certificat/device binding, clés hardware-backed si disponibles, inventaire, statut, version, attestation et mécanisme de révocation. Provisioning sécurisé, remote disable/lock/wipe via MDM/EMM lorsque approprié.

Offline : limites de montant, durée, compteur, risque, état de terminal et réconciliation obligatoire. Séparer float agent/commerçant, settlement config et privilèges. Terminal compromis peut être `QUARANTINED` ou `REVOKED`.

## 16. Ledger, idempotence, settlement et réconciliation

Ledger double entrée append-only. Une correction produit reversal/écriture compensatrice, jamais mutation silencieuse. Chaque mutation financière est idempotente et suit une state machine explicite incluant `UNKNOWN`/`PENDING_RECONCILIATION` lorsque résultat externe incertain.

Receipts, timestamps, rule snapshots, external IDs, correlation IDs et provenance doivent permettre audit et non-répudiation lorsque nécessaire. La réconciliation est indépendante du pipeline transactionnel et crée des cases pour breaks/unmatched items.

## 17. Fraude, ATO et risque

Velocity engine central : compte, device, IP, bénéficiaire, commerçant, agent, carte, pays, partenaire et fenêtre temporelle. Détection ATO, beneficiary risk, graph/network fraud, collusion, mule accounts, refund/chargeback abuse et merchant/agent fraud séparés.

Contrôles : dynamic limits, country rules, kill switches, loss limits, friction/step-up/review/block et tests synthétiques/adversariaux. Les décisions critiques sont auditables et versionnées.

## 18. AML, sanctions et conformité

AML transaction monitoring est distinct de la fraude. KYC/KYB, sanctions, PEP/adverse media via sources autorisées lorsque nécessaire. Case management, evidence vault, escalation, hard gates réglementaires, country rules, legal hold/eDiscovery et records management selon obligations.

## 19. Partenaires et vendors

Partner Security Registry : criticité, capabilities, données accédées, sous-traitants, pays, SLA, sécurité contractuelle, incident contacts, scopes, token isolation, webhook/mTLS controls, preuves/certifications, exit plan, portability, concentration risk et kill switch.

Un partenaire critique n'est activé en production qu'après sécurité, juridique/compliance, tests sandbox/certification et contrôles de settlement/reconciliation lorsque financiers.

## 20. IA / Jini

AI Security & Model Governance Engine : provider/model registry, versions, scopes, prompt firewall, défense prompt injection directe/indirecte, trust levels RAG, tool allowlists, appels structurés, short-lived capability tokens et sandboxing des outils.

Aucune action financière directe par un modèle sans autorisation serveur et policy engine. Data minimization, no-training/provider flags lorsque disponibles, country/privacy rules, AI audit trail, jailbreak/red-team tests, model rollback, provider kill switch, human-in-the-loop pour décisions high-risk, data poisoning/exfiltration defenses.

Economic abuse : quotas et budgets LLM/image/voix/SMS/KYC/video/storage/GPU, anomalies de coût, rate limits, circuit breakers et métriques coût/action.

## 21. CI/CD et supply chain

Préserver et renforcer `.github/workflows/security.yml` : Semgrep, dependency audit, GitGuardian, Snyk, ZAP, negative authorization, tenant isolation et idempotence.

Exigences progressives : branch protection, CODEOWNERS, approvals, protected environments, least-privilege Actions, actions tierces pinées par commit SHA, SAST/DAST/SCA, secret scanning, container/IaC scan, locked dependencies, dependency allow/denylist, typosquatting/dependency-confusion defenses, SBOM, signed artifacts, provenance/SLSA direction, ephemeral CI credentials et interdiction changements prod non tracés.

Runtime : non-root containers, network policies, image scanning, runtime detection, config drift/CSPM, CIS hardening et vulnerability/patch SLA.

## 22. Réseau et cloud

Segmentation, private subnets, firewall/network policies, egress control, DNS security, SSRF defense, service-to-service policy, bastion/JIT seulement si besoin. Pas de SSH prod permanent par défaut. Admin via VPN/Zero Trust. Cloud audit logs et configuration drift monitoring.

## 23. Data governance et privacy

Classification, inventory, discovery, lineage, masking, pseudonymisation, DLP selon maturité, data residency, retention, deletion, legal hold, subject rights, consent/purpose limitation et provider data-sharing register.

Les bulk exports sont gouvernés par permission, approbation, watermark/confidential marking et audit. Les données sensibles ne sont pas librement utilisées en dev/test.

## 24. Backups, DR, BCP et chaos

Backups automatiques chiffrés, immutables/ransomware-resistant pour données critiques, copies séparées/offline selon maturité, restore tests, RPO/RTO et evidence. Runbooks provider outage, DB outage, region loss et reconciliation post-panne.

Synthetic monitoring, backpressure, exponential retry/jitter, circuit breakers, DLQ, capacity planning et chaos testing contrôlé. Active/passive ou active/active uniquement lorsque justifié.

## 25. Incident response et forensics

Security Event Bus/SIEM progressif corrèle IAM, API, cloud, DB, device, fraude, partner, support, CI/CD et ledger anomalies. Playbooks : leaked key, DB compromise, admin compromise, fraud spike, DDoS, ransomware, fake APK/domain, provider failure, supply-chain incident, TPE compromise et insider threat.

Forensic readiness : timeline, evidence preservation, roles, incident commander, containment, recovery, notification, postmortem et corrective actions. Tabletop exercises puis red/purple team selon maturité.

## 26. Human security, support et insider risk

Security awareness, phishing/social-engineering training, procédures support anti-usurpation, dual control pour recovery sensible, background checks selon rôle/pays/contrat, contractor expiry, UEBA/privileged monitoring et conflict-of-interest controls.

Support ne demande jamais mots de passe, PIN, CVV ou secrets. Les actions critiques passent par workflows sécurisés et auditables.

## 27. MANSA Control — Security Control Plane

Toute configuration sensible est classée `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` et comme : `CONFIGURABLE_POLICY`, `REQUIRES_APPROVAL`, `SECURITY_HARD_GATE`, `REGULATORY_HARD_GATE`, `EMERGENCY_OVERRIDE`.

Changements critiques : MFA/step-up, maker-checker, reason, preview impact, scheduling/effective date, scope pays/provider/plan, versioning, rollback et audit immuable. Un admin métier ne peut pas désactiver chiffrement, server-side authorization, signature webhook financière, ledger integrity ou hard gate réglementaire.

Security Status Dashboard : incidents, vulnerabilities, scans, backup/restore status, secrets/certs expiry, provider risk, posture score, open exceptions, access review status et controls coverage.

## 28. Change/release security

Release risk scoring, canary, automatic rollback, signed releases, provenance commit->build->release, config-as-code pour paramètres techniques critiques, change freeze en incident/période critique et emergency rollback documenté.

## 29. Domain, email et brand abuse

SPF, DKIM, DMARC, certificate transparency monitoring, fake domain/account/APK monitoring, registrar lock, expiration protection et registre des canaux officiels. Les communications officielles sensibles doivent être vérifiables depuis MANSA.

## 30. Customer Security Center

Le client peut consulter appareils/sessions, activité récente, passkeys/MFA, nouveaux bénéficiaires/appareils, déconnexion globale, emergency freeze et signalement fraude/scam. Éducation anti-scam contextuelle et vérification des communications officielles.

## 31. Security metrics, risk et evidence

Risk Register, exceptions avec owner/expiry, vulnerability SLA, patch SLA, secret rotation SLA, backup restore status, incident MTTR, ATO/fraud trends, vendor risk, posture score par environnement/produit et continuous control monitoring.

Evidence packs automatisables pour banques/auditeurs/régulateurs autorisés : access reviews, backup/restore, scans, vulnerabilities, key rotations, incidents, releases, vendor assessments et logs d'audit. Mapping contrôles -> obligations contractuelles/réglementaires.

## 32. Sécurité physique et endpoints employés

Badges/visiteurs, inventory hardware, secure disposal, lifecycle, EDR employés, MDM appareils entreprise, secure wipe et procédures vol/perte. Accès locaux/équipements critiques limité et audité.

## 33. Contrôles futurs

Post-quantum : inventaire crypto + crypto-agility maintenant, migration uniquement lorsque standards/risque le justifient. Confidential computing, enclaves, data clean rooms, MPC, federated techniques et autres PETs ne sont adoptés que pour cas d'usage réel et bénéfice mesurable.

## 34. Matrice de statut initiale fondée sur les preuves du dépôt

Cette matrice décrit uniquement les preuves visibles au moment de rédaction ; elle doit évoluer après audit code/config/deployment.

| Contrôle | Statut initial | Preuve / limite |
|---|---|---|
| Politique repo sécurité | `IMPLEMENTED` | `SECURITY.md` présent |
| Semgrep CI | `IMPLEMENTED` | workflow sécurité présent |
| Dependency audit CI | `IMPLEMENTED` | workflow sécurité présent |
| GitGuardian CI | `PARTIAL` | job/config présent, dépend d'un secret GitHub configuré |
| Snyk CI | `PARTIAL` | job/config présent, dépend d'un token configuré |
| OWASP ZAP staging | `PARTIAL` | workflow présent, nécessite `STAGING_BASE_URL`/exécution réelle |
| Interdiction secrets Git | `PARTIAL` | politique + contrôles CI ; état historique complet à vérifier |
| Vault/Secret Manager production | `DOCUMENTED_ONLY` | aucune preuve de déploiement production dans les docs seules |
| KMS/HSM production | `DOCUMENTED_ONLY` | architecture documentée, activation réelle non prouvée |
| Login rate limiting | `DEPLOYMENT_VERIFICATION_REQUIRED` | à vérifier dans backend/gateway réel |
| RLS | `DEPLOYMENT_VERIFICATION_REQUIRED` | à vérifier schémas/policies DB réels |
| Password hashing/managed auth | `DEPLOYMENT_VERIFICATION_REQUIRED` | à vérifier implémentation auth réelle |
| Server-side authorization | `DOCUMENTED_ONLY` | exigence documentée ; audit code nécessaire |
| Public/publishable client keys only | `DEPLOYMENT_VERIFICATION_REQUIRED` | audit builds/config mobile/web nécessaire |
| HTTPS everywhere | `DEPLOYMENT_VERIFICATION_REQUIRED` | preuve de déploiement requise |
| Session expiration/revocation | `DOCUMENTED_ONLY` | politique définie, implémentation à prouver |
| Input validation | `DEPLOYMENT_VERIFICATION_REQUIRED` | audit DTO/schema runtime requis |
| Upload size/type/malware controls | `DOCUMENTED_ONLY` | à prouver sur service upload réel |
| CORS strict | `DEPLOYMENT_VERIFICATION_REQUIRED` | config env/runtime requise |
| Production error masking | `DEPLOYMENT_VERIFICATION_REQUIRED` | config runtime requise |
| Sensitive log cleanup/redaction | `DEPLOYMENT_VERIFICATION_REQUIRED` | audit logs/code nécessaire |
| Uniform login errors | `DOCUMENTED_ONLY` | tests backend nécessaires |
| Signed webhooks | `DOCUMENTED_ONLY` | architecture prévue, connectors réels à vérifier |
| Automatic encrypted backups | `DEPLOYMENT_VERIFICATION_REQUIRED` | preuve cloud/DB requise |
| Restore tests | `DOCUMENTED_ONLY` | aucun rapport de restore identifié |
| Ledger double entrée immuable | `DOCUMENTED_ONLY` | spécifié ; preuve code/DB/fixtures requise |
| Reconciliation | `DOCUMENTED_ONLY` | spécifié ; preuve service/jobs requise |
| Fraud/AML hard gates | `DOCUMENTED_ONLY` | architecture définie, activation à prouver |
| AI/Jini tool authorization | `DOCUMENTED_ONLY` | exigences définies, audit runtime requis |
| Mobile secure storage/attestation | `DOCUMENTED_ONLY` | audit apps/builds requis |
| TPE device identity/attestation | `DOCUMENTED_ONLY` | audit terminal stack requis |
| Maker-checker Control | `DOCUMENTED_ONLY` | architecture définie, implémentation à prouver |

## 35. Checklist avant argent réel

Aucune production monétaire ne doit être déclarée prête sans evidence minimale :

- secrets hors Git/client et rotation d'urgence testée ;
- auth + MFA/step-up Control ;
- server-side authorization + tests BOLA/IDOR/tenant isolation ;
- ledger/idempotence/state machine ;
- settlement/reconciliation et gestion unknown-state ;
- webhook signatures/replay/idempotence pour rails externes ;
- KYC/AML/fraud policies actives selon périmètre ;
- backups chiffrés + restore test réussi ;
- incident runbooks + kill switches ;
- logging/audit/redaction ;
- CI sécurité verte et vulnérabilités critiques traitées ;
- partner security/compliance approval ;
- DB/network production non publics par défaut ;
- secrets/certs expiry monitoring ;
- maker-checker pour changements/ops critiques ;
- preuves de staging/sandbox et tests négatifs ;
- obligations réglementaires/contractuelles validées.

## 36. Security Test Suite canonique

La suite doit couvrir au minimum : secret leak CI, commit `.env`, access cross-tenant, BOLA/IDOR, mass assignment, brute force, account enumeration, expired/revoked sessions, CORS, CSRF/XSS, malicious upload, MIME spoof, malware, SSRF, open redirect, webhook replay/duplicate, duplicate financial request, provider timeout/unknown state, DB outage, restore backup, privilege escalation, maker-checker bypass, fake APK/root/jailbreak signals, API abuse, SMS pumping, prompt injection, indirect RAG injection, unauthorized Jini tool call, data exfiltration, bulk export abuse, partner token revoke, signed build verification, vulnerable container/dependency confusion, secrets-history scan, DDoS/rate-limit behavior, fraud velocity/collusion, reconciliation mismatch, outage recovery, emergency freeze/kill switch et vérification qu'un `SECURITY_HARD_GATE` n'est jamais contournable.

## 37. Format de fiche contrôle

Pour chaque contrôle majeur, maintenir : `why`, `scope`, `owner`, `dependencies`, `maturity phase`, `configurable vs hard gate`, `evidence`, `tests`, `monitoring`, `incident fallback`, `cost/complexity`.

Le plan doit rester actionnable : une exigence sans owner, preuve, test ni mécanisme de vérification ne doit pas être considérée comme achevée.
