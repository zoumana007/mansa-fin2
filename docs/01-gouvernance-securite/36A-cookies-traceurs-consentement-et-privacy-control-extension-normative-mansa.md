# 36A — Cookies, traceurs, consentement et Privacy Control — extension normative Mansa

## 1. Statut et articulation canonique

Ce document est une **extension normative ciblée** du document `36-protection-des-donnees-personnelles-confidentialite-droits-utilisateurs-et-gouvernance-des-donnees-de-mansa.md`.

Il ne remplace pas les règles déjà définies dans le document 36 et ne crée pas un second moteur de confidentialité. Il précise uniquement les contrats manquants concernant :

- cookies et technologies similaires sur le Web ;
- SDK, identifiants et stockage local sur mobile ;
- Consent Ledger et Consent API ;
- Mansa Control / Privacy & Consent Manager ;
- inventaire des traceurs et fournisseurs ;
- blocage avant consentement ;
- propagation, retrait et preuve ;
- Privacy Center ;
- conformité multi-pays ;
- rétention, suppression et demandes de droits ;
- contrôles automatiques, résilience, observabilité et tests.

Les moteurs `Legal`, `Privacy`, `Consent`, `Settings`, `Control`, `Security`, `Analytics`, `CMS`, `Mobile`, `Web`, `Developer Platform` et `Data Governance` existants restent les sources fonctionnelles correspondantes. Ce document définit leurs contrats d'intégration Privacy et ne doit pas provoquer leur duplication.

Aucune règle juridique universelle ne doit être déduite de ce document. Les exigences réellement applicables doivent être validées pays par pays et matérialisées par des `JurisdictionRuleSet` versionnés.

---

## 2. Portée Web vs applications natives

### 2.1 Web

Le terme « cookies et traceurs » couvre notamment, lorsque utilisés :

- cookies HTTP ;
- localStorage ;
- sessionStorage ;
- IndexedDB ;
- identifiants persistants ;
- pixels ;
- tags ;
- iframes tiers ;
- scripts analytics ;
- SDK Web ;
- service workers et caches applicatifs lorsqu'ils servent une finalité de traçage ;
- mécanismes server-side ou edge/CDN corrélant un visiteur à des fins non strictement nécessaires.

Un mécanisme ne devient pas exempté parce qu'il n'utilise pas un cookie classique.

### 2.2 Applications mobiles natives

Les applications iOS/Android ne doivent pas afficher artificiellement une bannière « cookies » simplement pour copier le Web.

Le contrôle doit porter sur :

- SDK analytics ;
- SDK attribution ;
- identifiants appareil ;
- stockage local ;
- crash reporting ;
- personnalisation ;
- publicité si elle existe ;
- services tiers ;
- permissions OS ;
- traitements server-side déclenchés par l'application.

Les permissions OS et le consentement juridique sont deux mécanismes distincts. Une autorisation système ne doit jamais être interprétée automatiquement comme consentement à une finalité différente.

---

## 3. Catégories de technologies

Le registre doit supporter au minimum :

- `NECESSARY` : fonctionnement, sécurité, authentification, prévention de fraude, continuité technique ou autre nécessité validée ;
- `PREFERENCES` : langue, affichage et préférences non essentielles ;
- `ANALYTICS` : mesure d'audience et performance produit ;
- `PERSONALIZATION` : personnalisation non strictement nécessaire ;
- `MARKETING` : publicité, retargeting ou mesure marketing ;
- `THIRD_PARTY` : catégorie de provenance permettant d'identifier un tiers, sans remplacer la finalité réelle.

`THIRD_PARTY` ne doit pas servir de finalité fourre-tout. Chaque technologie tierce possède également une ou plusieurs finalités explicites.

La catégorie `NECESSARY` est protégée : un opérateur Control ne peut pas reclassifier arbitrairement un tracker marketing ou analytics en nécessaire pour contourner une règle de consentement.

---

## 4. Jurisdiction Rule Engine

Chaque décision Privacy s'appuie sur un `JurisdictionRuleSet` versionné pouvant dépendre de :

- pays ;
- territoire/région lorsque nécessaire ;
- type d'utilisateur ;
- âge ou statut mineur lorsque pertinent ;
- produit/surface ;
- contexte authentifié ou visiteur ;
- finalité ;
- type de technologie ;
- fournisseur ;
- date d'effet.

Le moteur doit pouvoir conclure :

```text
ALLOW
DENY
CONSENT_REQUIRED
NOT_REQUIRED
REVIEW_REQUIRED
UNKNOWN
```

`UNKNOWN` doit être **fail-closed pour les technologies facultatives** : ne pas charger le traceur tant que la décision n'est pas résolue. Les fonctions transactionnelles, de sécurité, fraude ou conformité ayant une autre base documentée ne doivent pas être bloquées arbitrairement par l'indisponibilité d'un consentement marketing.

Les délais, droits, signaux navigateur et règles de preuve ne doivent jamais être codés comme des constantes juridiques universelles.

---

## 5. Bannière Web et UX de choix

Lorsqu'une bannière est requise par le rule set, elle doit présenter au premier niveau des actions équivalentes et compréhensibles :

```text
Tout accepter
Tout refuser
Personnaliser
```

Principes :

- refuser doit être aussi simple que consentir ;
- absence de case précochée pour une finalité facultative lorsque la règle exige un choix actif ;
- aucun bouton volontairement caché, faible contraste ou libellé trompeur ;
- aucune répétition abusive destinée à fatiguer l'utilisateur ;
- aucun cookie wall abusif pour les services essentiels lorsque la règle applicable ne le permet pas ;
- aucune expérimentation A/B visant à dégrader la neutralité du choix pour augmenter artificiellement le taux d'acceptation ;
- accessibilité clavier, lecteur d'écran et zoom ;
- ne jamais communiquer une décision uniquement par la couleur.

Les textes obligatoires doivent utiliser les traductions validées. Une traduction juridique manquante peut bloquer la publication sur la surface concernée selon la criticité définie dans Control.

---

## 6. Blocage avant consentement

Lorsqu'une technologie nécessite un consentement, elle ne doit pas être chargée avant la décision positive.

Le gating doit couvrir :

- `<script>` ;
- pixels ;
- iframes ;
- tags injectés par CMS ;
- SDK Web ;
- SDK mobiles facultatifs ;
- appels server-side associés à la finalité ;
- événements analytics ;
- enrichissement ou forwarding vers un fournisseur ;
- service worker ou edge middleware lorsqu'il réalise le même traitement.

Le système doit éviter le faux blocage consistant à masquer seulement le composant UI alors que les événements continuent d'être transmis au serveur ou au partenaire.

Un changement de consentement doit invalider les caches de décision concernés et empêcher les nouveaux événements facultatifs dans un délai opérationnel défini et mesuré.

---

## 7. Consent Ledger autoritatif

Le `Consent Ledger` est la source autoritative des décisions de consentement. Il ne s'agit pas du ledger financier et il ne doit pas modifier les écritures financières.

Chaque `ConsentReceipt` doit pouvoir enregistrer de manière minimisée :

- `subject_id` ou identifiant technique approprié ;
- `anonymous_id` lorsque visiteur non connecté ;
- finalité(s) ;
- décision ;
- canal/surface ;
- pays et rule set appliqué ;
- version du texte/politique ;
- langue ;
- date/heure ;
- contexte de capture ;
- identifiant de version de configuration ;
- méthode de choix ;
- retrait ou remplacement éventuel ;
- preuve d'intégrité/hash si utile ;
- corrélation d'audit.

Le registre doit être append-only pour l'historique de preuve : une nouvelle décision remplace l'état effectif sans effacer la preuve historique nécessaire.

Aucune donnée sensible inutile ne doit être ajoutée au receipt uniquement « pour avoir une meilleure preuve ».

---

## 8. Consent API

Contrat logique minimal :

```http
GET  /privacy/consent/effective?purpose={purpose}&surface={surface}
POST /privacy/consent/decisions
POST /privacy/consent/withdrawals
GET  /privacy/consent/receipts
GET  /privacy/purposes
GET  /privacy/vendors
```

Une décision effective doit pouvoir retourner :

```json
{
  "decision": "ALLOW | DENY | NOT_REQUIRED | UNKNOWN",
  "purpose": "ANALYTICS",
  "ruleSetVersion": "...",
  "policyVersion": "...",
  "scope": "...",
  "effectiveUntil": "...",
  "reasonCode": "..."
}
```

Les écritures doivent accepter une clé d'idempotence. Les retries ne doivent pas créer plusieurs décisions contradictoires pour la même intention utilisateur.

Le cache peut accélérer la lecture, mais le ledger reste la vérité. Les événements de changement servent à invalider rapidement les caches des services consommateurs.

---

## 9. Synchronisation et priorité des décisions

Le moteur doit gérer explicitement :

- visiteur anonyme ;
- passage visiteur → utilisateur connecté ;
- plusieurs navigateurs ;
- plusieurs appareils ;
- mode hors ligne ;
- reconnexion ;
- changement de pays ;
- changement de version de politique ;
- changement matériel de finalité.

Le merge anonyme → connecté ne doit jamais transformer implicitement un refus en acceptation.

La synchronisation multi-device peut propager les choix liés au compte lorsqu'elle est appropriée, tout en conservant séparément les décisions propres au navigateur, à l'appareil ou aux permissions OS.

La résolution doit être déterministe et auditable. Une politique de priorité doit expliciter au minimum : contraintes juridictionnelles → signaux obligatoires reconnus → décisions explicites de l'utilisateur → préférences compte/appareil → valeur par défaut protectrice.

---

## 10. GPC, DNT et autres signaux navigateur

Mansa peut reconnaître Global Privacy Control (`GPC`) ou un signal équivalent uniquement selon les juridictions et finalités où le rule set lui attribue un effet.

`Do Not Track` et `GPC` ne doivent pas être considérés comme juridiquement équivalents par défaut.

Chaque signal reconnu doit enregistrer :

- type ;
- valeur ;
- date ;
- règle appliquée ;
- résultat effectif.

---

## 11. Privacy Center utilisateur

Le Privacy Center Web/Mobile doit regrouper, selon disponibilité :

- Mes consentements ;
- Analytics facultatifs ;
- Personnalisation ;
- Communications marketing ;
- Services/partenaires connectés ;
- Données et confidentialité ;
- Télécharger mes données ;
- Demandes relatives aux données ;
- Documents juridiques ;
- Historique compréhensible des changements importants.

L'utilisateur ne doit pas avoir à comprendre la distinction interne entre plusieurs microservices pour exercer un choix.

Les messages transactionnels nécessaires, alertes de sécurité et communications marketing restent des finalités séparées. Un opt-out marketing ne doit pas désactiver une alerte de sécurité indispensable.

---

## 12. Privacy & Consent Manager dans Mansa Control

Mansa Control doit administrer :

- catégories ;
- finalités ;
- vendors ;
- technologies ;
- textes ;
- traductions ;
- surfaces ;
- pays/régions ;
- durées ;
- dates d'effet ;
- versions ;
- campagnes de re-consentement ;
- rule sets ;
- statut de publication ;
- preview par pays/surface/langue ;
- kill switch ;
- diagnostics de conformité.

Les opérations sensibles utilisent RBAC/ABAC, séparation des tâches et maker-checker `Legal/Privacy/Security` selon la règle.

Un changement publié doit être versionné. Le rollback est prospectif : il ne réécrit pas l'historique des consentements déjà collectés.

---

## 13. Purpose Registry et Legal Basis Decision Record

Chaque finalité possède :

- code stable ;
- nom utilisateur ;
- description ;
- données concernées ;
- surfaces ;
- systèmes ;
- vendors ;
- base(s) possibles ;
- rétention ;
- rule sets ;
- owner métier ;
- owner Privacy/Legal ;
- version.

Le consentement ne doit jamais servir de base universelle. La base juridique choisie doit être matérialisée dans un `LegalBasisDecisionRecord` validé pour la juridiction concernée.

Les traitements de sécurité, lutte contre la fraude, obligations réglementaires ou exécution de contrat sont évalués séparément des finalités facultatives.

---

## 14. Vendor Registry

Chaque fournisseur réellement utilisé doit pouvoir être enregistré avec :

- identité et service ;
- finalités ;
- catégories de données ;
- surfaces ;
- pays de stockage/traitement connus ;
- transferts ;
- contrat/DPA lorsque applicable ;
- sous-traitants connus ;
- owner interne ;
- statut de revue ;
- date de prochaine revue ;
- criticité/risque ;
- kill switch lorsque techniquement possible ;
- plan de sortie.

Aucun fournisseur ne doit être inventé dans la documentation. L'onboarding d'un nouveau vendor doit pouvoir être bloqué tant que les revues obligatoires ne sont pas terminées.

---

## 15. Inventaire Cookie / Tracker / SDK

Le registre technique doit couvrir pour chaque élément :

- nom/clé ;
- type ;
- first-party/third-party ;
- vendor ;
- finalité ;
- catégorie ;
- durée ;
- domaine/application ;
- surface ;
- données émises ;
- endpoint ;
- mode de déclenchement ;
- consentement requis ou non selon rule set ;
- version SDK/script ;
- owner ;
- dernière détection.

Un scanner automatique doit détecter :

- cookies inconnus ;
- pixels inconnus ;
- scripts tiers ;
- iframes ;
- endpoints non enregistrés ;
- SDK mobiles nouveaux ;
- changements de domaine ;
- traceurs injectés via CMS/tag manager ;
- shadow trackers.

Un scan ne remplace pas la revue du code ni l'inventaire des traitements server-side.

---

## 16. Vendor Kill Switch et incident tracker

Mansa Control doit pouvoir désactiver rapidement un fournisseur ou une technologie facultative lorsque l'architecture le permet.

Le kill switch doit :

- arrêter les nouveaux chargements ;
- couper le forwarding server-side associé ;
- invalider les caches pertinents ;
- journaliser l'auteur, motif et heure ;
- produire un état des surfaces impactées ;
- être testable hors production.

Une mauvaise configuration de tracker/SDK est traitée dans le workflow Privacy Incident, même si elle ne devient pas nécessairement une violation de données.

---

## 17. Propagation vers partenaires

Lorsqu'une décision utilisateur doit réellement être propagée à un partenaire, utiliser un workflow explicite :

```text
PENDING -> ACTIVE -> REVOKE_PENDING -> REVOKED
                    -> FAILED
```

ou équivalent.

Le système doit gérer :

- retries ;
- backoff ;
- idempotence ;
- dead-letter ;
- réconciliation ;
- preuve de la requête ;
- accusé du partenaire lorsqu'il existe ;
- alertes d'échec.

Mansa ne doit jamais afficher « révocation appliquée chez le partenaire » avant confirmation lorsque cette confirmation est nécessaire pour l'affirmer.

---

## 18. Data Retention Engine et suppression

Les règles de rétention restent rattachées au moteur canonique existant. Cette extension impose en plus :

- version du rule set de rétention ;
- horloge de départ matérialisée ;
- idempotence des jobs ;
- tombstone de suppression lorsque nécessaire pour empêcher la résurrection ;
- couverture bases, objets, caches, index, fichiers et exports ;
- gestion des replicas ;
- état par sous-système ;
- retries et réconciliation ;
- preuve d'exécution ;
- exceptions et legal hold avant destruction.

Après restauration d'une sauvegarde, le système doit réappliquer les tombstones et décisions de suppression afin d'éviter de remettre en service une donnée déjà effacée.

Les plans PRA/PCA et réplications doivent également respecter les règles de résidence et de transfert.

---

## 19. Account Deletion Orchestrator

La fermeture du compte est distincte de la suppression de toutes les données.

L'orchestrateur doit déterminer pour chaque domaine :

```text
KEEP_REQUIRED
ANONYMIZE
DELETE
RESTRICT
LEGAL_HOLD
PENDING_PARTNER
```

Il doit coordonner wallet/ledger, KYC, fraude, support, fichiers, analytics, notifications, appareils, exports et partenaires concernés sans altérer les écritures financières immuables ou les preuves devant être conservées.

La progression, les exceptions, erreurs et reprises sont auditables.

---

## 20. DSAR / Privacy Requests

Le workflow de demandes de droits existant doit inclure selon le rule set :

- accès ;
- correction ;
- export/portabilité ;
- effacement ;
- opposition ;
- restriction ;
- autres droits applicables.

Garanties :

- vérification d'identité proportionnée ;
- step-up auth pour export sensible ;
- redaction des données de tiers ;
- téléchargement temporaire ;
- malware scan des pièces reçues lorsque pertinent ;
- contrôle anti-abus sans rendre l'exercice légitime impossible ;
- SLA/délai configurable par juridiction, jamais universel codé en dur ;
- audit complet.

---

## 21. Data Lineage et propagation des droits

Le lineage doit pouvoir relier :

```text
source -> donnée -> transformation -> système -> finalité -> vendor/partenaire -> rétention -> suppression
```

Les corrections, restrictions et suppressions doivent être propagées aux copies et partenaires lorsque juridiquement et techniquement requis, avec état, retry, réconciliation et preuve.

---

## 22. Data Residency et transferts

Le registre doit distinguer :

- emplacement principal ;
- réplication ;
- sauvegarde ;
- traitement ;
- support/administration ;
- sous-traitance ;
- transfert ponctuel.

Mansa ne doit jamais annoncer « données stockées au Mali » ou « données locales » si l'architecture réelle, les backups, le support ou les sous-traitants rendent cette affirmation fausse.

Les contrôles de déploiement doivent pouvoir empêcher une configuration incompatible avec le rule set de résidence validé.

---

## 23. Classification et schema governance

Le schéma de classification existant peut être mappé vers les classes techniques :

```text
PUBLIC
INTERNAL
PERSONAL
SENSITIVE
FINANCIAL
SECRET
```

ou leurs équivalents déjà définis dans Mansa, sans créer deux taxonomies concurrentes.

Chaque classe détermine au minimum : stockage, chiffrement, logging, export, rétention, masquage et environnement autorisé.

Les pipelines CI/Data doivent signaler les champs personnels non classifiés et interdire la copie libre de production vers Dev/Test. Les données synthétiques ou correctement anonymisées sont privilégiées.

---

## 24. Privacy Impact / DPIA-PIA

Le workflow d'analyse d'impact existant doit être connecté à l'onboarding :

- nouveau SDK/vendor ;
- nouvelle finalité ;
- nouveau profilage ;
- nouveau traitement à grande échelle ;
- biométrie ;
- mineurs ;
- données particulièrement sensibles ;
- transfert nouveau ;
- fonction IA à risque.

Le workflow possède owner, risque initial, mesures, approbateurs, risque résiduel, décision, date de revue et déclencheurs de réévaluation.

Le nom et le caractère obligatoire de l'analyse dépendent de la juridiction ; l'architecture ne suppose pas qu'un concept réglementaire européen s'applique automatiquement partout.

---

## 25. Mineurs / Junior

Si un produit Junior est activé, le rule engine doit pouvoir définir :

- seuils d'âge par juridiction ;
- représentant légal ;
- consentement ou autre autorisation lorsque requis ;
- preuve minimale ;
- restrictions marketing/profilage ;
- minimisation renforcée ;
- visibilité parentale proportionnée ;
- transition à la majorité.

Ne pas collecter des justificatifs parentaux excessifs uniquement pour « être sûr » ; la preuve doit être proportionnée.

Aucun parcours Junior ne doit être activé dans un pays avant validation du cadre applicable.

---

## 26. Privacy-safe Analytics

Les analytics doivent appliquer :

- minimisation des événements ;
- séparation operational/security analytics vs marketing analytics ;
- pseudonymisation lorsque utile ;
- agrégation ;
- limitation des identifiants persistants ;
- rétention maîtrisée ;
- suppression/cessation de forwarding après retrait lorsque requis ;
- interdiction des secrets, PAN complet, PIN, OTP, documents KYC bruts et contenus sensibles dans les événements ordinaires.

Les expériences produit ne doivent pas contourner les choix Privacy.

---

## 27. Consent-aware Feature Engine

Une fonctionnalité dépendant réellement d'un traitement facultatif doit interroger la décision Privacy et s'adapter proprement au refus/retrait.

Le `Consent-aware Feature Engine` ne remplace pas :

- Capability Engine ;
- Entitlement Engine ;
- Pricing Engine ;
- Feature Flags.

Exemple : un plan commercial peut autoriser une fonction Analytics avancée, mais elle ne doit pas se déclencher pour un utilisateur si la finalité nécessite son consentement et qu'il l'a refusé.

---

## 28. Legal documents et notices just-in-time

Les politiques de confidentialité, politique cookies/technologies similaires, CGU et notices contextuelles doivent être :

- versionnées ;
- datées ;
- traduites ;
- rattachées aux surfaces et juridictions ;
- publiées avec date d'effet ;
- historisées ;
- accessibles après acceptation lorsqu'applicable.

Le `ConsentReceipt` doit référencer la version réellement présentée, pas simplement « la version actuelle » au moment d'un audit ultérieur.

Une nouvelle version ne déclenche un re-consentement que lorsque le rule set ou le changement de finalité l'exige ; éviter de redemander inutilement des choix inchangés.

---

## 29. Automated Compliance Checks

Avant publication/déploiement, les contrôles peuvent détecter :

- tracker facultatif chargé avant consentement ;
- vendor absent du registre ;
- SDK mobile non inventorié ;
- finalité inexistante ;
- champ personnel non classifié ;
- règle de rétention absente ;
- transfert non validé ;
- politique/traduction obligatoire manquante ;
- script tiers ajouté via CMS ;
- endpoint server-side non déclaré ;
- différence entre environnement configuré et inventaire approuvé.

Selon la criticité, le résultat est :

```text
PASS
WARN
BLOCK
REVIEW_REQUIRED
```

Un blocage doit fournir une remédiation exploitable et un owner. Les exceptions sont temporaires, approuvées et expirantes.

---

## 30. Policy Simulator

Mansa Control doit pouvoir simuler sans écrire de consentement réel :

```text
Mali + visiteur + Web
Mali + client connecté + iOS
France + visiteur + Web
Autre pays + Commerce Web
```

Le résultat affiche :

- rule set ;
- version ;
- finalités ;
- technologies autorisées/bloquées ;
- consentements requis ;
- textes utilisés ;
- signaux navigateur reconnus ;
- raison de chaque décision.

Le simulateur sert aux équipes Produit, QA, Legal, Privacy et Support, mais ne remplace pas une validation juridique.

---

## 31. Proof-of-Compliance Export

Les rôles autorisés peuvent produire un export d'audit contenant de manière minimisée :

- versions de politiques ;
- rule sets ;
- registre vendors ;
- inventaire traceurs/SDK ;
- receipts ou preuves agrégées/sélectionnées ;
- changements Control ;
- résultats des contrôles ;
- exceptions ;
- exécutions de rétention ;
- demandes Privacy ;
- incidents.

L'export doit être temporaire, protégé par step-up auth, audité, redacted selon rôle et éventuellement signé/hashé pour garantir son intégrité.

---

## 32. Sécurité du domaine Privacy

Exigences minimales :

- chiffrement transit/repos ;
- least privilege ;
- tenant isolation ;
- RBAC/ABAC ;
- maker-checker ;
- anti-CSRF pour interfaces Web ;
- défense XSS/CSP sur surfaces de consentement ;
- rate limiting ;
- secrets hors CMS et remote config ;
- redaction des logs ;
- audit append-only/inaltérable selon le modèle retenu ;
- accès break-glass exceptionnel et audité ;
- step-up pour export, suppression, legal hold et configuration critique.

Les tokens de consentement ou URLs Privacy ne doivent pas devenir des identifiants prédictibles permettant d'accéder aux données d'un autre utilisateur.

---

## 33. Résilience et comportement en panne

Le service Privacy/Consent ne doit pas provoquer la panne des paiements, contrôles de sécurité ou obligations réglementaires essentiels.

Comportement cible :

- décision inconnue pour un tracker facultatif soumis à consentement -> `DENY`/ne pas charger ;
- service analytics facultatif indisponible -> perte contrôlée de télémétrie plutôt que blocage du paiement ;
- service de preuve temporairement indisponible lors d'un choix -> file durable/retry idempotent ou parcours fail-safe défini ;
- fonctions transactionnelles basées sur contrat/obligation/sécurité -> utilisent leur base documentée et ne dépendent pas du consentement marketing.

Les stratégies offline/reconnect doivent éviter qu'une ancienne acceptation locale écrase un retrait plus récent connu du serveur.

---

## 34. Observabilité Privacy

Métriques et alertes possibles :

```text
consent_decision_latency
consent_propagation_lag
consent_cache_stale
tracker_blocked_count
tracker_loaded_count
unknown_tracker_detected
sdk_inventory_drift
vendor_review_overdue
partner_revocation_failed
retention_job_failed
privacy_request_sla_risk
policy_translation_missing
policy_version_stale
scanner_coverage
privacy_kill_switch_activated
```

Les métriques ne doivent pas elles-mêmes créer un profilage inutile. Aucun contenu sensible ne doit être placé dans les labels métriques ou logs.

---

## 35. Privacy Health Dashboard

Mansa Control doit présenter au minimum :

- trackers et SDK ;
- vendors ;
- consentements ;
- rule sets ;
- politiques ;
- rétention ;
- demandes de droits ;
- suppressions en échec ;
- transferts ;
- analyses d'impact ;
- incidents ;
- conformité scanner ;
- propagations partenaires en échec.

Le dashboard privilégie les métriques agrégées et opérationnelles, pas le profilage individuel.

---

## 36. Privacy Incident / Breach workflow

Un incident Privacy peut commencer par :

- tracker non autorisé ;
- SDK mal configuré ;
- mauvaise finalité ;
- consentement non respecté ;
- fuite ;
- export erroné ;
- partage excessif ;
- suppression non propagée ;
- accès non autorisé.

Workflow :

```text
DETECTED -> TRIAGED -> CONTAINED -> INVESTIGATING -> REMEDIATING -> CLOSED
```

Il doit capturer données, personnes, services, pays, vendors, rule sets, mesures de confinement, preuves, décisions Legal/DPO/Security, notifications requises et postmortem.

Les délais réglementaires sont obtenus du rule set validé ; aucun délai universel n'est codé en dur.

---

## 37. CMS, Web et Developer Portal

Tout CMS, site public, portail marchand ou Developer Portal doit respecter le même inventaire et le même gating.

Le CMS ne doit pas permettre à un éditeur d'insérer librement :

- JavaScript tiers ;
- pixels ;
- iframes ;
- tags ;
- formulaires externes ;

sans contrôle de sécurité et de Privacy.

Les microsites marchands doivent être multi-tenant : un commerçant ne peut pas configurer un tracker ayant accès aux données ou sessions d'un autre commerce.

Les APIs publiques qui exposent des préférences Privacy doivent utiliser scopes explicites, rate limiting, audit et éviter d'exposer les receipts complets à des intégrateurs ordinaires.

---

## 38. Accessibilité et localisation

Les interfaces de consentement et Privacy Center doivent respecter le Design System et les règles d'accessibilité Mansa :

- navigation clavier ;
- focus visible ;
- labels lecteur d'écran ;
- contraste suffisant ;
- ordre logique ;
- zoom ;
- langage simple ;
- aucune information uniquement par couleur.

La langue affichée et la version légale utilisée sont enregistrées dans la preuve lorsque pertinent.

---

## 39. Modèles complémentaires

À rattacher aux modèles existants sans recréer les entités déjà présentes :

- ConsentReceipt
- ConsentDecision
- ConsentPurpose
- ConsentPropagation
- JurisdictionRuleSet
- CookieTracker
- MobileSdkInventoryItem
- PrivacyVendor
- VendorReview
- PrivacyPolicyVersion
- PrivacySignal
- PrivacyScannerFinding
- PrivacyComplianceCheck
- PrivacyException
- PrivacyKillSwitchEvent
- DataDeletionTombstone
- PartnerDeletionPropagation
- LegalBasisDecisionRecord
- PrivacyHealthSnapshot

---

## 40. Permissions complémentaires

Exemples à intégrer au RBAC/ABAC global :

```text
privacy.cookie.read
privacy.cookie.manage
privacy.sdk.read
privacy.sdk.manage
privacy.vendor.read
privacy.vendor.manage
privacy.rules.read
privacy.rules.manage
privacy.rules.publish
privacy.consent.receipt.read
privacy.consent.export
privacy.simulator.run
privacy.scanner.read
privacy.scanner.manage
privacy.kill_switch.execute
privacy.proof_export.create
privacy.propagation.read
privacy.propagation.retry
```

Les droits `manage`, `publish`, `kill_switch` et `proof_export` peuvent imposer step-up et/ou maker-checker.

---

## 41. Tests d'acceptation consolidés

Le domaine Privacy n'est pas considéré prêt sans tests couvrant :

- Accept all / Refuse all / Customize ;
- parité UX accepter/refuser et absence de dark pattern ;
- blocage pré-consentement ;
- retrait et arrêt du forwarding client + server-side ;
- changement matériel de finalité/version ;
- visiteur anonyme -> connecté ;
- merge sans conversion d'un refus en acceptation ;
- multi-device ;
- offline puis reconnect ;
- ancien cache de consentement ;
- tracker inconnu ;
- script injecté par CMS ;
- iframe tierce ;
- service worker/PWA ;
- tracker server-side/edge ;
- SDK mobile ;
- permission OS distincte du consentement ;
- vendor kill switch ;
- Consent API et idempotence ;
- base non-consent pour sécurité/fraude/contrat ;
- rétention/delete/legal hold ;
- tombstone après restore backup ;
- account closure vs conservation financière ;
- DSAR access/export/delete ;
- redaction données de tiers ;
- partner revoke pending/failure/retry ;
- GPC selon juridiction ;
- DNT non assimilé automatiquement ;
- cookie wall guard ;
- politique mineur ;
- data classification ;
- prod-to-test guard ;
- DPIA/PIA workflow ;
- règle transfert international ;
- incident/breach workflow ;
- panne CMS/Consent service ;
- XSS/CSRF/CSP/RBAC/tenant isolation ;
- audit et proof export ;
- policy simulator ;
- accessibilité clavier/lecteur d'écran ;
- traduction obligatoire absente ;
- non-régression des paiements et contrôles essentiels.

---

## 42. Critères de complétude

Le bloc Cookies / Privacy / Consentement est considéré complet lorsque :

1. le document 36 reste la base canonique et cette extension ne contient que les contrats spécialisés manquants ;
2. Web et mobile sont traités différemment lorsque nécessaire ;
3. aucun traceur facultatif nécessitant consentement ne part avant décision positive ;
4. le Consent Ledger est autoritatif, versionné, idempotent et auditable ;
5. Control permet de gérer règles, vendors, textes, versions et diagnostics avec maker-checker ;
6. les règles sont multi-pays et validées juridiquement, pas copiées aveuglément d'une juridiction à l'autre ;
7. retrait, suppression et restrictions se propagent réellement aux systèmes concernés ;
8. les vendors/SDK/trackers sont inventoriés et scannés ;
9. les données financières immuables restent protégées contre une suppression abusive ;
10. les incidents, exports, DSAR, transferts et legal holds sont opérables et audités ;
11. les tests couvrent client, serveur, mobile, Web, CMS, partenaires, offline et pannes ;
12. les surfaces facultatives échouent de manière protectrice sans casser les services essentiels.
