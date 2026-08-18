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

## 16. Card Studio / Card Design Management
Le Card Studio de MANSA Control est la couche d’administration des designs déjà compatibles avec les contraintes d’émission ; il complète le canon `docs/modules/cartes/02-card-catalog-design-acquisition-builder.md` et ne remplace ni le CardProduct, ni l’IssuerProgram, ni les validations fabricant/réseau/émetteur.

Fonctions minimales :
- créer et versionner plusieurs designs `Classic`, `Gold`, `Business`, `Junior`, éditions limitées, campagnes, pays et partenaires ;
- gérer couleurs, dégradés, textures, motifs, artwork, logo, orientation, finition, nom commercial, recto/verso, assets officiels et previews 2D/3D ;
- distinguer strictement `APP_RENDER`, `VIRTUAL_ISSUED_CARD` et `PHYSICAL_MANUFACTURED_CARD` ;
- verrouiller les zones techniques : puce, marques réseau, éléments de sécurité, mentions obligatoires, bandes et safe zones ;
- utiliser des templates fabricant/issuer/réseau versionnés avec bleed, dimensions, formats, résolutions, colorimétrie et contraintes de matière ;
- associer un design à un programme/BIN/issuer via identifiants non sensibles, sans exposer PAN, clés, secrets ou plages BIN complètes non nécessaires.

Workflow canonique : `DRAFT → PREVIEW → ISSUER_COMPLIANCE_REVIEW` lorsque requis → `APPROVED → SCHEDULED → PUBLISHED → RETIRED`. Chaque transition conserve diff, auteur, approbateur, preuves et version. Les changements critiques exigent maker-checker. Les proofs fabricant et validations dimensions/fichiers sont attachés à la version. Le rollback d’un design est prospectif : aucune modification d’asset ou de template ne réécrit une carte déjà commandée ou un snapshot historique.

## 17. Personnalisation utilisateur des cartes
Lorsqu’une offre est éligible, l’app Client peut exposer un `Card Customizer` administré par le Card Studio : `base → couleur → finition → motif/style → texte/initiales → illustration/dessin/upload si autorisé → aperçu recto/verso/3D → prix/supplément → règles → commande`.

Règles non négociables :
- l’utilisateur ne voit que les options autorisées pour `cardOfferId`, pays, plan, segment, âge/KYC, issuer program, réseau, matière et capability effectifs ;
- l’aperçu est instantané mais reste une représentation ; la source de vérité de fabrication est le package approuvé ;
- puce, marques réseau, éléments de sécurité, mentions réglementaires et zones techniques restent non éditables ;
- texte, image, dessin ou upload libre passent par règles de contenu, propriété intellectuelle, antivirus/validation fichier, modération automatique et/ou manuelle selon risque ;
- rejet et reprise sont explicites ; aucune commande n’est envoyée au fabricant tant que la personnalisation requise n’est pas approuvée ;
- la commande conserve un `CardPersonalizationSnapshot` immuable : templateVersion, designVersion, options, artworkFinalHash, fichier fabricant/référence, pricingVersion, entitlementVersion, termsVersion, décision de modération, timestamp ;
- le rendu d’une carte physique personnalisée ne doit jamais être promis comme identique dans Apple Pay/Google Wallet si le programme/token provider ne le permet pas.

## 18. Entitlement & Subscription Engine global
Toute capability commercialisable dans MANSA doit pouvoir être rattachée/détachée d’un plan ou d’un mode d’acquisition sans recoder chaque app tant que la capability technique existe déjà. Ceci s’applique aux cartes et personnalisations, coffres, analytics, Jini, outils Pro, API, rapports, employés, TPE et futures fonctionnalités.

Modes conceptuels minimum : `FREE`, `PLAN_REQUIRED`, `ONE_TIME_PURCHASE`, `POINTS`, `FREE_OR_PAID`, `INCLUDED_QUOTA`, `USAGE_BASED`, `PROMOTION`, `INVITATION`, `CUSTOM_CONTRACT`, `UNAVAILABLE`. Les implémentations peuvent utiliser des noms techniques différents, mais aucune logique équivalente ne doit être hardcodée dans les clients.

Chaque entitlement est versionné et scoped par produit/capability, pays, entité légale/tenant si pertinent, segment, plan, dates, campagne, quota, canal, device class si justifié et règles de conformité. Il peut être modifié depuis MANSA Control sous RBAC/ABAC et workflow d’approbation adapté.

Séparation obligatoire :
- `Capability Engine` : la fonction existe-t-elle et est-elle opérationnellement/légalement autorisée ?
- `Entitlement Engine` : cet acteur y a-t-il droit et à quelles conditions commerciales ?
- `Pricing & Commission Engine` : quel prix/frais/commission s’applique ?
- `Subscription/Billing` : quel abonnement est actif, son cycle, renouvellement, grâce, expiration et facturation ?

Une capability techniquement `ON` peut rester inaccessible faute d’entitlement. Un entitlement actif ne peut jamais contourner capability, legal gate, partner gate, sanctions, risque ou indisponibilité fournisseur.

UX requise : afficher avant confirmation `Inclus`, `Disponible avec Premium`, `Débloquer pour X FCFA`, `Utiliser X MansaPoints`, `Quota restant`, `Indisponible dans votre pays` ou équivalent exact. Upgrade/downgrade, changement de plan, prorata si le modèle le prévoit, renouvellement, grâce, expiration, annulation, remboursement lorsqu’applicable et droits déjà consommés/acquis doivent avoir des règles explicites. Les quotes, entitlements et prix réellement utilisés sont snapshotés/versionnés pour l’historique.

## 19. Propagation quasi immédiate des changements Admin
Tout changement publié depuis MANSA Control concernant `ON/OFF`, visibilité, capability, entitlement, plan, prix, quota, pays, segment, campagne, disponibilité ou option de personnalisation doit être propagé sans redéploiement lorsque le client sait déjà rendre cette capacité.

Architecture cible : configuration distante/versionnée + cache serveur/client contrôlé + `ETag/configVersion` + invalidation événementielle/push + refresh forcé + TTL + last-known-safe config + fallback sûr. Flux : `Admin publish → immutable config version → global event → authoritative backend apply → cache invalidation → client/web/portal refresh → effective state telemetry`.

Les désactivations critiques et kill switches utilisent une voie prioritaire. Les SLO doivent distinguer :
- `admin_publish_to_backend_effective` ;
- `backend_effective_to_cache_invalidated` ;
- `cache_invalidated_to_client_refresh` ;
- `end_to_end_propagation`.

Les changements normaux visent quelques secondes selon architecture et SLO. Les opérations sensibles sont toujours revérifiées côté serveur : une ancienne app, un deep link ou un cache obsolète ne peut pas recréer un droit supprimé.

Offline : un appareil peut afficher un état local prudent, mais ne peut pas exécuter online une opération sensible avec une ancienne configuration. À la reconnexion ou avant effet financier, le serveur réévalue capability + entitlement + pricing + legal/partner gates. Les capacités autorisées offline doivent être explicitement listées, bornées et expirables.

## 20. Contrôles utilisateur immédiats et état autoritatif
Les actions personnelles de sécurité/contrôle doivent être appliquées immédiatement côté serveur dès acceptation de la requête et selon la sémantique réelle du provider. Cas à couvrir lorsqu’ils existent : geler/dégeler carte, paiements en ligne, sans contact, retraits ATM, paiements internationaux, merchant/category controls, révocation/suspension d’autorisation ou mandat lorsque juridiquement possible, blocage temporaire de bénéficiaire si prévu, révocation session/appareil, retrait d’un consentement facultatif et restrictions d’actions Jini.

Flux : `user action → auth/step-up selon risque → idempotent request → authoritative MANSA state → provider/issuer call si requis → provider result → authorization enforcement → event/audit/notification → UI refresh`.

Lorsque l’effet réel dépend de l’émetteur/processeur, MANSA ne doit pas afficher un état réseau définitivement `ACTIVE/FROZEN` avant confirmation externe. Utiliser `REQUESTED`, `PENDING`, `ACTIVE`, `FAILED` ou équivalents. Un contrôle purement MANSA peut devenir `ACTIVE` dès commit autoritatif local réussi.

Server-side enforcement : ancienne app, autre appareil, deep link, appel API direct, Jini, POS/TPE ou cache ancien ne peuvent contourner un gel/blocage. Tous les points d’autorisation concernés consultent l’état autoritatif ou une projection à invalidation prioritaire.

Unfreeze/réactivation doit être aussi rapide, avec authentification/risk checks proportionnés et confirmation provider si nécessaire. Aucun délai arbitraire silencieux ; cooldown/risk hold uniquement s’il est justifié, configurable et visible.

## 21. Concurrence, événements, notifications et observabilité
Race condition `freeze` versus autorisation : horodatage serveur fiable, sequence/order, idempotency key, transaction/locking ou mécanisme équivalent, état provider et audit doivent permettre d’établir ce qui a été accepté avant/après. Un gel ne promet jamais d’annuler rétroactivement une autorisation/capture déjà finalisée ; l’UX doit l’expliquer.

Événements minimum versionnés : `card.freeze.requested`, `card.freeze.activated`, `card.freeze.failed`, `card.unfreeze.requested`, `card.unfreeze.activated`, `card.unfreeze.failed`, `user.control.changed`, `entitlement.changed`, `subscription.changed`, `pricing.config.published`, `capability.config.published`, `card.design.published`, `card.personalization.ordered`. Chaque événement porte correlation/causation, actor, scope, config/policy version et timestamp.

Audit immuable : acteur, ancienne/nouvelle valeur, scope, pays/tenant, timestamp, device/session lorsque permis, raison, approbation, config version, provider result et evidence refs.

Notifications : confirmation immédiate des changements critiques par push/in-app et éventuellement email/SMS selon politique/préférences/anti-spam. Aucune notification ne contient PAN complet, CVV, PIN ou secret. Le journal de sécurité doit rendre les changements de gel/dégel et contrôles sensibles consultables.

SLO/alertes : mesurer `user_control_request_to_authoritative_state`, `authoritative_state_to_provider_state`, `admin_publish_to_effective`, divergence MANSA/provider, caches stale, entitlement incohérent, contrôle affiché actif mais non effectif, taux d’échec et propagation dépassant seuil. MANSA Control expose ces états critiques sans confondre télémétrie et source de vérité.

## 22. Sécurité et tests d’acceptation complémentaires
Sécurité : step-up auth proportionné pour actions sensibles, anti-CSRF sur web, device/session binding lorsque pertinent, rate limiting, idempotence, anti-replay, RBAC/ABAC Admin, maker-checker pour changements globaux critiques, chiffrement, secretless remote config, least privilege, tenant isolation et aucun secret monétique dans les payloads de configuration.

Tests obligatoires complémentaires : Card Studio draft/publish/retire ; safe zones physiques ; versioning design ; personnalisation Free ; couleur/finitions Premium ; Admin déplace une option Premium → Free et propagation rapide ; achat unitaire ; quota ; points ; promotion expirée ; downgrade plan ; capability OFF malgré entitlement ; entitlement absent malgré capability ON ; changement pricing avec snapshot historique ; Admin ON→OFF ; kill switch ; app ancienne ; cache stale ; offline/reconnect ; freeze carte ; paiement juste après freeze ; autre appareil tente paiement ; API directe ; Jini tente action ; provider freeze pending/failure ; unfreeze ; double tap/idempotence ; race authorization/freeze ; transaction déjà autorisée avant freeze ; retrait consentement ; session revoke ; audit/events ; mesure SLO de propagation.

Critère final : aucune fonctionnalité commercialisable ne doit exiger une règle tarifaire hardcodée ; aucune désactivation Admin ou utilisateur ne doit dépendre d’un simple rafraîchissement UI pour être réellement enforceable ; aucune personnalisation ne doit contourner contraintes d’émission, droits, modération, pricing, entitlement, audit ou snapshot historique.

## 23. Contrat de décision et ordre de précédence
Les surfaces MANSA ne doivent pas recomposer localement une décision d’accès. Le backend expose une décision structurée, versionnée et explicable avec au minimum : `capabilityDecision`, `legalDecision`, `partnerDecision`, `riskDecision`, `entitlementDecision`, `pricingDecision`, `quotaDecision`, `effectiveConfigVersion`, `reasonCode`, `evaluatedAt` et `expiresAt/refreshAfter` lorsque pertinent.

Ordre de précédence non négociable : `LEGAL/REGULATORY BLOCK` ou `SECURITY/RISK BLOCK` → `PARTNER/PROVIDER CAPABILITY` → `MANSA CAPABILITY` → `USER SECURITY CONTROL` → `ENTITLEMENT` → `QUOTA` → `PRICING/COMMERCIAL TERMS`. Un plan payant, une promotion, des points ou un override marketing ne peuvent jamais contourner un blocage plus prioritaire.

Les `reasonCode` sont stables, localisables côté UX et suffisamment génériques pour ne pas révéler de logique antifraude sensible. Les décisions critiques conservent `policyVersion/configVersion` dans l’audit et, lorsqu’elles influencent une opération historique, dans le snapshot métier concerné.

## 24. Publication atomique des configurations et cohérence inter-moteurs
Une modification Admin qui touche simultanément capability, entitlement, prix, quota, campagne ou option de personnalisation doit pouvoir être publiée comme un `ConfigBundle` atomique/versionné. Le système ne doit pas exposer temporairement `Premium` avec l’ancien prix, une couleur devenue `Free` avec l’ancien entitlement, ou une capability activée avant son legal/partner gate.

Chaque bundle comporte `bundleVersion`, `effectiveAt`, scopes, dépendances, validations, approbations, checksum/hash logique et statut. Avant publication : validation de schéma, validation de références, simulation par pays/plan/segment, vérification de conflits et dry-run. Après publication : activation autoritative, événement unique de bundle, invalidation des projections, puis événements dérivés idempotents si nécessaires.

Le rollback est lui aussi une nouvelle version prospective et atomique ; il ne mutile ni logs ni snapshots historiques. Un kill switch critique peut superséder immédiatement un bundle actif mais doit rester audité, scoped, expirant si temporaire et réconcilié ensuite avec la configuration normale.

## 25. Contrôles utilisateur : précédence, réconciliation provider et sûreté multi-device
Un `unfreeze` ou une réactivation utilisateur ne peut jamais lever un blocage fraude, conformité, opposition définitive, carte expirée/fermée ou restriction issuer/provider qui a une priorité supérieure. L’API renvoie alors un état et un motif explicites plutôt qu’un succès trompeur.

Pour les contrôles dépendant d’un issuer/provider, MANSA conserve séparément `requestedState`, `authoritativeMansaState`, `providerState`, `providerUpdatedAt`, `lastReconciliationAt`, `retryStatus` et `failureReason`. Les retries sont bornés/idempotents ; une divergence persistante ouvre une alerte/case. La réconciliation périodique ou événementielle doit détecter les changements externes réalisés directement chez le partenaire.

Tous les appareils actifs d’un même utilisateur reçoivent une invalidation/notification de sécurité appropriée. Un appareil ancien qui affiche encore un bouton `Dégeler` doit être refusé côté serveur si l’état a changé. Les actions sensibles utilisent une version d’état/optimistic concurrency token afin d’éviter qu’une requête plus ancienne écrase un contrôle plus récent.

## 26. Card Studio : assurance fabrication, modération et intégrité des assets
Chaque `CardDesignVersion` physique doit référencer un `ManufacturingProfileVersion`, un `TemplateVersion`, les proofs et leurs dates d’expiration, plus les hashes des fichiers effectivement transmis. Une approbation fabricant/réseau/issuer expirée ou retirée empêche toute nouvelle commande concernée sans modifier les cartes déjà émises.

Les uploads utilisateur et assets du Studio passent par quarantaine, validation MIME réelle, taille/dimensions/résolution, détection malware, stripping des métadonnées non nécessaires, hash, modération et contrôle de droits. Les décisions de modération sont versionnées ; les reviewers voient uniquement les données nécessaires. Un asset rejeté ou retiré ne doit jamais rester servi par un ancien CDN cache pour de nouvelles commandes : purge/invalidation par version obligatoire.

La commande finalisée conserve le rendu de preview présenté au client, le package de fabrication réellement généré et leurs hashes/références afin de pouvoir prouver quelle version a été commandée/fabriquée. Si le renderer de preview et le renderer de fabrication divergent au-delà d’un seuil défini, la commande doit être bloquée ou revue plutôt que validée silencieusement.

## 27. Subscription/Billing : cycle, quotas et droits acquis
Les plans ont un état explicite (`TRIAL`, `ACTIVE`, `PAST_DUE`, `GRACE`, `SUSPENDED`, `CANCEL_AT_PERIOD_END`, `CANCELLED`, `EXPIRED` ou équivalents), un cycle, une période courante et des dates d’effet. Les entitlements dérivés d’un abonnement doivent être recalculables à partir de la version du plan et de l’état de facturation, sans modifier rétroactivement l’historique.

Les quotas déclarent unité, fenêtre (`DAY/WEEK/MONTH/YEAR/BILLING_PERIOD/LIFETIME`), stratégie de reset, consommation, réservation éventuelle, remboursement/restitution et comportement en downgrade. Les consommations critiques utilisent réservation/commit/release ou mécanisme équivalent pour éviter le double usage concurrent.

Un changement de plan distingue clairement droits futurs, droits déjà consommés, achats unitaires indépendants et avantages non révocables lorsqu’ils existent contractuellement. Les règles de prorata, crédits, remboursements, taxes et grâce viennent du Billing/Pricing Engine et sont présentées avant confirmation ; aucune app ne les invente localement.

## 28. Critères supplémentaires de production
Ajouter aux tests : publication atomique d’un bundle capability+entitlement+prix ; rollback de bundle ; kill switch pendant propagation ; décision serveur avec reasonCode ; entitlement concurrent sur dernier quota ; provider change externe après freeze ; unfreeze refusé par blocage fraude ; deux appareils modifient le même contrôle ; stale state version rejetée ; proof fabricant expiré ; purge CDN d’un asset retiré ; divergence preview/fichier fabricant ; downgrade avec quota consommé ; abonnement past-due/grace ; promotion et plan se chevauchent ; suppression future d’une option sans casser les commandes historiques.

Définition de réussite : les clients peuvent être simples et dynamiques, mais les décisions sensibles restent autoritatives côté serveur ; les publications Admin sont cohérentes et atomiques ; les contrôles utilisateur ne peuvent pas affaiblir des restrictions supérieures ; les états provider sont réconciliés ; chaque commande de carte et chaque droit commercial restent reproductibles à partir de versions/snapshots immuables.