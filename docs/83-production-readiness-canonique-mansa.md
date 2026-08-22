# 83 — MANSA Production Readiness Canonique

> Statut : **source de vérité complémentaire** au référentiel `82-referentiel-final-et-matrice-globale-mansa.md`.
>
> Objectif : transformer les spécifications fonctionnelles MANSA en exigences directement exploitables par Produit, Design, Engineering, QA, Security, Compliance, Finance et Operations. En cas de conflit, une exigence réglementaire, contractuelle ou de sécurité validée prévaut. Toute décision produit non réglementaire reste configurable par l’Admin MANSA.

## 1. Règles non négociables

1. **Aucune valeur métier évolutive ne doit être hardcodée dans les apps** : frais, commissions, limites, campagnes, éligibilité, disponibilité, pays, langues, documents, notifications, cartes, points, entitlements, seuils fraude, délais, SLA et partenaires sont servis par configuration versionnée.
2. **Aucune fonction réglementée ou dépendante d’un partenaire ne devient “disponible” parce que le code existe.** Elle nécessite une capability active pour le pays, l’entité, l’environnement, le contrat et le partenaire réels.
3. **Le ledger double entrée est la source de vérité financière.** Toute correction financière se fait par écriture corrective/reversal, jamais par modification destructive d’une écriture postée.
4. Toute commande financière critique est **idempotente**, traçable par `correlationId`, et supporte retry, timeout, callback dupliqué et reprise après crash.
5. Toute opération sensible possède un **audit append-only**, avec acteur, raison, avant/après, date, canal et approbation si nécessaire.
6. Les changements sensibles Admin supportent **maker-checker**, date d’effet, prévisualisation, publication planifiée, rollback prospectif et snapshots historiques.
7. Les applications ne supposent jamais qu’un partenaire, une devise, un produit, une carte, un rail ou une fonctionnalité existe. Elles interrogent le **Capability Registry**.
8. Tous les environnements sont séparés : Demo, Sandbox, Recette, Préproduction, Production. Données, secrets, webhooks, clés et endpoints ne sont jamais partagés entre Prod et non-Prod.
9. Toute mise en production doit être réversible via feature flag, rollback applicatif ou désactivation de capability.
10. Les règles de conformité et de droit local doivent être validées avant activation d’un pays. La documentation ne remplace pas un conseil juridique ou réglementaire local.

---

# 2. Architecture canonique de configurabilité

## 2.1 Configuration Service

Le backend doit fournir un `Configuration Service` central avec :

- `ConfigNamespace` : pricing, commission, limits, entitlement, card-catalog, loyalty, banners, notifications, documents, countries, languages, partners, risk, support, rollout, experiments ;
- `ConfigVersion` : DRAFT, IN_REVIEW, APPROVED, SCHEDULED, ACTIVE, RETIRED ;
- `effectiveFrom`, `effectiveTo` ;
- `countryCode`, `legalEntityId`, `environment`, `segment`, `channel`, `product` ;
- checksum de contenu ;
- approbateur ;
- motif de changement ;
- diff humain lisible ;
- validation de schéma ;
- simulation/preview avant activation ;
- cache avec invalidation contrôlée ;
- fallback sûr ;
- historique complet.

Une app mobile peut mettre en cache la configuration mais ne doit pas inventer de valeur métier si la configuration est absente. Le comportement par défaut doit être **fail-closed pour le financier/réglementé** et **fail-safe pour le purement visuel**.

## 2.2 Capability Registry

Modèle minimal :

- `capabilityKey` ;
- pays ;
- entité juridique ;
- environnement ;
- partenaire requis ;
- contrat requis ;
- licence/validation réglementaire requise ;
- statut : `NOT_BUILT`, `BUILT_DISABLED`, `PILOT`, `LIMITED`, `GENERAL_AVAILABILITY`, `SUSPENDED`, `RETIRED` ;
- date d’effet ;
- segments autorisés ;
- plans/entitlements ;
- limites ;
- kill switch ;
- motif de désactivation ;
- contact propriétaire ;
- dépendances techniques.

Le frontend n’affiche une fonctionnalité comme utilisable que si le backend retourne une capability active pour le contexte courant.

---

# 3. Design final — toutes les surfaces

## 3.1 États obligatoires pour chaque écran

Chaque écran ou composant transactionnel doit spécifier et tester :

- initial ;
- chargement ;
- skeleton si pertinent ;
- données présentes ;
- vide ;
- erreur récupérable ;
- erreur bloquante ;
- partenaire indisponible ;
- réseau faible ;
- hors-ligne ;
- session expirée ;
- permission refusée ;
- KYC insuffisant ;
- capability désactivée ;
- limite atteinte ;
- opération pending ;
- succès ;
- échec ;
- reprise après interruption ;
- maintenance ;
- accessibilité grossissement texte ;
- langue longue ;
- petit écran Android ;
- dark/light si les deux modes sont activés.

## 3.2 App Client

Le parcours final couvre au minimum : onboarding, inscription, login/passkeys/MFA, récupération, KYC, accueil, solde, historique, recherche, virement, bénéficiaires, P2P, banque, Mobile Money, cash-in/out agent, QR, NFC, paiement marchand, factures, cartes physiques/virtuelles/éphémères, budgets, coffres/objectifs, abonnements, points/fidélité, promotions, reçus/documents, profil, sécurité, appareils, confidentialité, support, Jini, notifications, Mansa+, Service.

Pour chaque paiement : devis préalable, frais, taux FX le cas échéant, bénéficiaire, source, total, statut, reçu et référence. Aucun écran ne doit déclarer “réussi” avant statut métier final approprié.

## 3.3 App Commerce

Doit couvrir : KYB, organisation, magasins, caisses, employés, rôles, encaissement QR/carte/MM, remboursements, annulations, catalogue, stock, commandes, factures, fidélité, promotions, règlements, TPE, rapports, exports, support, incidents et mini-site marchand.

## 3.4 App Agent

Doit couvrir : enrôlement, KYC/KYB selon profil, caisse, float électronique, cash physique déclaré, dépôts, retraits, commissions, liquidité, réapprovisionnement, limites, fermeture de caisse, incidents, preuve d’opération, alertes, support et historique.

## 3.5 TPE

Doit couvrir : enrôlement appareil, identité terminal, employé/caisse, carte/NFC/QR/MM, Tap to Pay si supporté, preauth/capture si rail le permet, tip, split si produit l’autorise, void/refund, offline strictement encadré, impression, clôture, synchronisation, remote config, certificats, attestation appareil, logs sécurité, maintenance.

## 3.6 Admin Web

Doit couvrir : utilisateurs, KYC/KYB, organisations, agents, marchands, transactions, ledger lecture contrôlée, pricing, commissions, cartes, catalogues, points, bannières, contenus, capabilities, partenaires, pays, limites, risk, support, disputes, remboursements, finance, rapprochement, settlement, audit, notifications, documents, configuration, releases et kill switches.

## 3.7 Annuaire / Hub

Si séparé : recherche, géolocalisation consentie, catégories, fiches, mini-sites, promotions, mise en avant, avis si retenus, modération, signalements, abonnements sectoriels, analytics commerçant et contrôle Admin.

---

# 4. Design System MANSA final

## 4.1 Tokens

Tous les produits consomment des tokens versionnés : couleurs sémantiques, surfaces, glass, opacité, blur, border, spacing, radius, elevation, typography, icon sizes, motion duration/easing, z-index, breakpoints.

Aucune couleur métier ne doit être utilisée comme seule information. Les contrastes et états focus doivent respecter les exigences d’accessibilité retenues.

## 4.2 Glass

Le glass est un langage visuel, pas une dépendance fonctionnelle. Règles :

- fallback opaque sur appareils faibles ;
- réduction du blur si performance insuffisante ;
- contraste minimum toujours conservé ;
- aucun texte critique sur fond illisible ;
- pas d’effet lourd sur les listes transactionnelles longues.

## 4.3 Motion et haptics

- animations courtes pour feedback ;
- aucune animation ne bloque une action critique ;
- respecter “reduce motion” ;
- haptique réussite/erreur uniquement si plateforme le permet ;
- aucune vibration répétitive inutile ;
- transitions déterministes pour états pending/success/failure.

## 4.4 Figma → code

Figma est la source de vérité visuelle, mais les règles métier restent backend/config. Chaque composant possède nom, variants, états, tokens, accessibilité, responsive et mapping vers composant code.

---

# 5. Onboarding, KYC, KYB et conformité par pays

## 5.1 Orchestrateur d’onboarding

États : `STARTED`, `IDENTITY_CAPTURE`, `CONTACT_VERIFICATION`, `KYC_REQUIRED`, `KYC_IN_REVIEW`, `KYC_APPROVED`, `KYC_REJECTED`, `ADDITIONAL_INFO_REQUIRED`, `ACCOUNT_PROVISIONING`, `ACTIVE`, `RESTRICTED`, `CLOSED`.

Chaque pays configure : documents acceptés, âge, tiers KYC, biométrie, justificatifs, niveaux KYC, plafonds, screening, fréquence de refresh, sources de sanctions/PEP, règles mineurs si légalement supportées, consentements et documents légaux.

## 5.2 KYB

Doit gérer : entité, immatriculation, licences, représentants, bénéficiaires effectifs, mandats, pièces, screening, risque, revue manuelle, expiration, renouvellement et audit.

## 5.3 AML/sanctions

Les règles doivent supporter screening à l’entrée et rescreening, transaction monitoring, alertes, case management, décisions, blocage/gels lorsqu’applicables, escalade Compliance et conservation probatoire.

---

# 6. Architecture réglementaire et partenaires

Chaque capability réglementée possède un `RegulatoryResponsibilityRecord` :

- service ;
- pays ;
- entité MANSA ;
- titulaire de licence ;
- détenteur légal des fonds ;
- banque de safeguarding/cantonnement si applicable ;
- émetteur carte ;
- processeur carte ;
- acquéreur ;
- réseau carte ;
- fournisseur IBAN/RIB/compte ;
- fournisseur crédit ;
- assureur/courtier ;
- prestataire investissement ;
- prestataire crypto si un jour retenu ;
- fournisseur KYC ;
- Mobile Money ;
- responsabilités fraude/chargebacks ;
- SLA ;
- settlement ;
- data residency/transferts ;
- contrat actif ;
- date d’expiration ;
- propriétaire interne.

Une ligne vide sur un service obligatoire bloque l’activation de la capability.

---

# 7. Cartes — fabrication, personnalisation et logistique

Séparer strictement :

- produit carte ;
- design ;
- matériau ;
- physique/virtuelle/éphémère ;
- BIN/programme ;
- émetteur/processeur/réseau ;
- pays ;
- stock ;
- tarification/acquisition ;
- abonnement/entitlement ;
- fabrication ;
- personnalisation ;
- livraison ;
- activation ;
- remplacement.

Workflow physique : `DESIGN_DRAFT -> NETWORK/ISSUER_REVIEW -> MANUFACTURING_APPROVED -> SKU_ACTIVE -> ORDERED -> RESERVED -> PERSONALIZATION_REQUESTED -> PERSONALIZED -> QUALITY_CHECK -> SHIPPED -> DELIVERED -> ACTIVATED` avec états d’échec et reprise.

Les designs tiers (clubs, artistes, compétitions, marques, événements) ne sont publiés qu’avec droits/licences contractuels.

Les modes d’acquisition sont **100 % configurables par carte** : argent, points, argent OU points, argent + points, gratuit explicite, inclus abonnement, campagne, invitation, segment, édition limitée ou indisponible. Aucun comportement n’est inféré du matériau ou du caractère physique/virtuel.

---

# 8. Finance — ledger, rapprochement, comptabilité et règlements

## 8.1 Ledger

Invariants :

- somme débits = somme crédits ;
- aucune écriture postée modifiée ;
- monnaie explicite sur chaque compte ;
- pas de float binaire ;
- identifiants stables ;
- références métier ;
- snapshots pricing/commission ;
- reversal lié à l’original ;
- clôture contrôlée.

## 8.2 Rapprochement

Au minimum :

`Transactions métier -> Ledger MANSA -> fichier/API partenaire -> settlement externe -> relevé bancaire/partenaire`.

Les écarts deviennent des `ReconciliationBreak` : montant, devise, type, âge, propriétaire, SLA, pièces, action, résolution et audit.

## 8.3 Comptabilité interne

Prévoir plan de comptes pour : fonds clients si applicable, clearing, receivables, partner payables, revenus MANSA, commissions agents/commerçants, frais réseau, taxes, remboursements, chargebacks, réserves, suspense, FX, settlement-in-transit.

## 8.4 Pricing et unit economics

Le Pricing & Commission Engine calcule sans hardcode :

- frais client ;
- frais marchand ;
- commissions ;
- partage partenaire ;
- coûts connus ;
- taxes ;
- subvention ;
- marge brute attendue ;
- marge contribution après coûts variables.

L’Admin offre un simulateur par produit, pays, canal, volume et segment.

---

# 9. Risk/Fraud Engine

Architecture : règles temps réel + scoring + listes + signaux appareil + historique + case management.

Signaux possibles : vélocité, montant, nouveauté bénéficiaire, appareil, IP, géographie, SIM/device change si disponible légalement, tentatives auth, échec KYC, agent/marchand risqué, anomalies caisse/float, carte/TPE, chargebacks, comportement.

Actions configurables : allow, challenge, step-up, hold, review, decline, freeze, restrict, suspend capability, require document.

Chaque décision doit produire : rule IDs, score, features non sensibles nécessaires, decision, timestamp, reason code, correlation ID et version du modèle/règles.

---

# 10. Support, litiges, remboursements et chargebacks

## 10.1 Support

Objet `SupportCase` : catégorie, priorité, canal, client/organisation, transaction liée, SLA, propriétaire, statut, notes, pièces, consentement et audit.

États : `OPEN`, `TRIAGED`, `IN_PROGRESS`, `WAITING_CUSTOMER`, `WAITING_PARTNER`, `ESCALATED`, `RESOLVED`, `CLOSED`, `REOPENED`.

## 10.2 Disputes

Pour paiements/transactions : `OPEN -> EVIDENCE_REQUIRED -> UNDER_REVIEW -> PARTNER_SUBMITTED -> WON/LOST/PARTIAL -> CLOSED` selon le rail. Les délais sont configurés par partenaire/réseau.

## 10.3 Remboursements

Idempotence, partiel/total, reason code, lien transaction originale, impact ledger, commissions, taxes, points, stock si e-commerce et notifications.

---

# 11. Incidents, status page et continuité

## 11.1 Incident model

Sévérité `SEV1..SEV4`, propriétaire, service impacté, pays, partenaires, début, détection, communication, mitigation, résolution, RCA, actions correctives.

SEV1 déclenche : incident commander, canal dédié, gel des releases non urgentes, status page si impact client, communication interne, journal de décisions.

## 11.2 PRA/PCA

Chaque service critique documente :

- RTO ;
- RPO ;
- dépendances ;
- sauvegarde ;
- restauration testée ;
- région/zone de secours si retenue ;
- runbook ;
- contacts ;
- procédure de bascule ;
- procédure retour normal.

Les valeurs RTO/RPO sont décidées par criticité et approuvées ; elles ne sont pas inventées dans le code.

---

# 12. Observabilité et SLO

Tous les services émettent : logs structurés, métriques RED/USE adaptées, traces distribuées, correlation IDs, events métier et audit séparé.

Métriques minimales : disponibilité API, latence p50/p95/p99, taux erreur, saturation, queue lag, DB pool, cache hit, paiements pending, échecs partenaire, callbacks tardifs, réconciliation non résolue, fraude alerts, KYC backlog, support SLA, notifications failures.

Les SLO sont définis par service. Les alertes doivent être actionnables et rattachées à un runbook.

---

# 13. Analytics produit et business

Événements : onboarding_started/completed, kyc_started/completed/failed, transfer_quote_viewed, transfer_submitted/completed/failed, payment_completed, card_order_started/completed, agent_cash_in/out, merchant_payment, support_case_opened, feature_exposure, campaign_conversion.

Règles : pas de données sensibles inutiles ; nomenclature versionnée ; consentement lorsque requis ; lineage ; distinction analytics produit / audit / finance.

KPIs : activation, conversion, DAU/MAU, rétention, fréquence transaction, volume, revenu, marge contribution, coût variable, fraude/chargeback, KYC conversion, support contact rate, NPS/CSAT si retenu.

---

# 14. Confidentialité et droits utilisateur

Prévoir : registre des finalités, base légale/consentement, minimisation, chiffrement, rétention par catégorie, suppression/anonymisation, export, correction, restrictions, marketing opt-in/out, préférences notifications, data lineage et audit des accès.

Un job de rétention doit être testable et produire un rapport sans supprimer les données légalement obligatoires à conserver.

---

# 15. Accessibilité

Exigences : labels lecteur écran, ordre focus, contraste, taille texte dynamique, cibles tactiles suffisantes, erreurs expliquées, pas de dépendance couleur seule, réduction motion, alternative aux gestes complexes, formulaires accessibles, navigation clavier web, tests lecteurs d’écran sur parcours critiques.

---

# 16. Environnements et CI/CD

Environnements :

- Demo : données fictives ;
- Sandbox : intégrations mock/sandbox ;
- Recette : validation fonctionnelle ;
- Préproduction : miroir technique de Prod avec données non réelles ;
- Production : accès restreint.

Pipeline : lint -> typecheck -> unit -> security/dependency -> integration -> build -> artifact signing -> deploy non-Prod -> E2E -> approval -> canary/staged rollout -> Prod -> smoke -> monitoring.

Aucun secret dans Git. Utiliser un gestionnaire de secrets. Rotation, scopes minimaux et révocation documentées.

Feature flags : propriétaire, objectif, population, date d’expiration, kill switch. Les flags temporaires doivent être supprimés après stabilisation.

---

# 17. Stratégie de tests

## 17.1 Pyramide

- unit : règles pures ;
- integration : DB, queues, adapters ;
- contract : partenaires/webhooks ;
- E2E : parcours critiques ;
- performance : charge/soak/spike ;
- resilience : timeouts, retries, partenaire down ;
- security : SAST/DAST/dependency/secrets/pentest ;
- mobile : appareils Android modestes, mémoire faible, réseau 2G/3G instable, batterie, reprise ;
- accessibility ;
- disaster recovery restore drills.

## 17.2 Parcours financiers obligatoires

Test success, pending, timeout, callback dupliqué, callback hors ordre, partner down, retry, double clic, idempotence, refund partiel, reversal, chargeback, limite, fraude challenge, KYC insuffisant, capability disabled et reconciliation break.

---

# 18. Pentest et audits

Avant Production publique : pentest externe des surfaces exposées, revue auth/session, mobile, API, Admin, secrets, webhooks, paiements, SSRF/IDOR/rate limiting, logique métier financière, dépendances et supply chain. Toute finding Critical/High bloquante doit avoir correction ou acceptation de risque formelle par autorité définie.

---

# 19. App Store / Play Store readiness

Checklist : comptes développeur, package/bundle IDs, signatures, privacy labels/data safety, permissions justifiées, screenshots, descriptions, support URL, privacy policy, terms, suppression compte si requise, test tracks, crash-free target, versioning, staged rollout, rollback, contact compliance et documents financiers demandés par les stores.

---

# 20. Cadre légal et documents

Documents versionnés par pays/produit : CGU, politique confidentialité, politique cookies web, grille tarifaire, politique remboursements, conditions cartes, conditions agents, conditions marchands, contrats partenaires, DPA, conditions API, consentements marketing et disclosures réglementaires.

Le `Document Service` conserve version, date d’effet, langue, pays, segments et preuve d’acceptation.

---

# 21. Mali-first — rollout contrôlé

Phases :

1. **Internal Alpha** : équipe, argent fictif ou rail sandbox.
2. **Closed Pilot** : population limitée, partenaires réels validés, plafonds bas, support renforcé.
3. **City Pilot** : commerçants/agents ciblés, monitoring quotidien.
4. **Controlled Expansion** : augmentation volumes et segments.
5. **General Availability Mali** : uniquement après go/no-go.

Chaque phase fixe : utilisateurs, villes, agents, commerçants, TPE, plafonds, produits actifs, partenaires, support, liquidité, monitoring, critères d’arrêt et critères de passage.

---

# 22. Liquidité agents et cash management

Pour chaque agent : float électronique, cash déclaré, capacité théorique, limites, besoins de réapprovisionnement, historique, anomalies, commissions, réserve et statut risque.

Prévoir : alertes low-float/low-cash, forecast journalier, zones, super-agents/banques de réapprovisionnement si retenus, cutoffs, contrôles de caisse, différence déclarée/réelle, procédure incident et assurance/couverture si contractuellement prévue.

---

# 23. Business model et unit economics

Aucune hypothèse de revenu n’est hardcodée. Par service, l’Admin/Finance configure et simule :

- commissions ;
- abonnements ;
- interchange uniquement si réellement contractuel ;
- frais partenaire ;
- marge FX ;
- revenus B2B/API ;
- affiliation/attribution ;
- abonnement Commerce ;
- assurance/crédit/investissement selon contrats ;
- SMS/e-mail/téléphonie/IA ;
- réseau cartes ;
- Mobile Money ;
- fraude/chargebacks ;
- support ;
- fabrication/logistique cartes ;
- taxes.

Chaque transaction doit pouvoir produire un `UnitEconomicsSnapshot` : revenu brut, coûts variables connus, taxes, partage partenaire, marge brute attendue, marge contribution.

---

# 24. Ouverture d’un nouveau pays

Checklist bloquante :

1. entité juridique ;
2. licences/partenaire réglementé ;
3. modèle de détention des fonds ;
4. KYC/KYB ;
5. AML/sanctions ;
6. banque/paiement ;
7. Mobile Money ;
8. cartes ;
9. taxes ;
10. devises/FX ;
11. langues ;
12. support ;
13. documents légaux ;
14. pricing ;
15. limites ;
16. settlement ;
17. réconciliation ;
18. fraude ;
19. data/privacy ;
20. tests locaux ;
21. pilote ;
22. go/no-go.

Aucune activation régionale n’est automatique.

---

# 25. Go/No-Go Production

## 25.1 Produit

- parcours critiques complets ;
- aucun écran bloquant sans état d’erreur ;
- contenu légal final ;
- feature flags prêts ;
- support prêt.

## 25.2 Engineering

- CI/CD verte ;
- migrations testées ;
- rollback testé ;
- capacity test ;
- idempotence ;
- observabilité ;
- runbooks ;
- backups/restores testés.

## 25.3 Security

- secrets propres ;
- least privilege ;
- MFA Admin ;
- pentest ;
- vulnérabilités bloquantes fermées ;
- incident response testé.

## 25.4 Finance

- ledger certifié par tests d’invariants ;
- rapprochement ;
- settlement ;
- suspense ;
- clôture ;
- reporting ;
- comptes partenaires.

## 25.5 Compliance/Legal

- responsabilités réglementaires documentées ;
- partenaires/contrats actifs ;
- KYC/KYB/AML validés ;
- CGU/privacy/tarifs publiés ;
- consentements ;
- rétention.

## 25.6 Operations

- astreinte/on-call ;
- runbooks ;
- support ;
- escalades partenaires ;
- status page ;
- liquidité agents ;
- logistique cartes/TPE.

Go uniquement si les propriétaires des domaines approuvent ou documentent explicitement une exception de risque acceptée.

---

# 26. Responsabilités RACI minimales

- **Produit** : scope, UX, entitlements, rollout.
- **Design** : design system, accessibilité, états.
- **Engineering** : architecture, code, migrations, résilience.
- **SRE/Ops** : disponibilité, monitoring, incidents, DR.
- **Security** : IAM, secrets, vulnérabilités, pentest, response.
- **Compliance** : KYC/KYB/AML, obligations pays.
- **Legal** : contrats, CGU, privacy, licences.
- **Finance** : ledger policy, pricing economics, settlement, reconciliation, taxes avec conseil local.
- **Fraud/Risk** : règles, monitoring, case management.
- **Support** : SLA, scripts, escalades, customer communication.
- **Data** : events, quality, lineage, dashboards.

Chaque capability dans la matrice globale doit avoir un propriétaire primaire.

---

# 27. Tests d’acceptation transversaux

1. Changer un tarif dans l’Admin avec date future ne change pas une transaction historique.
2. Désactiver une capability la retire de l’app sans release mobile.
3. Un partenaire down n’entraîne ni double débit ni perte d’état.
4. Deux soumissions identiques avec même idempotency key produisent une seule opération métier.
5. Un callback dupliqué ne crée pas une deuxième écriture ledger.
6. Une opération pending reprend correctement après redémarrage service.
7. Une permission Admin insuffisante bloque l’action et produit un audit.
8. Un changement sensible maker-checker ne peut être publié par le maker seul.
9. Un pays non activé ne peut utiliser la capability même si le frontend connaît l’écran.
10. Un rollback config restaure le comportement futur sans altérer l’historique.
11. Une restauration backup est testée et comparée à l’objectif RPO.
12. Les apps restent utilisables sur appareil modeste et réseau instable pour les parcours critiques.
13. Les événements analytics ne contiennent pas de secret/PAN/document KYC brut.
14. Les exports utilisateur respectent permissions et minimisation.
15. Les suppressions/rétentions ne détruisent pas les données légalement obligatoires.

---

# 28. Definition of Done pour Codex

Une feature n’est pas “faite” quand l’écran existe. Elle est terminée seulement si :

- exigences fonctionnelles implémentées ;
- états UI complets ;
- API et validation ;
- auth/permissions ;
- capability/entitlement ;
- config Admin ;
- ledger si financier ;
- audit ;
- observabilité ;
- erreurs/retries/idempotence ;
- tests unit/integration/E2E ;
- accessibilité ;
- documentation ;
- migration/rollback ;
- runbook si critique ;
- critères d’acceptation verts.

---

# 29. Référence à la matrice globale

La matrice opérationnelle détaillée est définie dans :

`docs/84-matrice-globale-operationnelle-mansa.md`

Elle doit être utilisée par Codex pour déterminer, pour chaque capability : surface, backend, Admin, partenaire, pays, entitlement, pricing, permissions, données sensibles, observabilité, tests et statut.
