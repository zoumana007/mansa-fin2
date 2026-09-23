# MANSA+ — expérience canonique, mini-produits, motion et administration

> Statut : `SPECIFIED / DOCUMENTED`.
>
> Ce document complète `04-client-navigation-shell-cards-smart-banners-mansaplus.md`, `02-rewards-brands-partners-marketplace.md`, `03-partner-brand-platform-data-driven-admin-catalogue-attribution-economics.md`, `docs/03-plateforme-transverse/105-fidelite-cashback-recompenses-mansa.md` et les modules métier spécialisés. Il ne remplace aucun moteur financier, de réservation, de fidélité, d’attribution ou de conformité déjà canonique.

## 1. Intention produit

Mansa+ est une surface de fidélité, avantages, partenaires, voyages et expériences, et non une simple grille de raccourcis. La surface doit donner une sensation de profondeur, de continuité et de découverte tout en restant entièrement pilotable par données.

Principes :

- aucun clone pixel-perfect d’une application tierce ;
- inspiration comportementale uniquement ;
- identité MANSA propre ;
- contenus et règles administrables ;
- parcours métier réels derrière chaque tuile ;
- absence de fausses offres ou de partenaires fictifs ;
- accessibilité, performance et réseau faible considérés dès la conception ;
- toute récompense repose sur des événements financiers ou partenaires vérifiables.

## 2. Shell vertical Mansa+

Ordre canonique recommandé :

```text
Mansa+
├── Hero fidélité / solde Points / plan
├── Actions : Gagner | Utiliser | Avantages | Plus
├── Smart Banner Carousel
├── Panneau Mini-produits
├── Chips de découverte
├── Sections éditoriales
├── Marques / partenaires
├── Recommandations personnalisées
├── Autour de moi
├── Grandes marques
├── Tendances / nouveautés
└── Historique / aide / mentions selon contexte
```

La page n’est pas limitée à une grille fixe. Les sections peuvent continuer verticalement avec pagination ou chargement progressif contrôlé.

## 3. Hero fidélité

Le hero affiche au minimum :

- solde Mansa Points ;
- niveau ou plan ;
- règle de gain principale ou contextualisée ;
- éventuel indicateur de progression vers un niveau ;
- accès `Gagner`, `Utiliser`, `Avantages`, `Plus` ;
- état de points expirant bientôt lorsque pertinent ;
- CTA de plan uniquement si réellement éligible.

Le hero peut utiliser gradient, blur, profondeur, lumière et animation discrète. Les animations ne doivent pas masquer les montants, modifier artificiellement une valeur ni retarder l’accès aux fonctions.

## 4. Smart Banner Carousel

Le carousel principal doit :

- occuper une largeur visuelle forte ;
- être swipable horizontalement ;
- afficher des points de pagination ;
- pouvoir laisser apparaître une fraction du banner suivant lorsque le design le permet ;
- conserver une hauteur stable pour éviter les sauts de layout ;
- permettre une interpolation douce du fond ou du gradient liée au banner actif ;
- supporter image, illustration, texte, badge et CTA ;
- être piloté par pays, langue, segment, plan, dates, priorité et frequency cap.

### 4.1 États

```text
LOADING
READY
DRAGGING
SETTLING
EMPTY
ERROR_CACHED
```

Si un asset distant échoue, le composant garde un fallback local ou un contenu textuel sûr. Aucun écran blanc ne doit apparaître.

## 5. Panneau Mini-produits

Sous le carousel se trouve un panneau structuré regroupant les mini-produits disponibles. Le conteneur peut être glass, opaque ou thémé, mais doit visuellement appartenir à une même famille.

Mini-produits possibles selon pays/capabilities :

```text
Mansa Points / Miles
Voyages / Séjours
Vols
Expériences
eSIM
Magasins / Partenaires
Cartes cadeaux
Lounges
Fast Track
Pocket de points
Événements / Billets
Assurance voyage
Autres services partenaires approuvés
```

Chaque tuile possède `miniProductKey`, icône/asset, libellé localisé, route approuvée, badge facultatif, disponibilité, plan requis éventuel, pays, ordre et version.

Une tuile indisponible ne doit pas conduire à une impasse. Selon la politique elle est masquée, marquée `Bientôt disponible`, ou ouvre une waitlist explicite.

## 6. Un mini-produit = un vrai parcours

Une tuile n’est jamais un simple écran décoratif.

### 6.1 Voyage / Séjours

Le parcours peut couvrir : destination, dates, voyageurs, recherche, filtres, résultats, carte, détail, prix, conditions, réservation, paiement, voucher, historique, annulation, remboursement selon fournisseur, support et état vide.

### 6.2 Lounges

Recherche par aéroport, terminal et date ; salons disponibles ; horaires ; conditions ; invités ; prix ; points + argent si autorisé ; réservation ; QR/pass ; Wallet si disponible ; historique ; aide.

### 6.3 Fast Track

Aéroport, terminal, arrivée/départ/transit, créneau si nécessaire, voyageurs, règles, prix, disponibilité, réservation, voucher, restrictions et support.

### 6.4 eSIM

Pays/région/global, volumes data, durée, prix, compatibilité, installation iOS/Android, QR ou activation provider, statut, consommation, recharge, expiration, multiples eSIM, alertes et support.

### 6.5 Cartes cadeaux

Catalogue, recherche, catégories, fiche marque, valeur ou minimum en points, achat, issuance, code/voucher, `Vos cartes`, historique, expiration, instructions de redemption, règles de remboursement.

### 6.6 Expériences

Discovery, destination, date, catégories, contenu éditorial, disponibilité, réservation, détails, tickets/vouchers, favoris et historique.

## 7. Chips horizontales de découverte

Les capsules de catégories utilisent un scroll horizontal libre :

```text
Offres rien que pour vous
Voyages
Shopping
Restaurants
Mode
Électronique
Sports
Bien-être
Abonnements
...
```

Règles :

- largeur dynamique au texte ;
- inertie native ou physiquement cohérente ;
- le contenu sort progressivement par le bord, sans pagination par écran ;
- selected/unselected immédiatement lisible ;
- dernier chip complètement accessible ;
- focus clavier/lecteur d’écran ;
- conservation du chip sélectionné au retour navigation ;
- pas de scroll-jacking vertical.

Les filtres de résultat utilisent le même pattern : `Filtres`, `Annulation gratuite`, `Payer sur place`, `Wi-Fi`, `Parking`, etc.

## 8. Header dynamique au scroll

Sous-écrans Mansa+ :

```text
EXPANDED_HEADER
-> TRANSITIONING
-> COMPACT_STICKY_HEADER
```

En haut de page, le grand titre est visible. En descendant il s’efface progressivement et réapparaît sous forme compacte dans la top bar. Le bouton retour et l’action contextuelle restent disponibles.

Au retour vers le haut, le grand titre revient sans saut de position.

Contraintes :

- seuils déterministes ;
- aucune oscillation entre états lors d’un petit mouvement ;
- blur/transparence accessibles ;
- variante reduced-motion ;
- conservation du solde Points ou action critique si le parcours le requiert.

## 9. Navigation contextuelle flottante

Certains mini-produits possèdent des onglets flottants ou sticky :

```text
Découvrir | Réservations
Découvrir | Vos cartes
Compagnies | Rechercher des vols
Associations | Contribution
```

Le composant doit rester indépendant du moteur métier et recevoir les tabs via une configuration approuvée. Il ne remplace pas la navigation globale des cinq espaces.

## 10. CTA sticky

Les parcours à décision unique peuvent afficher un CTA bas sticky :

```text
Continuer
Acheter
Réserver
Échanger mes points
Acheter des accès
Ouvrir la Pocket
```

Le CTA ne doit pas masquer les mentions obligatoires, le total ou les conditions de remboursement. Sur clavier ouvert, son comportement doit rester stable et accessible.

## 11. Cartes marques et profondeur verticale

Mansa+ doit supporter de longues surfaces de découverte :

- marques recommandées ;
- grandes marques ;
- nouveautés ;
- tendances ;
- local / autour de moi ;
- sponsorisé clairement identifié ;
- contenu éditorial ;
- campagnes saisonnières ;
- recommandations liées au plan ;
- favoris ;
- offres activées ;
- offres expirant bientôt.

La plateforme utilise pagination/cursor et virtualisation lorsque nécessaire. Une liste infinie ne doit pas rendre impossible l’accès au footer, à l’aide ou aux réglages.

## 12. Carte partenaire

Une carte peut contenir :

- logo ;
- hero image facultative ;
- nom ;
- catégorie ;
- avantage résumé ;
- multiplicateur/taux ;
- badge nouveau/limité/sponsorisé ;
- disponibilité locale ;
- favori.

Le clic ouvre une fiche, une bottom sheet ou un mini-produit selon `OfferMechanism` et non selon une logique hardcodée par marque.

## 13. Bottom sheet partenaire

Comportement canonique :

- fond principal dimmé et/ou flouté ;
- animation `slide + spring` modérée ;
- poignée accessible ;
- coins supérieurs arrondis ;
- hauteur dynamique ;
- scroll interne lorsque le contenu dépasse ;
- fermeture drag ou bouton selon accessibilité ;
- retour au même offset de la page source.

Contenu : logo, nom, récompense, disponibilité, dates, pays, conditions, instructions numérotées, CTA, mentions et lien CGU.

## 14. Instructions numérotées

`OfferInstruction[]` est une collection ordonnée et administrable.

Chaque étape :

```text
id
order
localizedTitle?
localizedBody
iconKey?
visibilityRule?
helpTarget?
status
version
```

Le nombre d’étapes n’est pas limité à trois ou quatre. Une offre peut avoir 2, 4, 7 ou davantage d’étapes.

Le composant affiche cercle/puce numérotée, alignement régulier, hiérarchie typographique claire et animation légère d’apparition si motion autorisée.

Les instructions ne remplacent jamais les règles backend.

## 15. Eligibility réelle

Chaque `PartnerOffer` référence des règles évaluables :

- pays ;
- devise ;
- montant minimum ;
- plafond ;
- carte MANSA requise ou autre rail ;
- type de carte ;
- canal online/offline ;
- merchant/MCC/identifiant partenaire ;
- fenêtre d’attribution ;
- première commande/nouveau client ;
- nombre maximal d’utilisations ;
- dates ;
- plan ;
- exclusions ;
- refund/chargeback ;
- budget campagne.

Exemple : une instruction `Payez avec une carte MANSA dans les 60 minutes` doit être vérifiée par événements transactionnels et attribution ; un clic seul n’accorde aucune récompense.

## 16. OfferMechanism

Types conceptuels minimaux :

```text
CARD_LINKED_REWARD
EXTERNAL_DEEP_LINK
EXTERNAL_WEB
PROMO_CODE
GIFT_CARD
IN_APP_CHECKOUT
BOOKING
SUBSCRIPTION
ACCOUNT_LINKING
LOYALTY_TRANSFER
QR_REDEMPTION
MANUAL_CLAIM_REVIEW
OTHER_APPROVED
```

Chaque mécanisme déclare ses capacités, événements attendus, règles d’attribution et fallback.

## 17. Attribution et idempotence

Chaîne type :

```text
impression -> offer_opened -> activation? -> redirect/click -> conversion -> eligibility -> reward_pending -> reward_confirmed
```

En cas de refund/chargeback : `reward_reversed` ou ajustement approprié.

Un même événement partenaire ne peut créditer deux fois les Points. Les événements externes sont dédupliqués par identifiants fournisseur, clés d’idempotence et contraintes d’unicité.

## 18. Points / Miles transversaux

Le moteur supporte :

- gain transactionnel ;
- boosts ;
- bonus campagne ;
- redemption ;
- points + argent ;
- transfert vers programme partenaire lorsque disponible ;
- achat ponctuel de points si autorisé ;
- achat récurrent si autorisé ;
- expiration ;
- reverse ;
- ajustement contrôlé ;
- Pocket de points ;
- arrondi volontaire vers points lorsque le produit le permet ;
- historique et justificatif.

Les taux dépendent de règles versionnées par pays, plan, campagne, partenaire et date.

## 19. Plans et avantages

Chaque plan peut exposer : retraits, change, gain de Points, eSIM, lounges, Fast Track, assurances, quotas, essais, partenaires, bonus d’épargne ou autres avantages autorisés.

Un `PlanBenefit` contient : capability, quota, période, pays, conditions, valeur affichable, provider éventuel, statut et version.

Les écrans doivent distinguer : `Inclus`, `Utilisé`, `Restant`, `Renouvellement`, `Non disponible`, `Upgrade requis`.

## 20. Recommandations

Les recommandations peuvent exploiter contexte de pays, préférences explicites, catégories favorites, utilisation Mansa+, disponibilité partenaire et saisonnalité.

Interdictions :

- aucune utilisation opaque d’une donnée sensible ;
- sponsorisation masquée ;
- faux compte à rebours ;
- urgence artificielle ;
- dégradation volontaire d’une offre organique pour forcer une offre payée.

## 21. Éditorial et thèmes

Le registre de composants autorisés inclut :

```text
hero
carousel
chip-row
mini-product-grid
partner-grid
editorial-card
story-panel
map-section
reward-card
progress-card
instructions-list
bottom-sheet-template
empty-state
faq
sticky-cta
```

L’Admin compose des pages dans ce registre, mais ne peut injecter de code arbitraire ni redéfinir les garde-fous financiers.

Les campagnes peuvent choisir un `ThemePack` versionné : gradient, assets, luminosité, motion preset et contraste, toujours validés par accessibilité.

## 22. Admin Mansa+ Content & Partner Studio

Fonctions :

- brouillon ;
- preview mobile/tablette ;
- reordering drag-and-drop ;
- localisation ;
- ciblage pays/segment/plan ;
- planification ;
- maker-checker ;
- duplication campagne ;
- versioning ;
- rollback ;
- pause immédiate ;
- test CTA/deep-link ;
- test attribution ;
- simulation eligibility ;
- test reward en environnement approprié ;
- validation CGU ;
- feature flags ;
- historique d’audit.

## 23. États vides et erreurs

Chaque mini-produit possède au moins :

```text
LOADING
EMPTY
READY
PARTIAL
OFFLINE_CACHED
PROVIDER_UNAVAILABLE
NOT_ELIGIBLE
EXPIRED
ERROR_RECOVERABLE
```

Exemples : aucune réservation, aucune carte cadeau, aucun lounge, aucune offre dans cette catégorie, provider indisponible, contenu expiré, conversion en attente.

Un état vide fournit explication et CTA pertinent ; jamais un simple écran blanc.

## 24. Scroll restoration

Avant navigation vers une fiche ou une marque, sauvegarder :

- route source ;
- offset vertical ;
- offset horizontal de carrousel si utile ;
- chips sélectionnés ;
- filtres ;
- tab ;
- pagination/cursor chargée.

Au retour, restaurer le contexte tant qu’il reste valide. Une actualisation explicite peut réinitialiser selon politique.

## 25. Motion canonique

Patterns autorisés :

- carousel swipe/settle ;
- interpolation gradient ;
- card press scale très léger ;
- fade/slide de contenu ;
- sticky header morph ;
- bottom sheet spring ;
- tab indicator ;
- skeleton shimmer discret ;
- succès/confirmation courte ;
- haptique légère sur action volontaire si disponible.

`reduceMotion=true` remplace les mouvements complexes par fade simple ou transition instantanée.

## 26. Performance

Objectifs UX : scroll fluide, pas de jank lors de chargement d’images, images responsives, CDN, cache versionné, préfetch prudent, lazy-load, virtualisation de longues listes, aucune vidéo lourde autoplay sur réseau faible.

Les surfaces partenaires ne doivent jamais bloquer l’ouverture de Mansa+ en attendant toutes les campagnes.

## 27. Accessibilité

- VoiceOver/TalkBack ;
- Dynamic Type / grande police ;
- contraste ;
- ordre de focus ;
- zones tactiles suffisantes ;
- chips et carrousels annoncés ;
- numéro + texte d’instruction lisibles ;
- bottom sheet fermable sans gesture ;
- CTA sticky non masquant ;
- motion reduction.

## 28. Analytics

Événements minimaux :

```text
mansaplus_opened
banner_impression
banner_clicked
carousel_swiped
chip_selected
section_impression
mini_product_opened
partner_card_opened
offer_activated
partner_redirected
eligibility_evaluated
reward_pending
reward_confirmed
reward_reversed
favorite_added
favorite_removed
sticky_cta_clicked
```

Mesures : funnel impression -> clic -> conversion -> reward, performance par placement/campagne/pays/plan, fatigue banner, profondeur de scroll, mini-produit usage, provider health.

## 29. Contrats conceptuels

Réutiliser ou introduire sans dupliquer les autorités existantes :

```text
MiniProduct
ContentSection
ContentComponent
ContentChip
SmartBanner
ThemePack
Partner
PartnerCapability
PartnerOffer
OfferCampaign
OfferInstruction
OfferEligibilityRule
OfferMechanism
AttributionClick
RewardRule
RewardAdjustment
LoyaltyAccount
PointsLedger
Voucher
Booking
Redemption
AuditLog
```

## 30. Tests d’acceptation

Doivent couvrir au minimum :

1. banner swipe + pagination + aperçu suivant ;
2. changement de gradient sans flash ;
3. chips horizontaux avec dernier chip accessible ;
4. header expanded -> sticky -> expanded ;
5. scroll restoration après ouverture marque ;
6. bottom sheet blur + fermeture accessible ;
7. instructions 2, 4 et 7 étapes ;
8. offre exigeant carte MANSA : paiement valide ;
9. même offre : paiement rail non éligible ;
10. fenêtre 60 min expirée ;
11. plusieurs campagnes pour une même marque ;
12. longue liste partenaires virtualisée ;
13. mini-produit sans disponibilité ;
14. points + argent ;
15. reverse points après refund ;
16. quota plan épuisé ;
17. provider travel indisponible ;
18. eSIM lifecycle ;
19. lounge avec invité ;
20. Fast Track terminal incompatible ;
21. gift card issuance/redemption ;
22. faible réseau ;
23. reduced motion ;
24. TalkBack/VoiceOver ;
25. gating pays/plan ;
26. attribution idempotente.

## 31. Idées compatibles à garder configurables

- favoris / wishlist ;
- `Mes avantages activés` ;
- historique des offres utilisées ;
- calendrier d’expiration ;
- reminder `offre expire bientôt` ;
- comparaison de plans ;
- avantages family/shared si juridiquement permis ;
- gifting de points/coupons si permis ;
- waitlist partenaire ;
- notification nouvelle marque ;
- feedback post-offre ;
- partner quality score interne ;
- budget de reward par sponsor ;
- co-funded rewards ;
- booster commerces locaux ;
- geo-fenced rewards si légal ;
- thèmes saisonniers ;
- widgets OS non sensibles.

## 32. Règle finale

Mansa+ doit rester une couche de découverte et d’orchestration riche. Les moteurs autoritatifs restent séparés : ledger, fidélité, attribution, bookings, eSIM provider, ticketing, conformité, pricing, notifications et règlement. Une amélioration visuelle ne peut jamais contourner une règle financière, réglementaire ou de sécurité.
