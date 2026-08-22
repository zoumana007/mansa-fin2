# 06 — Sécurité globale de Mansa

## 1. Objet et autorité canonique

Ce document définit les exigences de sécurité applicables à l'ensemble de l'écosystème MANSA : utilisateurs, commerçants, employés, administrateurs, partenaires, API, applications mobiles/web, TPE/POS, backend, bases de données, cloud, CI/CD, documents, communications et infrastructures.

Il est désormais explicitement lié au canon transverse `docs/security/MANSA-SECURITY-TRUST-ARCHITECTURE.md`. Ce canon complète le présent document et fait autorité pour les exigences transversales détaillées ; aucune exigence historique plus stricte du dépôt ne doit être supprimée ou affaiblie.

Principe directeur obligatoire : **Never trust a single actor, a single system, or a single number.** Une personne, session, machine, fournisseur, source de données, solde, dashboard ou décision automatisée ne suffit jamais seule à autoriser une action critique ou à attester une réalité financière.

La sécurité est Security by Design, Zero Trust et Defense in Depth.

## 2. Contrôles transversaux obligatoires

Les implémentations doivent appliquer, selon le risque et le rôle : passkeys/WebAuthn, MFA adaptatif, device binding, gestion/révocation des sessions, anti-SIM-swap, récupération graduée avec cooling-off et maker-checker pour cas critiques, RBAC + ABAC, least privilege, séparation des tâches, accès privilégiés JIT, break-glass audité et backend comme autorité d'autorisation.

Les nouveaux bénéficiaires et paiements à risque doivent alimenter la protection anti-arnaque : signaux de takeover, destination signalée, montant/comportement atypique, récupération ou appareil récent, mule et usurpation de support. Les décisions normalisées sont `ALLOW`, `STEP_UP`, `DELAY`, `REVIEW`, `BLOCK`, `REJECT` et doivent être versionnées, explicables et auditées.

MANSA Inbox est le canal vérifiable des communications sensibles. SMS/e-mail/push peuvent annoncer un message officiel mais ne demandent jamais PIN, passkey, CVV, mot de passe ou code de récupération. L'anti-usurpation couvre domaines, apps/APK, comptes sociaux, numéros, QR, certificats et identités partenaires.

## 3. Fraude interne, contrats et intégrité financière

Les accès employés/admins sont surveillés contre consultation/export anormal, contournement de workflow, exceptions répétées, changements de commissions corrélés et élévations de privilèges. Les enquêtes insider sont cloisonnées.

Toute règle de frais/commission doit pointer vers contrat, annexe, politique ou décision approuvée et conserver `ContractVersion`, `PricingRuleVersion`, `CommissionAgreement`, `EffectivePeriod`, `ApprovalRecord`, `TariffSnapshot` et `CalculationTrace` selon besoin. Une transaction conserve le snapshot tarifaire qui l'a déterminée.

Le ledger est append-only : correction par reversal/compensation/écriture corrective, jamais modification silencieuse d'une écriture finalisée. Settlement et réconciliation sont indépendants du pipeline transactionnel ; aucun dashboard seul ne constitue une preuve financière.

## 4. Cartes, TPE/POS et appareils

Le périmètre PCI doit être minimisé. PAN complet, PIN, clés carte et données d'authentification sensibles ne sont jamais journalisés ; tokenisation et segmentation CDE sont privilégiées.

Chaque TPE/POS possède identité cryptographique, certificat, propriétaire, version, conformité et niveau de risque. États : `PROVISIONING`, `ACTIVE`, `QUARANTINED`, `COMPROMISED`, `REVOKED`, `RETIRED`. Root/tamper, certificat expiré, app non signée ou divergence critique peuvent déclencher quarantaine. L'offline est borné par montant, durée, compteur et risque.

## 5. Mobile, web, API, secrets et données

Mobile : secure storage/keystore, aucune autorisation critique uniquement côté client, protection deep links, tokens, clipboard et builds signés ; root/jailbreak reste un signal et non une vérité unique.

Web : CSP, HSTS, cookies sécurisés, protections CSRF/XSS/session fixation/clickjacking/open redirect/injection et step-up pour actions sensibles.

API : authentification, autorisation objet/tenant, validation de schéma, rate limiting/anti-abuse, idempotence financière, anti-replay, timeouts, limites de payload et audit corrélé. Webhooks : signature, timestamp, anti-replay, rotation et idempotence. Le réseau interne n'accorde aucune confiance implicite.

Secrets hors code/logs/tickets ; KMS/HSM selon criticité ; rotation normale et d'urgence ; inventaire/révocation/expiration des certificats. Bases : chiffrement repos/transit, rôles séparés, accès humain exceptionnel/JIT, masquage/tokenisation, audit privilégié, backups chiffrés et données synthétiques/anonymisées hors production.

## 6. SIEM/SOC, MANSA Control et incidents

Les signaux IAM, fraude, WAF/API, cloud, DB, TPE, mobile, CI/CD, partenaires, support, ledger/réconciliation et accès data convergent vers corrélation centrale et détection quasi temps réel.

MANSA Control Security Command Center expose posture, alertes P0-P3, incidents, utilisateurs/appareils/partenaires à risque, certificats/secrets, contrôles, timelines, blast radius, confinement et preuves. Les réponses automatiques contrôlées peuvent révoquer une session, imposer step-up, suspendre une clé API, quarantiner un device, limiter une feature ou isoler une intégration. Les actions destructrices ou financières importantes restent gouvernées par politique et maker-checker.

États incident : `DETECTED -> TRIAGED -> CONFIRMED -> CONTAINING -> CONTAINED -> ERADICATING -> RECOVERING -> MONITORING -> CLOSED -> POSTMORTEM`.

Runbooks obligatoires : account takeover, SIM-swap, phishing/usurpation MANSA, credential/key leak, ransomware, DB exfiltration, TPE compromis, partenaire compromis, anomalie ledger/réconciliation, DDoS, supply-chain compromise, insider threat et perte de région cloud.

## 7. Résilience, supply chain et tiers

Ransomware : backups isolés/immutables selon criticité, credentials séparés, droits de suppression minimaux, copies hors domaine compromis, RPO/RTO et tests de restauration prouvés.

Supply chain : SBOM production, dépendances verrouillées/scannées, secret scanning, SAST/DAST selon surface, provenance/signature des artefacts, branches protégées et revue obligatoire des composants critiques. Une vulnérabilité critique exploitable bloque la promotion sauf dérogation formelle, temporaire et approuvée.

Partenaires/fournisseurs : criticité, due diligence sécurité, données accédées, localisation, sous-traitants majeurs, SLA, exigences incident, rotation secrets, preuves et plan de sortie. Toute intégration critique possède kill switch et capacité de suspension/dégradation indépendante.

## 8. Privacy, support et sécurité physique

Minimisation, finalité, classification, rétention/suppression contrôlée et monitoring des accès. KYC, biométrie de vérification, localisation précise, finances et dossiers fraude utilisent permissions renforcées et masquage selon rôle.

Le support ne demande jamais les secrets utilisateur et ne contourne pas les contrôles par demande orale ; les changements sensibles passent par workflow sécurisé/in-app, step-up, cooling-off et/ou maker-checker selon risque.

La sécurité physique couvre zones sensibles, inventaire matériel, visiteurs, perte/vol, destruction des supports et inspection/tamper des équipements lorsque pertinent.

## 9. Audit, preuves et observabilité

Les événements critiques sont horodatés, corrélés et protégés contre l'altération ; un opérateur ne peut modifier les logs qui l'auditent. Les preuves couvrent acteur/session/device/tenant/pays/ressource/action/motif/approbation/correlationId/temps/source et preuve d'intégrité lorsque pertinente.

Mesures minimales : takeover, blocages, MTTD/MTTC/MTTR, MFA/step-up, récupérations suspectes, faux positifs, sessions révoquées, devices compromis, accès privilégiés, secrets/certificats expirants, vulnérabilités critiques, couverture SBOM, réussite restore tests, partenaires sans assessment valide et anomalies de réconciliation.

## 10. Tests et critères d'acceptation

Tests obligatoires : IAM/RBAC/ABAC, bypass maker-checker, récupération/SIM-swap, replay/idempotency/race financière, nouveau bénéficiaire/takeover, mobile tamper/deep-link/secure storage, web XSS/CSRF/CSP/session, API BOLA/BFLA/injection/rate-limit, webhook signature/replay, TPE provisioning/revocation/tamper/offline, rotation/révocation secrets/certificats, ransomware restore, SBOM/signature, data-access anomaly, game days, intégrité ledger/réconciliation et pentests indépendants.

Pas de production critique sans authentification adaptée, autorisation serveur, device trust, audit corrélé, idempotence, ledger append-only, réconciliation indépendante, secrets hors code, certificats surveillés, backups restaurables, incident response testé, séparation des tâches, contrôles partenaires, privacy/access monitoring, supply-chain controls, runbooks et preuves de tests. MANSA ne doit jamais promettre « 100 % sécurisé » ; la validation signifie contrôles implantés, testés, observés et risque résiduel explicitement accepté.

## 11. Référence normative

Les modèles détaillés, permissions, API/events, politiques, alertes, workflows, runbooks, observabilité, tests et écrans MANSA Control sont définis dans `docs/security/MANSA-SECURITY-TRUST-ARCHITECTURE.md`. Les documents spécialisés fraude, IAM, devices, web/API, cloud, data governance, pricing/commissions, ledger/settlement/réconciliation, partenaires, support, incidents et notifications/Inbox doivent s'y conformer sans duplication inutile et sans affaiblir leurs exigences historiques.