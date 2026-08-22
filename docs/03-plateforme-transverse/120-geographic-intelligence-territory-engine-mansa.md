# MANSA Geographic Intelligence & Territory Engine — canonique

## Statut et objectif

Ce document est la spécification canonique du moteur géographique, territorial et de contexte spatial de MANSA. Il complète les documents existants sans les remplacer. Toute exigence de sécurité, privacy, ledger, settlement, pricing, fraude, IAM, observabilité, résilience, multi-pays, MANSA Control et gouvernance déjà définie ailleurs reste applicable.

Objectif : permettre à MANSA d’exploiter une géographie mondiale, versionnée, configurable et non codée spécifiquement pour un pays, tout en reliant cette géographie aux utilisateurs, commerces, agents, TPE, DAB, transactions, liquidité, coûts, revenus, fraude, incidents, infrastructure, partenaires, expansion et opérations.

## 1. Principes non négociables

- Aucun niveau territorial n’est hardcodé dans les apps.
- Le Mali peut utiliser région/cercle/commune/quartier/village, tandis qu’un autre pays peut utiliser État/province/comté/district sans modification du code métier.
- Les localisations individuelles précises sont des données très sensibles ; leur accès dépend d’un motif autorisé, d’un rôle, d’une finalité et d’un niveau de précision minimal nécessaire.
- Les rapports publics sont agrégés/anonymisés et appliquent des seuils minimums et protections contre la réidentification.
- Les modifications de frontières, noms, fusions et scissions sont versionnées dans le temps afin que les rapports historiques restent reproductibles.
- Une recommandation géographique ou un score ne peut jamais, à lui seul, déclencher une action financière sensible ou discriminatoire.
- MANSA Control est la surface d’administration, supervision et investigation ; les apps consomment uniquement des capacités autorisées.

## 2. Modèle territorial générique

### 2.1 Entités principales

`TerritoryType`
- id, code, label, countryScope, hierarchyLevelHint, isAdministrative, isCustom, allowedParentTypes, geometryRequirement, validFrom, validTo.

`Territory`
- id, typeId, parentId, countryCode, officialCode, canonicalName, localizedNames, aliases, geometry, centroid, boundingBox, populationReference, sourceId, sourceVersion, validFrom, validTo, status.

`TerritoryRelation`
- sourceTerritoryId, targetTerritoryId, relationType (`PARENT_OF`, `SUCCESSOR_OF`, `MERGED_INTO`, `SPLIT_FROM`, `OVERLAPS`, `SERVICE_AREA`, `CUSTOM_GROUP`), validFrom, validTo.

`GeoSource`
- id, authority/provider, license, sourceUrlRef, importDate, version, confidence, checksum, reviewStatus.

`LocationPoint`
- id, subjectType, subjectId, latitude, longitude, accuracyMeters, sourceType, capturedAt, expiresAt, legalBasisOrPurpose, precisionClass, consentRef optional, retentionClass.

`GeoFence`
- id, name, ownerType, ownerId, geometry, radius optional, purpose, priority, activeFrom, activeTo, ruleSetId.

### 2.2 Types de territoires supportés

Pays, macro-région/zone, région, État, province, district, département, cercle, comté, préfecture, sous-préfecture, territoire, ville, agglomération, commune/municipalité, arrondissement, secteur, quartier, sous-quartier, village, hameau/localité, rue/avenue/boulevard/axe, zone commerciale, zone industrielle, zone de livraison, corridor routier, marché, campus, aéroport, gare, centre commercial, zone touristique, bâtiment/site, rayon autour d’un point et polygone MANSA personnalisé.

## 3. Historique et versioning géographique

Chaque import ou modification produit une nouvelle version. Aucun rapport historique ne doit être recalculé avec des frontières futures sans indication explicite.

Workflow : `DRAFT_IMPORT -> VALIDATION -> APPROVED -> EFFECTIVE -> SUPERSEDED/RETIRED`.

Toute fusion/scission/renommage conserve les liens de succession. Les données historiques restent reliées au territoire valable au moment des faits et peuvent être remappées vers la géographie actuelle uniquement dans une vue analytique explicitement marquée.

## 4. Vues MANSA Control

### Geographic Overview
Carte mondiale/pays avec volumes, utilisateurs actifs, commerces, agents, TPE/DAB, transactions, revenus, commissions, incidents, disponibilité, fraude agrégée et liquidité.

### Cluster Map
Clustering dynamique avec seuil de zoom, métriques agrégées, temps réel lorsque pertinent et protections de confidentialité.

### Entity Map
Commerces, agents, TPE, DAB, agences, sites, partenaires, incidents et équipements selon permission.

### Individual Location
Accès restreint aux cas autorisés. Journal obligatoire : qui, quand, pourquoi, objet consulté, précision, appareil/session et durée de consultation.

### Territorial Report Builder
Rapports mensuels, trimestriels, annuels ou personnalisés ; comparaisons territoire/territoire et année/année ; cartes, tableaux, graphiques ; exports PDF/XLSX/CSV selon permission ; séparation `INTERNAL`, `PARTNER`, `PUBLIC_AGGREGATED`.

## 5. KPI territoriaux

Utilisateurs inscrits, actifs, nouveaux, croissance, taux d’activité, commerçants, agents, TPE, DAB, transactions, volumes, revenus MANSA, commissions, abonnements, produits utilisés, incidents, fraude agrégée, cash disponible, disponibilité réseau, coût technique estimé, coût partenaire, marge, support, délais de settlement et rapprochements non résolus.

Chaque KPI porte : définition certifiée, formule, propriétaire, source, fraîcheur, version, granularité, confidentialité et qualité.

## 6. Cash Forecasting géographique

Le moteur estime besoins et excédents de liquidité par zone, agent, point de service et période.

Entrées : historique cash-in/cash-out, saisonnalité, jour de paie, marchés, événements, calendrier local, pannes, disponibilité partenaires, capacité agent, limites, météo uniquement si une source autorisée est intégrée.

Sorties : forecast, intervalle d’incertitude, risque de rupture, recommandations de rééquilibrage et alertes.

Aucune instruction de transport de fonds ou mouvement financier n’est exécutée automatiquement sans workflow d’autorisation approprié.

États : `NORMAL`, `WATCH`, `AT_RISK`, `SHORTAGE_EXPECTED`, `EXCESS_EXPECTED`, `CRITICAL`.

## 7. Disaster Geographic Impact

Lors d’un incident majeur, MANSA doit identifier les territoires, utilisateurs, agents, TPE, DAB, commerces, partenaires, services et infrastructures potentiellement affectés.

Objets : `GeoIncident`, `ImpactZone`, `AffectedAsset`, `AffectedPopulationAggregate`, `MitigationAction`.

Workflow : `DETECTED -> VALIDATED -> IMPACT_ASSESSED -> RESPONSE_ACTIVE -> RECOVERY -> CLOSED -> POSTMORTEM`.

Le moteur alimente Crisis Management, War Room, Status Page, notifications, support routing et Business Continuity.

## 8. Country Emergency Mode

Un mode d’urgence pays/territoire peut activer temporairement : désactivation de fonctions, limites renforcées, routage partenaire alternatif, messages prioritaires, règles offline spécifiques, augmentation de capacité, restrictions de cash, gel de certains canaux ou procédures manuelles contrôlées.

Toute activation exige rôle autorisé, justification, durée, portée, maker-checker lorsque requis, audit immuable et plan de retour à la normale.

## 9. Profitability & Cost Maps

Le moteur relie géographie et économie unitaire : revenus, commissions, coût KYC, coût notification, coût IA, coût partenaire, fraude/pertes, support, infrastructure, logistique cartes/TPE et coût opérationnel.

`TerritoryEconomicsSnapshot` contient période, territoire, produit, volume, revenu, coûts, marge, source et niveau de confiance.

Les données sont agrégées ; aucune carte de rentabilité ne doit exposer publiquement un client individuel.

## 10. Country Economics Simulator

Avant lancement pays ou extension régionale : scénarios utilisateurs, volumes, taux d’activité, frais partenaires, fraude, support, cash, acquisition, cartes, TPE, infrastructure, taxes configurables, pricing et marge.

Scénarios `CONSERVATIVE`, `BASE`, `UPSIDE`, `STRESS` avec hypothèses versionnées et auditables. Les résultats sont simulations, jamais engagements financiers automatiques.

## 11. Territorial Operations

MANSA Control permet de gérer zones commerciales, zones agents, zones de livraison, affectations d’équipes, campagnes, objectifs et capacité opérationnelle.

`OperationalTerritoryAssignment` : territoryId, ownerTeamId, role, start/end, capacity, SLA, escalationPath.

Supporte Shift Handover, Follow-the-Sun Operations, Operational Calendar et Global Support Routing.

## 12. Identity Resolution & Relationship Graph

La géographie s’intègre au moteur d’identité sans fusion automatique dangereuse.

`IdentityResolutionCase` agrège signaux autorisés : identité déclarée, téléphone, appareil, compte, adresse, documents, relations entreprise, bénéficiaires et anomalies spatiales. Toute fusion de profils sensibles exige seuil, preuves et validation selon politique.

`RelationshipEdge` relie personne, organisation, représentant légal, employé, mandataire, bénéficiaire, agent, commerçant et household lorsque juridiquement pertinent.

La proximité géographique n’est qu’un signal parmi d’autres, jamais une preuve unique.

## 13. Source of Funds / Source of Wealth & Transaction Purpose

Lorsque requis par la juridiction, le moteur de conformité peut demander source des fonds, source de richesse ou motif d’une transaction.

Les réponses et pièces sont minimisées, chiffrées, soumises à rétention et liées à un `ComplianceCase`. La géographie peut fournir contexte pays/territoire/risque, mais ne doit pas fabriquer une conclusion.

## 14. Risk, Scam & Money Movement Graph

Le graphe de risque relie utilisateur, appareil, carte, compte, bénéficiaire, commerce, agent, IP, transaction et territoire.

Capacités : Money Movement Graph, Scam Intelligence Network, Graph Risk Engine, détection de clusters, mouvements circulaires, comportements multi-comptes, anomalies de distance/vitesse et concentration inhabituelle.

Décisions du Transaction Risk Orchestrator : `ALLOW`, `STEP_UP`, `REVIEW`, `DELAY`, `BLOCK` selon politiques versionnées.

Les règles nouvelles peuvent fonctionner en `SHADOW` avant activation. Fraud Simulation Lab et Policy Simulation testent règles et modèles sur données historiques/synthétiques sans effet financier.

## 15. Session Risk & Continuous Authentication

Le risque est recalculé pendant la session selon contexte appareil, changements de réseau, localisation improbable, action demandée et historique.

Une action sensible peut exiger step-up/passkey/MFA. Le moteur doit éviter les blocages arbitraires fondés uniquement sur localisation.

Behavioral biometrics, si utilisées, restent des signaux prudents et documentés, avec gouvernance de modèle, seuils, faux positifs et voie de recours.

## 16. Offline Risk & Store-and-Forward

Pour TPE/POS/réseau faible : file chiffrée et signée, expiration, anti-replay, idempotency key, montant/risque maximum configurable, horodatage fiable, device identity, reprise déterministe et réconciliation après synchronisation.

`OfflineOperation` : status `QUEUED`, `LOCALLY_VALIDATED`, `SYNCING`, `ACCEPTED`, `REJECTED`, `EXPIRED`, `CONFLICT`, `RECONCILED`.

Conflict Resolution Engine applique des règles déterministes ; aucune opération financière ne doit être dupliquée par synchronisation.

## 17. Financial Control Tower géographique

Vue consolidée par pays/territoire : positions, settlements, liquidité, écarts, suspense, cash agent, intraday reconciliation et anomalies.

Intraday Reconciliation rapproche plusieurs fois par jour ledger, banques, Mobile Money, réseaux, agents et partenaires. Proof-of-Balance/Balance Attestation fournit des contrôles reproductibles reliant soldes présentés et sources financières officielles.

Fee Leakage, Revenue Leakage et Partner Overbilling Detection détectent revenus manquants, règles non appliquées et surfacturation contractuelle, avec création automatique de case sans correction silencieuse.

## 18. Partner, Contract-to-Cash & Sandbox

Partner Onboarding Factory : `PROSPECT -> DUE_DILIGENCE -> CONTRACTING -> CONFIGURATION -> SANDBOX -> CERTIFICATION -> ACTIVE -> SUSPENDED/EXIT`.

Quote-to-Contract : proposition, pricing approuvé, conditions, version, signatures/approbations.

Contract-to-Cash : contrat, consommation, facture, paiement, relance, rapprochement et litiges.

Partner Sandbox Self-Service et Certification/Test Harness valident API, webhooks, idempotence, sécurité, certificats, schémas, erreurs et SLA avant production.

Partner Transparency Portal expose uniquement données propres au partenaire : transactions autorisées, commissions, settlements, SLA, incidents, factures et preuves.

## 19. Data Sharing & Purpose-Based Access

Chaque accès sensible doit être évalué selon identité, rôle, attributs et finalité.

`AccessDecision` : principal, resource, action, purpose, scope, territory, precision, policyVersion, decision, expiry, evidence.

Just-in-Time Data Access est temporaire et révocable. Sensitive Action Recording peut capturer des preuves supplémentaires pour actions administratives critiques.

Data Sharing Control Center inventorie données partagées, partenaire, finalité, pays source/destination, champs, base applicable, rétention, contrat et kill switch.

## 20. Privacy, DLP & Data Discovery

Data Discovery/Classification détecte données `PUBLIC`, `INTERNAL`, `CONFIDENTIAL`, `FINANCIAL`, `SENSITIVE`, `HIGHLY_RESTRICTED`.

DLP applique règles sur exports, API, stockage, clipboard/attachments lorsqu’applicable aux surfaces internes, sans empêcher les exports légalement autorisés.

Privacy Risk Scoring évalue nouveaux traitements, précision géographique, volume, durée, destinataires et automatisation. Les décisions à risque élevé sont soumises à revue humaine adaptée.

## 21. Security Platform

Attack Surface Management, Threat Intelligence, Secrets Exposure Detection, Security Baselines par actif, Machine Identity Management, Cryptographic Inventory, Crypto-Agility, immutable audit archive, backup integrity verification et Purple-Team testing sont reliés aux actifs et territoires.

Remote Attestation est activée uniquement sur plateformes compatibles et ne remplace pas les autres contrôles.

Hardware Inventory & Chain of Custody suit TPE, tablettes, scanners, équipements critiques, propriétaire, site, état, transfert, perte, révocation et destruction.

## 22. AI/Jini Governance

AI Red-Team Jini couvre prompt injection, exfiltration, contournement de permissions et actions non autorisées.

AI Action Firewall interdit à Jini toute action dépassant permissions, limites, politiques et validations humaines.

Human Approval Gateway est obligatoire pour actions sensibles définies par politique.

AI Evidence/Traceability journalise modèle/version, outils, politiques, résultat et approbateur sans conserver inutilement des données sensibles.

AI Vendor Routing choisit fournisseur/modèle selon capacité, pays, confidentialité, disponibilité et coût. AI Quality Evaluation exécute des suites de tests avant rollout.

## 23. Model Governance fraude/AML

Chaque modèle possède owner, version, dataset/provenance, métriques, seuils, tests de dérive, biais, faux positifs, rollback et date de revue.

Aucun modèle n’est promu directement en production sans évaluation, shadow mode ou approbation prévue.

## 24. Data Product Marketplace & Metric Certification

Les datasets internes certifiés exposent définition, owner, lineage, qualité, fréquence, restrictions, zones couvertes et consommateurs autorisés.

Un KPI `CERTIFIED` doit avoir formule, sources, tests et propriétaire. Les rapports de direction, board et partenaires doivent pointer vers ces métriques certifiées.

Data Provenance permet de retrouver l’origine de chaque chiffre important.

## 25. Operational Digital Twin

Le Digital Twin simule incidents, changement de partenaire, nouvelles limites, croissance de volume, saturation, rupture cash, panne régionale, variation de coûts et ouverture pays.

Il consomme données synthétiques ou snapshots contrôlés, jamais des données personnelles brutes inutilement.

## 26. Automated Executive Briefing & Anomaly-to-Action

Un briefing direction quotidien/temps réel peut résumer utilisateurs, volumes, revenus, marge, fraude, liquidité, incidents, coûts, partenaires et territoires.

Anomaly-to-Action transforme une anomalie validée en case/ticket, assigne owner/SLA et suit sa résolution. Aucune anomalie ne déclenche silencieusement une écriture ledger.

## 27. War Room et crise

MANSA Control fournit War Room avec timeline, incidents, territoires touchés, systèmes, partenaires, décisions, owners, actions, communications, preuves et statut de récupération.

Shift handover et follow-the-sun permettent transmission entre équipes sans perte de contexte.

## 28. Enterprise Search & Command Palette

Recherche transverse autorisée sur territoires, organisations, partenaires, incidents, transactions masquées, documents, contrats et cases. Les résultats respectent strictement permissions et finalité.

Command Palette permet navigation/actions rapides autorisées ; jamais de bypass RBAC/ABAC/maker-checker.

## 29. Control Personalization

Dashboards par rôle : Direction, Finance, Risk, Security, Ops, Support, Partner Manager, Country Manager, Data et Audit. Les widgets ne donnent jamais plus de droits que les politiques sous-jacentes.

## 30. FinOps, coûts et capacité

FinOps fournisseurs suit coût réel cloud, KYC, SMS, IA, cartes, TPE, stockage, logs et APIs par produit/pays/territoire.

Data Cost Attribution et Service Cost per Transaction permettent allocation des coûts. Capacity & Demand Forecasting projette utilisateurs, transactions, support, cash, stockage, compute et partenaires.

Les alertes de dérive créent un dossier avec owner et seuils configurables.

## 31. Procurement, assets et workforce

Procurement : demande, approbation, devis, fournisseur, bon de commande, facture, réception et rapprochement.

Asset Management : équipements, licences, téléphones, laptops, TPE, cartes de test, owners, sites, état et cycle de vie.

Workforce/Organization : équipe, rôle, manager, cost center, pays, site et rattachement aux permissions. Les changements RH déclenchent revues d’accès.

## 32. Change Management & Release Impact

Tout changement majeur de pricing, risque, produit, architecture, territoire ou partenaire porte owner, impact, dépendances, approbation, date d’effet, rollback et communication.

Release Impact Monitoring compare avant/après : crash, latence, fraude, paiement échoué, conversion, support et coûts par version/pays/territoire.

Architecture Fitness Functions empêchent automatiquement certaines violations structurantes. Technical Debt Register et Deprecation Center maintiennent dette, owner, criticité, échéance et plan de retrait.

## 33. Voice of Customer, support et routing

Voice-of-Customer agrège tickets, plaintes, enquêtes, abandons et signaux produit. Product Feedback -> Roadmap crée des thèmes quantifiés mais ne remplace pas arbitrage humain.

Support Workforce Management prévoit charge, langues, compétences, horaires et SLA. Quality Assurance Support échantillonne tickets/appels selon politique et privacy.

Global Support Routing utilise pays, langue, produit, criticité et compétence, sans exposer plus de géographie que nécessaire.

## 34. Partner Performance & Negotiation Intelligence

Scorecards partenaires : disponibilité, coût, taux de succès, fraude, incidents, SLA, reconciliation breaks, délais et qualité support.

Negotiation Intelligence prépare données historiques de volume/coût/SLA pour renégociation ; aucune IA ne signe ou engage MANSA seule.

## 35. Market Intelligence et simulations produit

Market/Competitive Intelligence conserve source, date, fiabilité et contexte. Product Economics Simulator teste pricing, cashback, commissions, coûts et adoption.

Scenario Finance Direction simule variation fournisseur, croissance volume, hausse fraude, panne, FX et coûts cloud.

## 36. Corporate Treasury et budgets

Corporate Treasury interne est strictement séparée des fonds clients/partenaires. Budget & Cost Center Control suit budgets par équipe/pays/service et alertes de dépassement.

## 37. Gouvernance entreprise

Board Decision Register, Conflict-of-Interest Register, Business Relationship Register, Intellectual Property Register, Brand Governance et Document Management sont versionnés, avec owner, accès, rétention et preuves.

Domain/App Impersonation Monitoring suit domaines/apps ressemblant à MANSA et crée incidents Trust & Safety.

## 38. Localization Operations

Les traductions et contenus locaux suivent workflow rédaction -> validation métier -> validation juridique lorsque requise -> publication -> versioning. Les textes réglementaires critiques ne sont jamais auto-traduits et publiés sans validation.

## 39. Public Transparency Reporting

MANSA peut publier des données agrégées de disponibilité, impact territorial, adoption ou sécurité lorsque décidé et légalement permis. Seuils minimaux, suppression de petites cellules, anonymisation et revue préalable obligatoires.

## 40. Historical Snapshot Platform

Permet de reconstruire l’état de MANSA à une date : produits actifs, pricing, partenaires, territoires, configuration, KPI, contrats, architecture et capacités.

Les snapshots sont signés/versionnés et reliés aux sources de vérité.

## 41. Long-Term Preservation & Corporate Memory

Les preuves, contrats, décisions et rapports soumis à conservation longue doivent rester lisibles malgré changements de format.

Corporate Memory conserve le contexte et la justification des décisions majeures avec liens vers preuves, owner et date.

## 42. Sunset Governance

Tout service, API, partenaire, fonctionnalité, territoire custom ou composant a un owner et un statut de cycle de vie.

États : `PROPOSED`, `ACTIVE`, `DEPRECATED`, `READ_ONLY`, `SUNSET_SCHEDULED`, `RETIRED`.

Retrait : analyse dépendances, communication, migration, export, révocation accès/secrets, destruction/archivage sécurisé et validation finale.

## 43. Operational Maturity Score

Score par pays/service/territoire sur sécurité, finance, support, conformité, résilience, data, partenaires, coûts, incidents et qualité.

Le score sert à readiness/go-no-go et priorisation, jamais à masquer un contrôle bloquant.

## 44. Observabilité

Métriques minimales : query latency, tile/cluster latency, geocode success, stale territory source, location precision distribution, privacy access events, forecast error, cash shortage alerts, geo incident coverage, partner SLA by territory, unreconciled amount by territory, cost/margin by territory, model drift, offline queue age, device fleet health, data quality failures.

Logs structurés avec correlationId, tenant, service, policyVersion et territoire agrégé lorsque nécessaire ; aucune donnée de localisation précise inutile dans les logs.

## 45. API et événements

Exemples :
- `GET /territories/{id}`
- `GET /territories/{id}/children`
- `POST /territories/query`
- `POST /geofences`
- `POST /territorial-reports`
- `POST /geo-incidents`
- `POST /cash-forecasts/run`
- `GET /territory-economics/{id}`

Événements : `territory.version.published`, `location.risk.changed`, `cash.shortage.predicted`, `geo.incident.detected`, `geo.incident.impact.updated`, `country.emergency.enabled`, `country.emergency.disabled`, `territory.economics.updated`, `device.location.changed`, `partner.sla.territory.degraded`.

Tous les endpoints supportent authn/authz, idempotence lorsque nécessaire, pagination, rate limits, audit, versioning et minimisation.

## 46. Permissions

Rôles de référence : `GEO_VIEWER`, `GEO_ANALYST`, `COUNTRY_MANAGER`, `OPS_GEO`, `RISK_ANALYST`, `SECURITY_ANALYST`, `FINANCE_GEO`, `DATA_STEWARD`, `GEO_ADMIN`, `AUDITOR`.

ABAC : pays, territoire, organisation, finalité, classification, précision, heure, appareil, dossier actif.

Actions sensibles : consultation localisation individuelle, export détaillé, modification géofence/règle, emergency mode, publication référentiel, accès preuves, override manuel. Elles peuvent imposer step-up, maker-checker et justification.

## 47. Rétention et privacy

- Les positions temps réel ont une rétention minimale nécessaire au service.
- Les analytics privilégient agrégation et pseudonymisation.
- Les demandes d’accès/export/suppression suivent Data Subject Request Workflow et obligations de conservation.
- Legal Hold peut suspendre une suppression lorsque juridiquement requis.
- Cross-Border Data Transfer Register et Data Residency Router s’appliquent aux données géographiques selon pays.

## 48. Tests d’acceptation

Couvrir au minimum : hiérarchies différentes selon pays ; territoire sans niveau intermédiaire ; fusion/scission ; requête historique ; import source officielle ; source contradictoire ; polygone custom ; rayon ; heatmap ; cluster ; seuil anonymisation ; permission insuffisante ; purpose-based access refusé ; audit localisation individuelle ; cash forecast normal/rupture ; incident géographique ; emergency mode avec approbation ; rollback emergency ; offline TPE ; replay attack ; conflit sync ; double transaction ; modèle fraude shadow ; drift modèle ; partner SLA local ; coût/marge territoire ; report public vs interne ; country simulator ; Digital Twin ; War Room ; Jini action bloquée par AI firewall ; export DLP ; JIT access expiré ; device revoked ; source geo stale ; grande volumétrie ; reprise après panne.

## 49. Critères de qualité

- Aucun niveau administratif figé en code métier.
- Aucun accès individuel précis sans politique et audit.
- Aucun rapport public permettant réidentification raisonnable.
- Aucune opération financière dupliquée à cause d’un traitement spatial/offline.
- Toute donnée géographique critique a source, version et date.
- Toute décision automatisée sensible est explicable par règles/modèles versionnés et soumise aux garde-fous requis.
- Toute expansion pays est simulable et soumise à readiness avant activation.
- MANSA Control fournit visibilité, alertes, work queues, owners, SLA et preuves.

## 50. Intégrations canoniques

Ce moteur doit être relié sans duplication aux domaines existants : Ledger ; Pricing & Commission ; Settlement/Reconciliation ; Fraud/Risk ; IAM ; Data Governance/Lineage/Analytics ; Notification ; Partner Management ; Security & Trust ; Device/Fleet ; Agents ; Commerce ; TPE/DAB ; Support ; Crisis Management ; Enterprise Architecture Registry ; Country Configuration ; Product Catalog ; Entitlements ; FinOps ; Audit/Evidence.

Lorsqu’un domaine existe déjà dans un document canonique, ce document n’en redéfinit pas la source de vérité : il définit uniquement son interface géographique et ses invariants d’intégration.
