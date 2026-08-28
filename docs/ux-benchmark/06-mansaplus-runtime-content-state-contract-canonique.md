# MANSA+ — contrat canonique runtime, composition, états et publication

> Statut : `SPECIFIED / DOCUMENTED`.
>
> Ce document complète `05-mansaplus-experience-shell-mini-products-motion-admin-canonique.md`, `04-client-navigation-shell-cards-smart-banners-mansaplus.md`, `03-partner-brand-platform-data-driven-admin-catalogue-attribution-economics.md`, les spécifications Loyalty/Rewards, les contrats d’attribution partenaire et les mini-produits spécialisés. Il ne remplace aucun moteur métier, financier, de réservation, de fidélité, d’éligibilité, de conformité ou de règlement existant.

## 1. Objet

MANSA+ doit fonctionner comme une **surface dynamique composée, versionnée et administrable**, mais jamais comme une page arbitraire dont le back-office pourrait casser les parcours métier.

La règle est :

```text
contenu administrable
+ composants autorisés
+ routes métier approuvées
+ règles d’éligibilité serveur
+ snapshot publié versionné
= expérience MANSA+ rendue au client
```

Le runtime mobile/web ne doit pas contenir une suite de marques, offres, campagnes, bannières ou mini-produits codés en dur. Inversement, le back-office ne doit jamais pouvoir inventer un comportement financier non supporté par une capability métier réelle.

## 2. Contrat du shell MANSA+

L’ordre canonique de base reste :

```text
Hero fidélité / Points / plan
Actions principales
Smart Banner Carousel
Panneau Mini-produits
Chips de découverte
Sections éditoriales
Marques / partenaires
Pour vous
Autour de moi
Grandes marques
Tendances / nouveautés
Historique / aide / mentions selon contexte
```

L’administration peut masquer, réordonner ou contextualiser certaines sections uniquement dans les limites du schéma autorisé. Le runtime conserve toujours les invariants de navigation, sécurité, accessibilité, performance et cohérence du programme de fidélité.

## 3. Snapshot de contenu publié

Le client ne doit pas assembler des morceaux provenant de versions administratives incohérentes.

Concept :

```text
MansaPlusExperienceSnapshot
id
version
countryCode
legalEntityId
appSurface
locale
segmentKey?
planKey?
validFrom
validUntil?
publishedAt
publishedBy
schemaVersion
contentHash
sections[]
assetsManifestVersion
eligibilityPolicyVersion
status
```

Règles :

- un snapshot publié est immuable ;
- une modification crée une nouvelle version ;
- le client reçoit une version cohérente de toutes les sections ;
- rollback = réactivation d’un snapshot déjà validé ;
- draft et preview ne sont jamais servis comme production par erreur ;
- une expiration de campagne ne nécessite pas nécessairement un nouveau binaire mobile ;
- les décisions d’éligibilité financières restent calculées côté serveur même si la présentation vient du snapshot.

## 4. Registre de composants autorisés

Le runtime supporte un registre fermé et versionné :

```text
LOYALTY_HERO
PRIMARY_ACTION_ROW
SMART_BANNER_CAROUSEL
MINI_PRODUCT_GRID
DISCOVERY_CHIP_ROW
FILTER_CHIP_ROW
PARTNER_GRID
PARTNER_HORIZONTAL_RAIL
EDITORIAL_HERO_CARD
EDITORIAL_CARD_GRID
NEARBY_MAP_SECTION
REWARD_OFFER_CARD
CAMPAIGN_PROGRESS_CARD
STICKY_CONTEXT_TABS
STICKY_CTA
FAQ_SECTION
EMPTY_STATE
LEGAL_NOTICE
```

Chaque type possède : schéma de données, limites de taille, comportements d’interaction, fallback, règles d’accessibilité, analytics autorisés et version minimale de l’application.

Le back-office compose une expérience à partir de ces briques ; il ne pousse pas du code exécutable ni des scripts arbitraires vers l’application.

## 5. Contrat des sections

Chaque section dynamique possède au minimum :

```text
sectionId
componentType
placementKey
position
countryScope[]
localeScope[]
audienceRule?
planScope[]?
capabilityRequirements[]
startsAt?
endsAt?
contentVersion
items[]
emptyBehavior
fallbackSectionId?
trackingKey
```

Une section peut être :

```text
ACTIVE
SCHEDULED
EXPIRED
DISABLED
INELIGIBLE_FOR_USER
UNSUPPORTED_BY_CLIENT
FAILED_TO_LOAD
CACHED_STALE
```

Le client ne montre jamais un conteneur vide inutile si `emptyBehavior=COLLAPSE`.

## 6. Banners — état et interaction

Le Smart Banner Carousel conserve les règles déjà spécifiées : swipe horizontal, pagination par points, aperçu possible du suivant, hauteur stable, animation douce, ciblage et fréquence.

Le runtime ajoute :

- impression comptée seulement après seuil de visibilité défini ;
- clic idempotent côté analytics ;
- CTA désactivé si destination non résolue ;
- fallback visuel local si asset distant absent ;
- préchargement uniquement des assets proches du viewport ;
- conservation du banner actif si l’utilisateur revient immédiatement ;
- reset du carousel selon policy à la prochaine session, pas à chaque re-render ;
- aucune auto-rotation agressive qui déplace un contenu pendant sa lecture ;
- reduced-motion désactive les transitions non nécessaires.

États :

```text
LOADING
READY
DRAGGING
SETTLING
CTA_PENDING
CTA_FAILED
ERROR_CACHED
EMPTY
```

## 7. Chips horizontales — contrat précis

Les chips `Offres rien que pour vous`, `Voyages`, `Shopping`, etc. restent sur une seule rangée horizontalement scrollable.

Invariants :

- scroll libre, pas de pagination écran par écran ;
- les chips cachées apparaissent progressivement depuis le bord ;
- largeur ajustée au texte ;
- inertie native/cohérente ;
- chip actif clairement différencié ;
- dernier chip complètement atteignable ;
- changement de chip ne remet pas la page au sommet ;
- le runtime mémorise chip sélectionné + offset horizontal pendant la navigation enfant ;
- navigation retour restaure chip, offset horizontal et offset vertical ;
- VoiceOver/TalkBack annonce état sélectionné ;
- aucune dépendance à un geste uniquement : focus/clavier et accessibilité restent possibles.

## 8. Header transformable et restauration du scroll

Le passage :

```text
EXPANDED_HEADER
-> TRANSITIONING
-> COMPACT_STICKY_HEADER
```

est calculé à partir d’un seuil stable. Le composant doit éviter les oscillations lorsque l’utilisateur bouge légèrement autour du seuil.

Le `NavigationRestoreState` mémorise au minimum :

```text
routeKey
snapshotVersion
verticalOffset
horizontalOffsetsBySection
selectedChipBySection
selectedContextTab
activeBannerIndex?
filtersHash?
searchQuery?
updatedAt
```

Le retour depuis une fiche partenaire, une offre, un hôtel, une eSIM, un lounge ou une carte cadeau doit restaurer le contexte précédent lorsque la version de contenu reste compatible.

Si le snapshot a changé entre-temps, le runtime restaure au mieux l’élément par identifiant stable ; sinon il revient à la section parente sans saut incohérent.

## 9. Panneau mini-produits et registre de routes

Chaque tuile est liée à un `MiniProductDefinition` :

```text
miniProductKey
routeKey
capabilityKey
countryScope[]
planRequirements[]
minimumAppVersion?
availabilityPolicy
iconAsset
labelKey
badgeRule?
order
status
```

Le routeur doit distinguer :

```text
AVAILABLE
AVAILABLE_WITH_PROVIDER
COMING_SOON
WAITLIST
TEMPORARILY_UNAVAILABLE
UNAVAILABLE_COUNTRY
UNAVAILABLE_PLAN
UNSUPPORTED_CLIENT
```

Le clic sur une tuile ne doit jamais aboutir à une page blanche. La destination est validée avant publication du snapshot.

## 10. Destination universelle d’une carte/offre

Une carte partenaire ne doit pas coder son comportement par nom de marque. Le runtime résout une destination typée :

```text
INTERNAL_ROUTE
MINI_PRODUCT_ROUTE
PARTNER_BOTTOM_SHEET
EXTERNAL_BROWSER
PARTNER_APP_DEEP_LINK
BOOKING_FLOW
GIFT_CARD_FLOW
PROMO_CODE_FLOW
OFFER_ACTIVATION_FLOW
LOYALTY_TRANSFER_FLOW
```

Champs conceptuels :

```text
Destination
kind
routeKey?
url?
deepLink?
fallbackUrl?
requiredCapabilities[]
trackingMode
attributionWindow?
requiresOfferActivation
requiresEligibilityPrecheck
```

Toute URL ou deep link est allowlistée et validée. Aucun contenu éditorial ne peut injecter un schéma d’URL arbitraire.

## 11. Bottom sheet partenaire — contrat runtime

La bottom sheet conserve le modèle visuel : fond dim/blur, poignée, hauteur dynamique, coins arrondis, animation slide/spring, logo, nom, avantage, pays, dates, conditions, instructions numérotées et CTA.

États internes :

```text
OPENING
READY
CHECKING_ELIGIBILITY
ELIGIBLE
INELIGIBLE
ACTIVATING
ACTIVATED
CTA_PENDING
CTA_FAILED
CLOSING
```

L’ouverture visuelle ne doit pas attendre une requête lente si les données éditoriales sont déjà en cache ; l’éligibilité peut charger ensuite avec skeleton localisé.

L’arrière-plan reste non-interactif lorsque la sheet est ouverte. Le focus accessibility est capturé puis restitué à l’élément déclencheur à la fermeture.

## 12. Instructions numérotées 1 / 2 / 3 / 4 / ...

Les instructions sont des données ordonnées et non un bloc de texte libre unique.

```text
OfferInstruction
id
offerCampaignId
position
numberLabel?
title?
body
iconKey?
helpLink?
visibilityRule?
localizedContent
```

Règles :

- 1, 2, 3, 4... sont générés selon l’ordre ;
- le nombre d’étapes n’est pas limité à quatre ;
- les étapes peuvent être 2, 3, 5 ou 7 selon le partenaire ;
- la présentation conserve cercle/repère visuel numéroté, alignement et rythme vertical ;
- la règle métier réellement vérifiée ne doit jamais être contredite par l’instruction affichée ;
- une campagne publiée référence une version immuable des instructions/conditions applicables à son activation.

## 13. Pré-vérification d’éligibilité

Avant d’afficher une promesse précise ou avant activation, le runtime peut appeler :

```text
POST /partner-offers/{offerId}/eligibility
```

Réponse conceptuelle :

```text
eligible
reasonCode?
ruleVersion
validUntil?
requiresActivation
requiredPaymentInstrument?
minimumSpend?
remainingUses?
remainingRewardCap?
```

Cette réponse améliore l’UX mais ne remplace jamais la validation définitive lors de la conversion.

Exemples de règles vérifiables : carte MANSA obligatoire, pays, devise, montant minimum, type de client, nombre maximal d’utilisations, dates, MCC/catégorie, canal online/offline, fenêtre d’attribution, plafond de récompense.

## 14. Paiement MANSA obligatoire lorsque l’offre l’exige

Si une campagne affiche `Payez avec votre carte MANSA`, la récompense dépend d’une transaction correspondante réellement observée et réconciliée.

Le clic ou l’ouverture de l’offre n’est jamais une preuve suffisante.

Flux :

```text
Offer viewed
-> optional activation
-> attribution context created
-> qualifying transaction observed
-> eligibility/rule evaluation
-> pending reward
-> settlement/reconciliation evidence
-> reward confirmed
```

En cas d’annulation, refund ou chargeback, le moteur Loyalty applique la politique de reversal canonique.

## 15. Cohérence offre affichée / règle serveur

Une campagne publique est liée à :

```text
offerContentVersion
eligibilityRuleVersion
rewardRuleVersion
termsVersion
attributionPolicyVersion
```

La publication est refusée si une phrase comme `10 Miles par 1 000 FCFA`, `nouveaux clients uniquement` ou `paiement carte MANSA obligatoire` ne peut pas être reliée à une règle machine correspondante.

L’admin peut rédiger une explication marketing, mais les paramètres financiers sensibles viennent des moteurs canoniques et ne sont pas simplement du texte libre.

## 16. Longues listes de marques

La zone partenaires doit pouvoir continuer en profondeur sans être une grille figée de quelques logos.

Le runtime utilise :

- cursor pagination ;
- virtualisation des grandes listes ;
- lazy load d’images ;
- placeholders stables ;
- section IDs stables ;
- cache par snapshot/version ;
- déduplication des marques entre sections selon politique ;
- limite de préfetch ;
- footer/aide toujours accessibles ;
- bouton ou ancre de retour au haut quand la longueur le justifie.

Une nouvelle page de résultats peut être déclenchée pour `Voir tout` plutôt que charger indéfiniment des milliers d’éléments sur la Home MANSA+.

## 17. Recherche, filtres et résultats

La recherche MANSA+ peut couvrir : marque, catégorie, offre, destination, mini-produit et partenaire local.

État de recherche :

```text
query
selectedCategory
filters
sort
countryContext
locationContext?
snapshotVersion
cursor
```

Le runtime sépare filtres éditoriaux et filtres métier. Une puce `Annulation gratuite`, par exemple, doit être soutenue par un attribut fournisseur réel lorsqu’elle filtre des réservations.

## 18. Autour de moi

`Autour de moi` est activé uniquement après permission appropriée et capability pays.

Règles :

- l’absence de permission ne bloque jamais MANSA+ ;
- fallback vers ville choisie ou contenu national ;
- précision minimale nécessaire ;
- pas de stockage de trajectoire à des fins de récompense sans consentement et base légale ;
- distance et disponibilité peuvent être recalculées ;
- un partenaire fermé/indisponible ne doit pas être présenté comme immédiatement utilisable si l’information est connue.

## 19. Personnalisation sans casser la lisibilité

Les rails `Pour vous` peuvent utiliser segmentation/recommandations, mais :

- sponsorisé est identifié ;
- l’utilisateur garde accès aux catégories générales ;
- une recommandation n’altère jamais les règles d’éligibilité ;
- aucun profil sensible n’est inféré pour cibler une cause/don ou produit financier sans fondement approprié ;
- les métriques utilisées suivent les règles privacy/consentement ;
- un fallback non personnalisé existe.

## 20. Publication admin

Workflow canonique :

```text
DRAFT
-> CONTENT_REVIEW
-> RULE_VALIDATION
-> LINK_VALIDATION
-> PREVIEW
-> MAKER_CHECKER_IF_REQUIRED
-> SCHEDULED
-> PUBLISHED
-> SUPERSEDED | ROLLED_BACK | EXPIRED
```

La publication lance au minimum :

- validation JSON/schema ;
- détection de routes inconnues ;
- vérification des assets ;
- vérification des dates ;
- conflit de priorité ;
- capabilities/pays ;
- deep links et URLs ;
- présence des versions légales ;
- cohérence reward/rule/content ;
- compatibilité version client ;
- accessibilité structurelle de base ;
- preview mobile petits/grands écrans.

## 21. Preview réelle

Le preview doit permettre :

- iOS et Android ;
- petits et grands écrans ;
- langue ;
- pays ;
- plan utilisateur ;
- nouveau/ancien client ;
- état connecté/déconnecté si pertinent ;
- reduced motion ;
- taille de police augmentée ;
- réseau lent simulé ;
- image manquante ;
- partenaire indisponible ;
- offre inéligible ;
- liste vide.

Le preview affiche clairement qu’il s’agit d’un brouillon et ne déclenche aucune vraie récompense, réservation ou conversion partenaire.

## 22. Cache et réseau faible

Le client peut conserver le dernier snapshot compatible.

Stratégie :

```text
fresh snapshot -> render
network unavailable + valid cache -> render cached + mark freshness internally
cache incompatible -> render safe local shell
```

Ne jamais conserver une promesse financière expirée uniquement parce qu’elle est en cache. Les offres sensibles disposent d’une vérification online avant activation/conversion lorsque nécessaire.

Assets : CDN, dimensions adaptées, format moderne supporté, placeholders et limites de poids.

## 23. Contrat de fraîcheur

Chaque item peut déclarer :

```text
contentFreshness
eligibilityFreshness
priceFreshness
availabilityFreshness
```

Exemple : un texte éditorial peut vivre plusieurs heures en cache ; un prix de voyage ou une disponibilité Fast Track doit être revalidé plus près de la décision utilisateur.

Le runtime n’affiche jamais un ancien prix comme garanti lorsqu’une revalidation fournisseur est requise.

## 24. Analytics produit

Événements possibles :

```text
mansaplus_snapshot_loaded
mansaplus_section_impression
mansaplus_banner_impression
mansaplus_banner_click
mansaplus_chip_selected
mansaplus_partner_card_opened
mansaplus_bottom_sheet_opened
mansaplus_offer_eligibility_checked
mansaplus_offer_activated
mansaplus_destination_opened
mansaplus_mini_product_opened
mansaplus_scroll_restore_applied
```

Ils ne transportent pas de code OTP, secret, numéro de carte complet ni données personnelles inutiles.

Les événements conversion/reward restent ceux des moteurs Attribution/Loyalty canoniques pour éviter le double comptage.

## 25. Performance budgets

Objectifs de conception :

- première structure visible sans attendre toutes les marques ;
- pas de chargement simultané de centaines d’images ;
- pas de re-render complet lors du choix d’un chip ;
- scroll fluide sur appareil Android milieu de gamme ;
- virtualisation dès seuil défini ;
- animations sur propriétés adaptées ;
- images décodées/redimensionnées raisonnablement ;
- instrumentation des long frames/jank ;
- dégradation propre sous réseau lent.

Les budgets chiffrés finaux sont définis par la stratégie performance canonique et testés sur appareils réels représentatifs des pays cibles.

## 26. Accessibilité

Exigences :

- ordre de lecture cohérent ;
- labels des logos/marques ;
- état selected des chips ;
- pagination du carousel compréhensible ;
- bottom sheet avec focus trap et fermeture accessible ;
- instructions numérotées annoncées correctement ;
- Dynamic Type/font scaling ;
- touch targets suffisants ;
- contraste ;
- reduced motion ;
- aucun contenu essentiel transmis uniquement par couleur/animation ;
- CTA sticky ne masque pas le dernier contenu.

## 27. Compatibilité version client

Un composant ou comportement possède `minClientVersion` si nécessaire.

Lorsqu’un ancien client reçoit un snapshot contenant une brique inconnue :

- il ignore seulement la section si elle est non critique ;
- ou reçoit un fallback déclaré ;
- il ne crash jamais ;
- une fonctionnalité réglementaire/financière critique ne doit pas être servie sur un client incompatible.

## 28. Multi-pays et multi-langues

Chaque snapshot est résolu avec :

```text
app
country
legal entity
locale
currency context
plan
segment
capabilities
```

Une campagne non autorisée dans le pays est absente, pas seulement grisée. Les conditions, frais, valeurs de points, fournisseurs, catalogues eSIM, lounges, gift cards et expériences peuvent différer par pays.

Les textes traduits restent liés à la même version de règles ; une traduction ne doit pas modifier le sens financier ou légal.

## 29. États vides et erreurs

Le composant doit distinguer :

```text
NO_CONTENT_CONFIGURED
NO_ELIGIBLE_CONTENT
NO_SEARCH_RESULTS
PROVIDER_UNAVAILABLE
CONTENT_EXPIRED
NETWORK_UNAVAILABLE
UNSUPPORTED_VERSION
LOCATION_PERMISSION_MISSING
```

Le message et le CTA dépendent de la cause. Exemple : `Aucune offre pour le moment` n’est pas équivalent à `Connexion indisponible`.

## 30. Observabilité

MANSA Control doit suivre :

- snapshot publish/rollback ;
- taux de chargement réussi ;
- sections inconnues/invalides ;
- erreurs de destination ;
- assets cassés ;
- provider unavailable ;
- temps de rendu ;
- jank/long frames agrégés ;
- taux d’ouverture partenaires ;
- eligibility errors ;
- funnels activation -> conversion -> reward via les moteurs appropriés ;
- taux de cache/fallback ;
- versions clients incompatibles.

## 31. Kill switches ciblés

Pouvoir désactiver sans nouveau binaire :

- un banner ;
- une campagne ;
- une marque ;
- un mécanisme d’offre ;
- une destination externe ;
- un mini-produit ;
- un fournisseur ;
- une section de personnalisation ;
- un pays/segment.

Le kill switch de présentation ne doit jamais supprimer les historiques, récompenses déjà dues, réservations ou obligations financières.

## 32. Cohérence avec Épargne, Dons et autres espaces

MANSA+ ne devient pas le propriétaire des produits financiers simplement parce qu’il affiche une récompense liée à eux.

- Épargne monétaire reste `Finance > Épargne` ;
- Pocket Points/Miles reste Loyalty/MANSA+ ;
- une campagne promotionnelle liée à l’épargne peut être visible dans MANSA+ mais renvoie vers Finance pour gérer l’argent ;
- Dons institutionnels et Cagnottes gardent leurs moteurs et workflows propres ;
- MANSA+ peut mettre en avant une campagne de don vérifiée, mais ne contourne jamais son statut de publication/contrôle ;
- Voyages/eSIM/Lounges/Fast Track/Gift Cards restent des mini-produits avec moteurs spécialisés.

## 33. Modèles conceptuels complémentaires

Sans dupliquer les modèles autoritatifs existants :

```text
MansaPlusExperienceSnapshot
MansaPlusSection
MansaPlusSectionItem
ComponentDefinition
MiniProductDefinition
Destination
NavigationRestoreState
ContentPublication
ContentValidationResult
ContentAudienceRule
ContentAssetReference
```

Les entités `Partner`, `PartnerOffer`, `OfferCampaign`, `OfferInstruction`, `RewardRule`, `AttributionClick`, `RewardAdjustment`, `DonationCampaign`, `SavingsGoal`, etc. restent autoritatives dans leurs domaines respectifs.

## 34. Tests d’acceptation minimum

1. carousel swipe + pagination ;
2. aperçu du banner suivant ;
3. fallback asset cassé ;
4. chip horizontal continu avec élément suivant apparaissant depuis le bord ;
5. dernier chip accessible ;
6. selected chip conservé au retour ;
7. offset vertical restauré après ouverture d’une marque ;
8. header grand -> compact sans oscillation ;
9. reduced motion ;
10. bottom sheet blur/dim et focus accessibility ;
11. instructions 2, 4 et 7 étapes ;
12. carte partenaire vers bottom sheet ;
13. carte partenaire vers browser ;
14. deep link app partenaire + fallback browser ;
15. URL non allowlistée refusée à la publication ;
16. mini-produit indisponible sans page blanche ;
17. campagne hors pays absente ;
18. campagne plan non éligible correctement traitée ;
19. carte MANSA obligatoire : transaction éligible ;
20. carte MANSA obligatoire : paiement autre moyen refusé pour récompense ;
21. minimum spend non atteint ;
22. fenêtre d’attribution expirée ;
23. reward cap atteint ;
24. refund -> reward reversal selon policy ;
25. snapshot atomique cohérent ;
26. rollback snapshot ;
27. ancien client avec composant inconnu ;
28. réseau faible avec cache ;
29. offre financière expirée non activable depuis cache ;
30. longues listes virtualisées ;
31. footer/aide accessible malgré profondeur ;
32. preview pays/langue/plan ;
33. preview Dynamic Type ;
34. publication refusée si reward copy et rule divergent ;
35. publication refusée si route inexistante ;
36. analytics impression sans double comptage ;
37. conversion/reward non dupliqués par analytics UI ;
38. kill switch campagne ;
39. promotion Épargne renvoie vers Finance ;
40. mise en avant Don respecte statut institutionnel publié.

## 35. Critère de complétude

Cette spécification est considérée couverte seulement lorsque l’expérience dynamique peut être décrite et testée de bout en bout :

```text
admin draft
-> validation
-> preview
-> publication snapshot
-> téléchargement client
-> rendu shell
-> interaction banner/chip/card
-> ouverture partenaire/mini-produit
-> éligibilité
-> destination
-> conversion métier
-> reward/booking/etc. dans moteur spécialisé
-> retour avec contexte restauré
-> observabilité
-> rollback/kill switch
```

La présence d’un écran visuellement réussi sans ce contrat de données, d’états, de règles, de publication et de restauration n’est pas suffisante pour considérer MANSA+ comme spécifié de manière exploitable.