# MANSA Security & Trust Architecture — Canon transverse

## 1. Statut et principe directeur

Ce document est le canon transverse de sécurité et de confiance MANSA. Il complète les documents spécialisés existants sans affaiblir aucune exigence plus stricte. Principe : **Never trust a single actor, a single system, or a single number.** Une personne, session, machine, fournisseur, source de données, solde, dashboard ou décision automatisée ne suffit jamais seule à autoriser une action critique ou à attester une réalité financière.

## 2. Objectifs

Confidentialité, intégrité, disponibilité, authenticité, non-répudiation, résilience, séparation des tâches, minimisation, auditabilité et récupération sûre doivent couvrir client, agent, commerce, TPE/POS, web, API, IAM, cloud, DB, ledger, partenaires, support, back-office, CI/CD et MANSA Control.

## 3. Modèle de confiance et décision risque

Toute décision sensible combine identité, niveau d'authentification, device trust, contexte réseau, comportement, risque transactionnel, rôle/attributs, limites, bénéficiaire, partenaire, pays, ledger et rapprochement. Résultats possibles : `ALLOW`, `STEP_UP`, `DELAY`, `REVIEW`, `BLOCK`, `REJECT`. Les décisions sont versionnées, corrélées et explicables.

## 4. Comptes, passkeys, MFA adaptatif, device binding et récupération

Passkeys préférées lorsque supportées. MFA adaptatif pour nouvel appareil, changement SIM/numéro, nouvelle géographie, récupération, nouveau bénéficiaire, limite sensible, export, rôle privilégié ou transaction atypique. OTP SMS ne doit pas être l'unique preuve d'une récupération haut risque.

Chaque appareil possède identité technique, niveau de confiance et clés locales protégées par secure hardware/keystore lorsque possible. Un nouvel appareil déclenche événement, notification vérifiable et cooling-off selon risque.

Anti-SIM-swap : changement récent de SIM/numéro/portabilité, modification d'identité et échecs de récupération augmentent le risque. Le support ne peut jamais désactiver les contrôles par simple demande orale.

États récupération : `REQUESTED -> RISK_ASSESSMENT -> IDENTITY_PROOF -> COOLING_OFF -> APPROVAL_REQUIRED -> RESTORED | REJECTED | ESCALATED`. Une récupération réussie réévalue/révoque les anciennes sessions et authentificateurs selon politique.

## 5. Anti-arnaque et bénéficiaires

Détecter nouveau bénéficiaire, comportement/montant atypique, destination signalée, urgence artificielle, usurpation support, mule, appareil nouvellement enrôlé, récupération récente et conflits de signaux. Actions : avertissement contextuel, confirmation destinataire lorsque le rail le permet, step-up, délai, revue, blocage temporaire ou rejet.

États bénéficiaire : `NEW`, `VERIFIED`, `TRUSTED`, `HIGH_RISK`, `BLOCKED`, `UNDER_REVIEW`.

## 6. MANSA Inbox et anti-usurpation de marque

MANSA Inbox est le canal vérifiable pour changement d'identité/appareil, bénéficiaire, incident sécurité, action support, litige, remboursement, contrat et fraude. Message : `messageId`, type, issuer, issuedAt, relatedEntityId, integrityReference, riskLevel, readAt, expiresAt?, statut. SMS/e-mail/push peut renvoyer vers Inbox mais ne demande jamais PIN, passkey, CVV, mot de passe ou code récupération.

Maintenir un registre officiel de domaines, sous-domaines, apps, comptes sociaux, numéros, certificats, QR et identités partenaires ; détecter faux domaines, APK, profils, QR et campagnes phishing via Threat Intelligence.

## 7. Employés/admins : RBAC, ABAC, least privilege, SoD, maker-checker

Autorisation par rôle + attributs + pays/entité + périmètre + sensibilité + contexte de session/risque. Aucun acteur ne peut seul créer, approuver et exécuter une opération critique : commission sensible, coordonnées settlement, remboursement exceptionnel, ajustement ledger, élévation privilège, rotation clé majeure, règle fraude sensible ou export massif.

Workflow : `DRAFT -> SUBMITTED -> APPROVED/REJECTED -> EXECUTED -> VERIFIED`. Accès production juste-à-temps, temporaire, MFA fort et audité. Break-glass : incident réel, motif obligatoire, durée limitée, notification sécurité et revue a posteriori.

## 8. Fraude interne / insider risk

Détecter consultation anormale, recherches ciblées, exports massifs, contournement workflow, exceptions répétées, changement commission corrélé, accès hors périmètre, tentatives d'élévation et liens employé-bénéficiaire. Les enquêtes insider sont cloisonnées.

## 9. Contrats, commissions et snapshots

Toute règle financière pointe vers contrat/annexe/politique/décision approuvée. Modèles : `ContractVersion`, `PricingRuleVersion`, `CommissionAgreement`, `EffectivePeriod`, `ApprovalRecord`, `TariffSnapshot`, `CalculationTrace`. Chaque transaction conserve le snapshot immuable des frais/commissions appliqués.

## 10. Ledger, settlement et réconciliation

Ledger append-only ; corrections uniquement par reversal/compensation/écriture corrective, jamais modification silencieuse d'une écriture finalisée. Champs minimaux : entryId, transactionId, accountId, amount, currency, direction, eventTime, bookingTime, source, idempotencyKey, ruleSnapshotId, actor/system, correlationId.

Réconciliation indépendante du pipeline transactionnel. Aucun dashboard ne vaut preuve financière sans rapprochement. Exceptions : `DETECTED -> TRIAGED -> INVESTIGATING -> RESOLVED -> VERIFIED`, avec owner, montant, aging, cause et preuve.

## 11. Cartes/PCI

Réduire le périmètre PCI. Ne jamais loguer PAN complet, PIN, clés cartes ou SAD. CVV/CVC ne doit pas être conservé après autorisation lorsque interdit. Tokenisation préférée, accès CDE limité/audité et segmentation stricte.

## 12. TPE/POS/device identity

Chaque terminal : identité cryptographique, certificat, conformité, version firmware/app, propriétaire, historique d'enrôlement et risque. États : `PROVISIONING`, `ACTIVE`, `QUARANTINED`, `COMPROMISED`, `REVOKED`, `RETIRED`. Root/tamper, certificat expiré, app non signée ou configuration divergente peuvent entraîner quarantaine. Offline limité par durée, montant, compteur et risque.

## 13. Mobile, web et API

Mobile : secure storage, aucune clé/token sensible dans stockage non sécurisé ou logs, anti-tamper proportionné, root/jailbreak comme signal, protection deep links, clipboard, screenshots sensibles si pertinent, signature/provenance builds. Aucune autorisation critique côté client uniquement.

Web : CSP, HSTS, cookies Secure/HttpOnly/SameSite, CSRF selon architecture, protections XSS/session fixation/clickjacking/open redirect/injection, re-auth pour actions sensibles.

API : authN/authZ objet/tenant, validation schéma, rate limit/anti-abuse, idempotence financière, anti-replay, limites payload/timeouts, audit corrélé. Webhooks : signature + timestamp + anti-replay + rotation secret/certificat + idempotence. Le réseau interne n'est jamais implicitement trusted.

## 14. Secrets/KMS/HSM/certificats et DB

Secrets hors code/logs/tickets, KMS/HSM selon criticité, rotation normale/urgence, double contrôle pour clés critiques, inventaire certificats, alertes expiration, révocation et preuve. Modèles : `SecretReference`, `KeyMaterialReference`, `CertificateInventory`, `RotationPolicy`, `KeyCeremony`, `RevocationRecord`.

DB : chiffrement repos/transit, rôles séparés, accès humain exceptionnel/temporaire, masquage/tokenisation, audit requêtes privilégiées, backups chiffrés, migrations intègres, détection changements non autorisés. Dev/test utilise données synthétiques ou anonymisées.

## 15. SIEM/SOC et Security Command Center

Corréler IAM, fraude, API/WAF, cloud, DB, TPE, mobile, CI/CD, partenaires, support, anomalies ledger/réconciliation et data access. MANSA Control affiche posture, alertes P0-P3, incidents, entités à risque, certificats/secrets expirants, couverture contrôles, timelines, blast radius, confinement et preuves.

Réponses automatiques contrôlées : révoquer session, imposer step-up, suspendre clé API, quarantiner device, limiter feature, bloquer bénéficiaire haut risque, isoler intégration. Les actions destructrices/financières significatives restent gouvernées et maker-checker si requis.

## 16. Incidents, runbooks et ransomware

États : `DETECTED -> TRIAGED -> CONFIRMED -> CONTAINING -> CONTAINED -> ERADICATING -> RECOVERING -> MONITORING -> CLOSED -> POSTMORTEM`. Incident : severity, owner/commander, timeline, services, utilisateurs potentiellement affectés, décisions, preuves, obligations notification, coût estimé, RCA, actions correctives.

Runbooks : takeover, SIM-swap, phishing marque, credential/key leak, ransomware, DB exfiltration, TPE compromis, partenaire compromis, anomalie ledger/réconciliation, DDoS, supply-chain compromise, insider threat, perte région cloud.

Ransomware : backups isolés/immutables selon criticité, credentials séparés, droits suppression minimaux, copies hors domaine compromis, RPO/RTO et tests restauration prouvés.

## 17. Software supply chain

SBOM production, lockfiles, scans dépendances/secrets, SAST/DAST selon surface, provenance/signature artefacts, branches protégées, revue obligatoire pour composants critiques, inventaire tiers. Vulnérabilité critique exploitable bloque promotion sauf dérogation formelle limitée et approuvée.

## 18. Fournisseurs/partenaires

Avant production : criticité, due diligence sécurité, données accédées, localisation, sous-traitants majeurs, SLA, incident notification, rotation secrets, preuves sécurité, plan de sortie. Toute intégration critique possède kill switch et dégradation/suspension indépendante.

## 19. Privacy/data-access monitoring

Minimisation, finalité, classification, rétention et suppression contrôlée. Toute consultation hautement sensible est auditée ; détection d'accès anormal et exports massifs. Localisation précise, KYC, biométrie de vérification, finances et dossiers fraude ont permissions renforcées et masquage.

## 20. Support anti-social-engineering

Support voit seulement le nécessaire, ne demande jamais secrets utilisateur et pousse les actions sensibles via workflow sécurisé/in-app. Changement téléphone/e-mail/bénéficiaire/passkey/limite/coordonnées bancaires déclenche contrôles renforcés et éventuellement maker-checker/cooling-off.

## 21. Sécurité physique, pentests et responsible disclosure

Contrôle accès zones sensibles, inventaire matériel, destruction supports, visiteurs, procédures perte/vol et tamper/inspection pour TPE/DAB/cash. Pentests indépendants avant lancements majeurs et périodiquement selon risque, couvrant mobile, web/API, IAM, cloud, TPE, paiement et scénarios de social engineering autorisés. Responsible disclosure avec canal officiel, triage, SLA et suivi correction.

## 22. Audit immuable et preuves

Événements sensibles protégés contre altération. Les opérateurs ne peuvent modifier les logs qui les auditent. Champs communs : eventId, eventType, actorId/type, sessionId, deviceId, tenantId, country, resourceType/id, action, beforeHash?, afterHash?, reason, approvalId?, correlationId, occurredAt, ingestedAt, sourceSystem, integrityProof?.

## 23. Modèles transverses

`SecurityPolicy`, `PolicyVersion`, `RiskSignal`, `RiskDecision`, `DecisionTrace`, `TrustedDevice`, `DeviceAttestation`, `DeviceCertificate`, `AuthEvent`, `RecoveryCase`, `StepUpChallenge`, `BeneficiaryTrustProfile`, `ScamSignal`, `SecurityAlert`, `SecurityIncident`, `IncidentAction`, `PrivilegedAccessGrant`, `BreakGlassSession`, `MakerCheckerRequest`, `ApprovalRecord`, `ContractVersion`, `TariffSnapshot`, `CommissionTrace`, `LedgerIntegrityCheck`, `ReconciliationException`, `PartnerSecurityProfile`, `ThirdPartyRiskAssessment`, `DataAccessEvent`, `SensitiveExport`, `ThreatIndicator`, `BrandImpersonationCase`, `Control`, `ControlEvidence`, `ControlTest`.

## 24. Permissions de référence

`security.dashboard.read`, `security.alert.read`, `security.alert.triage`, `security.incident.create/manage/close`, `security.response.execute`, `security.breakglass.request/approve`, `security.policy.read/manage/approve`, `security.audit.read/export`, `security.device.read/quarantine/revoke`, `security.identity.recovery.review/approve`, `security.partner.read/suspend`, `security.data_access.review`, `security.insider_case.read_restricted`, `security.control.read/test`, `security.control.evidence.manage`.

Aucun rôle super-admin générique ne contourne implicitement la séparation des tâches critiques.

## 25. API et événements

API : `POST /security/risk/evaluate`, `/security/step-up/challenges`, `/security/devices/{id}/quarantine`, `/security/sessions/revoke`, `/security/incidents`, `/security/incidents/{id}/actions`, `/security/recovery/{id}/review`, `/security/approvals`; `GET /security/control-center/overview`, `/security/audit/events`, `/security/controls/coverage`.

Événements : `auth.risk_changed`, `device.trust_changed`, `account.recovery_started`, `beneficiary.risk_changed`, `fraud.signal_detected`, `security.alert_created`, `security.incident_confirmed`, `privileged_access.granted`, `partner.security_state_changed`, `certificate.expiring`, `secret.rotated`, `reconciliation.exception_detected`, `brand.impersonation_detected`.

## 26. Observabilité

Mesurer takeover, tentatives bloquées, MTTD/MTTC/MTTR, MFA/step-up success/failure, récupération suspecte, faux positifs, sessions révoquées, devices compromis, accès privilégiés, secrets/certificats expirants, vulnérabilités critiques, couverture SBOM, restore-test pass rate, partenaires sans assessment valide et anomalies réconciliation. Ne pas exposer de PII inutile dans les métriques.

## 27. Tests obligatoires

IAM/RBAC/ABAC, bypass maker-checker, récupération/SIM-swap, replay/idempotency/race financière, fraude nouveau bénéficiaire/takeover, mobile tamper/deep-link/secure storage, web XSS/CSRF/CSP/session, API BOLA/BFLA/injection/rate-limit, webhook signature/replay, TPE provisioning/revocation/tamper/offline, rotation/revocation secrets/certificats, ransomware restore, SBOM/signature, data-access anomaly, game days, intégrité ledger/réconciliation, pentests indépendants.

## 28. Critères d'acceptation

Pas de production critique sans authentification adaptée, autorisation serveur, device trust, audit corrélé, idempotence, ledger append-only, réconciliation indépendante, secrets hors code, certificats surveillés, backups restaurables, incident response testé, séparation des tâches, alertes, contrôles partenaires, privacy/access monitoring, supply-chain controls, runbooks et preuves de tests. Ne jamais utiliser « 100 % sécurisé » : la validation signifie contrôles implantés/testés/observés et risque résiduel explicitement accepté.

## 29. MANSA Control

Security Command Center : posture/contrôles, timeline quasi temps réel, identité/devices/sessions à risque, fraude/scams/bénéficiaires, partenaires/keys/certs, incidents/runbooks, privileged access/break-glass, data access/privacy, ledger/reconciliation integrity, supply-chain/vulnérabilités, brand impersonation/threat intel, preuves/audit. Toute action à impact important affiche prévisualisation, motif, approbateur requis et rollback/confinement lorsque applicable.

## 30. Matrice documentaire

Ce canon s'applique et doit être référencé par :
- sécurité globale/IAM : `docs/01-gouvernance-securite/*`, `docs/security/*` ;
- fraude/risque : `docs/03-plateforme-transverse/104-fraude-risque-transactionnel-mansa.md`, `docs/modules/fraude-risque/README.md` ;
- devices/TPE/POS : `docs/device-fleet-management.md`, `docs/device-management/*`, applications TPE ;
- web/API/cloud : edge/API, developer platform, infrastructure/cloud ;
- data governance/privacy : `docs/data-governance-retention.md`, `docs/data-governance/*` ;
- pricing/commissions : `docs/pricing-fees-commissions.md`, moteur pricing ;
- ledger/settlement/reconciliation : ledger, rapprochement et canon financier ;
- partenaires, support, incidents/SRE/PCA-PRA ;
- notifications/Inbox ;
- MANSA Control : admin, console sécurité/fraude, finance et architecture globale.

Toute évolution future de ces domaines doit vérifier explicitement sa compatibilité avec ce canon.