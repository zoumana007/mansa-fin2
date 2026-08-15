# MANSA — Récompenses, marques, partenaires et marketplace Client

> Ce document complète les moteurs fidélité existants en décrivant l’expérience Client, la fiche marque, le tracking partenaire, la monétisation et l’adaptation Mali/Afrique.

## 1. Positionnement produit

Dans l’application Client, tout l’écosystème points/offres/marques doit être regroupé dans un univers principal **Récompenses**. Il ne faut pas créer un onglet principal séparé pour chaque sous-produit.

Architecture recommandée :

```text
Récompenses
├── Solde de points
├── Gagner
├── Utiliser
├── Avantages
├── Plus
├── Pour vous
├── Près de vous
├── Grandes marques
├── Mali
├── Afrique de l’Ouest
├── Afrique
├── International
├── Catégories
├── Miles / Voyage (conditionnel)
├── Séjours (conditionnel)
├── eSIM (conditionnel)
├── Cartes cadeaux (conditionnel)
└── Historique des récompenses
```

Le moteur existe indépendamment des marques. Une nouvelle marque doit pouvoir être ajoutée depuis l’Admin/CMS **sans publier une nouvelle version mobile**, sauf si l’intégration nécessite réellement du code spécifique.

## 2. Deux niveaux de gain distincts

MANSA doit distinguer explicitement :

1. **taux de base du programme/plan** ;
2. **boosts/offres partenaires**.

Exemples configurables, non contractuels :

```text
Base : 1 point par tranche de 5 000 FCFA
Marque A : 10 points / 10 000 FCFA
Marque B : 9 points / 10 000 FCFA
Marque C : x5 points
Marque D : 3 % cashback
Marque E : 1 000 FCFA de remise au premier achat
```

Aucun taux ne doit être hardcodé dans l’app.

## 3. Modèles métier complémentaires

Le domaine fidélité existant est enrichi au minimum avec :

```text
MerchantBrand
BrandProfile
BrandAsset
PartnerOffer
PartnerOfferVersion
RewardRule
AttributionSession
PartnerOfferClick
PartnerPurchaseEvent
RewardAccrual
RewardAdjustment
RewardReversal
EditorialContent
PartnerNetwork
PartnerContractReference
```

### MerchantBrand

Champs indicatifs :

- `id` ;
- `legalName` éventuel ;
- `displayName` ;
- `merchantIds[]` éventuels ;
- `countryCodes[]` ;
- `categoryIds[]` ;
- `partnerStatus` ;
- `brandProfileId` ;
- `assetPolicyStatus` ;
- `sourceType = DIRECT | NETWORK | INTERNAL_MERCHANT` ;
- `status`.

### BrandProfile

Contient le contenu éditorial client :

- courte bio ;
- description longue ;
- proposition de valeur ;
- site/deep link autorisé ;
- pays/régions ;
- disponibilité `ONLINE | IN_STORE | BOTH` ;
- langues disponibles ;
- informations de support éventuelles ;
- version et dates de publication.

### BrandAsset

- logo officiel ;
- hero image ;
- galerie éventuelle ;
- source de l’asset ;
- droit/autorisation d’utilisation ;
- date d’expiration éventuelle ;
- variants light/dark ;
- fallback.

Aucun logo trouvé arbitrairement sur Internet ne doit être injecté automatiquement en production.

## 4. Fiche marque/offre avant achat

Lorsqu’un utilisateur touche une marque, une carte ou une promotion, MANSA ouvre une **fiche riche** avant toute redirection externe.

La fiche doit pouvoir afficher :

- hero/image de couverture ;
- logo autorisé ;
- nom ;
- petite bio / présentation ;
- description de l’activité ;
- résumé de l’offre ;
- valeur de la récompense ;
- disponibilité en ligne/en magasin/les deux ;
- pays et régions éligibles ;
- date de début/fin ;
- minimum d’achat ;
- plafond ;
- exclusions ;
- moyen de paiement MANSA éligible ;
- délai maximal entre clic et achat si applicable ;
- instructions numérotées ;
- FAQ courte ;
- conditions légales ;
- CTA `Acheter`, `Voir l’offre` ou `Ouvrir le partenaire` ;
- statut après achat : `En attente`, `Confirmé`, `Refusé`, `Annulé`.

### Exemple d’instructions génériques

```text
1. Ouvrir l’offre depuis MANSA.
2. Suivre le lien partenaire autorisé.
3. Effectuer l’achat dans la fenêtre d’attribution prévue.
4. Utiliser le moyen de paiement éligible si cette condition existe.
5. Attendre la confirmation du partenaire avant disponibilité définitive des points.
```

Les instructions sont **configurées par offre**, jamais codées une fois pour toutes.

## 5. Contenu éditorial « expliquer avant d’agir »

Le pattern observé sur les contenus Miles/voyage devient un composant MANSA générique `EditorialProductStory`.

Structure :

```text
Hero visuel
Titre fort
Sous-titre
Explication simple
Bénéfices
Exemple réel ou simulation
Risques / conditions / limites
Illustrations ou sections pédagogiques
CTA final
```

Ce pattern s’applique aussi à :

- Miles ;
- voyage ;
- investissement ;
- crédit ;
- assurance ;
- épargne ;
- crypto ;
- cartes premium ;
- nouveaux services complexes.

Pour investissement/crédit/crypto/assurance, le contenu marketing ne doit jamais masquer risques, conditions ou caractère conditionnel.

## 6. Cycle de vie d’une offre

```text
DRAFT
REVIEW
SCHEDULED
ACTIVE
PAUSED
EXPIRED
ARCHIVED
```

Une offre publiée référence une version immuable de ses règles.

## 7. Barème de récompense

Une `RewardRule` peut dépendre de :

- marque ;
- offre ;
- campagne ;
- pays ;
- ville/région ;
- devise ;
- catégorie ;
- segment ;
- plan d’abonnement MANSA ;
- type de carte/compte ;
- montant minimum ;
- montant maximum ;
- période ;
- jour/heure ;
- première commande ;
- nombre d’utilisations ;
- canal en ligne/magasin ;
- budget disponible.

Formules supportées :

```text
POINTS_PER_AMOUNT
MULTIPLIER
CASHBACK_PERCENT
CASHBACK_FIXED
DISCOUNT_PERCENT
DISCOUNT_FIXED
BONUS_POINTS
HYBRID
```

## 8. Redirection et attribution externe

Flux normatif :

```text
OfferDetail
 -> CTA
 -> PartnerOfferClick
 -> AttributionSession
 -> redirectUrl allowlistée
 -> site/app partenaire
 -> achat
 -> signal retour partenaire
 -> PartnerPurchaseEvent
 -> RewardAccrual(PENDING)
 -> CONFIRMED | REJECTED
 -> RewardLedger
```

Le signal retour peut provenir uniquement d’un mécanisme réel :

- API partenaire ;
- webhook ;
- réseau d’affiliation ;
- transaction matching contractuellement autorisé ;
- fichier de réconciliation ;
- autre méthode approuvée et auditée.

Sans mécanisme réel, MANSA ne doit jamais promettre une attribution automatique.

## 9. Sécurité redirection

Obligatoire :

- domaines partenaires allowlistés ;
- anti-open-redirect ;
- HTTPS ;
- `AttributionSession` signée ou avec nonce ;
- durée d’expiration ;
- protection replay ;
- idempotence webhook ;
- validation du montant/devise ;
- déduplication ;
- contrôle contre spoofing du partenaire ;
- journal d’audit ;
- réconciliation périodique.

Aucune donnée de carte brute ne transite dans ce mécanisme.

## 10. États d’attribution

```text
CLICKED
REDIRECTED
PURCHASE_DETECTED
PENDING
CONFIRMED
REJECTED
REVERSED
EXPIRED
```

L’utilisateur doit comprendre la différence entre « achat détecté » et « récompense disponible ».

## 11. Retours, annulations et fraude

Si l’achat est remboursé ou annulé :

- reward en attente -> annulation ;
- reward confirmée -> `RewardReversal` selon règle ;
- historique jamais supprimé ;
- dette de points contrôlée possible seulement selon politique explicitement autorisée ;
- litige accessible au support.

Fraudes à surveiller :

- clics artificiels ;
- achats/remboursements répétés ;
- self-referral ;
- multi-comptes ;
- collusion marchand/client ;
- événements partenaire dupliqués ;
- falsification du montant ;
- attribution en dehors de la fenêtre.

## 12. Sources de partenaires

MANSA doit supporter plusieurs modes d’acquisition commerciale :

```text
DIRECT_CONTRACT
AFFILIATE_NETWORK
MERCHANT_MANSA
REGIONAL_AGGREGATOR
BANK_OR_CARD_PARTNER
TRAVEL_PARTNER
OTHER_APPROVED_NETWORK
```

Une marque issue d’un réseau n’est pas automatiquement un « partenaire direct MANSA ». L’UI et les contrats doivent refléter la réalité.

## 13. Modèles économiques possibles

Le moteur commercial/Admin doit pouvoir représenter :

- commission sur vente attribuée ;
- coût par acquisition ;
- campagne sponsorisée ;
- visibilité premium ;
- points financés par le marchand ;
- cashback financé par le marchand ;
- cofinancement MANSA + partenaire ;
- forfait campagne ;
- bonus temporaire ;
- combinaison des modèles précédents.

Chaque campagne doit avoir :

- source de financement ;
- budget ;
- coût théorique ;
- coût réel ;
- revenu MANSA ;
- marge ;
- règles fiscales/comptables à valider ;
- réconciliation partenaire.

## 14. Adaptation Mali / Afrique

### Ordre de découverte

```text
Pour vous
Près de vous
Mali
Afrique de l’Ouest
Afrique
International
```

### Catégories locales prioritaires

- alimentation / supermarchés ;
- restaurants ;
- transport ;
- carburant ;
- télécom ;
- Mobile Money ;
- santé / pharmacie ;
- mode ;
- électronique ;
- hôtels ;
- voyages ;
- éducation ;
- événements ;
- services du quotidien ;
- commerce en ligne ;
- PME locales.

Le système ne doit pas devenir une vitrine réservée aux grandes marques étrangères.

## 15. Commerces sans logo

Pour un commerce sans branding officiel :

```text
fallback = initiales + icône catégorie + fond MANSA neutre
```

Il est interdit de fabriquer un faux logo « officiel ».

## 16. Miles et voyage

Les points peuvent être convertibles en miles **uniquement si un partenaire réel existe**.

Le moteur doit gérer :

- taux de conversion ;
- minimum ;
- maximum ;
- partenaire aérien ;
- compte de fidélité externe ;
- statut de transfert ;
- irréversibilité éventuelle ;
- frais éventuels ;
- restrictions pays ;
- délais ;
- erreurs ;
- reconciliation.

Pour le Mali, privilégier les compagnies/alliances réellement accessibles depuis la région et les besoins diaspora, sans afficher un partenaire inexistant.

## 17. Admin / CMS

L’Admin doit permettre sans code :

- créer une marque ;
- renseigner bio FR/Bambara/autres langues ;
- importer assets autorisés ;
- définir hero ;
- classer la marque ;
- créer plusieurs offres simultanées ;
- définir barème ;
- cibler pays/segment/plan ;
- saisir conditions ;
- saisir instructions ;
- définir URL/deep link ;
- tester la redirection ;
- simuler les gains ;
- prévisualiser mobile ;
- programmer publication ;
- suspendre immédiatement ;
- suivre budget ;
- analyser CTR/conversion ;
- rapprocher achats ;
- traiter litiges ;
- auditer chaque modification.

Les changements sensibles utilisent maker-checker.

## 18. UX / composants

Composants recommandés :

- `RewardBalanceHero` ;
- `EarnUseBenefitsActions` ;
- `PartnerCarousel` ;
- `BrandGrid` ;
- `OfferHeroCard` ;
- `BrandProfileSheet` ;
- `OfferDetailPage` ;
- `RewardRateBadge` ;
- `OfferInstructionList` ;
- `PartnerAvailabilityChip` ;
- `RewardTrackingTimeline` ;
- `EditorialProductStory` ;
- `CategoryExplorer` ;
- `NearbyOffers` ;
- `SimilarOffers`.

## 19. Design et motion

- identité MANSA, pas imitation du benchmark ;
- image de marque au centre de la carte quand asset autorisé ;
- gradients/halos dictés par le `ProductTheme` MANSA ;
- animations de carrousel courtes ;
- haptique légère au changement de sélection ;
- aucune vibration répétitive pendant un scroll continu ;
- `reduceMotion` respecté ;
- images lazy-load ;
- placeholders faibles en data ;
- fallback opaque si blur coûteux ;
- texte toujours lisible sur hero.

## 20. Réseau faible

Chaque surface doit avoir son propre état :

```text
LOADING
CACHED
STALE
OFFLINE
ERROR
EMPTY
READY
```

Une image partenaire manquante ne doit jamais bloquer la fiche. La bio, les conditions et le CTA conditionnel peuvent être servis depuis cache lorsque la politique le permet.

## 21. Accessibilité

- contraste WCAG AA ;
- taille texte dynamique ;
- logos accompagnés d’un nom texte ;
- hero avec alt/description ;
- CTA explicite ;
- instructions lisibles sans couleur seule ;
- support lecteur écran ;
- pas de délai inaccessible sans avertissement clair.

## 22. Métriques

Client :

- impressions offres ;
- ouverture fiche ;
- clic CTA ;
- taux de retour ;
- reward pending ;
- reward confirmed ;
- reward rejected ;
- temps moyen confirmation.

Business :

- CTR ;
- conversion ;
- GMV attribué ;
- coût récompense ;
- revenu MANSA ;
- marge ;
- coût par acquisition ;
- rétention ;
- fraude ;
- taux de reversal.

## 23. Feature flags

Exemples :

```text
rewards.enabled
rewards.partnerMarketplace.enabled
rewards.externalAttribution.enabled
rewards.miles.enabled
rewards.giftCards.enabled
rewards.travel.enabled
rewards.esim.enabled
rewards.nearby.enabled
rewards.partnerNetwork.<provider>.enabled
```

Tous peuvent être restreints par pays et segment.

## 24. Critères d’acceptation

- ajout d’une nouvelle marque standard sans release mobile ;
- offre avec taux différent d’une autre marque ;
- fiche marque avec bio avant redirection ;
- langue FR/Bambara configurable ;
- CTA bloqué si aucune URL partenaire autorisée ;
- attribution externe impossible sans provider configuré ;
- achat remboursé provoque reversal contrôlé ;
- snapshot de règle historique conservé ;
- aucun logo tiers sans source/autorisation ;
- UI Mali/Afrique prioritaire sans hardcode ;
- fonctionnement dégradé réseau faible ;
- admin peut suspendre une offre instantanément ;
- métriques et audit disponibles ;
- tests unitaires, intégration, sécurité redirection, idempotence, accessibilité et performance requis.

## 25. Ordre de développement

```text
P0 — modèle marque/offre/règle + Admin CRUD + assets autorisés
P0 — fiche offre + bio + conditions + CTA sécurisé
P0 — ledger reward + PENDING/CONFIRMED/REVERSED
P0 — attribution session + webhook/provider abstraction
P1 — catégories, recherche, similar offers, nearby
P1 — analytics/reconciliation/fraude
P1 — campagnes sponsorisées et budgets
P2 — miles, travel, gift cards, eSIM selon contrats réels
P2 — personnalisation avancée et recommandations
```
