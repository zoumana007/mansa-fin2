# MANSA — Advanced Controls canonique

Statut: exigences produit/architecture. Ce document complète les canons existants sans les remplacer ni les affaiblir. Toute capacité réglementée reste conditionnée au pays, à l’entité légale, aux licences et partenaires réellement habilités.

## 1. Identité, conformité et risque
- Identity Resolution Engine: rapprochement probabiliste/déterministe avec preuves, score, provenance, revue humaine et interdiction de fusion automatique risquée.
- Household/Relationship Graph: personnes, entreprises, UBO, mandataires, bénéficiaires, employés et relations versionnées.
- Source of Funds / Source of Wealth lorsque requis; Transaction Purpose Engine; justificatifs, décisions, expiration et case management.
- Behavioral Risk Signals, Session Risk et Continuous Authentication: signaux minimisés, explicables, jamais preuve unique; step-up proportionné.
- Money Movement Graph pour fraude/AML autorisé, avec accès purpose-based et journalisé.
- Fraud Simulation Lab, Rules Shadow Mode et Policy Simulation avant activation; mesure pertes, faux positifs, cohortes et rollback.
- Fraud/AML Model Monitoring: version, dérive, qualité, biais, seuils, champion/challenger et arrêt sûr.

## 2. Contrôles financiers
- Financial Control Tower: positions, ledger, liquidité, settlements, écarts, suspense, réserves et incidents.
- Intraday Reconciliation et Proof-of-Balance avec lineage vers écritures et sources partenaires.
- Fee Leakage, Revenue Leakage et Partner Overbilling Detection; création automatique de cas et récupération auditable.
- Commission Dispute Center: contrat/règle applicable, calcul reproductible, preuve, maker-checker, correction via écritures compensatoires — jamais modification destructrice du ledger.
- Corporate Treasury strictement séparée des fonds clients; budgets/centres de coûts et scénarios financiers Direction.
- Service Cost per Transaction, Data Cost Attribution et FinOps fournisseurs.

## 3. Partenaires et B2B
- Quote-to-Contract puis Contract-to-Cash: devis, pricing approuvé, contrat versionné, activation, usage, facture, paiement, relance, rapprochement.
- Partner Onboarding Factory: due diligence, contrat, SLA, capacités pays, secrets/certificats, tests et go-live.
- Certification/Test Harness et Partner Sandbox isolée; données synthétiques par défaut.
- Partner Transparency Portal: transactions, commissions, settlements, SLA, factures et incidents du seul partenaire.
- Partner Performance Scorecards, Negotiation Intelligence et Business Relationship Register.
- Data Sharing Control Center: finalité, catégories de données, base/contrat, destinataire, rétention, pays, coupure et audit.
- API Consumer Health: versions, quotas, erreurs, latence, webhooks et dépréciations.

## 4. Privacy et sécurité avancées
- Purpose-Based Access Control au-dessus RBAC/ABAC; Just-in-Time Data Access à durée limitée et justification.
- Sensitive Action Recording selon nécessité/proportionnalité; masquage des secrets et données non nécessaires.
- Privacy Risk Scoring, Data Discovery/Classification et DLP pour exports/copie/transferts à risque.
- Secrets Exposure Detection CI/CD, logs, tickets et artefacts; rotation/révocation automatique lorsque possible.
- Attack Surface Management et Threat Intelligence avec provenance/TTL des indicateurs.
- Purple-Team/Adversarial Testing et security baselines par type d’actif.
- Machine Identity Management, Cryptographic Inventory et Crypto-Agility.
- Backup Integrity Verification par restaurations testées; Immutable Audit Archive pour preuves critiques.
- Domain/App Impersonation Monitoring et registre de propriété intellectuelle.

## 5. IA / Jini
- AI Red-Team: prompt injection, exfiltration, confusion tenant, contournement permissions, tool abuse.
- AI Action Firewall: aucune IA ne contourne Ledger, policy engine, RBAC/ABAC, limites, sanctions, maker-checker ou idempotence.
- Human Approval Gateway pour actions sensibles configurées.
- AI Evidence/Traceability: modèle/version, politique, outils, décision et résultat; minimisation des conversations.
- AI Vendor Routing selon pays, disponibilité, coût, confidentialité et capacité; fallback sûr.
- AI Quality Evaluation avec jeux de tests versionnés et seuils bloquants avant release.

## 6. Offline, appareils et cash
- Offline Risk Engine: limites, ancienneté de données, risque appareil/utilisateur/commerce et expiration.
- Conflict Resolution déterministe; aucun last-write-wins aveugle sur argent.
- Store-and-Forward TPE/POS: payload chiffré/signé, nonce, TTL, anti-replay, idempotency key et rapprochement après sync.
- Fleet Management: TPE, tablettes, scanners, téléphones, kiosques; état, version, propriétaire, conformité, remote lock/wipe si supporté.
- Remote Attestation lorsque la plateforme le permet; signal de risque, pas promesse universelle.
- Hardware Inventory & Chain of Custody de réception à destruction.
- Branch/Agency Management et Cash Operations uniquement si MANSA exploite réellement ces activités; double contrôle, écarts et preuves.
- Cash Forecasting géographique.

## 7. Géographie et résilience
- Disaster Geographic Impact: utilisateurs/agents/devices/partenaires/services touchés, sans exposer inutilement la localisation individuelle.
- Country Emergency Mode: changement temporaire, scope précis, double approbation, TTL, communication, rollback et post-review.
- Operational Digital Twin: simulation non transactionnelle de volumes, pannes, partenaires et politiques; aucune écriture financière réelle.
- War Room MANSA Control: timeline immuable, rôles, décisions, communications, tâches, preuves et post-mortem.

## 8. Data et connaissance
- Data Product Marketplace interne: datasets certifiés, owner, qualité, lineage, accès et SLA.
- Metric Certification: définition, formule, source, owner, fréquence et statut CERTIFIED.
- Data Provenance sur rapports jusqu’aux sources autorisées.
- Historical Snapshots reproductibles des configurations, produits, partenaires et KPI.
- Long-Term Digital Preservation: formats pérennes, intégrité, migration et rétention légale.
- Corporate Memory: décisions importantes, contexte, alternatives, approbateurs et liens de preuves.

## 9. Organisation et exploitation
- Procurement: demande, budget, devis, fournisseur, approbation, PO, réception, facture, paiement et rapprochement.
- Asset Management: inventaire, affectation, coût, garantie, licences, maintenance, retour et destruction.
- Workforce/Organisation: équipes, fonctions, managers, centres de coûts; source RH séparée des autorisations effectives.
- Change Management: impact, risque, owner, approbation, fenêtre, communication, rollback et preuve.
- Capacity/Demand Forecasting: utilisateurs, TPS, support, liquidité, devices, stockage et fournisseurs.
- Support Workforce + QA: compétences/langues, files, SLA, prévisions, échantillonnage et coaching avec accès minimisé.
- Voice of Customer et Product Feedback→Roadmap avec déduplication, gravité et preuve.
- Release Impact Monitoring et Digital Experience Monitoring par version/device/pays/réseau.
- Shift Handover et Follow-the-Sun: handoff structuré, ownership explicite, aucun transfert implicite de privilèges.
- Operational Calendar: jours bancaires, cutoffs, settlements, maintenances, obligations et campagnes.

## 10. Gouvernance entreprise
- Product Dependency Graph et Feature Ownership (product/tech/risk/ops).
- Document Management: classification, version, owner, accès, signature si applicable, expiration et archive.
- Board Decision Register et Conflict-of-Interest Register avec accès restreint.
- Brand Governance et Localization Operations avec validation locale/juridique lorsque nécessaire.
- Market/Competitive Intelligence avec source/date/licence; aucune collecte illicite.
- Country Economics et Product Economics Simulators; hypothèses versionnées et scénarios.
- Public Transparency Reporting uniquement agrégé, approuvé et non trompeur.
- Regulator/Auditor Portal optionnel: accès temporaire, scope minimal, watermark/export controls et audit.
- Merchant Financial Statement: période, opening/closing balance, ventes, frais, remboursements, chargebacks, settlements et références de rapprochement.
- Enterprise Search et Command Palette: résultats/action filtrés par autorisation, purpose et tenant; confirmation renforcée pour actions sensibles.
- MANSA Control Personalization: vues par rôle sans modifier les permissions sous-jacentes.
- Automated Executive Briefing: données certifiées, anomalies et liens vers preuves; jamais source comptable primaire.
- Anomaly-to-Action: détection → case → owner → SLA → action → preuve → clôture.
- Sunset Governance, Deprecation Center et Technical Debt Register avec owner/date cible/migration.
- Architecture Fitness Functions CI pour invariants critiques.
- Dependency Change Alerts pour API/certificats/SLA/pricing/EOL fournisseurs.
- Operational Maturity Score par service/pays fondé sur preuves, pas auto-déclaration.

## 11. Modèle de contrôle commun
Toute capacité ci-dessus doit exposer au minimum: `id`, `tenantId/legalEntityId` si applicable, `countryCode`, `status`, `riskLevel`, `owner`, `policyVersion`, `effectiveAt`, `expiresAt`, `createdAt`, `updatedAt`, `createdBy`, `approvedBy`, `evidenceRefs`, `correlationId` et `auditRef` selon pertinence. Les objets sensibles sont chiffrés et les secrets ne sont jamais stockés en clair dans les documents métier.

États communs recommandés: `DRAFT → PENDING_REVIEW → APPROVED → ACTIVE → SUSPENDED/EXPIRED → RETIRED`, avec états d’exception `REJECTED`, `FAILED`, `UNDER_INVESTIGATION`. Les transitions sensibles passent par policy engine et séparation des tâches.

Événements: nom versionné, `eventId`, `occurredAt`, `producer`, `tenant/legalEntity`, `correlationId`, `causationId`, `schemaVersion`, payload minimal. Consumers idempotents, DLQ, retry borné, replay contrôlé et interdiction de rejouer un effet financier sans garde ledger/idempotence.

## 12. MANSA Control
MANSA Control fournit, selon permissions: Control Tower finance; Fraud/Risk Lab; Security/Privacy Center; AI Governance; Device/Fleet; Partner Center; Procurement/Assets; Data Governance; War Room; Enterprise Search; Operational Calendar; Maturity/Readiness. Toute action critique affiche impact, policy applicable, preuves, approbations requises et résultat final. Les dashboards temps réel ne remplacent jamais les sources de vérité.

## 13. Observabilité et audit
Métriques RED/USE, traces distribuées, logs structurés sans secrets, SLO/SLI, alertes actionnables, correlation IDs, horodatage fiable et runbooks. Audit append-only pour décisions, accès sensibles, changements de politiques, approbations et corrections financières. Rétention/configuration par pays et finalité.

## 14. Tests et critères d’acceptation
Chaque domaine exige tests unitaires, intégration, contract, permissions négatives, isolation tenant, idempotence/retry, concurrence, audit, privacy, failure injection et restauration lorsque pertinent. Les contrôles financiers testent invariants double entrée et rapprochement. Offline teste replay/duplication/expiration. IA teste contournement d’autorisations et exfiltration. Partenaires testent sandbox/certification/fallback. Critère global: aucun chemin ne peut créer un effet financier, élargir un accès, exporter une donnée sensible ou activer une capacité pays sans policy/autorisation/audit requis.

## 15. Traçabilité avec les canons existants
Ce document doit être lu avec les canons KYC/KYB/AML, fraude, privacy, RBAC/ABAC, audit, partenaires, architecture financière, settlement/reconciliation, infrastructure/exploitation, matrice globale et production readiness. En cas de conflit, appliquer l’exigence la plus restrictive tant qu’elle reste légalement et techniquement cohérente, puis ouvrir une décision d’architecture plutôt que supprimer silencieusement un contrôle.
