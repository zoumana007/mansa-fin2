# MANSA — Card Catalog, Design & Acquisition Builder

## 1. Objet et statut canonique

Ce document complète `01-cartes-physiques-virtuelles-et-cycle-de-vie.md` sans le remplacer.

Le document `01` reste la référence pour l’émission, le cycle de vie, l’activation, la sécurité, les contrôles, le PIN, le gel/dégel, l’opposition, le remplacement et les interactions avec l’émetteur/processeur.

Le présent document est la référence canonique pour :

- la galerie de cartes de l’app Client ;
- les collections et designs ;
- les assets Figma et leur publication ;
- la séparation design / produit / matériau / réseau / émetteur / disponibilité / tarification ;
- le Card Catalog Admin ;
- le Card Design & Acquisition Builder ;
- les modes d’acquisition argent / MansaPoints / abonnement / campagne / invitation / segment ;
- le stock et les éditions limitées ;
- les previews 2D/3D et animations ;
- le checkout, la réservation de stock et les snapshots tarifaires ;
- la propriété intellectuelle, les licences et le co-branding ;
- les tests Client/Admin/backend associés.

Aucune logique commerciale décrite ici ne doit créer une carte techniquement impossible à émettre. La capacité réelle de l’émetteur, du processeur, du réseau et du fabricant reste la source de vérité technique.

---

## 2. Principe absolu de séparation des dimensions

Le système ne doit jamais déduire une règle commerciale à partir d’un attribut visuel ou technique.

Les dimensions suivantes sont indépendantes et doivent être modélisées séparément :

1. `CardDesign` — visuel recto/verso, assets, thèmes, animations, previews ;
2. `CardCollection` — regroupement marketing : Mali, Minimal, Premium, Football, Artistes, Événements, etc. ;
3. `CardMaterial` — PVC, PVC premium, métal, hybride ou autre matériau réellement supporté ;
4. `CardFormFactor` — PHYSICAL, VIRTUAL, TEMPORARY_VIRTUAL, DISPOSABLE_VIRTUAL lorsque réellement supporté ;
5. `CardProduct` — produit technique d’émission défini dans le document `01` ;
6. `IssuerProgram` — banque/EME/processeur/BIN programme concernés ;
7. `CardNetwork` — réseau réellement contracté et supporté ;
8. `CountryAvailability` — pays et juridictions où l’offre peut être proposée ;
9. `InventoryPolicy` — stock, édition limitée, quota, date de fin ;
10. `EligibilityPolicy` — KYC, âge, segment, risque, invitation, abonnement, pays ;
11. `EntitlementPolicy` — droits liés à un plan ou abonnement ;
12. `AcquisitionPolicy` — mode d’acquisition explicite ;
13. `PricingPolicy` — prix, points, frais, taxes, livraison, remplacement, renouvellement ;
14. `ManufacturingProfile` — contraintes de fabrication pour physique ;
15. `LegalRightsProfile` — droits de propriété intellectuelle et autorisations de marque.

Une carte noire en métal n’est pas automatiquement premium ou payante. Une carte virtuelle n’est pas automatiquement gratuite. Une carte physique n’est pas automatiquement payante. Une carte d’une collection donnée n’est pas automatiquement accessible en points. Ces comportements sont interdits.

---

## 3. RÈGLE TARIFAIRE ABSOLUE

### 3.1 Interdictions

Le mobile, le backend et l’Admin ne doivent contenir aucune règle implicite du type :

```text
if physical => paid
if virtual => free
if metal => premium plan
if gold color => MansaPoints
if collection == Mali => free
```

Ces règles sont interdites.

### 3.2 Acquisition explicite obligatoire

Chaque offre publiable doit posséder une `AcquisitionPolicy` explicite.

Modes minimum supportés :

- `MONEY_ONLY` — argent uniquement ;
- `POINTS_ONLY` — MansaPoints uniquement ;
- `MONEY_OR_POINTS` — argent OU MansaPoints ;
- `MONEY_AND_POINTS` — argent + MansaPoints ;
- `FREE_EXPLICIT` — gratuité explicitement configurée ;
- `INCLUDED_IN_SUBSCRIPTION` — inclus dans un abonnement donné ;
- `PROMOTION_CAMPAIGN` — campagne/promotion ;
- `INVITATION_ONLY` — invitation ;
- `SEGMENT_ONLY` — niveau/segment ;
- `SPECIAL_CONDITIONS` — conditions spéciales ;
- `UNAVAILABLE` — indisponible ;
- `LIMITED_EDITION` — édition limitée avec règle d’acquisition explicite associée.

`LIMITED_EDITION` n’est pas un moyen de paiement en soi : l’édition limitée doit également déclarer comment elle s’acquiert.

### 3.3 Aucun défaut implicite

La création d’une offre sans politique d’acquisition valide doit rester en `DRAFT` et être non publiable.

L’Admin doit explicitement choisir les modes autorisés pour chaque design/offre.

---

## 4. Modèle fonctionnel canonique

### 4.1 CardCollection

Champs recommandés :

- id ;
- slug ;
- nom ;
- description ;
- heroAsset ;
- ordre d’affichage ;
- badges ;
- dates de publication ;
- pays ;
- segments ;
- statut `DRAFT/REVIEW/ACTIVE/PAUSED/ARCHIVED` ;
- droits/licences associés ;
- owner interne ;
- version.

### 4.2 CardDesign

- id ;
- slug ;
- nom public ;
- collectionId ;
- frontAsset ;
- backAsset ;
- thumbnailAsset ;
- preview2DAssets ;
- preview3DAsset ou configuration 3D ;
- animationAsset/configuration ;
- fallback statique ;
- Figma file/node/version reference ;
- palette ;
- zones réservées obligatoires ;
- logos autorisés ;
- statut de validation fabricant ;
- statut de validation émetteur ;
- statut de validation réseau ;
- statut légal/IP ;
- version ;
- date d’effet.

### 4.3 CardOffer

Le `CardOffer` relie le design à une possibilité réelle d’acquisition.

Champs minimum :

- id ;
- slug ;
- displayName ;
- designId ;
- collectionId ;
- cardProductId ;
- materialId ;
- formFactor ;
- issuerProgramId ;
- networkId ;
- pays ;
- devises ;
- disponibilité ;
- dateDébut/dateFin ;
- stockPolicyId ;
- maxParUtilisateur ;
- eligibilityPolicyId ;
- entitlementPolicyId ;
- acquisitionPolicyId ;
- pricingPolicyId ;
- manufacturingProfileId si physique ;
- legalRightsProfileId ;
- ordre/priorité ;
- badge ;
- textes marketing ;
- CTA ;
- conditions ;
- version ;
- statut.

Le même `CardDesign` peut être utilisé par plusieurs `CardOffer` avec prix, pays, réseau, matériau ou entitlement différents, à condition que les validations techniques et juridiques correspondantes existent.

---

## 5. Matériaux et contraintes réelles

Le catalogue peut représenter :

- PVC standard ;
- PVC premium ;
- métal ;
- hybride métal/PVC ;
- autres matériaux.

Mais un matériau n’est publiable que si :

1. le fabricant est capable de le produire ;
2. l’émetteur l’autorise ;
3. le programme carte/BIN le permet ;
4. le réseau a validé les éléments nécessaires ;
5. la personnalisation respecte les spécifications physiques ;
6. les tests/certifications requis sont obtenus.

L’Admin doit afficher un `ManufacturingReadinessStatus` :

- `NOT_CONFIGURED` ;
- `PENDING_MANUFACTURER` ;
- `PENDING_ISSUER` ;
- `PENDING_NETWORK` ;
- `PENDING_CERTIFICATION` ;
- `APPROVED` ;
- `REJECTED` ;
- `EXPIRED_APPROVAL`.

Une offre physique ne doit pas être activable en production tant que le statut requis n’est pas `APPROVED`.

---

## 6. Workflow Figma → validation → Admin → app

### 6.1 Conception

Les designers créent les visuels dans Figma avec des templates conformes aux zones techniques : puce, bande, logos, mentions légales, zone porteur, marges de sécurité, bleed et autres contraintes fabricant/réseau.

### 6.2 Asset Package

Pour chaque version approuvée, produire un package versionné contenant selon besoin :

- recto haute définition ;
- verso haute définition ;
- thumbnail ;
- preview app ;
- textures/normal maps si 3D ;
- animation ou paramètres d’animation ;
- métadonnées de version ;
- référence Figma ;
- hash de fichiers ;
- documentation de droits ;
- preuves/IDs d’approbation partenaire.

### 6.3 Publication Admin

Lorsque le moteur mobile supporte déjà le type de rendu, ajouter ou modifier un design ne doit pas demander de recoder ni republier l’application.

L’Admin publie les métadonnées et assets via API/CDN/configuration versionnée.

Une nouvelle version mobile n’est nécessaire que lorsqu’un nouveau type de rendu, interaction ou capacité technique non supportée doit être ajouté.

### 6.4 Rollback

Une version de design peut être retirée prospectivement. Les commandes historiques conservent la version exacte du design commandé.

---

## 7. Card Catalog / Card Design & Acquisition Builder Admin

L’Admin doit permettre de configurer au minimum :

### Identité
- nom ;
- slug ;
- description ;
- collection ;
- badge ;
- ordre ;
- CTA ;
- textes marketing ;
- conditions.

### Visuels
- recto ;
- verso ;
- thumbnail ;
- previews 2D ;
- preview 3D ;
- animation ;
- fallback ;
- référence Figma/version.

### Technique
- physique/virtuelle/temporaire/jetable ;
- matériau ;
- CardProduct ;
- émetteur ;
- processeur ;
- réseau ;
- fabricant ;
- capabilities requises.

### Disponibilité
- pays ;
- devises ;
- dates ;
- statut ;
- segment ;
- invitation ;
- niveau KYC ;
- abonnement/entitlements ;
- quantité maximale par utilisateur ;
- stock ;
- édition limitée.

### Acquisition et prix
- acquisitionMode ;
- prix monétaire ;
- devise du prix ;
- coût MansaPoints ;
- cash + points ;
- gratuité explicite ;
- abonnement inclus ;
- promo ;
- remise ;
- frais d’émission ;
- frais de livraison ;
- taxes ;
- frais de remplacement ;
- frais de renouvellement ;
- frais de réémission ;
- règles de remboursement/restitution de points.

### Gouvernance
- DRAFT ;
- REVIEW ;
- APPROVED ;
- SCHEDULED ;
- ACTIVE ;
- PAUSED ;
- RETIRED ;
- maker-checker ;
- audit ;
- version ;
- date d’effet ;
- rollback prospectif.

Les changements sensibles de prix, points, gratuité, compte partenaire, pays, entitlement, émetteur, réseau, matériau ou stock d’édition limitée doivent être audités et peuvent exiger une double validation.

---

## 8. Pricing & Commission Engine central

Toutes les valeurs financières proviennent du moteur central de pricing/configuration.

Le mobile reçoit un `CardCheckoutQuote` signé/versionné comprenant :

- offerId ;
- offerVersion ;
- designVersion ;
- acquisitionMode ;
- monetaryPrice ;
- monetaryCurrency ;
- pointsCost ;
- cashComponent ;
- pointsComponent ;
- issueFee ;
- deliveryFee ;
- replacementFee si contexte ;
- renewalFee si contexte ;
- taxes ;
- discounts ;
- totalCashDue ;
- totalPointsDue ;
- entitlementApplied ;
- campaignApplied ;
- eligibilityResult ;
- stockStatus ;
- quoteExpiresAt ;
- pricingVersion ;
- termsVersion.

Le mobile ne recalcule pas le prix officiel à partir de constantes locales.

L’Admin peut modifier une offre pour une date future sans nouvelle version mobile. Les changements utilisent date d’effet et versioning.

---

## 9. App Client — navigation et galerie

Parcours cible :

```text
Portefeuille
  → Cartes
    → Mes cartes
    → Découvrir / Commander une carte
      → Collections
        → Collection
          → Galerie de designs/offres
            → Fiche carte
              → Choisir ce design
                → Éligibilité
                → Conditions
                → Livraison si physique
                → Quote
                → Confirmation
                → Commande / émission
```

### 9.1 Galerie

La galerie peut afficher :

- collections horizontales ;
- filtres ;
- disponibilité ;
- badges ;
- édition limitée ;
- aperçu du prix ou mode d’acquisition exact renvoyé par backend ;
- verrou si non éligible ;
- statut bientôt disponible/épuisé si configuré.

Ne pas afficher `Gratuit`, `X points`, `Inclus`, ou un prix localement sans quote/config serveur valide.

### 9.2 Fiche détaillée

Afficher :

- visuel recto/verso ;
- preview 2D/3D ;
- matériau si pertinent ;
- physique/virtuelle ;
- collection ;
- bénéfices réellement associés à l’offre ;
- disponibilité pays ;
- prix/mode d’acquisition ;
- stock/édition limitée si autorisé ;
- délais de fabrication/livraison estimés si disponibles ;
- émetteur/réseau lorsque requis ;
- conditions ;
- CTA.

---

## 10. Previews 2D/3D et animations premium

Le rendu mobile doit supporter :

- recto/verso ;
- flip ;
- rotation légère ;
- inclinaison/parallax ;
- reflet contrôlé ;
- texture matériau ;
- animation d’entrée ;
- fallback statique en mode économie de batterie/faible appareil/réseau faible ;
- accessibilité `reduce motion`.

Les animations sont décoratives et ne doivent jamais masquer prix, frais, conditions ou état réel.

Les assets lourds utilisent CDN, cache versionné et variantes adaptées à l’appareil. Une erreur de rendu 3D doit revenir au visuel 2D sans bloquer l’achat.

---

## 11. Stock, édition limitée et concurrence

Pour les offres limitées, gérer :

- stock global ;
- stock par pays ;
- stock par lot fabricant ;
- stock réservé ;
- stock disponible ;
- quota par utilisateur ;
- dates de disponibilité ;
- numéro d’édition si réellement prévu ;
- limite de réservation ;
- expiration automatique des réservations.

Workflow :

1. lecture disponibilité ;
2. création quote ;
3. tentative de réservation atomique du stock ;
4. création `CardOrderIntent` ;
5. acquisition argent/points/entitlement ;
6. confirmation ;
7. conversion réservation → allocation définitive ;
8. libération en cas d’échec/expiration/annulation selon politique.

Deux utilisateurs ne doivent pas pouvoir obtenir la dernière unité simultanément.

Une simple lecture `stock=1` ne constitue pas une réservation.

---

## 12. Checkout et snapshot immuable

Avant confirmation, afficher clairement :

- design/offre ;
- type de carte ;
- prix argent ;
- points consommés ;
- combinaison argent + points ;
- frais d’émission ;
- livraison ;
- taxes ;
- remise/promotion ;
- abonnement ou condition appliquée ;
- total final ;
- adresse/mode de livraison si physique ;
- délai estimé si disponible ;
- conditions ;
- expiration de la quote.

À la confirmation, créer un `CardOrderPricingSnapshot` immuable avec :

- offerId/version ;
- designId/version ;
- pricingPolicyId/version ;
- acquisitionPolicyId/version ;
- prix ;
- points ;
- frais ;
- taxes ;
- livraison ;
- discounts ;
- entitlement ;
- campaign ;
- devise ;
- taux FX si applicable ;
- adresse/mode de livraison pertinent ;
- timestamp ;
- termsVersion.

Une modification Admin ultérieure ne doit jamais réécrire ce snapshot.

---

## 13. Idempotence et états de commande

Toutes les étapes sensibles utilisent des idempotency keys.

États recommandés :

- `DRAFT` ;
- `QUOTED` ;
- `STOCK_RESERVED` ;
- `ELIGIBILITY_PENDING` ;
- `PAYMENT_PENDING` ;
- `POINTS_PENDING` ;
- `ENTITLEMENT_VALIDATION_PENDING` ;
- `CONFIRMED` ;
- `SUBMITTED_TO_ISSUER` ;
- `FULFILLMENT_IN_PROGRESS` ;
- `COMPLETED` ;
- `FAILED` ;
- `EXPIRED` ;
- `CANCELLED` ;
- `REFUND_PENDING` ;
- `REFUNDED` ;
- `RECONCILIATION_REQUIRED`.

Un double clic ne crée ni double débit, ni double consommation de points, ni double réservation de stock, ni double ordre d’émission.

---

## 14. Argent, points et compensation

### MONEY_ONLY
Débiter uniquement le montant monétaire de la quote.

### POINTS_ONLY
Réserver puis consommer les MansaPoints selon politique. Aucun débit monétaire sauf frais explicitement séparés dans la quote.

### MONEY_OR_POINTS
Le client choisit un des deux chemins avant confirmation. Le snapshot conserve le choix.

### MONEY_AND_POINTS
Les deux composantes sont obligatoires et doivent réussir de manière transactionnelle/orchestrée. En cas d’échec partiel, appliquer une compensation sûre.

### FREE_EXPLICIT
Le total d’acquisition peut être zéro uniquement parce que l’Admin l’a explicitement défini. Les frais livraison/taxes éventuels doivent rester affichés selon configuration.

### INCLUDED_IN_SUBSCRIPTION
Le backend vérifie l’entitlement au moment du checkout et au moment critique de confirmation selon la politique.

### PROMOTION / INVITATION / SEGMENT
La condition doit être vérifiée côté serveur, jamais uniquement par l’UI.

---

## 15. Remboursement, annulation et restitution de points

Les politiques sont configurables et versionnées.

Cas à couvrir :

- paiement échoué avant confirmation ;
- points réservés mais commande échouée ;
- argent capturé mais stock perdu exceptionnellement ;
- annulation avant soumission fabricant ;
- annulation après début fabrication ;
- retour ou défaut selon politique ;
- frais de livraison non remboursables si légalement/contractuellement applicable ;
- remboursement partiel ;
- restitution totale/partielle de points ;
- expiration de promotion ;
- chargeback ;
- réconciliation nécessaire.

Toute restitution de points ou d’argent doit être traçable et reliée à la commande originale. Ne jamais modifier l’historique ; utiliser écritures de compensation/reversal.

---

## 16. Propriété intellectuelle, licences et co-branding

Aucun design utilisant un actif tiers ne peut être publié sans preuve de droit appropriée.

Cas concernés :

- clubs sportifs ;
- compétitions ;
- fédérations ;
- artistes ;
- marques ;
- films/séries ;
- événements ;
- personnages ;
- institutions ;
- partenaires commerciaux ;
- photos/illustrations sous licence.

`LegalRightsProfile` contient au minimum :

- propriétaire des droits ;
- type de licence ;
- territoires autorisés ;
- durée ;
- canaux autorisés ;
- produits autorisés ;
- contraintes de logo ;
- approbation préalable requise ;
- date d’expiration ;
- documents/références contractuelles ;
- statut juridique.

Les collections originales MANSA/Mali restent administrables mais leurs assets doivent tout de même disposer d’une provenance interne claire.

Le co-branding banque, club, marque ou partenaire est activé uniquement si autorisé par les contrats et validations nécessaires.

Une licence expirée doit pouvoir retirer automatiquement une offre de la vente sans casser les cartes déjà émises ni l’historique.

---

## 17. APIs recommandées

```http
GET  /v1/cards/catalog
GET  /v1/cards/collections
GET  /v1/cards/collections/{slug}
GET  /v1/cards/offers/{id}
POST /v1/cards/offers/{id}/eligibility
POST /v1/cards/offers/{id}/quote
POST /v1/cards/orders/intents
POST /v1/cards/orders/{id}/confirm
POST /v1/cards/orders/{id}/cancel
GET  /v1/cards/orders/{id}

GET  /admin/card-catalog/collections
POST /admin/card-catalog/collections
POST /admin/card-catalog/designs
POST /admin/card-catalog/offers
POST /admin/card-catalog/offers/{id}/preview
POST /admin/card-catalog/offers/{id}/submit-review
POST /admin/card-catalog/offers/{id}/approve
POST /admin/card-catalog/offers/{id}/publish
POST /admin/card-catalog/offers/{id}/pause
POST /admin/card-catalog/offers/{id}/schedule
```

Toutes les APIs financières/stock sensibles supportent idempotence, correlation ID et audit.

---

## 18. Événements métier

```text
card.collection.created
card.design.created
card.design.versioned
card.design.approved
card.offer.created
card.offer.approved
card.offer.published
card.offer.paused
card.offer.expired
card.quote.created
card.stock.reserved
card.stock.reservation_expired
card.order.created
card.order.confirmed
card.order.failed
card.order.cancelled
card.order.refund_requested
card.order.refunded
card.points.reserved
card.points.consumed
card.points.restored
card.fulfillment.submitted
card.reconciliation.required
```

---

## 19. Admin — preview et simulation

Avant publication, l’Admin doit pouvoir simuler l’offre pour :

- pays ;
- langue ;
- devise ;
- segment ;
- niveau KYC ;
- abonnement ;
- solde de points fictif ;
- stock fictif ;
- campagne ;
- date future.

La preview doit montrer exactement ce que l’app Client recevra : visuels, badge, CTA, prix, points, frais, taxes, livraison, conditions et motifs d’inéligibilité.

La simulation ne doit jamais créer de vraie transaction ou consommer de stock/points.

---

## 20. Sécurité et gouvernance

- RBAC/ABAC sur l’Admin ;
- maker-checker sur changements sensibles ;
- authentification renforcée pour publication critique ;
- audit append-only ;
- historique avant/après ;
- séparation designer / reviewer / pricing manager / compliance / publisher ;
- assets signés/versionnés ;
- CDN contrôlé ;
- validation MIME/taille/hash ;
- aucun secret monétique dans les assets ;
- aucune donnée PAN/CVV/PIN dans le catalogue ;
- rate limiting des endpoints publics ;
- validation serveur systématique de l’éligibilité.

---

## 21. Réseau faible et résilience

L’app peut mettre en cache :

- collections ;
- thumbnails ;
- textes non sensibles ;
- previews.

Mais avant commande elle doit rafraîchir :

- disponibilité ;
- éligibilité ;
- stock ;
- prix ;
- points ;
- frais ;
- taxes ;
- entitlement ;
- quote.

Un catalogue en cache ne donne jamais le droit d’acheter avec un ancien prix ou un ancien stock.

Si le réseau disparaît pendant confirmation, l’app doit afficher un état `Vérification en cours` et interroger le statut serveur avant tout nouvel essai.

---

## 22. Réconciliation

Réconcilier au minimum :

```text
CardOrder
↔ CardOrderPricingSnapshot
↔ Ledger / transaction argent
↔ mouvement MansaPoints
↔ réservation/allocation stock
↔ ordre émetteur/fabricant
↔ fulfillment/livraison
```

Les écarts possibles doivent être détectés :

- argent débité sans ordre confirmé ;
- points consommés sans ordre ;
- ordre confirmé sans paiement requis ;
- stock réservé non libéré ;
- double ordre ;
- remboursement argent sans restitution points attendue ;
- version de design incorrecte envoyée au fabricant ;
- prix du snapshot différent du montant réellement débité.

---

## 23. Tests d’acceptation obligatoires

### Acquisition
1. MONEY_ONLY ;
2. POINTS_ONLY ;
3. MONEY_OR_POINTS avec choix argent ;
4. MONEY_OR_POINTS avec choix points ;
5. MONEY_AND_POINTS ;
6. FREE_EXPLICIT ;
7. INCLUDED_IN_SUBSCRIPTION ;
8. PROMOTION_CAMPAIGN ;
9. INVITATION_ONLY ;
10. SEGMENT_ONLY ;
11. SPECIAL_CONDITIONS ;
12. UNAVAILABLE.

### Pricing
13. changement de prix avec date d’effet ;
14. changement du coût en points ;
15. changement de frais livraison ;
16. gratuité explicitement activée puis retirée ;
17. ancienne commande conserve ancien snapshot ;
18. devise non supportée ;
19. taxe ajoutée/configurée ;
20. remise expirée.

### Éligibilité
21. KYC insuffisant ;
22. pays non éligible ;
23. abonnement absent ;
24. invitation invalide/expirée ;
25. quota utilisateur atteint.

### Stock
26. stock limité ;
27. dernière unité demandée par deux utilisateurs ;
28. expiration de réservation ;
29. édition expirée ;
30. stock épuisé entre quote et confirmation ;
31. libération après échec de paiement.

### Points et argent
32. paiement échoué ;
33. réservation points échouée ;
34. argent réussi/points échoués ;
35. points réussis/argent échoué ;
36. compensation correcte ;
37. remboursement avec restitution points selon politique ;
38. remboursement partiel ;
39. annulation après fabrication non remboursable selon politique configurée.

### UX / résilience
40. réseau faible pendant galerie ;
41. réseau coupé pendant quote ;
42. réseau coupé après confirmation ;
43. double clic ;
44. callback dupliqué ;
45. app redémarrée pendant commande ;
46. fallback 3D → 2D ;
47. reduce motion ;
48. asset CDN indisponible.

### Design/Admin
49. nouveau design publié sans nouvelle version mobile lorsque moteur compatible ;
50. nouveau type de rendu non supporté exige version mobile ;
51. changement de template/design versionné ;
52. rollback prospectif ;
53. design physique sans validation fabricant bloqué ;
54. design avec licence expirée bloqué ;
55. co-branding sans autorisation bloqué ;
56. maker-checker sur changement sensible ;
57. preview Admin identique aux données Client ;
58. audit contient ancienne/nouvelle valeur.

### Cohérence bout-en-bout
59. Client/Admin/backend utilisent le même offerId/version ;
60. quote et snapshot identiques au paiement réellement effectué ;
61. stock et commande réconciliés ;
62. points et ledger réconciliés ;
63. bon design/version transmis au fulfillment ;
64. aucune règle de gratuité implicite selon physique/virtuel/matériau/collection.

---

## 24. Invariants non négociables

1. Aucun prix carte n’est hardcodé dans l’app mobile.
2. Aucun mode d’acquisition n’est inféré du form factor, matériau, couleur, collection, réseau ou niveau premium.
3. Toute gratuité est explicite et versionnée.
4. Toute consommation de points est issue d’une politique explicite et d’une quote serveur.
5. Toute commande historique conserve son snapshot immuable.
6. Une offre physique ne peut être publiée sans readiness de fabrication/partenaires requise.
7. Un asset tiers ne peut être publié sans droits valides.
8. Les previews 3D ne sont jamais une source de vérité commerciale.
9. Le serveur revalide prix, stock, éligibilité et entitlement au checkout.
10. L’idempotence empêche doubles débits, doubles points, doubles stocks et doubles ordres.
11. Le catalogue est administrable sans recoder l’app lorsque le moteur de rendu supporte déjà la configuration.
12. Les changements Admin sont versionnés, datés, auditables et rollbackables prospectivement.

---

## 25. Définition de terminé

Le périmètre est considéré exploitable par Codex lorsque :

- les modèles ci-dessus existent dans le schéma/backend ou une équivalence documentée ;
- le Card Catalog Admin sait créer collection, design, offer, acquisition policy et pricing policy ;
- le workflow DRAFT → REVIEW → APPROVED → ACTIVE est appliqué ;
- la galerie Client est entièrement alimentée par API/configuration ;
- le checkout utilise une quote serveur ;
- le snapshot immuable est enregistré ;
- stock et éditions limitées sont atomiques ;
- argent et MansaPoints sont orchestrés avec compensation ;
- les droits/licences sont contrôlés ;
- les offres physiques respectent manufacturing readiness ;
- les tests d’acceptation ci-dessus sont automatisés aux niveaux appropriés ;
- aucune règle tarifaire implicite interdite n’existe dans le mobile ou backend.
