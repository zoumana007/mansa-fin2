# 106 — Analytics et reporting Mansa

## 1. Objet

Ce document définit le cahier des charges du module **Analytics et reporting Mansa**. Il centralise les indicateurs opérationnels, financiers, commerciaux et produit nécessaires au pilotage de l’écosystème Mansa.

Le module ne remplace pas les systèmes transactionnels. Il consomme des données publiées par les domaines métier et construit des vues analytiques, rapports, tableaux de bord et exports contrôlés.

## 2. Objectifs

- fournir une vision consolidée de l’activité ;
- mesurer acquisition, activation, engagement, rétention et revenus ;
- suivre les volumes et montants par produit, pays et canal ;
- fournir des indicateurs aux commerçants, agents, partenaires et équipes Mansa ;
- permettre des rapports périodiques ;
- réduire les calculs manuels ;
- garantir la cohérence des définitions de KPI ;
- tracer les versions de métriques ;
- supporter les besoins de reporting réglementaire et partenaire lorsque les données nécessaires sont disponibles.

## 3. Sources de données

Le module peut consommer des événements ou vues issus de :

- comptes utilisateurs ;
- KYC/KYB ;
- wallets ;
- ledger ;
- paiements ;
- transferts ;
- cartes ;
- QR ;
- TPE ;
- Mobile Money ;
- commerçants ;
- agents ;
- épargne ;
- abonnements ;
- facturation ;
- fidélité ;
- litiges ;
- support ;
- modules État ;
- applications web et mobiles.

## 4. Principes

1. Les systèmes métiers restent sources de vérité.
2. Une métrique publiée possède une définition stable et documentée.
3. Toute modification importante de formule crée une nouvelle version.
4. Les agrégations sont reproductibles.
5. Les montants financiers sont calculés avec des types précis adaptés à la devise.
6. Les dimensions de temps utilisent des fuseaux explicites.
7. Les données sont filtrées selon le rôle et l’organisation de l’utilisateur.
8. Les exports sont journalisés.
9. Les données personnelles sont limitées au strict besoin analytique.
10. Les indicateurs doivent signaler leur fraîcheur.

## 5. Concepts principaux

- `AnalyticsEvent` ;
- `MetricDefinition` ;
- `MetricVersion` ;
- `DimensionDefinition` ;
- `FactRecord` ;
- `Dashboard` ;
- `DashboardWidget` ;
- `ReportDefinition` ;
- `ReportRun` ;
- `ExportJob` ;
- `DataFreshnessStatus` ;
- `AnalyticsSegment`.

## 6. Dimensions standard

Les métriques doivent pouvoir être ventilées selon :

- date ;
- heure ;
- pays ;
- région ;
- ville ;
- devise ;
- produit ;
- canal ;
- application ;
- commerçant ;
- catégorie commerçant ;
- agent ;
- partenaire ;
- type de compte ;
- statut KYC ;
- moyen de paiement.

## 7. KPI utilisateurs

Le module doit pouvoir calculer :

- nouveaux inscrits ;
- utilisateurs activés ;
- utilisateurs actifs quotidiens ;
- utilisateurs actifs hebdomadaires ;
- utilisateurs actifs mensuels ;
- taux d’activation ;
- rétention ;
- réactivation ;
- fréquence d’utilisation ;
- nombre moyen de transactions par utilisateur actif.

Les définitions exactes des fenêtres d’activité sont versionnées.

## 8. KPI transactionnels

- nombre de paiements ;
- montant total ;
- panier moyen ;
- taux de réussite ;
- taux d’échec ;
- taux d’annulation ;
- remboursements ;
- transferts ;
- retraits ;
- dépôts ;
- ventilation par canal ;
- ventilation par devise ;
- ventilation par partenaire.

## 9. KPI commerçants

- commerçants actifs ;
- nouveaux commerçants ;
- volume encaissé ;
- nombre de transactions ;
- panier moyen ;
- fréquence de vente ;
- répartition par point de vente ;
- activité TPE ;
- activité QR ;
- remboursements ;
- taux de succès ;
- évolution journalière, hebdomadaire et mensuelle.

## 10. KPI agents

- agents actifs ;
- dépôts et retraits réalisés ;
- volume traité ;
- commissions ;
- activité par zone ;
- fréquence d’opérations ;
- solde opérationnel lorsque ce suivi est disponible ;
- évolution de performance.

## 11. KPI revenus

Le module peut présenter :

- revenus bruts ;
- commissions Mansa ;
- commissions partenaires ;
- revenus par produit ;
- revenus par pays ;
- revenus par canal ;
- coût estimé des partenaires lorsque disponible ;
- marge par flux lorsque les données de coût sont fiables.

Chaque indicateur financier doit préciser la période, la devise et le niveau de consolidation.

## 12. KPI produits

Chaque produit peut exposer des indicateurs spécifiques :

- cartes actives ;
- paiements carte ;
- paiements QR ;
- abonnements actifs ;
- épargne active ;
- cashback attribué ;
- factures émises ;
- litiges ouverts ;
- campagnes utilisées.

## 13. Entonnoirs

Le système doit permettre des funnels configurables.

Exemple :

```text
VISITE
INSCRIPTION
COMPTE_VERIFIE
PREMIER_DEPOT
PREMIER_PAIEMENT
UTILISATEUR_ACTIF_30J
```

Chaque étape doit être calculée sur une cohorte clairement définie.

## 14. Cohortes

Les cohortes peuvent être créées par :

- date d’inscription ;
- date d’activation ;
- premier paiement ;
- premier usage d’un produit ;
- commerçant ;
- pays ;
- campagne ;
- canal d’acquisition.

## 15. Segments analytiques

Un segment est une population définie par des critères documentés. Il peut être utilisé pour reporting, personnalisation autorisée ou campagne, sous réserve des règles de confidentialité applicables.

Exemples :

- nouveaux utilisateurs ;
- utilisateurs actifs ;
- utilisateurs inactifs ;
- commerçants à forte activité ;
- agents actifs ;
- utilisateurs d’un produit donné.

## 16. Tableaux de bord

Le système doit proposer des tableaux de bord pour :

- direction ;
- opérations ;
- finance ;
- produit ;
- commerçants ;
- agents ;
- support ;
- partenaires ;
- administrations lorsque prévu par contrat.

Chaque tableau de bord possède une liste explicite de widgets, dimensions, filtres et permissions.

## 17. Widgets

Types minimum :

```text
KPI_CARD
LINE_CHART
BAR_CHART
STACKED_BAR
TABLE
FUNNEL
COHORT_TABLE
MAP
RANKING
```

Le choix de visualisation ne doit pas modifier la définition du KPI.

## 18. Filtres

Les dashboards peuvent filtrer par :

- période ;
- pays ;
- région ;
- devise ;
- produit ;
- canal ;
- commerçant ;
- partenaire ;
- point de vente ;
- agent ;
- statut.

## 19. Fraîcheur des données

Chaque indicateur affiche une fraîcheur :

```text
REAL_TIME
NEAR_REAL_TIME
HOURLY
DAILY
MONTHLY
```

Un timestamp `lastUpdatedAt` doit être disponible pour les vues non temps réel.

## 20. Temps réel et batch

Les indicateurs critiques peuvent être alimentés par flux d’événements. Les agrégations lourdes peuvent être calculées par batch.

Le choix dépend du besoin métier, du coût et du niveau de précision attendu.

## 21. Déduplication

Les événements analytiques doivent porter un identifiant stable. Le pipeline doit tolérer les relectures sans compter plusieurs fois le même événement.

## 22. Retards et corrections

Le pipeline doit accepter les événements retardés et pouvoir recalculer une fenêtre historique lorsque des données corrigées sont reçues.

Un rapport déjà produit doit conserver sa date de génération et la version de métrique utilisée.

## 23. Rapports programmés

Un rapport peut être généré :

- quotidiennement ;
- hebdomadairement ;
- mensuellement ;
- à la demande ;
- à une date spécifique.

Il possède :

- destinataire ou organisation ;
- période ;
- métriques ;
- dimensions ;
- format ;
- statut ;
- heure de génération ;
- version des définitions.

## 24. Formats d’export

Formats prévus :

```text
CSV
XLSX
PDF
JSON
```

Les exports volumineux sont traités de manière asynchrone avec un statut consultable.

## 25. Portail commerçant

Le commerçant doit pouvoir consulter uniquement ses propres données et celles de ses points de vente autorisés :

- ventes ;
- encaissements ;
- panier moyen ;
- évolution ;
- remboursements ;
- paiements par canal ;
- activité par point de vente.

## 26. Portail agent

L’agent peut consulter :

- opérations ;
- volumes ;
- commissions ;
- activité journalière ;
- historique ;
- indicateurs autorisés pour son périmètre.

## 27. Portail partenaire

Un partenaire externe ne voit que les métriques contractuellement autorisées pour son périmètre.

Aucune vue multi-partenaire ne doit être accessible sans rôle explicite.

## 28. Administration

L’administration Mansa doit pouvoir :

- créer des définitions de métriques ;
- versionner une formule ;
- publier un dashboard ;
- gérer les accès ;
- créer un rapport ;
- relancer un calcul ;
- suivre la fraîcheur ;
- inspecter les erreurs de pipeline ;
- désactiver une métrique obsolète.

## 29. Permissions

Exemples :

```text
analytics.dashboard.read
analytics.metric.read
analytics.metric.manage
analytics.report.read
analytics.report.create
analytics.export.create
analytics.export.read
analytics.admin
```

Les accès restent restreints au périmètre métier de l’utilisateur.

## 30. Modèle de données minimal

### MetricDefinition

```text
id
key
name
description
unit
aggregationType
status
currentVersionId
createdAt
updatedAt
```

### MetricVersion

```text
id
metricDefinitionId
version
formula
dimensions
validFrom
createdBy
publishedAt
```

### ReportDefinition

```text
id
name
organizationId
frequency
format
filters
metrics
status
```

### ReportRun

```text
id
reportDefinitionId
periodStart
periodEnd
status
generatedAt
artifactReference
```

## 31. API minimale

```text
GET  /analytics/dashboards
GET  /analytics/dashboards/:id
GET  /analytics/metrics
POST /analytics/queries
GET  /reports
POST /reports
POST /reports/:id/run
POST /exports
GET  /exports/:id
```

## 32. Performance

Le système doit utiliser :

- pré-agrégations ;
- caches contrôlés ;
- pagination ;
- limites de période ;
- index adaptés ;
- requêtes asynchrones pour les calculs lourds.

Un dashboard standard doit charger rapidement sans interroger directement les tables transactionnelles critiques.

## 33. Observabilité

Métriques de pipeline :

- événements reçus ;
- événements rejetés ;
- latence d’ingestion ;
- retard de traitement ;
- erreurs de calcul ;
- fraîcheur des tables ;
- durée des rapports ;
- durée des exports ;
- taille des files.

## 34. Qualité des données

Des contrôles doivent détecter :

- volumes anormalement faibles ;
- volumes anormalement élevés ;
- dimensions inconnues ;
- devise manquante ;
- périodes incomplètes ;
- doublons ;
- divergence entre agrégats et sources de contrôle.

## 35. Gouvernance des KPI

Chaque KPI critique doit avoir :

- propriétaire métier ;
- définition ;
- formule ;
- source ;
- fréquence ;
- unité ;
- dimensions autorisées ;
- version ;
- date d’effet.

Les équipes ne doivent pas recréer plusieurs définitions incompatibles du même indicateur.

## 36. Tests requis

Tests unitaires :

- formules ;
- agrégations ;
- arrondis ;
- filtres ;
- calculs de période ;
- déduplication.

Tests d’intégration :

- événement vers agrégat ;
- dashboard vers métrique ;
- rapport vers export ;
- contrôle de périmètre organisationnel.

Tests de charge :

- fort volume d’événements ;
- dashboards simultanés ;
- exports volumineux ;
- recalcul historique.

## 37. Critères d’acceptation

Le module est prêt lorsque :

- les KPI prioritaires disposent d’une définition versionnée ;
- les données sont correctement isolées par organisation et rôle ;
- la fraîcheur est visible ;
- les événements sont dédupliqués ;
- les dashboards principaux sont disponibles ;
- les rapports et exports fonctionnent ;
- les contrôles de qualité sont actifs ;
- les calculs financiers sont cohérents ;
- les pipelines sont observables ;
- les deux dépôts de spécifications sont synchronisés.

## 38. Analytics canonique du MANSA Experience / Help / Action Engine

Le module Analytics est la couche de mesure du moteur transversal défini dans `docs/90-advanced-controls-canonique-mansa.md`. Il ne crée ni second tracker produit ni logique parallèle de support. Les événements Experience sont normalisés, minimisés et corrélables aux événements Action/Support sans répliquer les données métier sensibles.

Événements conceptuels minimum :

```text
experience.content.impression
experience.content.opened
experience.hero.loaded
experience.hero.fallback_used
experience.tutorial.started
experience.tutorial.step_completed
experience.tutorial.completed
experience.tutorial.abandoned
experience.action.impression
experience.action.clicked
experience.action.eligibility_denied
experience.action.succeeded
experience.action.pending_provider
experience.action.failed
experience.reason.shown
experience.reason.unknown
experience.search.performed
experience.search.no_result
experience.feedback.submitted
experience.jini.handoff
experience.human.handoff
experience.incident.shown
experience.emergency_path.used
experience.content.error
```

Chaque événement porte uniquement les dimensions nécessaires : `eventId`, `occurredAt`, `surface`, `productKey`, `countryCode`, `locale`, `appVersion`, `contentId/contentVersion?`, `actionKey/actionVersion?`, `reasonCode?`, `incidentId?`, `experimentId/variant?`, `correlationId`, `sessionClass` et dimensions d’audience non sensibles autorisées. PAN, CVV, PIN, OTP, texte libre de conversation, payload fournisseur brut, nom complet, numéro de téléphone et identifiants directs non nécessaires sont interdits dans le flux analytique Experience.

## 39. KPI Experience, résolution et friction

Les KPI canoniques incluent au minimum :

- `help_open_rate` : part des sessions/écrans éligibles où l’aide est ouverte ;
- `self_service_resolution_rate` : parcours résolus sans Jini ni humain selon un signal de résolution défini ;
- `help_to_case_rate` et `help_to_jini_rate` ;
- `action_click_through_rate` et `action_success_rate` ;
- `eligibility_denial_rate` par action/version/surface ;
- `unknown_reason_rate` ;
- `search_no_result_rate` ;
- `tutorial_completion_rate` et abandon par étape ;
- `hero_fallback_rate` et échecs de chargement média ;
- `content_helpful_rate` avec taille d’échantillon ;
- `repeat_help_within_window_rate` pour détecter les aides qui ne résolvent pas réellement ;
- `jini_to_human_handoff_rate` ;
- `context_handoff_loss_rate` ;
- `emergency_path_availability` et taux d’usage ;
- `broken_action_binding_rate` ;
- `stale_content/config_incident_rate` ;
- `time_to_resolution_from_help` lorsque la résolution peut être attribuée de façon fiable.

Une métrique de « résolution » ne doit jamais être déduite uniquement du fait qu’un utilisateur a fermé une page. Les règles d’attribution sont versionnées, avec fenêtres temporelles, événements de succès autoritatifs et traitement explicite des abandons, retours et escalades.

MANSA Control peut afficher un tableau de bord `Experience Health` par surface, produit, pays, langue, version d’app et contenu, mais uniquement avec des cohortes suffisamment agrégées pour éviter la ré-identification. Les segments très petits sont masqués ou regroupés selon la politique privacy.

## 40. Expérimentation, causalité et garde-fous

Les expérimentations du moteur Experience sont reliées au framework expérimental commun. L’affectation à une variante est stable et versionnée ; un utilisateur ne change pas silencieusement de variante au milieu d’un parcours critique. Les métriques primaires, secondaires et de garde-fou sont définies avant activation.

A/B testing interdit ou fortement restreint sur : sécurité urgente, libellés imposés par la loi, prix réellement dus, consentements, avertissements de risque obligatoires, droits de recours, informations de fraude et toute présentation pouvant rendre une condition financière trompeuse. Les expériences autorisées portent sur hiérarchie visuelle, ordre de contenu, média pédagogique, microcopy non réglementaire et découverte de fonctionnalités, avec kill switch et rollback.

Les analyses doivent distinguer corrélation et causalité. Une amélioration du `helpful_rate` ne suffit pas à conclure à une baisse réelle des incidents ; lorsqu’une décision produit dépend d’un effet causal, utiliser une méthode expérimentale ou quasi-expérimentale appropriée et documentée.

## 41. Qualité, privacy, rétention et tests Experience Analytics

Le pipeline Experience applique : déduplication par `eventId`, contrôle de schéma/version, timestamp serveur/client différencié, tolérance aux événements retardés, quarantaine des événements inconnus, catalogue des propriétés autorisées, redaction automatique des champs interdits, sampling seulement lorsqu’il ne casse pas les métriques critiques, et data-quality checks par version d’app.

La rétention des événements bruts Experience est configurée par finalité/pays ; les agrégats peuvent avoir une rétention différente si légalement permise. Les demandes de suppression/anonymisation applicables doivent être propagées aux jeux dérivés. Les logs de debug et traces ne doivent pas devenir une voie parallèle de conservation des contenus sensibles.

Tests supplémentaires obligatoires : événement dupliqué/rejoué ; ancienne version d’app ; propriété PII interdite ; contenu/action/version manquants ; `reasonCode` inconnu ; impression sans clic ; clic sans succès ; action refusée après clic ; provider pending puis succès/échec ; handoff Jini/humain ; recherche sans résultat ; Hero fallback ; tutorial abandonné ; incident ciblé ; emergency path ; A/B stable ; exclusion des contenus légaux/sécurité de l’expérimentation ; petit segment masqué ; consentement analytics selon politique ; suppression/rétention ; recalcul historique ; divergence entre événements Experience et source autoritative Action/Support.

Critère final : Analytics peut expliquer où l’utilisateur rencontre une friction et si le système d’aide résout réellement le problème, sans devenir source de vérité transactionnelle, sans exposer de secrets et sans créer de profilage non autorisé.
