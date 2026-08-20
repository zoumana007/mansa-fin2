# 40 — Security Master Plan canonique MANSA

> Statut : **DOCUMENTED_ONLY / architecture canonique**, sauf contrôles explicitement prouvés dans la matrice d’état. Ce document ne doit jamais être utilisé pour prétendre qu’un contrôle est déployé sans preuve technique et opérationnelle.

## 1. Objet, portée et principes

Ce document constitue le plan directeur de sécurité MANSA pour toutes les entités, pays, applications, sites web, API, services backend, MANSA Control, MANSA Pro, MANSA Pay/TPE, Agents, Hub, partenaires, paiements, ledger, IA/Jini, médias, cloud, CI/CD, données et opérations.

Principes non négociables : Security by Design, défense en profondeur, Zero Trust, least privilege, default deny, séparation des responsabilités, sécurité côté serveur, traçabilité, confidentialité, intégrité, disponibilité, résilience, non-répudiation lorsque nécessaire, minimisation des données et conformité par pays.

Toute règle est classée dans l’une des catégories :

- `CONFIGURABLE_POLICY` : administrable dans MANSA Control selon scope et droits ;
- `REQUIRES_APPROVAL` : changement soumis à maker-checker ;
- `SECURITY_HARD_GATE` : non contournable par un admin métier ;
- `REGULATORY_HARD_GATE` : imposé par réglementation/partenaire/contrat ;
- `EMERGENCY_OVERRIDE` : seulement si explicitement prévu, durée courte, justification, double contrôle et audit immuable.

## 2. Maturité et phasage

### Phase A — MVP obligatoire

Secrets hors Git, TLS, authentification, autorisation serveur, validation des entrées, rate limits de base, logs sûrs, sauvegardes chiffrées, tests négatifs d’autorisation, idempotence, isolation tenant, CI SAST/SCA/secrets, sécurité mobile locale, audit minimal, incident process, sécurité web de base.

### Phase B — Avant lancement avec argent réel

Ledger double entrée immuable, rapprochement, états incertains, KMS/rotation, MFA/step-up Control, maker-checker, hard gates réglementaires, fraude/velocity, AML séparé, webhooks signés anti-replay, WAF/DDoS, restore tests, PITR, TPE identity/provisioning, Partner Security Registry, secrets/cert lifecycle, CI/CD renforcé, DLP/export controls, DR testé, customer security center, privileged access controls.

### Phase C — Croissance

PAM/JIT, SIEM progressif, SOC/on-call, runtime/container security, CSPM, graph fraud, UEBA ciblé, multi-region recovery, automated evidence packs, provider concentration risk, chaos/synthetic monitoring, app integrity avancée, anti-repackaging, continuous control monitoring, data discovery/lineage, security posture score.

### Phase D — Niveau grande fintech / banque

HSM lorsque exigé, sessions privilégiées enregistrées, active-active si justifié, red/purple team, insider threat mature, forensic readiness avancée, SLSA/provenance renforcée, private artifact registry/admission policies, continuous compliance, confidential computing/PET si réel besoin, crypto-agility et trajectoire post-quantique.

Chaque contrôle possède : `why`, `scope`, `owner`, `dependencies`, `phase`, `policyClass`, `evidence`, `tests`, `monitoring`, `incidentFallback`, `costComplexity`.

## 3. Secrets, Vault, KMS, HSM

- Aucun secret réel dans code, Git, mobile, web bundle ou `.env` permanent de production.
- Secrets Manager/Vault pour API keys, DB credentials, webhook secrets, certificats, tokens partenaires, secrets IA/provider.
- Injection à l’exécution ; credentials courts privilégiés ; rotation, révocation, versioning et audit.
- KMS pour clés de chiffrement avec séparation données/clés, envelope encryption et hiérarchie de clés.
- HSM réservé aux usages très sensibles/PCI/PIN/cryptographie critique selon obligation et maturité.
- Secret scanning sur historique Git, pre-commit et CI ; procédure de purge/rotation en cas de fuite.
- Break-glass strict, nominatif, durée limitée, double contrôle et journalisation.

## 4. Chiffrement, tokenisation et certificats

- TLS moderne partout ; mTLS/service identity lorsque pertinent.
- Chiffrement au repos des DB, objets, backups et logs sensibles.
- Field-level encryption pour champs à forte sensibilité.
- Tokenisation des PAN/identifiants sensibles lorsque le modèle le requiert.
- Secure deletion/cryptographic erasure lorsque applicable.
- Certificate lifecycle management : émission, inventaire, expiration, rotation, révocation, alertes.
- Protection domaine : registrar lock, MFA registrar, DNSSEC lorsque pertinent, surveillance certificats et expiration.
- Crypto-agility : algorithmes/version de clés configurables et inventoriés.

## 5. IAM, Zero Trust et privilèges

IAM centralisé pour clients, employés, admins, partenaires, services et machines. RBAC + ABAC, scopes pays/legal entity/tenant/produit/donnée, least privilege, default deny, pas de comptes partagés. Onboarding/offboarding automatique, revues d’accès périodiques, détection comptes zombies, workload identity, JIT/JEA, PAM et séparation des tâches. Les accès production privilégiés sont temporaires, justifiés et audités.

## 6. Authentification, sessions et récupération

- MFA/passkeys/FIDO2 pour MANSA Control et comptes critiques.
- Step-up/risk-based authentication pour opérations sensibles.
- Transaction signing lorsque le niveau de risque ou le partenaire l’impose.
- Rotation refresh tokens, expiration sessions, device/session management, logout global, révocation immédiate.
- Alertes nouvel appareil, bénéficiaire ou changement de coordonnées.
- Account takeover detection ; SIM-swap/phone-risk si provider autorisé.
- Cooling-off configurable pour changements critiques.
- Recovery sécurisé, jamais fondé sur une seule preuve faible ; dual control pour recovery sensible.

## 7. Login et anti-abus

Rate limiting distribué, protection brute force, credential stuffing, anti-enumeration avec messages uniformes, IP/device reputation, velocity, challenges/CAPTCHA adaptatifs si nécessaire, SMS/OTP pumping protection, quotas coûts OTP, limites par identité/device/IP/tenant.

## 8. Autorisation côté serveur

Toutes les décisions critiques sont côté serveur. Tests systématiques BOLA/IDOR/object-level authorization, ownership, tenant isolation, country/legal scope, entitlement, business ownership et hard gates. Protection mass-assignment via allowlists/schemas. Tests négatifs obligatoires pour tout endpoint sensible. Le client mobile/web ne constitue jamais une barrière de sécurité suffisante.

## 9. Base de données et intégrité

DB non publique, segmentation réseau, comptes DB least privilege, RLS lorsque pertinent + contrôles applicatifs, audit des requêtes sensibles, migrations réversibles, PITR, sauvegardes et tests de restauration. Historique financier non modifiable silencieusement. Monitoring d’activité DB à maturité croissance.

## 10. Input et API Security

Validation DTO/schema : types, formats, bornes, enums, normalisation. Protection SQL/NoSQL injection, command injection, path traversal, unsafe deserialization, XXE, SSRF, open redirect. Limites taille requête, pagination, export, streaming et complexité GraphQL si utilisé. API inventory/versioning et validation de schéma.

## 11. Upload et médias

Contrôler taille, MIME réel, extension, dimensions, quotas, malware scan, quarantine/sandbox, metadata policy, safe processing, tenant isolation, URLs signées temporaires, retry/idempotence. Aucun fichier non vérifié n’est servi comme contenu de confiance. Takedown/copyright/modération/provenance selon produit.

## 12. Web : CORS, CSP, CSRF, XSS

CORS strict par environnement, CSP robuste, HSTS, anti-CSRF si cookies/session, escaping/sanitization, cookies `HttpOnly`, `Secure`, `SameSite`, `frame-ancestors`, Referrer Policy, Permissions Policy, anti-clickjacking.

## 13. Erreurs, logs et observabilité

- Erreurs internes masquées au client en production.
- Correlation IDs et structured logging.
- Redaction PII/secrets ; aucun token/credential/document sensible dans logs.
- Suppression des `console.log` sensibles.
- Logs applicatifs distincts des audits de sécurité.
- Intégrité/WORM/immutabilité pour certaines traces critiques.
- Metrics, traces et logs avec alertes utiles, pas d’observabilité qui divulgue davantage qu’elle ne protège.

## 14. Webhooks

Signatures cryptographiques, timestamp, anti-replay, idempotence, schema validation, rotation secrets/certs, duplicate handling, retry/backoff/queue/DLQ. mTLS/allowlists si partenaire le justifie. Validation destination pour prévenir SSRF. Tests de replay obligatoires sur flux financiers.

## 15. API Gateway, WAF, DDoS, bots

Gateway central : auth, scopes, quotas, versioning, rate limits, country/device policies si légitimes. WAF, DDoS mitigation, bot/abuse management, circuit breakers, anomaly detection et quotas API key.

## 16. Mobile Security

Keychain/Android Keystore/Secure Enclave, aucun secret serveur embarqué, stockage local minimal et chiffré, app integrity/attestation, anti-tamper, signaux root/jailbreak traités comme facteur de risque plutôt qu’un blocage aveugle, hooking/debugging signals, deep/universal-link allowlists, clipboard protection, tapjacking/overlay protections, accessibility abuse signals, obfuscation/hardening, builds signés, monitoring fake APK/repackaging, remote config signé. Certificate pinning uniquement avec stratégie de rotation/fallback sûre.

## 17. TPE et appareils Agents

Provisioning sécurisé, identité/certificat unique terminal, hardware-backed keys, attestation, inventory, MDM/EMM si pertinent, remote lock/wipe/disable, revocation, device binding, terminal risk, anti-tamper, offline policy, limites de session, configuration settlement protégée, séparation float Agent/commercial.

## 18. Screen & Digital Rights Protection

`SensitiveScreenPolicy = ALLOW | DETECT_ONLY | MASK_FIELDS | SAFE_SHARE | BLOCK` lorsque supporté et justifié. Protection distincte pour médias : DRM, screen-recording/mirroring controls selon OS/contrat, signed URLs, watermark dynamique/forensic, limites device/download, révocation. Les événements screenshot restent minimaux et privacy-aware.

## 19. Ledger et intégrité financière

Ledger double entrée immuable. Correction uniquement par écriture compensatrice. Idempotency engine global. Transaction state machine explicite. Toute réponse provider ambiguë utilise `UNKNOWN`/`PENDING_RECONCILIATION`, jamais une fausse réussite. Receipts signés/tamper-evident et trusted timestamp lorsque valeur juridique/opérationnelle le justifie.

## 20. Fraude et Risk Engine

Velocity central par compte, appareil, IP, bénéficiaire, commerçant, Agent, carte, pays, partenaire et période. ATO, device risk, beneficiary risk, graph/network fraud, collusion, mule accounts, refund abuse, chargeback abuse, merchant/Agent fraud séparés. Kill switches, loss limits, dynamic transaction limits, geo/country restrictions, synthetic/adversarial fraud tests.

## 21. AML et conformité

AML transaction monitoring est séparé du moteur fraude. Sanctions/PEP/adverse media uniquement via providers et règles autorisées. Case management, evidence vault, audit trail, escalation, legal hold/records management, regulatory hard gates et règles country-specific.

## 22. Partner/Vendor Security

Partner Security Registry : criticité, questionnaire, preuves/certifications, data scopes, subprocessors, SLA, contacts incident, notification clauses, token isolation, mTLS/webhooks, right-to-audit si contrat, exit strategy, portability, third-party kill switch, token revocation, concentration risk, failover plan.

## 23. Jini / IA Security & Model Governance

Provider/model registry versionné avec scopes et statut. Prompt firewall, défense prompt injection directe/indirecte, RAG trust levels, tool allowlists, structured tool calls, capability tokens courts, sandboxing outils, anti-exfiltration, data minimization et règles pays/privacy. Aucun outil IA ne peut déplacer des fonds ou contourner l’autorisation serveur. Human-in-the-loop pour décisions high-risk, AI red teaming/jailbreak tests, output policy, model rollback, provider kill switch, audit trail, no-training flags lorsque contractuellement requis, data poisoning defense.

## 24. AI/media cost abuse

Quotas, budgets et alertes LLM/image/voix/SMS/KYC/video/storage/GPU/CPU par tenant/user/provider. Economic abuse, resource exhaustion controls, cost anomaly detection, throttling, circuit breakers, cost-per-action et limites de perte.

## 25. CI/CD Security

Branch protection, CODEOWNERS, approvals, protected environments, least-privilege Actions, actions tierces pinées par commit SHA, SAST/DAST/SCA, Semgrep/Snyk/GitGuardian/ZAP, dependency audit, container/IaC scans, signed artifacts, SBOM, provenance/SLSA direction, dependency allow/deny lists, typosquatting/dependency confusion protection, credentials CI éphémères, aucun changement prod direct, environnements déclaratifs/reproductibles.

## 26. Supply chain et runtime

Private artifact registry à maturité, admission policies, non-root containers, runtime/container detection, network policies, service mesh/mTLS lorsque utile, CSPM, drift detection, CIS hardening, patch/vulnerability SLA, attack surface management.

## 27. Network Security

Segmentation, private subnets, egress control, firewall policies, DNS security, SSRF defense, bastion/JIT si besoin, pas de SSH production permanent par défaut, zero-trust/VPN admin, service-to-service policies, network telemetry.

## 28. Data Governance & Privacy

Classification, discovery, lineage, inventory, PII masking, pseudonymisation, DLP, residency, retention, deletion, legal hold, subject rights, consent, purpose limitation, export controls. Données synthétiques/anonymisées en test. Vraies données client en dev interdites hors procédure formelle. Registre de partage provider/subprocessor.

## 29. Backup, DR et BCP

Backups automatiques chiffrés, PITR, copies immuables/ransomware-resistant et offline/air-gapped pour données critiques selon maturité. Restore tests réguliers avec preuve. RPO/RTO par service. Multi-region recovery quand nécessaire. Runbooks provider outage, reconciliation post-panne, BCP et simulations DR.

## 30. Incident Response & Forensics

Security Event Bus/SIEM progressif. Playbooks : secret leak, DB compromise, admin compromise, fraude spike, DDoS, ransomware, fake APK/domain, provider outage. Forensic readiness, evidence preservation, rôles de crise, communication, postmortem, tabletop, red/purple team à maturité. Cyber crisis mode dans MANSA Control.

## 31. Human Security & Insider Risk

Awareness, phishing training/simulation, procédures support anti-social-engineering, dual control recovery, background checks selon rôle/pays/contrat, contractor expiry, insider risk program, UEBA ciblé, privileged activity monitoring, conflits d’intérêt.

## 32. MANSA Control — Control Plane Security

Chaque changement sensible porte `riskLevel = LOW|MEDIUM|HIGH|CRITICAL`, `policyClass`, reason, maker, checker, effectAt, rollbackPlan et audit. MFA/step-up pour critique. Un admin métier ne peut jamais désactiver chiffrement obligatoire, autorisation serveur, signature webhook financière, ledger integrity ou règle réglementaire. Preview, versioning, scheduling, rollback et country/provider/plan scope obligatoires pour politiques administrables.

## 33. Change & Release Security

Release risk scoring, canary, automatic rollback, change freeze pendant incident/périodes critiques, releases signées, config-as-code technique, provenance commit→build→release, emergency rollback audité.

## 34. Résilience & Chaos

Synthetic monitoring, chaos testing contrôlé, backpressure, retry exponentiel+jitter, circuit breakers, DLQ, unknown-state recovery, provider fallback, reconciliation post-panne, capacity planning pour salaires/fêtes/grands matchs/rentrée/campagnes, SLO/SLA.

## 35. Email, domaine et brand abuse

SPF, DKIM, DMARC, certificate transparency monitoring, fake domain/account/APK monitoring, domain expiration protection et registrar lock. Les communications officielles doivent être vérifiables ; badges/identités agents/commerçants selon produit.

## 36. Customer Security Center

Appareils/sessions, activité récente, logout global, passkeys/MFA, alertes nouvel appareil/bénéficiaire/changement coordonnées, emergency freeze, signalement fraude/scam, anti-scam education et vérification communication officielle.

## 37. Support et privileged controls

PAM/JIT, break-glass offline contrôlé, recording des sessions privilégiées à maturité, support no-password/no-secret, approbation secondaire pour actions high-risk, contrôles exports, watermark/confidential marking et DLP bulk export.

## 38. Security Metrics & Governance

Risk Register, exceptions avec owner/expiry, control testing, continuous monitoring, KPIs/KRIs, vulnerability/patch/secret-rotation SLA, backup restore status, incident MTTR, ATO/fraud trends, partner risk, posture score par produit/env. Un posture score ne remplace jamais les hard gates.

## 39. Compliance & Evidence Automation

Evidence packs pour banques/auditeurs/régulateurs autorisés : access reviews, backup/restore, vuln status, scans, key rotation, incidents, releases, contrôles actifs, vendor assessments, audit logs. Mapping contrôle→obligation et continuous compliance à maturité.

## 40. Physical & Hardware Security

Locaux, badges, visiteurs, hardware inventory, secure disposal, lifecycle, endpoint EDR, MDM appareils entreprise, secure wipe, stolen-device procedures.

## 41. Future : Post-quantum, confidential computing, PET

Maintenir crypto-agility et inventaire cryptographique. Confidential computing/enclaves, data clean rooms, MPC/federated/privacy-enhancing techniques uniquement quand un cas d’usage et une analyse coût/risque les justifient.

## 42. Matrice d’état réelle — preuves dépôt

| Contrôle | État prouvé | Preuve actuelle |
|---|---|---|
| Politique `SECURITY.md` | `ABSENT` dans `mansa-fin2` au début de cette revue | aucune preuve racine observée |
| Semgrep CI | `ABSENT` dans `mansa-fin2` au début de cette revue | `.github` non observé à la racine |
| Dependency audit CI | `ABSENT` dans `mansa-fin2` au début de cette revue | workflow non observé |
| GitGuardian/Snyk/ZAP | `ABSENT / DEPLOYMENT_VERIFICATION_REQUIRED` | workflow non observé ; secrets externes non vérifiés |
| Negative authorization / tenant isolation / idempotence | `DOCUMENTED_ONLY` sauf tests vérifiés séparément | architecture et docs ; implémentation complète non prouvée ici |
| Vault/KMS/HSM production | `DOCUMENTED_ONLY / DEPLOYMENT_VERIFICATION_REQUIRED` | aucune preuve de déploiement cloud dans cette revue |
| RLS DB | `DEPLOYMENT_VERIFICATION_REQUIRED` | ne pas inférer à partir des docs |
| Password hashing/managed auth | `DEPLOYMENT_VERIFICATION_REQUIRED` | preuve runtime/code à auditer |
| HTTPS production | `DEPLOYMENT_VERIFICATION_REQUIRED` | preuve infra externe requise |
| Session expiration/revocation | `DOCUMENTED_ONLY / DEPLOYMENT_VERIFICATION_REQUIRED` | architecture existante, runtime à vérifier |
| Upload validation/malware | `DOCUMENTED_ONLY / DEPLOYMENT_VERIFICATION_REQUIRED` | runtime à vérifier |
| CORS/CSP/CSRF/XSS | `DOCUMENTED_ONLY / DEPLOYMENT_VERIFICATION_REQUIRED` | runtime/config à vérifier |
| Production error masking/log redaction | `DOCUMENTED_ONLY / DEPLOYMENT_VERIFICATION_REQUIRED` | code/runtime à vérifier |
| Signed webhooks | `DOCUMENTED_ONLY / DEPLOYMENT_VERIFICATION_REQUIRED` | intégrations à vérifier |
| Encrypted backups + restore tests | `DOCUMENTED_ONLY / DEPLOYMENT_VERIFICATION_REQUIRED` | preuves infra/restore requises |

Règle de statut : utiliser seulement `IMPLEMENTED`, `PARTIAL`, `DOCUMENTED_ONLY`, `ABSENT`, `DEPLOYMENT_VERIFICATION_REQUIRED`. Toute future revue doit joindre chemin, commit, test, configuration ou preuve d’exploitation.

## 43. Security Test Suite canonique

Tests obligatoires selon périmètre : secret leak CI et `.env` commit ; tenant escape/BOLA/IDOR ; mass assignment ; brute force/enumeration ; session expirée et refresh token révoqué ; CORS/CSRF/XSS ; malicious upload/MIME spoof/malware ; SSRF/open redirect ; webhook replay/duplicate ; duplicate financial request ; timeout provider/unknown state ; DB outage ; backup restore ; privilege escalation ; maker-checker bypass ; fake APK/root/jailbreak signals ; API abuse/SMS pumping ; AI prompt injection et indirect RAG injection ; unauthorized Jini tool call ; data exfiltration ; bulk export abuse ; partner token leak/revoke ; signed build ; vulnerable container ; dependency confusion ; full-history secret scan ; DDoS/rate-limit ; fraud velocity/collusion ; reconciliation mismatch ; outage recovery ; emergency freeze ; kill switch ; hard gate non-bypassable.

## 44. Production money launch gate

Avant tout argent réel : secrets réels hors Git et rotation ; auth/authorization/tenant isolation testés ; ledger double entrée + idempotence + reconciliation ; états inconnus testés ; webhooks signés ; MFA/step-up et maker-checker Control ; backups/PITR + restore ; fraud velocity/limits/kill switches ; AML/compliance gates par pays ; Partner Security Registry ; WAF/DDoS/rate limiting ; alerting/on-call/runbooks ; CI security bloquante ; mobile/TPE secure storage/provisioning ; data classification/retention/export controls ; DR/RPO/RTO ; aucune vulnérabilité critique ouverte sans décision formelle autorisée.

## 45. Administration dans MANSA Control

Le Security Status Dashboard doit montrer, selon droits : posture par produit/env/pays, incidents, vulnérabilités, secrets/certificats arrivant à expiration, risk partners, backups/restores, CI scans, exceptions, hard gates, kill switches, privileged access, open findings et état de lancement argent réel.

Les policies métier configurables doivent supporter versioning, preview, maker-checker, scheduling, rollout, country/provider/plan scope et rollback. Les `SECURITY_HARD_GATE` et `REGULATORY_HARD_GATE` sont non contournables par UI ou API métier.

## 46. Références internes canoniques

Ce document orchestre sans dupliquer les détails spécialisés déjà présents dans les documents sécurité, rôles/permissions, audit global, données personnelles, KYC/KYB/AML, fraude, juridique, partenaires, ledger, paiements, exploitation, Jini/IA, médias et production-readiness du dépôt.

## 47. Règle finale

La sécurité MANSA est un système de contrôles vérifiables, pas une liste de promesses. Toute fonctionnalité sensible doit produire : une policy claire, une autorisation serveur, une preuve d’audit, des tests négatifs, un monitoring, une stratégie d’échec sûr et une procédure de récupération. Aucun outil, humain, admin, partenaire ou agent IA ne peut supprimer une protection ou falsifier un statut pour faire passer une release.