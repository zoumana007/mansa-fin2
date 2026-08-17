# 90 — Final Governance Extended Capabilities — Référentiel canonique MANSA

## 1. Statut et règle de non-régression
Ce document complète les référentiels canoniques existants sans supprimer, remplacer ni affaiblir aucune exigence antérieure. En cas de recouvrement, l’exigence la plus protectrice pour l’intégrité financière, la sécurité, la conformité, la disponibilité, la confidentialité et l’auditabilité prévaut. Toute capacité est activée par pays, entité juridique, produit et partenaire selon droits, contrats et réglementation réels.

## 2. Contrat transverse obligatoire
Chaque domaine ci-dessous doit posséder : owner métier, owner technique, owner risque/contrôle lorsque pertinent ; modèles versionnés ; états et transitions explicites ; API/events idempotents ; RBAC/ABAC et purpose-based access ; séparation des tâches et maker-checker/multi-approbation pour actions sensibles ; journal d’audit immuable et horodatage fiable ; classification/privacy/retention ; chiffrement et gestion des secrets ; métriques, logs, traces, SLI/SLO et alertes ; erreurs typées, retry/backoff/DLQ et procédures de reprise ; tests unitaires/intégration/contrat/E2E/sécurité/résilience ; runbooks ; critères d’acceptation ; vues, alertes, files de travail et preuves dans MANSA Control.

## 3. Identité, conformité et risque comportemental
- Identity Resolution Engine : rapprochement probabiliste/déterministe sans fusion automatique irréversible ; score, provenance, revue humaine, split/merge audités.
- Household/Relationship Graph : personnes, entreprises, bénéficiaires effectifs, mandataires, employés, proches/relations uniquement lorsque licite ; temporalité et provenance des liens.
- Source-of-Funds / Source-of-Wealth et Transaction Purpose : workflows déclenchés uniquement lorsque requis par risque/réglementation ; preuves, expiration, revue, décision et recours.
- Behavioral Biometrics/Risk Signals : signaux minimisés, proportionnés et explicables ; jamais preuve unique ; contrôles de biais et faux positifs.
- Session Risk Engine et Continuous Authentication : réévaluation du risque pendant la session, step-up ciblé, révocation et device/session binding.
- Money Movement Graph : graphe financier autorisé pour investigations fraude/AML avec contrôles d’accès renforcés.
- Fraud Simulation Lab, Rules Shadow Mode et Policy Simulation : replay contrôlé sur données autorisées, mesure faux positifs/pertes, aucune action financière en shadow.
- Fraud/AML Model Monitoring : versions, drift, performance, biais, seuils, champion/challenger, rollback et validation humaine.

## 4. Contrôles financiers et trésorerie
- Financial Control Tower : positions, fonds clients/propres, settlements, rapprochements, suspense, liquidité, réserves, anomalies et incidents.
- Intraday Reconciliation : rapprochement intra-journalier avec clôture, tolérances, aging, ownership et escalade.
- Proof-of-Balance / Balance Attestation : preuves reproductibles reliant Ledger, comptes partenaires et positions ; aucune attestation externe non autorisée.
- Fee Leakage, Revenue Leakage et Partner Overbilling Detection : comparaison contrat/pricing/ledger/facture/settlement, dossier d’écart et récupération auditée.
- Commission Dispute Center : dossier contradictoire, pièces, calcul reproductible, décision maker-checker et écriture corrective via Ledger.
- Corporate Treasury : séparation stricte trésorerie MANSA/fonds clients ; cash forecast, positions, limites et approbations.
- Budget & Cost Center Control ; Data Cost Attribution ; Service Cost per Transaction ; FinOps fournisseurs : coûts cloud/API/SMS/IA/data/partenaires attribuables par produit/pays/service.

## 5. Cycle commercial et partenaires
- Quote-to-Contract et Contract-to-Cash : devis/pricing approuvé → contrat versionné → activation → usage → facture → paiement → relance → rapprochement.
- Partner Onboarding Factory : due diligence, contrat, capacités, credentials, environnements, certification, go-live et offboarding.
- Certification/Test Harness partenaire : tests API/webhook/fichiers, idempotence, erreurs, performance, sécurité et settlement avant production.
- Partner Sandbox Self-Service : données synthétiques, clés isolées, quotas, logs et scénarios de test.
- Partner Performance Scorecards : SLA, succès, latence, incidents, coût, litiges, fraude et qualité.
- Negotiation Intelligence : analyses et simulations ; aucune IA ne peut engager contractuellement MANSA.
- Business Relationship Register : vue consolidée contrats, entités, produits, données, risques, incidents, factures et owners.
- Partner Transparency Portal : accès strictement limité au périmètre du partenaire : transactions, commissions, settlements, SLA, incidents et factures.
- Merchant Financial Statement : relevé consolidé, versionné, vérifiable et exportable.

## 6. Privacy, sécurité et cyber-résilience
- Data Sharing Control Center : finalité, catégories, destinataire, pays, base/contrat, durée, révocation et journal.
- Purpose-Based Access Control + JIT Data Access : droit + finalité + durée ; élévation temporaire et révocation automatique.
- Sensitive Action Recording : preuves renforcées proportionnées pour sessions/actions administratives critiques.
- Privacy Risk Scoring ; Data Discovery/Classification ; DLP : découverte, labels, politiques d’export et exceptions approuvées.
- Secrets Exposure Detection : code, CI/CD, logs, tickets et artefacts ; rotation/révocation immédiate.
- Attack Surface Management ; Threat Intelligence ; Purple-Team testing ; Security Baselines par actif.
- Machine Identity Management : workload identities courtes durées, rotation, least privilege et inventaire.
- Cryptographic Inventory/Crypto-Agility : clés, certificats, algorithmes, usages, expiration, rotation et plan de migration.
- Backup Integrity Verification : restaurations automatisées/échantillonnées et preuve de RPO/RTO.
- Immutable Audit Archive : stockage WORM/équivalent lorsque requis, intégrité et chaîne de conservation.
- Domain/App Impersonation Monitoring : détection de domaines/apps usurpateurs, triage, preuves et takedown via processus légal.

## 7. Gouvernance de l’IA Jini
- AI Red-Team : prompt injection, exfiltration, contournement permissions, tool abuse, hallucinations d’action et données empoisonnées.
- AI Action Firewall : toute action passe par politiques déterministes, scopes, limites, idempotence et autorisations ; l’IA ne peut contourner le Ledger ni RBAC/ABAC.
- Human Approval Gateway : approbation obligatoire pour classes d’actions définies par risque.
- AI Evidence/Traceability : modèle/version, politiques, outils, décision, résultat et preuve minimisée ; rétention configurable.
- AI Vendor Routing : routage par pays, confidentialité, disponibilité, coût et capacités avec fallback contrôlé.
- AI Quality Evaluation : jeux de tests versionnés, seuils de release, régressions, langues et scénarios métier.

## 8. Offline, appareils et opérations physiques
- Offline Risk Engine : plafonds, durée offline, risque device/user/merchant et capacités interdites offline.
- Conflict Resolution Engine : version vectors/ETag ou stratégie déterministe ; conflits financiers jamais résolus silencieusement.
- Store-and-Forward Security : payload chiffré/signé, nonce anti-replay, expiration, file locale protégée et réconciliation.
- Fleet Management : TPE, tablettes, mobiles, scanners, kiosques ; owner, posture, version, certificats, remote lock/wipe lorsque supporté.
- Remote Attestation lorsque supportée : signal de risque, jamais dépendance non portable sans fallback.
- Hardware Inventory & Chain of Custody : réception, affectation, transfert, maintenance, perte et destruction.
- Branch/Agency Management et Cash Operations Control lorsque MANSA exploite réellement du cash : coffre, comptage, double contrôle, transferts et écarts.
- Cash Forecasting géographique : besoins de liquidité par zone/agent avec limites et incertitude.

## 9. Géographie, expansion et continuité
- Disaster Geographic Impact : cartographier utilisateurs, agents, TPE, sites, partenaires et services touchés.
- Country Emergency Mode : configuration temporaire sous double contrôle, durée/expiration, communication et post-mortem.
- Country Economics Simulator : volumes, coûts, pricing, fraude, support, liquidité, partenaires, infrastructure et rentabilité par scénarios.
- Market/Competitive Intelligence : sources datées, confiance, droits d’usage et séparation faits/hypothèses.
- Localization Operations : traduction, revue locale/juridique, glossaire, version, publication et rollback.
- Global Support Routing, Shift Handover et Follow-the-Sun : langue, compétence, juridiction, SLA, continuité et transfert audité.
- Operational Calendar : jours fériés bancaires, cutoffs, settlements, maintenances, échéances réglementaires et campagnes.

## 10. Architecture, données et cycle de vie
- Product Dependency Graph et Feature Ownership : dépendances runtime/data/contractuelles, criticité et owners produit/tech/risque.
- Data Product Marketplace interne : datasets certifiés, catalogue, owner, lineage, qualité, accès et SLA.
- Metric Certification : définition, formule, source, lineage, owner Finance/Data, version et statut CERTIFIED.
- Data Provenance : tout rapport critique doit permettre de retrouver source, transformation, version et date de calcul.
- Historical Snapshot Platform : reconstruction contrôlée d’un état historique de produits/config/pricing/partenaires/KPI.
- Long-Term Digital Preservation : formats pérennes, migrations, checksums et politique de conservation.
- Corporate Memory : ADR/décisions, contexte, options, approbateurs et conséquences.
- Sunset Governance / Deprecation Center : annonce, consommateurs, échéance, migration, blocage nouvelles dépendances et extinction vérifiée.
- Architecture Fitness Functions : tests CI empêchant violations des invariants financiers, sécurité, tenancy, événements et dépendances.
- Technical Debt Register : criticité, risque, coût, owner, échéance et exceptions.
- Dependency Change Alerts : API, certificat, SLA, pricing, version et EOL fournisseurs.

## 11. Exploitation, support et pilotage
- Capacity & Demand Forecasting : utilisateurs, TPS, stockage, support, devices et liquidité à horizons configurables.
- Support Workforce Management et QA Support : prévision, planning, skills/langues, échantillonnage qualité et coaching sans exposition excessive des données.
- Voice-of-Customer : tickets, plaintes, enquêtes, churn, abandons et feedback agrégés avec privacy.
- Product Feedback → Roadmap : signaux pondérés, déduplication, impact et décision humaine.
- Release Impact Monitoring : comparaison avant/après sur succès paiements, crashs, fraude, conversion, support et latence.
- Digital Experience Monitoring : démarrage, latence écran/API, crash, réseau, device/version/pays avec minimisation.
- API Consumer Health : quotas, latence, erreurs, webhooks, versions, certificats et dépréciations.
- Automated Executive Briefing : revenus, volumes, liquidité, fraude, incidents, partenaires, support et anomalies, avec liens vers preuves.
- Anomaly-to-Action : anomalie → dossier → owner → SLA → actions → clôture et preuve.
- Operational Digital Twin : simulation isolée sans side effects financiers.
- War Room MANSA Control : timeline, rôles, décisions, actions, communications, preuves et post-mortem.
- Operational Maturity Score : score explicable par service/pays couvrant finance, sécurité, résilience, conformité, support et exploitation ; jamais substitut à un contrôle réglementaire.

## 12. Gouvernance d’entreprise
- Procurement : demande, budget, sourcing, approbation, PO, réception, facture, paiement et vendor risk.
- Asset Management interne : matériel, licences, logiciels, données/actifs critiques, owner et cycle de vie.
- Workforce/Organisation : équipe, rôle, manager, pays, centre de coût ; provisioning/deprovisioning relié IAM.
- Change Management : impact, risque, approbation, fenêtre, rollback et evidence.
- Document Management : classification, version, owner, accès, signature/approbation, expiration et archivage.
- Board Decision Register : décisions, quorum/approbations selon gouvernance, actions et suivi.
- Conflict-of-Interest Register : déclaration, revue, mitigation, récusation et accès restreint.
- Brand Governance : assets officiels, versions, usages, campagnes et approbations.
- Intellectual Property Register : marques, domaines, logiciels, designs, licences, échéances et owners.
- Public Transparency Reporting : uniquement données agrégées approuvées, contrôles confidentialité et validation juridique.
- Regulator/Auditor Portal optionnel : accès temporaire, scope minimal, watermark/export controls et audit complet ; ne remplace aucune procédure officielle.

## 13. MANSA Control — cockpit obligatoire
MANSA Control expose selon permissions : Financial Control Tower ; graphes d’identité/fonds ; files fraude/AML ; simulations shadow ; reconciliation ; leakage/overbilling ; litiges commissions ; partenaires et scorecards ; privacy/data sharing/JIT ; cyber posture ; AI governance ; fleet/hardware ; carte d’impact géographique ; country emergency ; coûts/FinOps/budgets ; procurement/assets ; support/VoC ; release impact/DEX ; API health ; War Room ; Operational Calendar ; documents/décisions/conflits ; architecture/dependencies/debt/deprecations ; maturity/readiness. Toute action sensible affiche motif, portée, impact, approbateurs, expiration et preuve.

## 14. Modèle minimal commun
Entités conceptuelles : GovernanceCapability, CapabilityOwner, PolicyVersion, Control, ControlEvidence, ApprovalRequest, AccessGrant, Purpose, Case, CaseEvent, RiskSignal, RelationshipEdge, FinancialPosition, ReconciliationRun, ExceptionItem, SimulationRun, PartnerProfile, PartnerCertification, Contract, Quote, Invoice, CostAllocation, DataAsset, DataSharingGrant, SecurityFinding, MachineIdentity, CryptoAsset, AiEvaluation, DeviceAsset, CustodyEvent, CountryScenario, EmergencyMode, DependencyEdge, MetricDefinition, HistoricalSnapshot, ProcurementRequest, CorporateAsset, WorkforceAssignment, ChangeRequest, BoardDecision, ConflictDisclosure, OperationalCalendarEvent, MaturityAssessment. Toutes portent tenant/legalEntity/country lorsque pertinent, timestamps fiables, version, provenance et audit correlation id.

## 15. Critères d’acceptation globaux
1. Aucun flux financier ne contourne Ledger, idempotence, limites et réconciliation.
2. Aucune action privilégiée critique n’est possible sans identité forte, policy check et preuve ; maker-checker lorsque classée sensible.
3. Les simulations/shadow/digital twin ne peuvent produire d’effet financier réel.
4. Les accès data sont limités par tenant, rôle, attributs, finalité et durée.
5. Chaque capacité possède owner, runbook, SLO/alertes et tests de reprise adaptés.
6. Les preuves critiques sont intègres, horodatées, recherchables et soumises à rétention.
7. Les capacités pays/partenaires sont feature/capability-flagged ; aucune disponibilité réglementaire ou contractuelle n’est inventée.
8. Toute correction financière est une nouvelle écriture auditable, jamais une modification silencieuse de l’historique.
9. MANSA Control permet observation, triage et gouvernance sans donner des privilèges universels à un opérateur.
10. Production readiness exige tests E2E, sécurité, résilience, performance, privacy, reconciliation et rollback avec preuves.

## 16. Cartographie vers les référentiels existants
Ce document doit être lu avec 82 Référentiel final, 83 Production Readiness, 84 Matrice opérationnelle, 85 Partner/Commissions/Settlement/Reconciliation, 86 Infrastructure/Exploitation/Gouvernance et les domaines canoniques sous docs/. Les implémentations doivent enrichir les domaines propriétaires plutôt que dupliquer modèles et règles.
