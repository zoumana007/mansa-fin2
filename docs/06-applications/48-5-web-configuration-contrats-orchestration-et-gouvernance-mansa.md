# 48.5 — MANSA Web Configuration Contracts, orchestration et gouvernance d’expérience

## 1. Statut et rôle

Ce document complète obligatoirement `48`, `48.1`, `48.2`, `48.3`, `48.4`, `49` et `59`. Il ne remplace ni n’affaiblit aucune exigence existante.

Son rôle est de transformer les exigences Web déjà validées en **contrats de configuration et d’orchestration explicites** afin que le site public MANSA soit réellement pilotable depuis MANSA Control sans devenir un générateur de code arbitraire.

Règle absolue : aucun mécanisme de sécurité intrusif fondé sur localisation, Wi‑Fi ou réseau de confiance ne doit être réintroduit. Le pays, la langue, le device class ou la qualité réseau peuvent adapter le contenu, les assets et l’intensité motion, jamais créer silencieusement une politique financière ou un niveau de confiance utilisateur.

---

## 2. Sources de vérité

Le rendu public est la composition déterministe de sources gouvernées :

```text
Design System
+ Brand Governance
+ Web CMS
+ Capability & Feature Control Center
+ Country/Language Registry
+ Partner Registry
+ Pricing public view
+ Legal Document Registry
+ Campaign Manager
+ Experience Preset Registry
+ Search/Knowledge Graph
+ Status/Incident service
+ Analytics consent policy
```

Le frontend ne doit pas inventer une disponibilité, un tarif, un partenaire, un statut réglementaire ou une campagne à partir d’un simple composant local.

Priorité de résolution :

```text
sécurité/légal/capability
> disponibilité pays/partenaire
> publication CMS approuvée
> campagne active
> personnalisation légère
> préférence visuelle
> fallback local sain
```

Une campagne ne peut jamais surcharger une interdiction capability, une règle légale ou un contenu critique de sécurité.

---

## 3. Contrat `WebsiteExperienceConfig`

```text
WebsiteExperienceConfig
- id
- environment
- countryCode
- languageCode
- audience?
- activeNavigationVersionId
- activeFooterVersionId
- activeHomepageVersionId
- experiencePresetId
- capabilitySnapshotRef
- brandVersionId
- legalSnapshotRef
- activeCampaignIds[]
- statusBannerIds[]
- searchProfileId
- helpProfileId
- jiniPublicProfileId?
- analyticsPolicyId
- performanceProfileId
- accessibilityProfileId
- version
- checksum
- effectiveFrom
- effectiveUntil?
- publishedBy
- publishedAt
```

Une version publiée est immuable. Toute modification produit une nouvelle version prospective avec diff, approbation, date d’effet et possibilité de rollback prospectif.

Le client peut mettre en cache uniquement des configurations publiques non sensibles. En cas d’échec de remote config, il utilise la **dernière version saine signée/validée** ou un fallback intégré minimal ; jamais une configuration partiellement reçue.

---

## 4. Contrat de bloc sûr

Chaque bloc administrable doit être défini dans le code avec un schéma versionné.

```text
WebBlockDefinition
- blockType
- schemaVersion
- allowedFields[]
- allowedAssetTypes[]
- allowedMotionPresets[]
- allowedThemes[]
- maxItems
- maxTextLength
- responsiveRules
- accessibilityRules
- performanceBudget
- allowedDataSources[]
- supportsRealtime
- supportsExperiment
- fallbackRenderer
- status
```

Exemples : `AnimatedHero`, `PromoBanner`, `HorizontalSwipeBanner`, `FullScreenCarousel`, `ScrollStory`, `AnimatedKpi`, `NarrativeTimeline`, `TerritoryMap`, `ProductSpotlight`, `ProductDemo`, `AppPreview`, `TpePreview`, `VideoStory`, `Comparison`, `HelpTeaser`, `EmergencyBanner`.

L’Admin choisit des propriétés autorisées ; il ne peut ni injecter JavaScript, shader, CSS arbitraire, iframe non allowlistée, HTML non sanitisé ou requête de données libre.

---

## 5. Contrat `ExperiencePreset`

```text
ExperiencePreset
- id
- key
- name
- version
- status
- allowedSurfaces[]
- countryScopes[]
- motionIntensity
- heroStyle
- pageTransitionPreset
- sectionTransitionPreset
- backgroundSystem
- goldTreatment
- particleDensity
- parallaxDepth
- mapMode
- cardTreatment
- darkLightPolicy
- audioPolicy
- lowEndVariantId
- reducedMotionVariantId
- noWebglVariantId
- performanceClass
- brandApprovalId
- effectiveFrom
- effectiveUntil?
```

Presets initiaux gouvernés : `Institutionnel`, `Premium Gold`, `Campaign`, `Minimal`, `Launch`, `Travel`, `Pro`.

Les presets ne modifient jamais les statuts métier, les frais, les risques ou la disponibilité d’une fonction.

---

## 6. MANSA Motion System — contrat d’effet

```text
MotionPreset
- id
- key
- engine
- version
- durationMs
- easing
- trigger
- intensity
- cpuBudgetClass
- gpuBudgetClass
- requiresWebgl
- requiresPointerPrecision
- reducedMotionFallback
- lowEndFallback
- staticFallback
- maxConcurrentInstances
- cleanupPolicy
- approvedSurfaces[]
- status
```

Bibliothèque minimale : `goldTrace`, `flowLine`, `mapPulse`, `cardReveal`, `ledgerFlow`, `numberRise`, `sectionMorph`, `depthReveal`, `glowSweep`, `routeDraw`, `particleTrail`, `mapZoom`, `parallaxDepth`, `liquidTransition`, `splitScreenTransition`, `magneticHover`, `animatedGradientMesh`, `objectMorph`, `realToApp`, `appToReal`.

La transition signature MANSA doit pouvoir être réutilisée sur Web, applications et contenus de marque avec des variantes appropriées à chaque surface ; elle ne doit pas devenir obligatoire pour comprendre ou utiliser une interface.

---

## 7. Storytelling et scènes réelles

Créer un modèle `StoryScene` plutôt que coder chaque narration en dur.

```text
StoryScene
- id
- key
- title
- narrativePurpose
- usageType
- territoryRefs[]
- audienceRefs[]
- assetIds[]
- interfaceDemoId?
- mapLayerIds[]
- motionPresetIds[]
- transitionIn
- transitionOut
- sourceNotes[]
- factualClaims[]
- rightsApprovalId
- brandApprovalId
- countryScopes[]
- languageScopes[]
- status
- version
```

Usages à couvrir selon contenu réel : marché, commerce local, boutique, TPE, app, entreprise, administration, transport, agriculture, éducation, étudiants, diaspora, artisans, PME, familles, agents, services publics, mobilité, voyages, paiements et transferts.

Les scènes `réel→interface` et `interface→réel` doivent toujours montrer une relation fonctionnelle compréhensible. Une région ne sert pas de décor gratuit.

---

## 8. Représentation nationale et `TerritoryStoryConfig`

```text
TerritoryStoryConfig
- id
- countryCode
- mapDatasetVersion
- approvedTerritoryRefs[]
- cityPointRefs[]
- ruralAreaRefs[]
- riverLayerRefs[]
- routeLayerRefs[]
- railLayerRefs[]
- airLayerRefs[]
- digitalLayerRefs[]
- serviceAvailabilityLayerRef?
- aggregateActivityLayerRef?
- privacyAggregationPolicyId
- minAggregationThreshold
- realtimePolicy
- fallbackAssetId
- status
- version
```

Pour le Mali, la narration doit permettre d’inclure Bamako, Kayes, Koulikoro, Sikasso, Ségou, Mopti, Gao, Tombouctou, Kidal, Ménaka, Taoudénit ainsi que d’autres villes, villages et territoires pertinents lorsque la donnée existe.

Le Nord est explicitement représenté dans l’ensemble national, sans focalisation artificielle. Bamako ne doit pas absorber toute la narration. Les données d’activité territoriale sont agrégées ; aucune carte publique ne doit permettre d’identifier l’activité d’un utilisateur individuel.

---

## 9. Orchestration des campagnes

Workflow canonique :

```text
DRAFT
→ REVIEW
→ APPROVED
→ SCHEDULED
→ ACTIVE
→ PAUSED?
→ EXPIRED
→ RETIRED
```

Une campagne contient :

```text
CampaignExperience
- id
- campaignId
- version
- objective
- audienceScopes[]
- countryScopes[]
- languageScopes[]
- planScopes[]
- surfaceScopes[]
- pageScopes[]
- blockOverrides[]
- presetId
- heroVariantId?
- bannerVariantIds[]
- carouselVariantIds[]
- startAt
- endAt
- timezonePolicy
- priority
- frequencyCap?
- experimentId?
- analyticsKey
- fallbackVersionId
- status
- createdBy
- approvedBy?
```

Conflits : une seule règle de priorité déterministe doit choisir l’expérience. Une campagne expirée ne doit pas rester visible depuis un cache ancien au-delà de la tolérance définie. La pause urgente doit être propagée rapidement et observable.

---

## 10. Expérimentation et personnalisation légère

`WebExperiment` doit stocker :

```text
- id
- hypothesis
- surface
- variants[]
- allocation
- countryScopes[]
- audienceScopes[]
- metrics[]
- guardrailMetrics[]
- consentPolicyId
- startAt
- endAt
- status
- owner
- version
```

Autorisé : hero, CTA, wording non réglementaire, ordre, layout, visuel, densité narrative.

Interdit : masquer des frais/risques, modifier la vérité d’une promesse, manipuler le consentement, tester une information réglementaire différente entre groupes, ou exploiter des catégories sensibles pour pousser une décision financière.

La personnalisation homepage reste légère : particulier, commerçant, entreprise, institution/État, développeur. Le contenu critique reste accessible et cohérent pour tous.

---

## 11. Live web et publication de chiffres

```text
PublicMetricDefinition
- id
- key
- sourceSystem
- aggregationMethod
- minimumPopulation
- refreshCadence
- freshnessSla
- countryScopes[]
- publishApprovalRequired
- privacyPolicyId
- staleAfter
- fallbackValueRef
- displayTimestamp
- status
```

Une donnée live est affichée seulement si : source saine, fraîcheur acceptable, politique privacy satisfaite et publication autorisée. Sinon le composant affiche la dernière donnée marquée datée ou un fallback statique explicite.

Aucun compteur simulé ne doit être présenté comme temps réel.

---

## 12. Navigation immersive et transitions de page

Le Web peut utiliser :

- transitions de page cohérentes ;
- scroll progress narratif ;
- animated breadcrumbs ;
- mega-menus ;
- command palette pour surfaces connectées appropriées ;
- deep links vers les apps ;
- retours web sûrs.

Règles :

- la navigation native reste possible même si l’animation échoue ;
- le focus clavier est repositionné correctement après changement de route ;
- les lecteurs d’écran reçoivent un changement de contexte compréhensible ;
- `prefers-reduced-motion` remplace les transitions lourdes par des variantes pensées ;
- aucun route change ne reste bloqué par une timeline GSAP ;
- cleanup obligatoire des listeners, ScrollTriggers, canvases et animations lors du démontage.

---

## 13. Remote config, cache et propagation

Pipeline :

```text
édition
→ validation schéma
→ preview isolée
→ review/approval
→ création version immuable
→ publication
→ invalidation ciblée CDN/cache
→ health checks
→ propagation monitor
→ ACTIVE ou rollback prospectif
```

Chaque bundle public contient : `version`, `generatedAt`, `effectiveFrom`, `checksum`, `country`, `language`, `environment` et références de provenance.

Une publication partiellement propagée doit être détectable. Les pages critiques ne doivent jamais mélanger silencieusement deux versions incompatibles d’une configuration.

---

## 14. Permissions

Permissions additionnelles :

```text
website.config.read
website.config.preview
website.config.publish
website.config.rollback
website.block.manage
website.story.manage
website.story.approve
website.territory.manage
website.territory.publish
website.live_metric.manage
website.live_metric.approve
website.experiment.read
website.experiment.manage
website.experiment.stop
website.navigation.manage
website.motion.preview
website.brand.publish
```

ABAC : environnement, pays, langue, marque, type de page, campagne, sensibilité, partenaire, rôle et ownership.

Maker-checker requis selon politique pour pays, navigation globale, identité corporate, claims réglementaires, pricing public, partenaire, chiffres live sensibles, redirections critiques et associations d’app.

---

## 15. APIs et événements complémentaires

```http
GET  /public/site/experience-config
GET  /public/site/experience-config/version
GET  /public/site/story/:key
GET  /public/site/territory/:countryCode
GET  /public/site/public-metrics
POST /admin/web/config/validate
POST /admin/web/config/preview
POST /admin/web/config/publish
POST /admin/web/config/rollback
POST /admin/web/stories/:id/review
POST /admin/web/stories/:id/approve
POST /admin/web/campaigns/:id/activate
POST /admin/web/campaigns/:id/pause
POST /admin/web/experiments/:id/start
POST /admin/web/experiments/:id/stop
```

Événements :

```text
website.config.version_created
website.config.validation_failed
website.config.published
website.config.propagation_degraded
website.config.rolled_back
website.story.approved
website.story.published
website.territory.published
website.campaign.activated
website.campaign.paused
website.experiment.started
website.experiment.stopped
website.public_metric.stale
website.public_metric.fallback_used
website.motion.degraded
website.navigation.transition_failed
```

Les événements techniques et analytics ne contiennent ni secret ni donnée financière/personnelle inutile.

---

## 16. Analytics et observabilité

MANSA Control doit permettre d’observer par version/pays/langue/device class :

- rendu de configuration réussi/échoué ;
- âge du cache ;
- propagation ;
- campagne active ;
- impressions/clics/conversions ;
- funnel ;
- variantes A/B ;
- erreurs de bloc ;
- asset failures ;
- WebGL fallback ;
- reduced-motion ;
- low-end degradation ;
- LCP/INP/CLS ;
- JS/asset weight ;
- frame drops ;
- recherche sans résultat ;
- Help Center usefulness signals ;
- Jini public retrieval errors ;
- deep-link failures ;
- live metric stale/fallback.

Les heatmaps et replays éventuels doivent masquer les champs sensibles et respecter consentement, minimisation et rétention. Ils sont interdits sur formulaires d’identité, OTP/PIN, données carte, documents KYC et surfaces financières sensibles.

---

## 17. Erreurs et fallbacks

Chaque bloc doit définir explicitement :

```text
loading
empty
stale
partial
asset_missing
source_unavailable
permission_denied_admin
capability_unavailable
country_unavailable
motion_degraded
webgl_unavailable
offline_like
fatal
```

Principes :

- jamais de page blanche pour une animation cassée ;
- texte/CTA critique disponible sans asset lourd ;
- fallback 2D pour 3D ;
- poster pour vidéo ;
- fallback statique pour live ;
- contenu publié sain précédent pour config distante ;
- message réel pour produit indisponible ;
- aucune promesse partenaire inventée pendant une panne.

---

## 18. Matrice d’acceptation Web grande marque

Le système n’est pas accepté tant que les scénarios suivants ne sont pas démontrés :

1. publication d’une nouvelle page produit sans release applicative ;
2. création d’un banner horizontal avec swipe, pagination, aperçu suivant et expiration ;
3. campagne par pays/langue avec preview, scheduling, pause et rollback ;
4. passage `Premium Gold` vers `Minimal` sans modifier le contenu métier ;
5. storytelling sable→or→flux numérique avec variante reduced-motion ;
6. carte du Mali nationale incluant explicitement les territoires du Nord sans focalisation excessive ;
7. scène marché, agriculture, éducation, transport, administration ou diaspora reliée à un usage concret ;
8. WebGL indisponible avec expérience 2D complète ;
9. faible RAM/faible débit avec motion et vidéos dégradés proprement ;
10. campagne expirée retirée malgré cache CDN ;
11. publication d’un chiffre live qui devient stale et bascule sur fallback ;
12. tentative Admin d’injecter JavaScript/HTML/shader refusée ;
13. tentative de publier un asset sans droits refusée ;
14. changement sensible bloqué sans maker-checker ;
15. MANSA Control absent des surfaces publiques et de l’indexation ;
16. navigation clavier et lecteur d’écran utilisables pendant/à travers transitions ;
17. A/B test arrêté immédiatement sans casser la page ;
18. deep link invalide avec fallback web/store officiel ;
19. pays non lancé jamais présenté comme disponible ;
20. aucune logique de sécurité basée sur Wi‑Fi/localisation de confiance.

---

## 19. Règle finale

Le Web MANSA est une plateforme d’expérience **pilotée par configuration gouvernée**, pas un CMS libre et pas une collection d’animations ad hoc.

Le code fournit les primitives sûres ; MANSA Control choisit, ordonne, cible, versionne, prévisualise, programme et publie ces primitives sous contrôle RBAC/ABAC, capability, marque, conformité, performance et accessibilité.

Le niveau premium doit rester visible même quand la 3D, la vidéo, le temps réel ou les animations lourdes sont absents : la qualité fondamentale vient de la hiérarchie, du contenu, du design, de la cohérence et de la confiance.