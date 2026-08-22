# 06 — MANSA Heritage & Narrative Bible

## 1. Statut, portée et relation avec le Brand Experience System

Ce document est la **source de vérité canonique** pour les fondements historiques, culturels, économiques et narratifs de la marque MANSA. Il **étend et contraint** le `MANSA Brand Experience System`, le Design System global, le système motion, le web public, MANSA Control/CMS, les applications Client, Pro/Commerce, Agent, Services, POS/TPE, les portails Developer/Partner, le Help Center, Jini/Jini Voice, les campagnes, documents, cartes, reçus, onboarding et toute autre surface pertinente.

Il ne remplace pas les documents fonctionnels existants. Il leur fournit une couche commune de marque, de véracité, de provenance, de gouvernance et de représentation. En cas de conflit :

1. les obligations légales, réglementaires, de sécurité et d’accessibilité priment ;
2. les règles produit et transactionnelles priment sur le storytelling ;
3. cette Bible fixe la direction de marque et les garde-fous narratifs ;
4. les documents de surface précisent l’intensité et l’implémentation locale.

Principe absolu : **les apps opérationnelles ne doivent jamais devenir des musées**. L’histoire est un langage de sens et d’identité, pas une décoration permanente ni un obstacle à l’action.

---

## 2. Principe narratif central

MANSA reprend l’idée historique de puissance économique, d’échange, de confiance, de protection et de circulation de valeur pour construire une infrastructure financière et de services moderne née d’Afrique et pensée pour pouvoir s’étendre au monde.

Cette formulation est une **interprétation de marque**, pas une affirmation académique exhaustive. Le wording public final doit rester administrable, versionné et soumis à validation Brand/Legal. Toute affirmation historique factuelle doit être reliée à une source éditoriale validée.

MANSA ne doit jamais être réduite à `Mansa Moussa + or`, ni être présentée comme une reconstitution historique, une dynastie moderne, une institution d’État ou l’héritière juridique d’un empire.

---

## 3. Les neuf piliers de marque

### 3.1 Souveraineté de la valeur

MANSA exprime la capacité à maîtriser, protéger, organiser et transmettre la valeur. Dans les interfaces, cela signifie contrôle, clarté, sécurité, choix et traçabilité — jamais promesse de souveraineté étatique ou monétaire.

### 3.2 Puissance économique et prospérité

La marque peut évoquer ambition, capacité économique, création de valeur et prospérité durable. Elle ne doit jamais transformer cet imaginaire en garantie de richesse, rendement ou réussite financière individuelle.

### 3.3 Commerce, échanges et circulation de valeur

Le commerce est un fil narratif central : marchés, entreprises, paiements, transferts, routes, diaspora, services, réseaux et circulation numérique. Ce pilier relie naturellement l’héritage économique à l’utilité produit.

### 3.4 Héritage ouest-africain

MANSA s’inscrit dans une mémoire régionale liée à l’histoire du Mali et de l’Afrique de l’Ouest. Les références aux grands ensembles politiques, commerciaux ou culturels doivent être précises, sourcées et contextualisées, sans simplification abusive.

### 3.5 Or comme symbole, non comme totalité

L’or peut symboliser valeur, confiance, prestige, lumière, rareté et transformation. Il ne doit pas devenir l’unique identité visuelle ou narrative de MANSA. Son usage doit rester parcimonieux, contemporain et fonctionnel.

### 3.6 Routes commerciales, marchés, villes, mobilité, diaspora

Les routes et réseaux servent de métaphore de circulation : personnes, marchandises, argent, information, services. Cette métaphore peut relier commerce historique et flux numériques modernes.

### 3.7 Territoire, fleuve Niger, connexions et transmission

Le territoire malien et le fleuve Niger peuvent être utilisés comme métaphores abstraites de circulation, continuité et connexion lorsque pertinent. Ils ne doivent jamais être utilisés pour suggérer une couverture de service inexistante.

### 3.8 Modernité technologique africaine

MANSA doit d’abord paraître contemporaine, technologique et ambitieuse. L’héritage donne de la profondeur ; il ne doit jamais donner une esthétique figée dans le passé.

### 3.9 Afrique vers le monde

Le récit doit soutenir une infrastructure née d’Afrique, capable de fonctionner au Mali puis de s’étendre à l’Afrique de l’Ouest, au continent et à l’international uniquement selon les ouvertures, partenaires, droits et capacités réelles.

---

## 4. Architecture temporelle de la marque

Toute narration MANSA doit privilégier :

`HÉRITAGE → PRÉSENT → FUTUR`

et éviter :

`EMPIRE ANCIEN → ESTHÉTIQUE FIGÉE`.

Les Brand Foundations sont stables sur 5–10 ans. Les campagnes, illustrations, assets 3D, vidéos, motion presets et expressions saisonnières peuvent évoluer sans modifier les piliers fondamentaux.

La timeline publique doit séparer clairement :

- **histoire documentée** ;
- **interprétation de marque** ;
- **histoire de l’entreprise MANSA** ;
- **vision future**.

Aucune vision future ne doit être stylisée de façon à ressembler à un fait historique ou à une disponibilité produit actuelle.

---

## 5. Typologie de vérité éditoriale

Chaque contenu historique ou culturel administrable doit porter un `contentTruthClass` :

- `DOCUMENTED_FACT` : fait historique/documentaire supporté par source validée ;
- `BRAND_INTERPRETATION` : lecture symbolique ou positionnement de marque ;
- `CREATIVE_STORYTELLING` : métaphore, illustration ou scène créative ;
- `COMPANY_HISTORY` : fait vérifiable relatif à MANSA en tant qu’entreprise moderne ;
- `FUTURE_VISION` : ambition ou direction future clairement présentée comme telle.

Une interface publique ne doit pas afficher un `DOCUMENTED_FACT` sans `sourceStatus=APPROVED`.

---

## 6. Heritage Source Registry

MANSA Control doit maintenir un registre des sources utilisées pour les affirmations historiques et culturelles.

### 6.1 Données minimales

`HeritageSource` :

- `id` ;
- `title` ;
- `authorOrInstitution` ;
- `sourceType` ;
- `publicationDate` lorsque connue ;
- `language` ;
- `urlOrArchiveReference` ;
- `territoryScope` ;
- `topicTags` ;
- `summary` ;
- `reviewNotes` ;
- `reviewerId` ;
- `reviewedAt` ;
- `status = DRAFT | REVIEW | APPROVED | REJECTED | RETIRED` ;
- `rightsOrUsageNotes` lorsqu’applicable ;
- `lastVerifiedAt`.

### 6.2 Source retirée ou contestée

Si une source est retirée, devient indisponible ou est jugée insuffisante :

- les contenus dépendants sont signalés ;
- aucune nouvelle publication ne peut utiliser la source ;
- les contenus publiés entrent en revue ;
- MANSA Control expose les dépendances et permet rollback ou correction ;
- l’historique de publication reste auditable.

---

## 7. Historical & Cultural Review

Tout contenu faisant une affirmation historique/culturelle doit suivre :

`DRAFT → REVIEW → APPROVED → PUBLISHED → RETIRED`

Une publication expirée ou incorrecte peut être remplacée prospectivement ; l’historique ne doit jamais être effacé.

### 7.1 Champs de revue

`HistoricalCulturalReview` doit inclure :

- contenu et version ;
- `contentTruthClass` ;
- sources liées ;
- pays et langues ;
- surfaces ciblées ;
- reviewer Brand ;
- reviewer Legal si nécessaire ;
- expert/historien/conseiller culturel lorsque requis ;
- statut ;
- commentaires ;
- date d’effet ;
- date de fin éventuelle ;
- preuve d’approbation ;
- rollback target ;
- audit immuable.

### 7.2 Cas imposant revue renforcée

- cartes historiques ;
- frontières ou territoires ;
- citation d’une personne historique ;
- représentation d’un souverain/personnage historique ;
- motifs culturels identifiables ;
- symboles communautaires, religieux ou sacrés ;
- affirmations liées à richesse, commerce, or ou pouvoir ;
- traduction d’un contenu historique sensible ;
- utilisation de photographies d’archives.

---

## 8. Règles de véracité et conformité

Interdictions :

- inventer ou paraphraser une fausse citation historique ;
- créer une carte trompeuse ;
- confondre carte historique et couverture de service ;
- laisser entendre une affiliation gouvernementale inexistante ;
- laisser entendre un lien dynastique ou familial historique ;
- présenter MANSA comme banque, émetteur, assureur, prêteur ou autorité publique sans fondement réel ;
- utiliser le prestige historique pour suggérer un rendement garanti ;
- suggérer qu’un produit est sûr financièrement parce qu’il est associé à l’or, au patrimoine ou à un ancien empire ;
- faire passer une interprétation de marque pour un consensus historique.

Tout contenu sensible doit pouvoir être désactivé rapidement via MANSA Control sans release applicative lorsque techniquement supporté.

---

## 9. Représentation territoriale

MANSA doit représenter le Mali de façon nationale et équilibrée : Nord, Centre, Sud, Est, Ouest, villes et zones rurales selon les usages réels.

Bamako est important mais ne doit pas devenir le Mali entier. Le Nord est explicitement inclus mais ne doit pas devenir l’unique référence culturelle ou visuelle.

Les scènes doivent correspondre à des usages concrets :

- commerce ;
- agriculture ;
- artisanat ;
- PME ;
- éducation ;
- mobilité ;
- diaspora ;
- famille ;
- administration ;
- services publics ;
- technologie ;
- entrepreneuriat.

L’expansion visuelle peut progresser :

`Mali → Afrique de l’Ouest → Afrique → International`

mais seulement si la disponibilité réelle et les règles de communication permettent de représenter cette expansion.

---

## 10. Langage visuel patrimonial contemporain

Le langage visuel autorisé inclut :

- or dynamique et parcimonieux ;
- sable et terre en nuances contemporaines ;
- noir profond ;
- lumière et reflets ;
- lignes de flux ;
- routes et réseaux ;
- fleuve comme métaphore de circulation lorsque pertinent ;
- motifs géométriques **originaux** ;
- cartes et constellations de villes ;
- textures et matériaux contemporains ;
- profondeur, verre, métal et lumière selon le Brand Experience System.

Transformations narratives recommandées :

- `route → ligne de données` ;
- `or → flux` ;
- `marché → checkout` ;
- `papier → service numérique` ;
- `territoire → réseau` ;
- `trajet → transfert` ;
- `échange physique → transaction numérique`.

Ne jamais copier un motif sacré, communautaire, protégé ou fortement attribuable sans autorisation et contexte validé.

---

## 11. Intensité par surface

| Surface | Intensité patrimoniale | Règle |
|---|---:|---|
| Web public | Forte | Storytelling immersif permis, sans sacrifier performance et véracité |
| À propos / Histoire | Très forte | Surface principale du récit documenté |
| Digital Museum futur | Très forte | Séparé du parcours produit principal |
| App Client | Légère à moyenne | Onboarding, splash, brand moments, campagnes, rewards, voyage |
| MANSA Pro / Commerce | Moyenne | Commerce, croissance, réseau, valeur et flux métier |
| MANSA Control | Très légère | Institutionnel, tokens, détails, data viz ; aucune scénographie gênante |
| MANSA Services | Moyenne | Territoire, accès, continuité des services |
| Agent | Légère | Identité fonctionnelle, confiance et réseau |
| POS/TPE | Très légère | Signatures très courtes, jamais au détriment du paiement |
| Developer Portal | Légère | Marque technologique, réseau, infrastructure |
| Partner Portal | Légère | Institutionnel et co-branding maîtrisé |
| Help Center | Très légère | Clarté et confiance avant narration |
| Jini/Jini Voice | Légère | Intelligence, mouvement et voix ; pas de personnification historique abusive |
| Cartes / documents / reçus | Légère | Signature de marque, jamais confusion juridique |

Pendant une confirmation financière, un consentement, une alerte fraude, un remboursement, un paiement en cours ou une action critique, la compréhension prime sur toute animation narrative.

---

## 12. Web public : architecture narrative

Le web est la surface la plus immersive. Les pages `Histoire`, `À propos`, homepage, campagnes et futur Digital Museum peuvent combiner :

- scroll storytelling ;
- routes animées ;
- cartes ;
- or dynamique ;
- sable → or → flux numérique ;
- fleuve Niger abstrait ;
- villes/territoires ;
- objets qui morphent vers interfaces modernes ;
- transitions passé → présent → futur.

### 12.1 Sections administrables minimales

- origine et sens du nom MANSA ;
- commerce et circulation de valeur ;
- héritage économique ;
- routes et connexions ;
- territoire ;
- flux historiques → flux numériques ;
- naissance/mission de MANSA ;
- présent ;
- ambition future ;
- sources et références lorsque nécessaire.

### 12.2 Performance

Toute scène immersive doit disposer de :

- `full motion` ;
- `reduced motion` ;
- fallback 2D/static ;
- comportement sans WebGL ;
- lazy loading ;
- budgets CPU/GPU/mémoire ;
- comportement faible réseau ;
- alternative accessible et lisible.

---

## 13. Brand Story Components

Créer une bibliothèque de composants narratifs réutilisables et administrables :

- `HeritageHero` ;
- `NarrativeTimeline` ;
- `TradeRouteStory` ;
- `ValueFlow` ;
- `TerritoryStory` ;
- `FounderCompanyStory` uniquement avec contenu validé ;
- `MissionVision` ;
- `ThenNowTransition` ;
- `AfricaWorldExpansion` ;
- `QuoteCard` avec provenance obligatoire ;
- `SourceCard` ;
- `MapStory` ;
- `ArchiveGallery` ;
- `InteractiveArtifact` ;
- `CampaignStory`.

### 13.1 Contrat commun

Chaque composant doit accepter :

- `contentId` ;
- `contentVersion` ;
- `truthClass` ;
- `sourceRefs[]` ;
- `locale` ;
- `country` ;
- `surface` ;
- `motionPreset` ;
- `reducedMotionVariant` ;
- `fallbackAsset` ;
- `rightsStatus` ;
- `accessibilityText` ;
- `effectiveFrom` ;
- `effectiveTo` ;
- `approvalStatus`.

Aucun composant ne doit accepter JavaScript, HTML non assaini, shader ou CSS arbitraire injecté depuis MANSA Control.

---

## 14. App Client

L’héritage peut apparaître dans :

- onboarding court ;
- splash/brand moments ;
- premières expériences ;
- carte ;
- épargne/objectifs ;
- rewards ;
- voyage ;
- campagnes ;
- illustrations ;
- micro-motion.

Les parcours financiers sensibles doivent rester sobres. Une animation narrative ne doit jamais masquer montant, frais, bénéficiaire, risque, partenaire, statut ou confirmation.

---

## 15. MANSA Pro / Commerce

Le récit se concentre sur :

- commerce ;
- entrepreneuriat ;
- croissance ;
- réseau ;
- circulation de valeur ;
- vente → paiement → facture → règlement → analytics.

La référence aux marchés historiques peut être métaphorique, mais les écrans métier doivent prioriser KPI, stock, paiements, commandes, factures, clients et opérations.

---

## 16. MANSA Control

MANSA Control doit utiliser une identité institutionnelle sobre. Le patrimoine s’exprime par :

- tokens ;
- accents ;
- typographie ;
- détails ;
- data visualization ;
- qualité de marque.

Il ne doit pas contenir de scènes historiques décoratives sur les écrans fraude, sécurité, settlement, incidents, approvals ou exploitation.

### 16.1 Fonctions Brand/Heritage dans Control

- Heritage Source Registry ;
- Narrative Content Registry ;
- Historical & Cultural Review ;
- Asset & Provenance Registry ;
- Brand Story Component Library ;
- preview par surface/pays/langue ;
- scheduling ;
- versioning ;
- rollback prospectif ;
- audit immuable ;
- dépendances source → contenu → campagne → surface ;
- alertes licence/source/traduction expirée ;
- analytics de compréhension et performance.

---

## 17. MANSA Services

La narration peut utiliser territoire, accès, réseau et continuité. Les cartes géographiques doivent distinguer :

- zone illustrative ;
- zone historique ;
- zone de disponibilité réelle ;
- zone opérationnelle.

Ces couches ne doivent jamais être visuellement ambiguës.

---

## 18. POS/TPE et Agent

Le POS/TPE n’utilise que des signatures rapides : logo reveal, ligne dorée courte, succès/échec, synchronisation et éventuellement texture de marque légère. Aucun storytelling long pendant l’encaissement.

L’app Agent peut exprimer réseau, proximité, confiance et circulation de valeur, avec priorité absolue à la lisibilité du float, des dépôts/retraits, commissions, risques et statuts.

---

## 19. Jini et Jini Voice

Jini utilise un langage dérivé de MANSA : mouvement, lumière, flux, voix, intelligence et connexion. Il ne doit pas être présenté comme incarnation numérique d’un souverain historique.

Interdictions :

- avatar imitant une figure historique sans validation ;
- phrases laissant entendre une mémoire historique réelle de Jini ;
- voix pseudo-royale ou exotisante ;
- promesse financière appuyée sur l’imaginaire patrimonial.

---

## 20. Documents, reçus, cartes et onboarding

Les documents officiels et reçus peuvent porter une signature de marque discrète : lignes, matière, lumière, or léger, motif original. Ils doivent conserver priorité à l’exactitude juridique et transactionnelle.

Les cartes peuvent s’inspirer de matériaux, territoires ou motifs abstraits uniquement dans le cadre du Card Catalog et des règles de propriété intellectuelle. Un nom de collection historique doit être revu avant publication.

L’onboarding peut raconter MANSA en quelques écrans ; il ne doit pas imposer une longue leçon d’histoire avant l’ouverture du compte.

---

## 21. Stratégie éditoriale et linguistique

Langues de lancement et d’expansion selon configuration pays. Français, bambara et autres langues doivent être gérées par le système de localisation existant.

Pour les contenus historiques importants :

- traduction humaine ou revue humaine obligatoire ;
- pas de traduction littérale si elle déforme le concept ;
- glossaire de marque ;
- terminologie verrouillée par version ;
- `pronunciation/name guide` si utile ;
- alt text ;
- transcripts pour audio/vidéo ;
- distinction contenu long et microcopy.

`TranslationStatus = DRAFT | REVIEW | APPROVED | RETIRED`.

---

## 22. Vocabulaire : do / don’t

### Autorisé

- circulation de valeur ;
- échange ;
- confiance ;
- réseau ;
- routes ;
- commerce ;
- transmission ;
- modernité africaine ;
- infrastructure ;
- connexion ;
- ambition ;
- prospérité comme aspiration générale.

### À éviter ou soumettre à revue

- « héritier de Mansa Moussa » ;
- « nouvelle monnaie souveraine » ;
- « empire financier » si la formule suggère domination ou statut réel ;
- « richesse garantie » ;
- « l’or de MANSA vous enrichit » ;
- toute formulation pouvant faire croire à une garantie étatique, bancaire ou historique.

---

## 23. Co-branding

Les usages MANSA + banque/EME + État + commerçant + réseau carte + partenaire doivent suivre les règles de co-branding du Design System et les contrats réels.

Le patrimoine MANSA ne doit jamais être utilisé pour absorber l’identité juridique d’un partenaire réglementé. Les rôles respectifs restent explicites sur web, app, cartes, reçus, campagnes et documents.

---

## 24. Asset & Provenance Registry

Tout asset culturel/historique doit être enregistré avant publication :

- type ;
- fichier/version ;
- source ;
- auteur ;
- propriétaire ;
- licence ;
- droits territoriaux ;
- date d’expiration ;
- attribution requise ;
- restrictions ;
- consentement/modèle si personne réelle ;
- pays/surfaces autorisés ;
- statut de revue ;
- fallback ;
- preuve associée.

`rightsStatus != APPROVED` bloque la publication.

Les créations originales MANSA doivent être identifiées `MANSA_ORIGINAL` avec propriétaire et version.

---

## 25. Modèles de données canoniques

### 25.1 NarrativeContent

- `id` ;
- `slug` ;
- `title` ;
- `body` ;
- `truthClass` ;
- `pillarTags[]` ;
- `sourceRefs[]` ;
- `assetRefs[]` ;
- `countryScopes[]` ;
- `locale` ;
- `surfaces[]` ;
- `status` ;
- `effectiveFrom` ;
- `effectiveTo` ;
- `createdBy` ;
- `approvedBy[]` ;
- `version` ;
- `rollbackOfVersion`.

### 25.2 BrandStoryComponentConfig

- `componentType` ;
- `contentVersionRef` ;
- `visualPreset` ;
- `motionPreset` ;
- `fallbackPreset` ;
- `surface` ;
- `audience` ;
- `country` ;
- `locale` ;
- `campaignId` éventuel ;
- `accessibilityConfig` ;
- `analyticsConfig` ;
- `status`.

### 25.3 CulturalReviewCase

- `id` ;
- `subjectType` ;
- `subjectId` ;
- `riskLevel` ;
- `reviewRequirements[]` ;
- `sources[]` ;
- `reviewers[]` ;
- `decision` ;
- `reason` ;
- `evidenceRefs[]` ;
- `auditRef`.

---

## 26. API, événements et permissions

### 26.1 APIs internes

Prévoir des APIs versionnées pour :

- rechercher contenus narratifs applicables ;
- récupérer version publiée ;
- récupérer sources approuvées ;
- gérer revue ;
- lister assets autorisés ;
- preview par surface ;
- publier/retirer ;
- calculer dépendances ;
- retourner fallback safe.

### 26.2 Événements

Exemples :

- `brand.narrative.created` ;
- `brand.narrative.review_requested` ;
- `brand.narrative.approved` ;
- `brand.narrative.published` ;
- `brand.narrative.retired` ;
- `brand.source.retired` ;
- `brand.asset.rights_expiring` ;
- `brand.translation.approved` ;
- `brand.cultural_review.failed` ;
- `brand.story.rollback_executed`.

### 26.3 Permissions

Rôles/scopes minimaux :

- Brand Editor ;
- Brand Reviewer ;
- Legal Reviewer ;
- Cultural/Historical Reviewer ;
- Localization Reviewer ;
- Asset Rights Manager ;
- Publisher ;
- Auditor.

Les droits de création, approbation et publication doivent être séparables. Les contenus à risque élevé peuvent exiger maker-checker.

---

## 27. Analytics et mesure

Mesures autorisées :

- engagement pages Histoire/À propos ;
- completion storytelling ;
- interaction avec timeline/carte ;
- CTA après contenu ;
- reduced-motion usage ;
- performance ;
- fallback WebGL/2D ;
- compréhension de marque via tests qualitatifs ;
- taux d’abandon causé par une scène trop lourde.

Interdiction d’A/B tester la **véracité** d’un fait. Les tests peuvent porter sur mise en page, ordre, CTA, intensité motion ou illustration à contenu factuel inchangé.

Ne pas optimiser automatiquement le storytelling vers le sensationnalisme historique.

---

## 28. Observabilité et dégradation sûre

Surfaces narratives doivent exposer :

- version de contenu active ;
- version motion/brand preset ;
- asset failures ;
- source dependency warnings ;
- frame drops ;
- WebGL fallback rate ;
- temps de chargement ;
- erreurs de traduction/config ;
- campagne expirée ;
- contenu sans fallback.

En cas de configuration invalide : afficher une version statique approuvée ou masquer proprement la section. Ne jamais afficher un placeholder technique, une source brute, un asset non autorisé ou une affirmation non approuvée.

---

## 29. Accessibilité

Les contenus patrimoniaux doivent respecter :

- `prefers-reduced-motion` ;
- navigation clavier ;
- focus visible ;
- contraste ;
- zoom ;
- lecteurs d’écran ;
- alt text ;
- transcripts ;
- sous-titres ;
- pause/contrôle des animations longues ;
- absence de dépendance à la couleur seule ;
- alternative textuelle aux cartes, lignes et animations.

Une histoire qui n’est compréhensible qu’avec WebGL, audio ou animation est non conforme.

---

## 30. Critères d’acceptation transverses

Un lot Heritage/Narrative n’est accepté que si :

1. chaque affirmation publique classée `DOCUMENTED_FACT` a au moins une source approuvée ;
2. faits, interprétation et vision future sont visuellement et éditorialement distinguables ;
3. aucune surface ne crée de confusion entre MANSA moderne et souverain/empire historique ;
4. aucune narration n’induit garantie de rendement, richesse, statut bancaire ou affiliation étatique ;
5. les cartes ont été revues et ne confondent pas histoire et disponibilité ;
6. les droits assets sont valides ;
7. les traductions sensibles sont approuvées ;
8. le co-branding respecte les rôles juridiques ;
9. reduced-motion et fallback existent ;
10. la surface reste utilisable sur vieux appareil/faible réseau ;
11. l’absence WebGL ne bloque aucun contenu essentiel ;
12. une campagne expirée se retire correctement ;
13. un rollback restaure une version approuvée ;
14. une source retirée déclenche la revue des contenus dépendants ;
15. un contenu manquant ne produit pas d’UI cassée ;
16. le pays/la langue appliqués sont corrects ;
17. les mêmes fondations restent cohérentes entre web, Client, Pro, Control, Services, Agent, POS/TPE, Developer/Partner, Help, Jini/Jini Voice, cartes et documents ;
18. les animations ne retardent ni ne masquent une action financière ou opérationnelle critique.

---

## 31. Matrice de tests minimale

Tester au minimum :

- contenu factuel sans source ;
- source non approuvée ;
- source retirée après publication ;
- citation sans provenance ;
- carte historique non validée ;
- asset droits expirés ;
- traduction trop littérale signalée ;
- langue manquante avec fallback ;
- campagne expirée ;
- rollback ;
- reduced motion ;
- vieux Android ;
- TPE faible puissance ;
- faible réseau ;
- offline lorsque supporté ;
- absence WebGL ;
- asset CDN indisponible ;
- longue traduction ;
- co-branding partenaire ;
- page institutionnelle ;
- écran transactionnel sensible ;
- narration Client ;
- narration Pro ;
- Jini/Jini Voice ;
- document/reçu ;
- carte physique/virtuelle ;
- différence carte historique vs carte couverture ;
- tentative de publication par utilisateur non autorisé ;
- publication concurrente ;
- audit et preuve de revue.

---

## 32. Intégration aux documents canoniques existants

Cette Bible doit être référencée comme contrainte transverse par :

- `docs/00-fondations/04-design-system-global-de-mansa.md` ;
- `docs/00-fondations/experience-web-3d-site-vitrine.md` ;
- `docs/00-fondations/identite-visuelle-et-motion-design.md` ;
- `docs/00-fondations/motion-library.md` ;
- `docs/06-applications/48-1-web-experience-cms-seo-motion-canonique-mansa.md` ;
- `docs/06-applications/59-design-system-mansa-identite-visuelle-composants-mobiles-web-animations-accessibilite-themes-et-administration-centralisee.md` ;
- `docs/06-applications/74-application-client-mansa-compte-onboarding-kyc-wallet-paiements-transferts-cartes-epargne-securite-support-jini-administration-centralisee.md` ;
- `docs/06-applications/75-application-commercant-mansa.md` ;
- `docs/06-applications/76-application-tpe-mansa-encaissement-carte-nfc-qr-mobile-money-remboursement-hors-ligne-securite-supervision-administration.md` ;
- `docs/06-applications/78-site-web-public-mansa.md` ;
- `docs/06-applications/49-portail-admin-web-mansa-super-admin-operations-conformite-finance-securite-configuration-et-gouvernance.md` ;
- `docs/06-applications/50-portail-partenaires-developpeurs-mansa-api-integrations-webhooks-sandbox-cles-documentation-et-supervision.md` ;
- `docs/06-applications/61-plateforme-intelligence-artificielle-jini-mansa-assistant-conversationnel-automatisations-outils-modeles-memoire-controlee-securite-gouvernance-et-supervision.md` ;
- `docs/03-plateforme-transverse/jini-voice-telephonie-intelligente.md` ;
- `docs/03-plateforme-transverse/11-internationalisation-langues-et-localisation-de-mansa.md` ;
- `docs/03-plateforme-transverse/120-geographic-intelligence-territory-engine-mansa.md` ;
- `docs/communication-notification-studio/DESIGN-SYSTEM-BRAND-INTEGRATION.md` ;
- documents reçus/cartes/campagnes et toute nouvelle surface de marque.

Les implémentations futures doivent consommer les mêmes piliers, statuts, sources, règles de droits, classifications de vérité et composants narratifs au lieu de recréer une logique locale divergente.

---

## 33. Definition of Done

Le bloc `MANSA Heritage & Narrative` est considéré correctement intégré lorsqu’il existe une seule source de vérité versionnée, que les surfaces peuvent consommer des contenus approuvés et contextualisés, que MANSA Control gouverne sources/revues/assets/traductions/publications, que les règles de véracité empêchent les dérives historiques ou financières, et que l’identité conserve une trajectoire cohérente `héritage → présent → futur` sur toutes les surfaces sans nuire à la performance, la sécurité, la lisibilité ou l’accessibilité.
