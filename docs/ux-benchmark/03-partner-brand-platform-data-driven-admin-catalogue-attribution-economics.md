# MANSA — Partner & Brand Platform data-driven

> Complément normatif de `02-rewards-brands-partners-marketplace.md`.
> Cible principale : **application Client MANSA + Admin/CMS de configuration**.
> Principe : une marque, une PME, un commerce, une offre ou une campagne standard doit pouvoir être ajoutée, modifiée, suspendue ou retirée **sans changement de code mobile et sans nouvelle version de l’application**.
> Priorité géographique : **Mali -> Afrique de l’Ouest -> Afrique -> international**.

## 1. Objectif produit

La Partner & Brand Platform transforme l’espace `Récompenses MANSA` en moteur générique capable d’accueillir progressivement :

- commerces et PME maliens ;
- restaurants, supermarchés, stations-service, hôtels, transport, télécom, santé, mode, e-commerce et services ;
- marques régionales d’Afrique de l’Ouest ;
- marques africaines ;
- grandes marques internationales réellement accessibles ;
- campagnes directes MANSA ;
- catalogues provenant d’agrégateurs ou réseaux partenaires autorisés.

La plateforme ne dépend d’aucune marque particulière. Uber, Nike, une pharmacie de Bamako ou une PME locale sont des **données configurées**, pas des branches spécifiques dans le code.

## 2. Position dans l’application Client

Les marques ne reçoivent pas un onglet principal autonome. Elles vivent dans :

```text
Récompenses MANSA
├── Solde de points
├── Gagner
├── Utiliser
├── Avantages
├── Plus
├── Pour vous
├── Près de vous
├── Offres & Marques
├── Mali
├── Afrique de l’Ouest
├── Afrique
├── International
├── Grandes marques
├── Catégories
├── Miles / Voyage          [conditionnel]
├── Séjours                 [conditionnel]
├── eSIM                    [conditionnel]
├── Cartes cadeaux          [conditionnel]
└── Historique récompenses
```

L’ordre réel des blocs est piloté par configuration, expérimentation et disponibilité pays. Il ne doit pas être figé dans le binaire mobile.

## 3. Architecture fonctionnelle

La plateforme est divisée en neuf capacités :

1. **Brand Registry** — identité marque/commerçant et assets autorisés ;
2. **Offer Catalog** — offres, campagnes, catégories, ciblage et disponibilité ;
3. **Reward Rules Engine** — taux de base et boosts partenaires ;
4. **Editorial Content Engine** — bio, hero, explication, FAQ, conditions et contenus pédagogiques ;
5. **Partner Attribution Gateway** — clic, redirection, session, conversion et confirmation ;
6. **Partner Network Adapters** — import et synchronisation depuis agrégateurs/réseaux ;
7. **Campaign Economics** — coûts, commissions, financement, marge et ROI ;
8. **Partner Operations** — pipeline commercial, KYB/due diligence, contrat, test, lancement, renouvellement ;
9. **Remote Catalogue Delivery** — API/config distante, cache, versions, rollback et feature flags.

## 4. Modèle de source partenaire

Source canonique :

```text
MANSA_DIRECT
PARTNER_NETWORK
MANSA_MERCHANT
BANK_OR_CARD_PARTNER
TRAVEL_PARTNER
OTHER_APPROVED_SOURCE
```

### 4.1 MANSA_DIRECT

Contrat direct entre MANSA et le partenaire. MANSA maîtrise l’offre, les assets fournis, la facturation, les règles de récompense et les conditions négociées.

### 4.2 PARTNER_NETWORK

Offre importée via un réseau d’affiliation, agrégateur ou autre intermédiaire autorisé. L’interface Client ne doit pas laisser croire qu’il s’agit d’un accord direct si ce n’est pas le cas.

### 4.3 Règles communes

Chaque source possède :

- `sourceId` ;
- `sourceType` ;
- `status` ;
- pays couverts ;
- devises ;
- mécanisme d’attribution ;
- fréquence de synchronisation ;
- priorité ;
- politique de réconciliation ;
- SLA contractuel référencé ;
- date de début/fin ;
- kill switch.

Aucune clé réelle, credential ou secret partenaire n’est documenté dans Git.

## 5. Brand Registry

### 5.1 MerchantBrand

Champs indicatifs :

```text
id
canonicalName
displayName
legalEntityReference?
sourceType
sourceId?
merchantIds[]
countryCodes[]
regionCodes[]
categoryIds[]
partnerStatus
availabilityStatus
brandProfileId
assetPolicyStatus
externalReference?
createdAt
updatedAt
```

### 5.2 BrandProfile

Contenu client versionné :

- mini-bio ;
- description longue ;
- activité ;
- proposition de valeur ;
- disponibilité locale/internationale ;
- présence en ligne/en magasin ;
- pays desservis ;
- conditions de livraison/service ;
- coordonnées publiques autorisées ;
- langues ;
- contenu FR ;
- contenu Bambara ;
- autres locales disponibles ;
- date publication ;
- version ;
- statut modération.

### 5.3 BrandAsset

Types :

```text
LOGO
LOGO_DARK
LOGO_LIGHT
HERO
CARD_IMAGE
GALLERY_IMAGE
ICON
LEGAL_MARK
```

Métadonnées obligatoires : source, autorisation d’utilisation, propriétaire, date d’expiration éventuelle, dimensions, hash, statut de validation.

Un commerce sans logo officiel reçoit uniquement un fallback neutre :

```text
initiales + icône de catégorie + fond MANSA neutre
```

Aucun faux logo officiel ne doit être généré.

## 6. Offer Catalog

Une marque peut avoir plusieurs offres simultanées.

### 6.1 PartnerOffer

Champs principaux :

```text
id
brandId
sourceType
sourceOfferReference?
title
summary
localizedContentId
availability = ONLINE | IN_STORE | BOTH
countryCodes[]
regionCodes[]
cityIds[]
categoryIds[]
startAt
endAt
status
rewardRuleId
commercialModelId
attributionPolicyId
targetingPolicyId
budgetPolicyId
termsVersionId
ctaType
priority
sponsoredPlacement
```

### 6.2 Cycle de vie

```text
DRAFT
IN_REVIEW
APPROVED
SCHEDULED
ACTIVE
PAUSED
EXPIRED
ARCHIVED
REJECTED
```

Une offre ACTIVE référence une version immuable de ses règles commerciales et de récompense.

## 7. BaseRewardRule vs PartnerBoostRule

MANSA sépare impérativement le gain standard du programme et les promotions partenaires.

### 7.1 BaseRewardRule

Exemple conceptuel :

```text
Plan MANSA A / Mali / XOF
1 point par tranche de 5 000 XOF
```

Variables possibles :

- pays ;
- devise ;
- plan ;
- type de compte ;
- catégorie ;
- canal ;
- dates ;
- plafond ;
- exclusions ;
- opération éligible.

### 7.2 PartnerBoostRule

Formules :

```text
POINTS_PER_AMOUNT
MULTIPLIER
BONUS_POINTS
CASHBACK_PERCENT
CASHBACK_FIXED
DISCOUNT_PERCENT
DISCOUNT_FIXED
HYBRID
```

Exemples purement illustratifs :

```text
10 points / 10 000 XOF
9 points / 10 EUR
x5 points
3 % cashback
1 000 XOF de remise
+100 points première commande
```

### 7.3 Cumulabilité

Politique configurable :

```text
BASE_ONLY
BOOST_ONLY
BASE_PLUS_BOOST
HIGHEST_ONLY
CUSTOM_POLICY
```

Chaque `RewardAccrual` conserve un snapshot immuable :

- règle de base appliquée ;
- boost appliqué ;
- version ;
- montant éligible ;
- devise ;
- taux de conversion éventuel ;
- résultat ;
- source de financement ;
- date de calcul.

## 8. Fiche marque/offre avant achat

Le clic sur une marque ne redirige jamais directement par défaut. MANSA affiche d’abord une fiche éditoriale.

Ordre recommandé :

```text
Hero / image
Logo + nom
Mini-bio marque
Résumé offre
Badge récompense
Disponibilité
Pays / régions
Pourquoi cette offre
Conditions principales
Instructions numérotées
Minimum / plafond
Moyen de paiement éligible
Fenêtre d’attribution
Exclusions
FAQ
Conditions complètes
CTA Acheter / Voir l’offre
```

Après action, la même fiche peut afficher :

```text
CLIC ENREGISTRÉ
ACHAT DÉTECTÉ
RÉCOMPENSE EN ATTENTE
RÉCOMPENSE CONFIRMÉE
RÉCOMPENSE REFUSÉE
RÉCOMPENSE ANNULÉE
```

## 9. Editorial Content Engine

Les contenus ne sont pas codés dans l’application.

### 9.1 EditorialContent

```text
id
contentType
locale
title
subtitle
shortBody
longBody
sections[]
faq[]
legalDisclosure?
heroAssetId?
version
status
publishedAt
```

Types :

```text
BRAND_BIO
OFFER_EXPLANATION
PRODUCT_STORY
MILES_EDUCATION
TRAVEL_EDUCATION
INVESTMENT_EDUCATION
CREDIT_EDUCATION
INSURANCE_EDUCATION
CRYPTO_EDUCATION
```

Pattern normatif : **expliquer avant d’agir**.

Pour les produits à risque ou réglementés, le contenu inclut clairement risques, limites, disponibilité pays et caractère conditionnel.

## 10. Admin/CMS — workflow sans code

Workflow standard :

```text
Créer partenaire/marque
-> identité
-> assets autorisés
-> bio/descriptions localisées
-> catégories
-> pays/régions
-> présence online/in-store
-> créer offre/campagne
-> choisir Base/Boost applicable
-> définir points/cashback/remise
-> conditions
-> URL/deep-link
-> attribution
-> dates
-> ciblage segments/plans
-> minimum/plafond/limites
-> budget
-> preview mobile
-> simulation
-> contrôle maker-checker si sensible
-> publication
-> monitoring
-> pause/archivage
```

### 10.1 Permissions

RBAC/ABAC indicatif :

- `PARTNER_VIEWER` ;
- `PARTNER_EDITOR` ;
- `CAMPAIGN_MANAGER` ;
- `CONTENT_REVIEWER` ;
- `FINANCE_REVIEWER` ;
- `COMPLIANCE_REVIEWER` ;
- `PARTNER_APPROVER` ;
- `SUPER_ADMIN`.

Aucun utilisateur ne doit pouvoir modifier seul une règle sensible si le maker-checker est requis.

### 10.2 Simulation avant publication

L’Admin saisit : montant, pays, devise, plan client, canal, catégorie et période. Le moteur retourne :

- points de base ;
- boost ;
- cashback/remise ;
- coût partenaire ;
- coût MANSA ;
- revenu MANSA ;
- marge estimée ;
- règle retenue ;
- éventuel conflit de cumulabilité.

## 11. Remote Catalogue Delivery

Une marque publiée apparaît dynamiquement via API/config distante.

### 11.1 API logique

```text
GET /client/rewards/home
GET /client/rewards/brands
GET /client/rewards/brands/:id
GET /client/rewards/offers
GET /client/rewards/offers/:id
GET /client/rewards/categories
GET /client/rewards/history
```

Filtres : pays, ville, langue, plan, catégorie, online/in-store, proximité, disponibilité, recherche.

### 11.2 CatalogueVersion

Chaque publication produit une version :

```text
catalogueVersion
publishedAt
countryScope
minimumClientSchemaVersion
contentHash
rollbackFrom?
```

Le client stocke une version cache et sait afficher `CACHED` / `STALE` / `OFFLINE`.

### 11.3 Rollback

L’Admin peut revenir à une version précédente en cas :

- mauvaise règle ;
- lien partenaire cassé ;
- asset non autorisé ;
- prix/récompense incorrect ;
- problème légal ;
- fraude ;
- indisponibilité partenaire.

## 12. Feature flags et kill switches

Exemples :

```text
rewards.enabled
rewards.marketplace.enabled
rewards.partnerBoosts.enabled
rewards.externalAttribution.enabled
rewards.nearby.enabled
rewards.miles.enabled
rewards.travel.enabled
rewards.esim.enabled
rewards.giftCards.enabled
partner.<id>.enabled
offer.<id>.enabled
country.<code>.partnerMarketplace.enabled
```

Kill switch immédiat par marque, source, pays, offre ou type d’attribution.

## 13. Attribution et redirection

Flux normatif :

```text
OfferDetail
-> CTA
-> PartnerOfferClick
-> AttributionSession
-> URL partenaire allowlistée
-> REDIRECTED
-> achat partenaire
-> événement retour contractuel
-> PartnerPurchaseEvent
-> RewardAccrual(PENDING)
-> vérification/réconciliation
-> CONFIRMED | REJECTED
-> RewardLedger
```

Sources de confirmation admises :

- API partenaire ;
- webhook ;
- réseau d’affiliation ;
- fichier de réconciliation ;
- transaction matching autorisé ;
- autre mécanisme approuvé.

Sans mécanisme réel, aucune promesse d’attribution automatique.

## 14. Sécurité attribution

Obligatoire :

- HTTPS ;
- allowlist domaines ;
- anti-open-redirect ;
- session signée ou nonce ;
- expiration ;
- protection replay ;
- idempotence ;
- validation source/partner ;
- contrôle montant/devise ;
- déduplication événements ;
- rate limit ;
- audit immuable ;
- chiffrement credentials côté serveur ;
- aucun PAN/carte brute dans le flux d’attribution.

## 15. États d’attribution

```text
CREATED
CLICKED
REDIRECTED
PURCHASE_DETECTED
PENDING
CONFIRMED
REJECTED
REVERSED
EXPIRED
DISPUTED
```

Le Client doit comprendre pourquoi une récompense est encore en attente.

## 16. Retours, remboursements et reversals

Un remboursement partenaire peut produire :

```text
PENDING -> CANCELLED
CONFIRMED -> REVERSED
```

Aucun historique n’est supprimé. Le ledger fidélité conserve récompense originale + reversal.

## 17. Partner Network Adapter

Interface abstraite indicative :

```text
PartnerNetworkProvider
- fetchBrands(cursor)
- fetchOffers(cursor)
- fetchOfferChanges(since)
- validateRedirect(url)
- receiveConversion(event)
- fetchConversions(range)
- fetchCommissionStatement(period)
- acknowledgeReconciliation(id)
- healthCheck()
```

Aucune dépendance métier ne doit importer directement un SDK d’un réseau précis hors adapter.

## 18. Synchronisation catalogue externe

Pipeline :

```text
INGEST
-> VALIDATE
-> NORMALIZE
-> MAP_COUNTRY
-> MAP_CURRENCY
-> MAP_CATEGORY
-> DEDUPLICATE
-> MODERATE
-> READY_FOR_REVIEW
-> PUBLISH
```

Règles :

- ne pas publier automatiquement une offre non revue si la politique l’interdit ;
- ne pas afficher une marque au Mali si le partenaire ne dessert pas le Mali ;
- gérer les devises correctement ;
- détecter doublons directs/réseau ;
- priorité MANSA_DIRECT configurable en cas de conflit ;
- conserver la provenance.

## 19. Modèles commerciaux

`CommercialModel` supporte :

```text
ATTRIBUTED_SALE_COMMISSION
CPA
SPONSORED_CAMPAIGN
PREMIUM_PLACEMENT
PARTNER_FUNDED_REWARD
CO_FUNDED_REWARD
FIXED_CAMPAIGN_FEE
REVENUE_SHARE
HYBRID
```

Aucun pourcentage n’est codé dans l’application.

## 20. Campaign Economics

Chaque transaction/campagne conserve :

- GMV attribué ;
- commission brute partenaire ;
- commission réseau/agrégateur ;
- coût points/cashback ;
- part partenaire ;
- part MANSA ;
- taxes ;
- coût acquisition ;
- revenu net MANSA ;
- marge ;
- statut facture ;
- statut réconciliation.

Formule illustrative :

```text
marge MANSA = revenu partenaire
             - coût récompense financé par MANSA
             - commission réseau
             - coûts variables attribuables
             - taxes applicables
```

Les règles comptables/fiscales finales sont validées par juridiction.

## 21. Placement sponsorisé

Si une marque paie pour une visibilité supérieure :

- la règle de ranking est auditée ;
- le placement sponsorisé peut être identifié lorsque requis ;
- le paiement ne doit pas contourner règles légales, conformité ou disponibilité pays ;
- les recommandations personnalisées gardent des critères d’utilité client ;
- un partenaire désactivé ne peut acheter sa réactivation via sponsoring.

## 22. Ranking et découverte

Signaux possibles :

- pays/ville ;
- proximité ;
- catégorie favorite ;
- historique d’usage avec consentement/objectif légitime ;
- pertinence du plan ;
- période ;
- disponibilité réelle ;
- popularité ;
- taux de conversion ;
- offre sponsorisée ;
- budget restant ;
- sécurité/fraude ;
- diversité ;
- nouveauté.

Le ranking ne doit jamais annoncer comme disponible une offre inactive.

## 23. Stratégie Mali / Afrique

Ordre recommandé au lancement :

```text
1. Partenaires maliens à forte fréquence d’usage
2. PME/commerces Bamako et grandes villes
3. Entreprises Afrique de l’Ouest réellement accessibles
4. Partenaires panafricains
5. Grandes marques internationales desservant réellement les clients
```

Catégories prioritaires :

- alimentation ;
- restaurants ;
- télécom ;
- Mobile Money ;
- transport ;
- carburant ;
- santé/pharmacie ;
- mode ;
- électronique ;
- hôtels ;
- voyage ;
- éducation ;
- événements ;
- e-commerce ;
- services du quotidien.

## 24. Disponibilité réelle et livraison

Une marque internationale peut exister dans le catalogue global sans être visible au Mali.

`AvailabilityPolicy` vérifie :

- pays ;
- livraison ;
- devise ;
- méthode de paiement ;
- restrictions produit ;
- attribution active ;
- contrat/réseau actif ;
- date ;
- stock/état si information disponible.

## 25. Onboarding partenaire commercial

Pipeline :

```text
PROSPECT
CONTACTED
QUALIFIED
NEGOTIATION
DUE_DILIGENCE
KYB_REVIEW
CONTRACT_REVIEW
CONTRACTED
CONFIGURATION
SANDBOX_TEST
READY_FOR_LAUNCH
ACTIVE
PAUSED
RENEWAL
ENDED
REJECTED
```

Chaque étape possède owner, date, notes structurées, preuves, tâches, statut et approbations.

## 26. Checklist avant lancement d’un partenaire

- identité juridique vérifiée lorsque nécessaire ;
- contrat signé/référencé ;
- droit d’utilisation des assets validé ;
- pays éligibles validés ;
- offre et barème relus ;
- financement récompense documenté ;
- URL/deep link testé ;
- attribution testée ;
- webhook/API idempotent si applicable ;
- scénario remboursement testé ;
- réconciliation testée ;
- support/escalade définis ;
- date début/fin correcte ;
- preview Client validée ;
- analytics actifs ;
- kill switch vérifié.

## 27. Portail partenaire futur

Option future, pas nécessaire au premier lancement.

Capacités :

- soumettre assets ;
- proposer bio/offres ;
- voir statuts d’approbation ;
- voir impressions/clics/conversions ;
- télécharger factures/relevés ;
- suivre budget ;
- créer tickets ;
- consulter règles d’intégration.

Toute publication reste soumise à politique d’approbation MANSA.

## 28. UX réseau faible

États par composant :

```text
LOADING
CACHED
STALE
OFFLINE
ERROR
EMPTY
READY
```

Règles :

- texte et conditions prioritaires sur images ;
- lazy loading ;
- miniatures compressées ;
- cache catalogue versionné ;
- fallback logo neutre ;
- CTA externe désactivé proprement si session d’attribution ne peut être créée ;
- aucune fausse confirmation hors ligne.

## 29. Accessibilité

- nom texte à côté du logo ;
- alt des images ;
- contraste AA ;
- taille texte dynamique ;
- CTA descriptif ;
- instructions utilisables sans couleur ;
- support lecteur écran ;
- `reduceMotion` ;
- aucune information critique dans une animation seule.

## 30. Motion et design

La marketplace utilise l’identité MANSA :

- hero cards originales ;
- halos/gradients définis par tokens MANSA ;
- légère haptique au changement de sélection ;
- transitions courtes ;
- carrousels avec snap ;
- aucun blur excessif sur Android modeste ;
- fallback surfaces opaques ;
- images partenaires au service de la lisibilité ;
- aucune reproduction pixel-perfect du benchmark.

## 31. Notifications

Événements utiles :

```text
REWARD_PENDING
REWARD_CONFIRMED
REWARD_REJECTED
REWARD_REVERSED
OFFER_EXPIRING
PARTNER_CAMPAIGN_PAUSED
ATTRIBUTION_DELAYED
```

Les notifications marketing restent séparées des notifications transactionnelles essentielles.

## 32. Analytics Client

- impression ;
- ouverture marque ;
- ouverture offre ;
- CTR ;
- scroll fiche ;
- clic CTA ;
- retour dans MANSA ;
- conversion détectée ;
- reward pending ;
- reward confirmed ;
- reject/reversal ;
- temps de confirmation.

## 33. Analytics Business

- GMV attribué ;
- ventes ;
- nouveaux clients ;
- fréquence ;
- panier moyen ;
- coût récompense ;
- commission ;
- marge ;
- CPA ;
- ROI campagne ;
- budget consommé ;
- taux de rejet ;
- taux de reversal ;
- fraude ;
- délai de réconciliation.

## 34. Conformité et confidentialité

- minimiser les données envoyées au partenaire ;
- ne jamais partager plus que le contrat/consentement permet ;
- documenter finalité et rétention ;
- séparer tracking marketing et obligations transactionnelles ;
- gérer droits de retrait lorsque applicables ;
- aucune donnée sensible dans URL ;
- aucune promesse commerciale non contractée.

## 35. Tests fonctionnels

Scénarios minimum :

1. créer marque Mali ;
2. ajouter bio FR/Bambara ;
3. ajouter logo autorisé ;
4. créer offre x5 ;
5. créer offre cashback ;
6. tester cumul base + boost ;
7. publication programmée ;
8. apparition Client sans mise à jour app ;
9. cache catalogue ;
10. pause instantanée ;
11. rollback ;
12. redirection valide ;
13. domaine non allowlisté refusé ;
14. webhook dupliqué idempotent ;
15. achat remboursé -> reversal ;
16. offre non disponible Mali non visible ;
17. import réseau + déduplication ;
18. marge campagne calculée ;
19. reward pending puis confirmed ;
20. réseau faible et image absente.

## 36. Tests sécurité

- open redirect ;
- falsification nonce ;
- replay webhook ;
- injection URL ;
- IDOR Admin/Client ;
- privilèges maker-checker ;
- modification règle publiée ;
- spoof partenaire ;
- fuite données query string ;
- rate limiting ;
- upload asset malveillant ;
- désactivation source compromise.

## 37. Tests performance

Objectifs à calibrer par infrastructure :

- catalogue paginé ;
- cache pays/locale ;
- images CDN/compression ;
- home Récompenses utilisable même si un provider est lent ;
- timeouts isolés par provider ;
- aucun appel réseau externe direct depuis le mobile pour construire le catalogue ;
- synchronisation asynchrone des réseaux partenaires.

## 38. Critères d’acceptation

La plateforme est considérée correctement spécifiée lorsque :

- une nouvelle marque standard peut être créée et publiée sans code ;
- l’app récupère dynamiquement marque, bio, images, offre et barème ;
- `BaseRewardRule` et `PartnerBoostRule` sont séparées ;
- la cumulabilité est explicite ;
- les règles appliquées sont snapshotées ;
- les campagnes ont des modèles économiques configurables ;
- la marge peut être calculée ;
- les sources `MANSA_DIRECT` et `PARTNER_NETWORK` sont distinguées ;
- les imports réseau passent par adapter abstrait ;
- la fiche marque précède la redirection ;
- l’attribution externe est sécurisée et auditable ;
- aucun partenaire absent du Mali n’est présenté comme disponible au Mali ;
- rollback/kill switch existent ;
- FR/Bambara et autres locales sont configurables ;
- réseau faible, accessibilité et Android modestes sont couverts ;
- aucune marque, asset ou contrat n’est présenté comme réel sans preuve/accord.

## 39. Ordre de développement recommandé

```text
Phase 1 — Brand Registry + Offer Catalog + Admin/CMS
Phase 2 — Remote Catalogue Delivery + cache/versioning
Phase 3 — BaseRewardRule / PartnerBoostRule + ledger
Phase 4 — Fiche marque/offre Client + contenu éditorial
Phase 5 — Click tracking + attribution directe
Phase 6 — Campaign Economics + réconciliation
Phase 7 — Partner Network Adapter
Phase 8 — Partner Operations + portail partenaire futur
Phase 9 — personnalisation/ranking avancés
```

La priorité n’est pas d’avoir beaucoup de logos au lancement. La priorité est d’avoir **un moteur fiable, configurable et rentable** permettant d’ajouter ensuite rapidement des partenaires réels.