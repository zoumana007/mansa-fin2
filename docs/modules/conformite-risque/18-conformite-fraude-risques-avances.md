# 18 — Conformité, fraude & risques avancés

## 1. Objectif

Le module **Conformité, fraude & risques avancés** fournit à MANSA une couche transverse de contrôle, détection, investigation, décision, traçabilité et gouvernance couvrant l’ensemble des produits et canaux de la plateforme : comptes particuliers, commerçants, agents, entreprises, partenaires, services État, paiements, transferts, retraits, dépôts, cartes, Mobile Money, banque, open banking, change, multi-devises, investissements, crypto lorsqu’autorisé, crédit, assurance, abonnements, factures, API publiques, Jini Voice et autres modules futurs.

Ce module n’est pas un simple tableau de bord. Il doit fonctionner comme un **Risk & Compliance Control Plane** capable de recevoir des événements en temps réel, appliquer des règles, calculer des scores, produire des décisions bornées, orchestrer des revues humaines, conserver les éléments de preuve, déclencher des restrictions proportionnées et fournir les données nécessaires aux obligations légales ou contractuelles sans inventer de réglementation.

Objectifs principaux :

- centraliser les signaux de conformité, fraude, risque opérationnel et abus ;
- appliquer KYC/KYB/KYB2B, screening sanctions/PEP et contrôles AML/CFT via partenaires abstraits lorsqu’ils sont juridiquement requis et contractuellement disponibles ;
- détecter comportements inhabituels, fraude transactionnelle, fraude identité, fraude compte, fraude agent/commerçant, fraude partenaire, collusion, mule, abus promotionnels, usurpation, manipulation de remboursement et anomalies de pricing ;
- construire des profils et scores de risque versionnés ;
- décider de manière proportionnée : autoriser, surveiller, step-up, limiter, différer, bloquer temporairement, mettre en revue ou refuser selon politique ;
- séparer strictement décision automatique, revue humaine, mesure conservatoire et sanction définitive ;
- permettre l’investigation avec chronologie, liens entre entités, pièces, notes, alertes, transactions et événements ;
- assurer la traçabilité immuable de toute décision sensible ;
- éviter l’usage excessif de données personnelles grâce à la minimisation, pseudonymisation et accès au besoin d’en connaître ;
- supporter multi-pays, multi-entités et multi-devises ;
- fonctionner avec des partenaires externes interchangeables et non codés en dur ;
- intégrer nativement le moteur de frais et commissions afin de détecter abus, incohérences et détournements sans recalculer l’historique ;
- offrir des API, webhooks et événements standardisés aux autres modules MANSA ;
- supporter le réseau faible, les modes dégradés et les indisponibilités partenaires ;
- fournir un cadre de tests, audit, performance et résilience compatible avec une plateforme financière critique.

---

## 2. Principes non négociables

1. Aucun partenaire de KYC, AML, sanctions, fraude, identité, banque, Mobile Money, bourse, crypto, assurance, crédit ou téléphonie ne doit être codé en dur comme disponible. Toute intégration reste abstraite, configurable et conditionnée à un contrat réel.
2. Aucune règle locale ne doit être présentée comme universelle. Les politiques réglementaires sont configurées par pays, entité juridique, produit et date d’effet.
3. Une alerte n’est pas une preuve de fraude. Le système distingue suspicion, anomalie, investigation, confirmation, faux positif et clôture.
4. Une décision automatique sensible doit exposer les raisons techniques et la version de politique qui l’a produite.
5. Les décisions irréversibles ou à fort impact nécessitent une politique explicite d’approbation humaine lorsque le contexte réglementaire ou la criticité le requiert.
6. Toute restriction doit être proportionnée, limitée à son périmètre et réévaluable.
7. Les règles, modèles et seuils sont versionnés ; leur historique est immuable.
8. Les transactions historiques conservent les signaux, scores, décisions et règles réellement appliqués au moment de leur exécution.
9. Les données personnelles sont minimisées. Les analystes ne voient que les champs nécessaires à leur rôle et à leur dossier.
10. Les environnements Démo, Recette et Production sont strictement isolés.
11. Aucun secret, token, clé API ou credential partenaire n’est stocké dans les dossiers d’investigation ni exposé aux utilisateurs métier.
12. Les flux temps réel ne doivent pas dépendre d’un fournisseur unique sans stratégie de dégradation.
13. Les décisions doivent être idempotentes pour un même événement et une même version de politique.
14. Les contrôles conformité/fraude ne peuvent jamais modifier silencieusement le ledger ou l’historique financier.
15. Les fonds gelés, retenus, reversés ou libérés doivent être gérés par les domaines financiers compétents avec écritures explicites et références d’autorisation.
16. Le module ne doit pas utiliser Jini ou un modèle d’IA générative comme autorité finale pour une décision réglementaire ou de blocage.
17. Les données biométriques, documents d’identité, voix et données sensibles sont traités comme données à haut risque, avec conservation limitée et finalité explicite.
18. Toute action d’un analyste, administrateur, moteur automatique ou partenaire est journalisée.
19. Les règles anti-fraude et conformité ne doivent pas dépendre d’informations discriminatoires non justifiées par une base légale et un besoin de risque documenté.
20. Le moteur doit pouvoir expliquer pourquoi une opération a été autorisée, revue, limitée, refusée ou escaladée.

---

## 3. Périmètre fonctionnel

### 3.1 KYC particuliers

Le module supporte des politiques KYC configurables comprenant notamment :

- niveau d’identité requis par produit ;
- vérification documentaire ;
- validation âge/majorité selon cadre local ;
- cohérence nom/date de naissance/adresse ;
- vérification téléphone/email ;
- preuve de vie ou biométrie si juridiquement autorisée et partenaire disponible ;
- vérification adresse ou résidence lorsque nécessaire ;
- source de fonds ou activité déclarée selon seuil/pays ;
- revue renforcée pour profils à risque élevé ;
- revue périodique et expiration documentaire ;
- demandes de mise à jour ;
- workflow de rejet, reprise ou appel ;
- conservation des preuves au minimum nécessaire.

Les niveaux KYC sont paramétrables, par exemple `BASIC`, `STANDARD`, `ENHANCED`, sans supposer une classification réglementaire identique dans tous les pays.

### 3.2 KYB commerçants, entreprises, agents et partenaires

Contrôles possibles :

- identité de l’entité ;
- forme juridique ;
- registre/immatriculation ;
- adresse ;
- activité ;
- bénéficiaires effectifs lorsque requis ;
- représentants et mandataires ;
- dirigeants ;
- licences/autorisations sectorielles ;
- comptes de règlement ;
- cohérence activité déclarée vs activité observée ;
- risque secteur ;
- pays d’activité ;
- structure de propriété ;
- revue renforcée ;
- renouvellement périodique ;
- suspension des capacités de paiement en cas de dossier expiré selon politique.

### 3.3 Screening sanctions, PEP et listes de surveillance

Via adaptateurs externes abstraits ou sources autorisées :

- screening à l’onboarding ;
- screening périodique ;
- re-screening sur changement identité ;
- re-screening sur changement de liste du fournisseur ;
- fuzzy matching configurable ;
- score de correspondance ;
- alias et translittérations ;
- date de naissance/nationalité/pays pour désambiguïsation ;
- file de revue humaine ;
- justification de faux positif ;
- conservation de la version du dataset/fournisseur lorsque disponible ;
- traitement séparé PEP, sanctions et adverse media si utilisé.

Une correspondance n’entraîne jamais une sanction définitive sans politique explicite.

### 3.4 AML/CFT et monitoring transactionnel

Le moteur doit pouvoir définir des scénarios configurables :

- structuration/smurfing ;
- vélocité anormale ;
- volume inhabituel ;
- montant inhabituel ;
- activité incohérente avec le profil ;
- chaînes rapides cash-in → transfert → cash-out ;
- cycles entrée/sortie ;
- multi-comptes reliés ;
- concentration de contreparties ;
- transferts circulaires ;
- transactions répétitives juste sous un seuil ;
- flux transfrontaliers inhabituels ;
- activité soudaine après dormance ;
- dépôts/retraits rapprochés ;
- comportements atypiques agent/commerçant ;
- signaux liés au change ou à plusieurs devises ;
- investissement ou crypto uniquement là où ces produits sont autorisés ;
- transactions avec juridictions ou catégories à risque selon politique locale ;
- anomalies temporelles ou géographiques ;
- comportement API automatisé suspect.

Les scénarios supportent agrégations par minute, heure, jour, semaine, mois et fenêtres glissantes.

### 3.5 Fraude identité et account takeover

Signaux possibles :

- changement brutal appareil/SIM/téléphone ;
- changement email ;
- reset de mot de passe ;
- récupération compte ;
- biométrie locale désactivée ;
- multiples échecs authentification ;
- nouvelle localisation inhabituelle ;
- nouvel appareil + opération élevée ;
- changement bénéficiaire puis transfert immédiat ;
- ajout carte/compte bancaire puis cash-out ;
- partage d’appareil entre comptes ;
- émulateur/root/jailbreak si détectable et pertinent ;
- sessions impossibles géographiquement ;
- automatisation ou bot ;
- détournement OTP ;
- anomalie de session ;
- changement de PIN suivi d’une opération sensible.

Réponses possibles : step-up, délai de sécurité, limitation temporaire, revue ou refus.

### 3.6 Fraude paiement, carte, QR et TPE

Scénarios :

- vélocité carte ;
- montants atypiques ;
- carte ou token utilisé sur plusieurs profils ;
- paiements fractionnés ;
- QR réutilisé anormalement ;
- terminal suspect ;
- commerçant à taux de remboursement anormal ;
- transactions inversées répétées ;
- offline abuse ;
- mismatch appareil/commerçant ;
- concentration de cartes ;
- chargebacks anormaux ;
- retraits après paiement artificiel ;
- transaction test faible montant suivie d’un montant élevé ;
- paiements géographiquement incohérents.

### 3.7 Fraude agents et commerçants

Contrôles :

- faux cash-in/cash-out ;
- auto-transactions ;
- collusion agent-client ;
- commissions artificiellement générées ;
- fraude aux bonus ;
- usage multiple comptes ;
- taux anormal d’annulation ;
- liquidité incohérente ;
- manipulation hors ligne ;
- créations de comptes concentrées ;
- pics en heures inhabituelles ;
- utilisation de terminaux non autorisés ;
- réclamations concentrées ;
- réconciliation anormale.

### 3.8 Fraude promotions, referral et commissions

Détecter :

- multi-comptes ;
- device farming ;
- comptes liés ;
- apporteurs se rémunérant eux-mêmes ;
- transactions fictives pour atteindre des paliers ;
- abus d’opérations gratuites ;
- boucles de cashback ;
- collusion marchand/client ;
- usage artificiel pour déclencher commission ;
- manipulations de volume ;
- arbitrage de promotions entre pays/canaux ;
- réutilisation de codes ou identités.

### 3.9 Fraude crédit

Sans se substituer au moteur de crédit :

- identité synthétique ;
- documents falsifiés ;
- multi-demandes ;
- informations incohérentes ;
- comportement de remboursement anormal ;
- cash-out immédiat après décaissement ;
- fraude marchande liée au financement ;
- collusion ;
- abus de restructuration ;
- empilement de crédits lorsque détectable et autorisé.

### 3.10 Assurance

Contrôles potentiels :

- multi-déclarations ;
- documents réutilisés ;
- doublons de sinistres ;
- anomalie temporelle ;
- collusion fournisseur/assuré ;
- fraude à la souscription ;
- fraude au remboursement.

La décision de sinistre reste dans le domaine assurance/partenaire compétent.

### 3.11 Investissement, bourse et crypto

Uniquement si les modules concernés sont activés et juridiquement autorisés :

- onboarding adapté au produit ;
- limites d’accès par pays ;
- surveillance des dépôts/retraits ;
- transactions inhabituelles ;
- abus de compte ;
- flux rapides entrée/sortie ;
- incohérences KYC ;
- transferts entre comptes liés ;
- contrôles partenaires ;
- source des fonds selon seuils ;
- surveillance spécifique crypto via partenaires autorisés, sans supposer disponibilité.

### 3.12 Risque partenaire et fournisseur

Pour toute intégration externe :

- statut contractuel ;
- SLA ;
- disponibilité ;
- taux d’erreur ;
- incidents ;
- qualité des données ;
- fraude associée ;
- exposition financière ;
- concentration ;
- pays couverts ;
- limites ;
- conformité documentaire ;
- date de revue ;
- plan de sortie/fallback.

### 3.13 Risque opérationnel

Le module couvre notamment :

- incidents critiques ;
- indisponibilités ;
- erreurs de rapprochement ;
- opérations manuelles ;
- dérogations ;
- fraude interne ;
- erreurs d’administration ;
- configuration dangereuse ;
- changements de règle ;
- exposition par partenaire ;
- concentration technologique ;
- files d’attente bloquées ;
- traitements retardés ;
- anomalies de ledger détectées sans modifier le ledger.

---

## 4. Architecture de décision

Chaque événement suit, selon configuration :

1. ingestion ;
2. validation schéma ;
3. enrichissement autorisé ;
4. récupération du profil risque ;
5. exécution des règles temps réel ;
6. exécution éventuelle d’un modèle de scoring ;
7. calcul des signaux agrégés ;
8. création ou mise à jour d’alertes ;
9. moteur de décision ;
10. action synchrone si exigée ;
11. publication d’événements ;
12. stockage des preuves ;
13. traitement asynchrone complémentaire ;
14. éventuelle création de dossier ;
15. audit.

Le moteur distingue :

- `ALLOW` ;
- `ALLOW_WITH_MONITORING` ;
- `STEP_UP_REQUIRED` ;
- `LIMIT` ;
- `DELAY` ;
- `REVIEW_REQUIRED` ;
- `TEMPORARY_HOLD` ;
- `BLOCK` ;
- `REJECT` ;
- `ESCALATE`.

Chaque décision stocke `decisionReasonCodes[]`, `policyVersion`, `ruleMatches[]`, `scoreSnapshot`, `timestamp`, `actorType` et `correlationId`.

---

## 5. Risk Profile et scoring

Le profil de risque peut exister pour :

- utilisateur ;
- compte ;
- organisation ;
- commerçant ;
- agent ;
- partenaire ;
- appareil ;
- carte/token ;
- bénéficiaire ;
- terminal ;
- session ;
- transaction ;
- pays/corridor ;
- fournisseur externe.

Dimensions possibles :

- identité ;
- KYC/KYB ;
- transaction ;
- comportement ;
- appareil ;
- réseau ;
- géographie ;
- produit ;
- partenaire ;
- fraude ;
- conformité ;
- crédit ;
- opérationnel.

Scores : `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` ou score numérique normalisé configurable.

Aucun score ne doit devenir définitif sans date, provenance et version de modèle/règle.

---

## 6. Modèles de données principaux

### 6.1 RiskSubject

- `id` ;
- `subjectType` ;
- `subjectRef` ;
- `countryCode` ;
- `organizationId` optionnel ;
- `status` ;
- `createdAt` ;
- `updatedAt`.

### 6.2 RiskProfile

- `id` ;
- `riskSubjectId` ;
- `overallScore` ;
- `overallLevel` ;
- `dimensionScores` JSON borné ;
- `policyVersion` ;
- `modelVersion` ;
- `reasons[]` ;
- `validFrom` ;
- `validTo` ;
- `lastReviewedAt` ;
- `nextReviewAt`.

### 6.3 RiskSignal

- `id` ;
- `subjectId` ;
- `signalType` ;
- `severity` ;
- `source` ;
- `sourceEventId` ;
- `value` minimisée ;
- `confidence` ;
- `occurredAt` ;
- `expiresAt` ;
- `metadata` bornée ;
- `deduplicationKey`.

### 6.4 RiskRule

- `id` ;
- `code` ;
- `name` ;
- `domain` ;
- `description` ;
- `countryScopes[]` ;
- `productScopes[]` ;
- `channelScopes[]` ;
- `subjectScopes[]` ;
- `conditionDsl` ;
- `severity` ;
- `actionRecommendation` ;
- `status` ;
- `version` ;
- `effectiveFrom` ;
- `effectiveTo` ;
- `createdBy` ;
- `approvedBy`.

### 6.5 RiskDecision

- `id` ;
- `eventId` ;
- `subjectId` ;
- `decisionType` ;
- `reasonCodes[]` ;
- `ruleMatchIds[]` ;
- `scoreSnapshotId` ;
- `policyVersion` ;
- `actorType` ;
- `actorId` optionnel ;
- `correlationId` ;
- `createdAt` ;
- `expiresAt` optionnel.

### 6.6 Alert

- `id` ;
- `alertType` ;
- `severity` ;
- `priority` ;
- `subjectIds[]` ;
- `sourceEventIds[]` ;
- `ruleIds[]` ;
- `score` ;
- `status` ;
- `assignedTeamId` ;
- `assignedUserId` ;
- `slaDueAt` ;
- `createdAt` ;
- `closedAt` ;
- `closureReason`.

### 6.7 InvestigationCase

- `id` ;
- `caseType` ;
- `title` ;
- `priority` ;
- `status` ;
- `countryCode` ;
- `subjectIds[]` ;
- `alertIds[]` ;
- `ownerTeamId` ;
- `ownerUserId` ;
- `openedAt` ;
- `dueAt` ;
- `closedAt` ;
- `closureOutcome` ;
- `retentionClass`.

### 6.8 CaseNote

- `id` ;
- `caseId` ;
- `authorId` ;
- `noteType` ;
- `contentEncrypted` ;
- `createdAt` ;
- `supersedesId` optionnel.

Les notes ne sont jamais supprimées silencieusement : correction par version ou ajout.

### 6.9 EvidenceItem

- `id` ;
- `caseId` ;
- `evidenceType` ;
- `sourceRef` ;
- `contentHash` ;
- `storageRef` ;
- `classification` ;
- `collectedAt` ;
- `collectedBy` ;
- `retentionUntil` ;
- `legalHold`.

### 6.10 ScreeningCheck

- `id` ;
- `subjectId` ;
- `screeningType` ;
- `providerType` abstrait ;
- `providerReference` ;
- `datasetVersion` optionnel ;
- `status` ;
- `matches[]` minimisés ;
- `performedAt` ;
- `nextReviewAt`.

### 6.11 KycReview / KyBReview

- `id` ;
- `subjectId` ;
- `level` ;
- `status` ;
- `requiredChecks[]` ;
- `completedChecks[]` ;
- `missingItems[]` ;
- `reviewReason` ;
- `reviewerId` ;
- `approvedAt` ;
- `expiresAt`.

### 6.12 Restriction

- `id` ;
- `subjectId` ;
- `restrictionType` ;
- `scope` ;
- `reasonCode` ;
- `sourceDecisionId` ;
- `status` ;
- `startsAt` ;
- `endsAt` ;
- `createdBy` ;
- `approvedBy` ;
- `reviewAt`.

### 6.13 RuleSimulation

- `id` ;
- `ruleVersion` ;
- `datasetWindow` ;
- `sampleSize` ;
- `matchedCount` ;
- `estimatedFalsePositiveRate` ;
- `estimatedImpact` ;
- `createdBy` ;
- `createdAt` ;
- `approvedForPublish`.

### 6.14 AuditEvent

- `id` ;
- `actorType` ;
- `actorId` ;
- `action` ;
- `targetType` ;
- `targetId` ;
- `beforeHash` ;
- `afterHash` ;
- `reason` ;
- `ipHash` optionnel ;
- `deviceRef` optionnel ;
- `occurredAt` ;
- `correlationId`.

---

## 7. États et statuts

### 7.1 Alert

`OPEN` → `TRIAGED` → `IN_REVIEW` → `ESCALATED` / `RESOLVED_FALSE_POSITIVE` / `RESOLVED_CONFIRMED` / `CLOSED_NO_ACTION`.

### 7.2 InvestigationCase

`DRAFT` → `OPEN` → `IN_PROGRESS` → `WAITING_EXTERNAL` / `WAITING_CUSTOMER` / `ESCALATED` → `DECISION_PENDING` → `CLOSED`.

### 7.3 ScreeningCheck

`PENDING`, `CLEAR`, `POSSIBLE_MATCH`, `CONFIRMED_MATCH`, `FALSE_POSITIVE`, `ERROR`, `EXPIRED`.

### 7.4 KYC/KYB

`NOT_STARTED`, `IN_PROGRESS`, `PENDING_REVIEW`, `APPROVED`, `REJECTED`, `EXPIRED`, `SUSPENDED`, `REQUIRES_UPDATE`.

### 7.5 Restriction

`PENDING_APPROVAL`, `ACTIVE`, `PAUSED`, `EXPIRED`, `REVOKED`, `SUPERSEDED`.

Aucun statut n’est supprimé de l’historique ; chaque transition est horodatée et attribuée.

---

## 8. Règles métier

1. Une transaction peut déclencher plusieurs règles ; la décision finale suit une table de priorité explicite.
2. La règle la plus restrictive ne l’emporte pas toujours automatiquement : le moteur de politique définit la composition.
3. Les mêmes événements sont dédupliqués par `eventId`/`idempotencyKey`.
4. Une règle expirée ne peut plus prendre de décision mais reste consultable pour audit.
5. Toute publication de règle critique requiert simulation et approbation selon séparation des tâches.
6. Les seuils monétaires sont stockés avec devise et méthode de conversion lorsque la règle est multi-devises.
7. Un taux FX ne doit jamais être inventé ; il provient d’une source configurée avec timestamp et version.
8. Une alerte liée à plusieurs sujets doit conserver la relation complète.
9. Une restriction compte ne doit pas masquer l’accès au support ou aux mécanismes de recours prévus.
10. Les faux positifs peuvent générer une exception bornée et expirante ; jamais une whitelist permanente implicite.
11. Les whitelists/allowlists sensibles requièrent approbation, raison, date d’expiration et audit.
12. Les blacklists internes sont protégées et ne peuvent être exportées librement.
13. Les décisions issues d’un fournisseur externe sont considérées comme signaux, sauf contrat/politique explicitant leur autorité.
14. Les analystes ne peuvent modifier directement les transactions financières depuis l’outil de risque.
15. Les actions manuelles nécessitent un motif structuré.
16. Toute mesure d’urgence doit avoir une durée, un propriétaire et une date de revue.
17. La fermeture d’un dossier confirmé doit documenter l’issue et les actions prises.
18. Le module conserve les métriques de faux positifs, temps de traitement, précision et dérive des règles.
19. Les politiques de pays sont versionnées indépendamment.
20. Un changement de pays, produit, rôle ou statut KYC peut déclencher une réévaluation du profil.

---

## 9. RBAC / ABAC

Rôles indicatifs :

- `RISK_VIEWER` ;
- `RISK_ANALYST` ;
- `FRAUD_ANALYST` ;
- `AML_ANALYST` ;
- `KYC_REVIEWER` ;
- `KYC_APPROVER` ;
- `CASE_MANAGER` ;
- `RISK_MANAGER` ;
- `COMPLIANCE_OFFICER` ;
- `RULE_AUTHOR` ;
- `RULE_APPROVER` ;
- `AUDITOR` ;
- `SUPPORT_RESTRICTED_VIEW` ;
- `SUPER_ADMIN` avec contrôles renforcés.

ABAC obligatoire selon :

- pays ;
- entité juridique ;
- organisation ;
- équipe ;
- portefeuille ;
- niveau de sensibilité ;
- type de dossier ;
- produit ;
- rôle ;
- relation au sujet ;
- environnement ;
- conflit d’intérêt ;
- besoin d’en connaître.

Séparation des tâches :

- auteur de règle ≠ approbateur de règle critique ;
- analyste de dossier ≠ approbateur de sanction définitive lorsque requis ;
- support ≠ accès complet AML ;
- développeur ≠ accès production nominatif par défaut ;
- export massif ≠ droit standard d’analyste.

---

## 10. API internes et publiques restreintes

Exemples internes :

- `POST /risk/events/evaluate` ;
- `POST /risk/decisions` réservé moteur ;
- `GET /risk/subjects/:id/profile` ;
- `GET /risk/alerts` ;
- `POST /risk/alerts/:id/triage` ;
- `POST /risk/cases` ;
- `GET /risk/cases/:id` ;
- `POST /risk/cases/:id/notes` ;
- `POST /risk/cases/:id/evidence` ;
- `POST /risk/restrictions` ;
- `POST /risk/restrictions/:id/revoke` ;
- `POST /risk/screenings` ;
- `POST /risk/kyc/reviews` ;
- `POST /risk/rules/simulate` ;
- `POST /risk/rules/:id/publish` ;
- `GET /risk/audit`.

API partenaires éventuelles :

- ingestion de résultat KYC ;
- ingestion screening ;
- signaux fraude ;
- callback de revue ;
- statut de vérification.

Toutes les API sensibles exigent authentification forte, scopes, idempotence, corrélation, rate limiting, validation schéma et audit.

---

## 11. Webhooks et événements

Événements produits :

- `risk.alert.created` ;
- `risk.alert.updated` ;
- `risk.decision.created` ;
- `risk.restriction.activated` ;
- `risk.restriction.revoked` ;
- `risk.case.opened` ;
- `risk.case.closed` ;
- `risk.kyc.status_changed` ;
- `risk.kyb.status_changed` ;
- `risk.screening.match_found` ;
- `risk.screening.cleared` ;
- `risk.rule.published` ;
- `risk.partner.degraded`.

Événements consommés :

- création compte ;
- login/session ;
- changement identité ;
- changement appareil ;
- transaction créée/autorisée/exécutée/échouée/remboursée ;
- carte ajoutée ;
- bénéficiaire ajouté ;
- agent/commerçant onboardé ;
- pricing appliqué ;
- réconciliation ;
- crédit/assurance/investissement selon modules actifs ;
- API token créé/révoqué ;
- incident sécurité.

Webhooks externes : signatures, rotation secrets, protection replay, retry exponentiel, DLQ et journal de livraison.

---

## 12. Feature flags

Exemples :

- `risk_engine_enabled` ;
- `realtime_transaction_screening_enabled` ;
- `device_risk_enabled` ;
- `screening_sanctions_enabled` ;
- `screening_pep_enabled` ;
- `adverse_media_enabled` ;
- `kyc_stepup_enabled` ;
- `merchant_fraud_monitoring_enabled` ;
- `agent_fraud_monitoring_enabled` ;
- `promotion_abuse_detection_enabled` ;
- `crypto_risk_controls_enabled` ;
- `investment_risk_controls_enabled` ;
- `offline_risk_mode_enabled` ;
- `automatic_temporary_hold_enabled` ;
- `risk_ml_scoring_enabled` ;
- `case_graph_view_enabled`.

Flags configurables par pays, environnement, produit, partenaire, canal et segment.

---

## 13. Administration

Console dédiée avec :

- règles et versions ;
- simulation ;
- approbations ;
- scores ;
- listes internes ;
- politiques pays ;
- niveaux KYC/KYB ;
- seuils ;
- fournisseurs ;
- statut intégrations ;
- files d’alertes ;
- dossiers ;
- SLA ;
- restrictions ;
- exceptions ;
- dashboards ;
- qualité des données ;
- faux positifs ;
- dérive des règles ;
- audits ;
- exports contrôlés.

Chaque écran critique exige confirmation forte et motif pour les actions sensibles.

---

## 14. Pricing & Commission Engine — intégration obligatoire

Le module 18 doit consommer le moteur transversal de tarification et être capable de détecter les abus et incohérences liés aux frais et commissions.

Le moteur central doit permettre, sans modification de code :

- frais fixes ;
- pourcentage ;
- fixe + pourcentage ;
- minimum ;
- maximum ;
- paliers ;
- gratuité ;
- nombre d’opérations gratuites ;
- promotions ;
- pays ;
- devise ;
- canal ;
- type d’utilisateur ;
- partenaire ;
- volume ;
- commission MANSA ;
- commission agent ;
- commission commerçant ;
- commission partenaire ;
- commission apporteur ;
- taxes séparées ;
- date d’effet ;
- date de fin ;
- simulation avant publication ;
- approbation des changements sensibles ;
- versioning tarifaire ;
- audit immuable.

Le moteur risque utilise le `PricingSnapshot` réellement attaché à la transaction, jamais la règle actuelle, pour détecter :

- commissions anormalement élevées ;
- création artificielle de volume ;
- dépassement d’opérations gratuites ;
- abus promotionnels ;
- boucles de remboursement ;
- anomalies de split commission ;
- changement tarifaire suspect ;
- règle non approuvée ;
- override manuel répété ;
- taxes manquantes ou incohérentes ;
- transactions historiques sans snapshot ;
- divergence entre simulation et application ;
- concentration anormale de commissions vers un même bénéficiaire.

Une alerte pricing ne réécrit jamais rétroactivement le montant facturé. Toute correction financière passe par les workflows comptables/transactionnels appropriés.

---

## 15. Multi-pays

Chaque pays peut configurer :

- niveaux KYC/KYB ;
- documents acceptés ;
- catégories de risque ;
- seuils ;
- scénarios AML ;
- obligations de revue ;
- politiques PEP/sanctions ;
- délais de conservation ;
- résidence de données ;
- produits autorisés ;
- corridors ;
- limites ;
- rôles locaux ;
- workflow réglementaire ;
- partenaires disponibles.

Une policy globale ne peut pas écraser silencieusement une règle locale plus restrictive.

---

## 16. Multi-devises

Toute règle monétaire stocke :

- montant ;
- devise ;
- éventuelle devise de référence ;
- source FX ;
- taux ;
- timestamp ;
- version/source de taux.

Pour un seuil global, la conversion est faite au moment de l’évaluation et conservée dans le snapshot de décision.

---

## 17. Réseau faible / hors ligne

Cas pertinents agents, TPE et zones réseau faible :

- politiques offline locales minimales et signées ;
- limites d’exposition ;
- plafond cumulé hors ligne ;
- nombre maximum d’opérations offline ;
- expiration rapide des règles locales ;
- device binding ;
- compteur anti-replay ;
- horodatage local + resynchronisation ;
- file chiffrée ;
- synchronisation des événements à reconnexion ;
- re-évaluation asynchrone ;
- blocage offline des actions non autorisées ;
- aucune dépendance à une liste de sanctions locale obsolète si la politique exige du temps réel ; dans ce cas l’opération doit être différée ou interdite hors ligne.

Les décisions prises hors ligne doivent conserver la version de politique embarquée.

---

## 18. Données minimisées et confidentialité

Principes :

- pseudonymiser les identifiants dans les vues analytiques ;
- séparer PII et signaux risque ;
- chiffrer données sensibles au repos et en transit ;
- masquer document d’identité complet aux rôles non habilités ;
- ne pas stocker les secrets partenaires ;
- limiter les pièces aux dossiers qui les nécessitent ;
- TTL configurable ;
- legal hold explicite ;
- journaliser consultation de données sensibles ;
- limiter exports ;
- watermark et expiration si exports sensibles ;
- suppression/anonymisation selon politique lorsque la conservation n’est plus justifiée.

Les données vocales de Jini Voice ne sont utilisées pour le risque que si la finalité, le consentement/base légale et la politique de conservation le permettent.

---

## 19. Sécurité

Exigences :

- TLS partout ;
- chiffrement au repos ;
- secrets en secret manager ;
- MFA pour analystes/admins ;
- session courte pour console sensible ;
- device posture pour accès critique si disponible ;
- least privilege ;
- service-to-service auth ;
- rotation clés ;
- protection CSRF/XSS/SSRF/injection ;
- validation DSL règles ;
- pas d’exécution de code arbitraire dans les règles ;
- journaux inviolables ;
- détection accès anormaux analystes ;
- séparation environnements ;
- sauvegardes chiffrées ;
- tests de restauration ;
- pentest périodique ;
- SAST/DAST/dépendances ;
- contrôle supply chain.

---

## 20. Audit et preuve

Toute action critique génère une trace contenant :

- acteur ;
- rôle ;
- action ;
- cible ;
- justification ;
- ancienne valeur ;
- nouvelle valeur ;
- version ;
- timestamp ;
- corrélation ;
- pays/entité ;
- source ;
- éventuel approbateur.

Audit obligatoire pour :

- changement règles ;
- changement seuils ;
- publication politique ;
- création whitelist/blacklist ;
- restriction ;
- levée restriction ;
- clôture dossier ;
- screening ;
- override ;
- export ;
- consultation de pièces sensibles ;
- changement de fournisseur ;
- changement de feature flag critique ;
- modification de droits.

---

## 21. Fraude interne et abus de privilèges

Le module doit également surveiller les utilisateurs internes :

- volume anormal de consultations ;
- recherches ciblées répétées ;
- exports massifs ;
- overrides fréquents ;
- levées de restrictions inhabituelles ;
- changement de règles hors process ;
- accès hors horaires ou localisation inhabituelle ;
- conflit d’intérêt ;
- consultation de comptes liés à l’analyste.

Ces contrôles sont séparés des données visibles par les analystes standards.

---

## 22. IA / modèles de scoring

Les modèles ML éventuels doivent être :

- versionnés ;
- documentés ;
- évalués ;
- monitorés ;
- comparés à un champion/challenger ;
- testés contre dérive ;
- testés contre biais injustifiés ;
- explicables au niveau nécessaire ;
- désactivables ;
- soumis à seuils configurables ;
- complétés par règles déterministes pour garde-fous critiques.

Un LLM ne reçoit pas les secrets ni plus de PII que nécessaire. Les résumés générés pour analystes sont auxiliaires et ne remplacent pas la preuve source.

---

## 23. Observabilité et KPI

Mesures :

- latence p50/p95/p99 d’évaluation ;
- taux disponibilité ;
- taux erreur ;
- alertes/minute ;
- décisions/minute ;
- backlog ;
- temps de traitement ;
- faux positifs ;
- cas confirmés ;
- pertes évitées estimées ;
- pertes réelles ;
- couverture règles ;
- dérive modèles ;
- taux step-up ;
- taux rejet ;
- taux appel/recours ;
- SLA investigation ;
- temps réponse partenaires ;
- taux timeout partenaires ;
- incidents offline ;
- anomalies pricing ;
- restrictions actives.

Les métriques nominatives sont limitées aux usages d’investigation autorisés.

---

## 24. Résilience

Le système doit prévoir :

- architecture événementielle durable ;
- retries exponentiels ;
- DLQ ;
- idempotence ;
- circuit breakers ;
- timeouts partenaires ;
- fallback politique ;
- cache contrôlé ;
- réplication des politiques publiées ;
- snapshot local des règles critiques ;
- reprise après incident ;
- sauvegarde cas/preuves ;
- tests de restauration ;
- capacité à traiter le backlog après panne ;
- mode lecture seule de la console si nécessaire ;
- stratégie explicite en cas de fournisseur screening indisponible : autoriser sous limites, mettre en attente ou refuser selon politique du pays/produit.

---

## 25. Performance

Objectifs à valider en tests de charge :

- chemin synchrone de décision dimensionné pour ne pas devenir le goulot d’étranglement des paiements ;
- séparation règles temps réel vs batch ;
- pré-calcul de certains agrégats ;
- indexation temporelle ;
- partitionnement par date/pays si nécessaire ;
- traitements lourds asynchrones ;
- protection contre règle mal optimisée ;
- limite de complexité du DSL ;
- timeout par règle ;
- cache versionné ;
- backpressure.

Les SLO exacts sont définis selon le canal ; une opération critique peut imposer un budget de latence plus faible qu’une revue batch.

---

## 26. Tests fonctionnels

Scénarios minimum :

1. transaction normale autorisée ;
2. transaction déclenchant une alerte sans blocage ;
3. transaction nécessitant step-up ;
4. transaction mise en revue ;
5. transaction refusée selon règle explicite ;
6. règle expirée ignorée ;
7. nouvelle règle non approuvée non active ;
8. simulation avant publication ;
9. deux règles conflictuelles ;
10. relecture historique avec même décision ;
11. faux positif screening ;
12. possible match screening ;
13. KYC expiré ;
14. KYC renforcé ;
15. fraude appareil ;
16. fraude promotion ;
17. fraude agent ;
18. fraude commerçant ;
19. anomalie commission ;
20. fournisseur externe timeout ;
21. webhook dupliqué ;
22. événement dupliqué ;
23. réseau faible ;
24. resynchronisation offline ;
25. restriction temporaire ;
26. levée restriction ;
27. création dossier ;
28. escalade ;
29. séparation auteur/approbateur ;
30. accès refusé hors périmètre pays ;
31. export sensible audité ;
32. multi-devises avec snapshot FX ;
33. transaction historique utilisant ancien PricingSnapshot ;
34. changement feature flag ;
35. rollback règle.

---

## 27. Tests sécurité

- bypass RBAC/ABAC ;
- IDOR ;
- injection dans DSL ;
- SSRF via connecteur partenaire ;
- webhook spoofing ;
- replay ;
- exposition PII ;
- export abusif ;
- privilège excessif ;
- session hijack ;
- CSRF/XSS ;
- secrets dans logs ;
- tampering audit ;
- modification preuve ;
- upload malveillant ;
- zip bomb ;
- malware sur pièces ;
- DoS par règle ;
- abus de rate limit ;
- accès inter-pays ;
- fuite via notifications.

---

## 28. Tests performance et résilience

- pic massif transactions ;
- rafale alertes ;
- panne DB secondaire ;
- indisponibilité partenaire KYC ;
- indisponibilité screening ;
- broker retardé ;
- DLQ saturée ;
- perte réseau ;
- recovery ;
- replay d’événements ;
- déploiement nouvelle règle pendant trafic ;
- rollback version ;
- montée horizontale ;
- backlog de plusieurs heures ;
- traitement batch de masse ;
- requêtes analystes lourdes isolées du chemin transactionnel.

---

## 29. Ordre de développement recommandé

### Phase 1 — Fondations

- modèle événements ;
- RiskSubject ;
- RiskProfile ;
- RiskSignal ;
- AuditEvent ;
- RBAC/ABAC ;
- feature flags ;
- bus d’événements.

### Phase 2 — Rules Engine

- DSL borné ;
- versioning ;
- simulation ;
- approbation ;
- moteur décision ;
- snapshots.

### Phase 3 — Alertes et dossiers

- alert queues ;
- case management ;
- notes ;
- preuves ;
- SLA ;
- restrictions.

### Phase 4 — KYC/KYB/screening

- adaptateurs ;
- statuts ;
- re-screening ;
- revues ;
- workflows pays.

### Phase 5 — Monitoring transactionnel

- vélocité ;
- agrégations ;
- scénarios AML ;
- graph relations ;
- fraude compte/paiement.

### Phase 6 — Agents/commerçants/partenaires

- collusion ;
- commissions ;
- promotions ;
- risques réseau.

### Phase 7 — Multi-produits

- crédit ;
- assurance ;
- investissement ;
- crypto si autorisé ;
- open banking ;
- API publiques.

### Phase 8 — ML et optimisation

- scoring ;
- champion/challenger ;
- drift ;
- explications ;
- optimisation faux positifs.

### Phase 9 — Résilience et scale

- chaos tests ;
- fallback ;
- réseau faible ;
- backpressure ;
- SLO.

---

## 30. Critères d’acceptation

Le module est considéré prêt lorsque :

1. chaque événement critique peut être évalué avec une décision versionnée et explicable ;
2. les règles sont configurables sans changement de code ;
3. toute règle critique est simulable avant publication ;
4. les changements sensibles requièrent approbation selon politique ;
5. les versions historiques restent consultables ;
6. une transaction historique reproduit les signaux et paramètres réellement appliqués ;
7. KYC/KYB sont configurables par pays ;
8. les partenaires externes sont abstraits ;
9. le screening supporte possible match, revue et faux positif ;
10. les alertes peuvent être triées, assignées, escaladées et clôturées ;
11. les dossiers conservent chronologie, notes et preuves ;
12. les restrictions sont temporisées, auditables et réévaluables ;
13. RBAC/ABAC empêche l’accès inter-pays non autorisé ;
14. les données sensibles sont minimisées ;
15. chaque action critique est auditée ;
16. le système supporte retries, DLQ, idempotence et indisponibilité partenaire ;
17. les règles offline sont bornées et versionnées ;
18. les contrôles multi-devises conservent le taux FX utilisé ;
19. le module lit le `PricingSnapshot` historique et détecte les anomalies sans recalcul rétroactif ;
20. les frais fixes, pourcentage, fixe + pourcentage, min, max, paliers, gratuité, opérations gratuites, promotions, pays, devise, canal, type utilisateur, partenaire, volume, commissions MANSA/agent/commerçant/partenaire/apporteur, taxes, dates d’effet/fin, simulation, approbation, versioning et audit sont bien pris en compte via le moteur central ;
21. les tests fonctionnels, sécurité, performance et résilience sont automatisés pour les scénarios critiques ;
22. aucun secret ni identifiant partenaire réel n’est présent dans le code ou la documentation ;
23. aucun fournisseur n’est présenté comme actif sans configuration/contrat ;
24. le module fonctionne en Démo/Recette avec mocks ;
25. les décisions à fort impact disposent d’une gouvernance humaine configurable ;
26. les métriques de faux positifs et dérive sont disponibles ;
27. les analystes ne peuvent pas modifier le ledger depuis le module ;
28. les actions d’urgence ont expiration et date de revue ;
29. les appels API et webhooks sont sécurisés et idempotents ;
30. les deux dépôts MANSA conservent exactement le même cahier des charges du module 18.

---

## 31. Dépendances transverses

- identité/authentification ;
- ledger et transactions ;
- moteur Pricing & Commission ;
- moteur FX ;
- notifications ;
- event bus ;
- stockage objet sécurisé ;
- secrets manager ;
- audit central ;
- observabilité ;
- administration ;
- KYC/KYB providers abstraits ;
- screening providers abstraits ;
- fraude/device intelligence abstraits ;
- banques/Mobile Money/crypto/bourse/crédit/assurance abstraits ;
- Reporting & BI pour vues agrégées autorisées.

---

## 32. Hors périmètre / garde-fous

- ne pas implémenter une réglementation nationale spécifique sans validation juridique ;
- ne pas coder de liste de sanctions fictive ;
- ne pas promettre l’accès à un fournisseur non contractualisé ;
- ne pas utiliser une IA générative comme décideur réglementaire final ;
- ne pas exposer les règles anti-fraude sensibles aux utilisateurs finaux ;
- ne pas permettre à un analyste risque de réécrire une transaction ;
- ne pas transformer une suspicion en fraude confirmée sans workflow ;
- ne pas conserver indéfiniment documents, voix, biométrie ou preuves sans règle de conservation ;
- ne pas utiliser de critères discriminatoires non justifiés ;
- ne pas fusionner données de différents pays ou entités sans base d’accès explicite.

Ce module constitue la couche de contrôle transverse de MANSA et doit rester composable, auditable, configurable, multi-pays, neutre vis-à-vis des fournisseurs et cohérent avec les modules 1 à 17 ainsi qu’avec le futur module 20 de Pricing & Commission Engine central.