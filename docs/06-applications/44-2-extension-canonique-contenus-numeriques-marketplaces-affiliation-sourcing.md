# 44-2 — Extension canonique MANSA : contenus numériques, marketplaces internationales, affiliation et sourcing

## 1. Objet et positionnement canonique

Ce document étend les référentiels applicatifs MANSA sans créer un produit autonome supplémentaire. Il complète notamment :

- l’application Client MANSA pour la découverte, l’achat et l’obtention d’un droit numérique ;
- MANSA Hub / Annuaire pour le shopping international, la recherche et la comparaison local/national/international ;
- MANSA Commerce / MANSA Pro pour les créateurs, producteurs et l’approvisionnement B2B ;
- MANSA Control pour les droits, contrats, capacités, pricing, commissions, modération et kill switches ;
- le Pricing & Commission Engine, le Ledger, le Settlement et la Reconciliation pour toute conséquence financière.

Les intégrations Alibaba, AliExpress, SHEIN, 1688 et futures sont des **adaptateurs/partenariats potentiels**. Aucune capacité ne doit être présentée comme disponible en production tant que l’API, le contrat, les droits territoriaux et les permissions nécessaires ne sont pas réellement obtenus.

---

# 2. Principes non négociables

1. Aucun contenu piraté ou distribué sans droits suffisants.
2. Aucun catalogue partenaire ne doit être aspiré, reproduit ou vendu hors des permissions contractuelles/API.
3. Les capacités externes sont pilotées par une `Provider Capability Matrix` et des `Legal/Country Gates`.
4. Aucun prix, taux de commission, quota, territoire, durée ou mode de checkout n’est codé en dur.
5. Le statut financier autoritatif vient du backend financier, jamais de l’interface ou d’un statut logistique.
6. Les fichiers privés restent privés par défaut.
7. Les webhooks et commandes externes sont idempotents, versionnés et auditables.

---

# 3. Digital Content & Entertainment Platform

MANSA doit disposer d’un moteur générique de contenus numériques, indépendant d’un fournisseur précis.

Types supportables selon droits :

- `MOVIE` ;
- `SERIES` ;
- `EPISODE` ;
- `DOCUMENTARY` ;
- `MUSIC_TRACK` ;
- `ALBUM` ;
- `PODCAST` ;
- `AUDIOBOOK` ;
- `TV_CHANNEL` ;
- `SPORT_EVENT` ;
- `PPV_EVENT` ;
- `CONCERT` ;
- `LIVE_EVENT` ;
- `REPLAY` ;
- `EDUCATIONAL_CONTENT` ;
- `PRESS` ;
- `GAMING_PASS_OR_CREDIT` ;
- `CULTURAL_CONTENT` ;
- `OTHER_DIGITAL_CONTENT`.

Modes commerciaux :

- achat permanent ;
- location ;
- abonnement ;
- pass ;
- pay-per-view ;
- gratuit ;
- entitlement temporaire ;
- entitlement permanent ;
- bundle/package.

Modes de consommation autorisables selon contrat :

- `DOWNLOAD` ;
- `OPEN_EXTERNALLY` ;
- `SIGNED_URL` ;
- `PARTNER_STORAGE` ;
- `LIMITED_DOWNLOAD` ;
- `EXPIRING_ACCESS` ;
- `DEEPLINK` ;
- `EMBEDDED_PLAYER` ;
- `IN_APP_STREAM`.

`EMBEDDED_PLAYER` et `IN_APP_STREAM` ne sont activés que lorsque les droits de diffusion correspondants existent explicitement.

---

# 4. Parcours producteur africain / créateur indépendant

MANSA doit supporter explicitement le cas d’un producteur malien ou africain qui diffuse une partie de son œuvre gratuitement sur YouTube ou un autre canal, puis souhaite vendre :

- le film complet ;
- la suite ;
- un dernier épisode ;
- une version premium ;
- une version HD ;
- un bonus ;
- un téléchargement officiel.

Parcours canonique :

1. création/validation du compte créateur ou producteur ;
2. KYB/KYC selon le rôle et la réglementation ;
3. soumission du contenu ;
4. déclaration et dépôt des preuves de droits ;
5. modération/validation ;
6. configuration du prix, territoires, fenêtre commerciale et modes d’accès ;
7. publication ;
8. achat par le client ;
9. confirmation financière autoritative ;
10. émission d’un `DigitalEntitlement` ;
11. téléchargement ou ouverture externe selon règles ;
12. calcul du partage de revenus ;
13. settlement et reconciliation.

Métadonnées minimales :

- titre ;
- description ;
- miniature ;
- bande-annonce ;
- type ;
- langue(s) ;
- sous-titres ;
- classification/âge ;
- durée ;
- fichier/asset ;
- territoires ;
- date de début/fin ;
- prix ;
- devise ;
- droits de téléchargement ;
- quota de téléchargement ;
- expiration ;
- limites appareils si prévues ;
- contrat/version de contrat.

---

# 5. Consommation hors application MANSA

Le parcours validé doit être first-class : le client peut acheter dans MANSA puis regarder hors de MANSA.

Après achat confirmé :

- MANSA délivre un entitlement ;
- le client peut télécharger le fichier ou l’ouvrir avec le lecteur natif/externe du téléphone ;
- les URLs sont signées et temporaires lorsque nécessaire ;
- aucun bucket ou chemin de stockage privé n’est exposé publiquement ;
- le téléchargement n’est jamais déclaré terminé tant que l’intégrité du fichier n’est pas confirmée.

Le moteur doit supporter la reprise de téléchargement si le provider/architecture le permet, avec hash/checksum, expiration d’URL et reprise idempotente.

---

# 6. Protection anti-partage et abus

Mesures configurables :

- téléchargement authentifié ;
- URL signée ;
- URL à durée limitée ;
- quota de téléchargements ;
- limite d’appareils si contractuelle ;
- révocation ;
- watermark visible facultatif ;
- watermark par commande/utilisateur ;
- forensic watermark pour contenus premium lorsque disponible ;
- DRM uniquement si un provider/contrat approprié existe ;
- détection de vitesse/volume anormal ;
- journal d’accès ;
- revue manuelle ;
- signalement d’abus.

Aucune protection ne doit être présentée comme inviolable.

---

# 7. Droits, contrats et takedown

Modèles conceptuels :

- `DistributionRight` ;
- `RightsEvidence` ;
- `ContentContract` ;
- `ContractVersion` ;
- `TerritoryGrant` ;
- `CommercialWindow` ;
- `TakedownCase` ;
- `RightsDispute`.

Le producteur/partenaire doit déclarer et, lorsque requis, prouver qu’il contrôle les droits nécessaires relatifs à :

- l’œuvre ;
- la musique ;
- les acteurs/intervenants ;
- les images ;
- la distribution ;
- les territoires ;
- les durées ;
- les modes d’exploitation.

MANSA Control doit permettre : suspension, retrait immédiat, expiration, renouvellement, limitation territoriale et audit. Une réclamation de droits peut geler la vente et les règlements selon les règles de risque/contrat.

---

# 8. Pricing, revenue share et règlement

Le moteur financier existant reste autoritatif.

Un `RevenueShareContract` peut utiliser :

- pourcentage ;
- montant fixe ;
- fixe + pourcentage ;
- minimum ;
- maximum ;
- paliers ;
- contrat spécifique ;
- pays ;
- type de contenu ;
- période ;
- campagne ;
- canal ;
- segment.

Chaque achat conserve un snapshot immuable des règles appliquées.

Décomposition :

```text
Montant client
- taxes éventuelles
- remboursements/ajustements autorisés
= base éligible
-> part producteur/créateur
-> part MANSA
-> éventuelle part provider technique/paiement/distribution
```

Le flux canonique reste :

```text
Payment -> Ledger -> Commission -> Settlement -> Reconciliation
```

---

# 9. Espace créateur / producteur

Cet espace est rattaché à MANSA Services ou MANSA Pro selon la cartographie de produit, et ne constitue pas une nouvelle application autonome.

Fonctions :

- créer/modifier un contenu ;
- uploader assets et bande-annonce ;
- gérer prix et territoires ;
- gérer langues et sous-titres ;
- choisir les modes d’accès permis ;
- voir statut de validation ;
- voir ventes ;
- voir revenus bruts ;
- voir commissions ;
- voir montants à régler/réglés ;
- voir remboursements/litiges ;
- consulter analytics ;
- suivre droits/contrats expirants.

RBAC recommandé : `CONTENT_OWNER`, `CONTENT_MANAGER`, `FINANCE_VIEWER`, `LEGAL_MANAGER`, `ANALYST`.

---

# 10. MANSA Control — contenus numériques

Capacités administrables et versionnées :

- types de contenu ;
- pays/territoires ;
- vente/location/abonnement/PPV ;
- download ;
- open external ;
- deeplink ;
- player intégré ;
- streaming ;
- quotas ;
- durée d’accès ;
- appareils ;
- DRM/watermark ;
- refunds ;
- prix ;
- commissions ;
- date début/fin ;
- featured content ;
- modération ;
- takedown ;
- rétention ;
- kill switch.

Les changements sensibles peuvent exiger maker-checker et date d’effet planifiée.

---

# 11. External Marketplace Connector

MANSA doit utiliser une interface fournisseur générique plutôt qu’une logique spécifique à une marketplace.

Partenaires potentiels :

- Alibaba ;
- AliExpress ;
- SHEIN ;
- 1688 ;
- futurs partenaires.

Interface conceptuelle `ExternalMarketplaceProvider` :

```text
capabilities()
searchProducts()
getProduct()
getOffers()
getSeller()
getCategories()
getShippingQuote()
createAffiliateLink()
createCheckoutSession()
createOrder()
getOrder()
getTracking()
cancelOrder()
createReturn()
getReturn()
```

Chaque méthode dépend des capacités contractuellement autorisées.

Modes de checkout :

- `NATIVE_CHECKOUT` ;
- `PARTNER_CHECKOUT` ;
- `DEEPLINK` ;
- `AFFILIATE` ;
- `CATALOG_ONLY`.

MANSA doit pouvoir combiner plusieurs modes pour un même provider selon pays, canal, type de client ou catégorie.

---

# 12. Provider Capability Matrix

Exemple de capacités à enregistrer, jamais à supposer :

- catalogue ;
- recherche ;
- détails produit ;
- variantes ;
- vendeur ;
- MOQ ;
- prix ;
- taux de commission remonté ;
- disponibilité ;
- stock ;
- shipping quote ;
- checkout natif ;
- deeplink ;
- affiliation ;
- tracking ;
- retours ;
- litiges ;
- webhooks ;
- RFQ ;
- B2B sourcing.

Chaque entrée doit porter : provider, pays, environnement, version API, statut, date d’effet, contrat, limites et kill switch.

---

# 13. Affiliate & Commerce Attribution Engine

Pour permettre à MANSA de percevoir une commission sur les ventes apportées lorsque le programme/contrat le permet, le système doit tracer :

- `partnerId` ;
- `programId` ;
- `campaignId` ;
- `affiliateId` ;
- `clickId` ;
- `subId` ;
- session/utilisateur pseudonymisé lorsque nécessaire ;
- timestamp ;
- destination ;
- produit/offre ;
- commande remontée ;
- montant éligible ;
- devise ;
- taux annoncé ;
- commission attendue ;
- commission validée ;
- commission rejetée ;
- remboursement ;
- chargeback ;
- commission payée ;
- date de règlement ;
- état de reconciliation.

États recommandés :

`CLICKED -> ATTRIBUTED -> ORDER_REPORTED -> PENDING_VALIDATION -> VALIDATED | REJECTED -> PAYABLE -> PAID -> RECONCILED`.

La commission MANSA n’est jamais considérée acquise sur la seule base d’un clic ou d’une estimation locale.

Rapports Control :

- clics ;
- conversion ;
- ventes attribuées ;
- GMV attribué ;
- commissions attendues ;
- commissions validées ;
- commissions payées ;
- remboursements ;
- écarts de reconciliation ;
- performance par provider/campagne/pays.

---

# 14. Coûts d’intégration partenaires

Le modèle doit prévoir que l’intégration d’un provider peut être :

- gratuite ;
- payante ;
- soumise à abonnement/API fee ;
- facturée à l’appel ;
- soumise à minimum contractuel ;
- financée par revenue share ;
- négociée sur contrat spécifique.

Modèle conceptuel `PartnerCommercialAgreement` :

- provider ;
- programme ;
- effective dates ;
- API costs ;
- fixed fees ;
- variable fees ;
- revenue share ;
- payout terms ;
- currency ;
- taxes ;
- SLA ;
- territories ;
- termination terms ;
- version.

Les coûts internes MANSA (infra, cache, support, stockage, FX, antifraude, paiement) doivent être mesurables séparément des commissions reçues.

---

# 15. MANSA Hub — Shopping international

Hub doit pouvoir afficher une recherche unifiée structurée par provenance :

1. `Disponible près de vous` ;
2. `Livraison nationale` ;
3. `International`.

Chaque résultat externe doit indiquer lorsque disponible :

- source/provider ;
- vendeur ;
- prix ;
- devise ;
- date de fraîcheur ;
- variantes ;
- disponibilité ;
- délai estimé ;
- shipping estimé ;
- taxes/douane estimées si données fiables ;
- mode de checkout ;
- nature estimée ou garantie des informations.

La stratégie peut favoriser le commerce local de manière configurable, sans falsifier ni masquer arbitrairement les offres internationales.

Si le checkout natif n’est pas autorisé, l’interface doit rediriger proprement vers le partenaire et conserver l’attribution autorisée.

---

# 16. MANSA Pro — sourcing et approvisionnement international

Section UX recommandée :

```text
S’approvisionner
  Local
  National
  International
```

Fonctions possibles selon provider :

- recherche fournisseurs/produits ;
- MOQ ;
- prix grossiste ;
- variantes ;
- RFQ/devis ;
- commandes en gros ;
- achats groupés ;
- consolidation colis ;
- transitaire ;
- assurance ;
- inspection qualité ;
- litiges ;
- escrow uniquement si légalement et contractuellement disponible ;
- multi-devises/FX ;
- estimation transport ;
- estimation taxes/douane ;
- estimation landed cost.

Les valeurs taxes/douane/transport doivent porter un statut `ESTIMATED` ou `FINAL`.

---

# 17. Réception -> stock MANSA Pro -> publication Hub

À réception d’une commande externe :

- réception totale, partielle ou endommagée ;
- mapping `ExternalProduct -> Product/SKU/Variant` ;
- quantité acceptée/rejetée ;
- provenance ;
- coût fournisseur ;
- transport ;
- taxes/douane ;
- landed cost ;
- marge cible ;
- prix de vente ;
- mouvement de stock idempotent.

Action UX : `Ajouter au stock MANSA Pro`.

La publication dans Hub reste un choix/entitlement distinct. Une même réception ne doit jamais créer deux entrées de stock à cause d’un retry ou d’un double webhook.

---

# 18. Modèles conceptuels

- `ContentProvider`
- `ContentAsset`
- `ContentTitle`
- `DigitalEntitlement`
- `DistributionRight`
- `RightsEvidence`
- `ContentContract`
- `RevenueShareContract`
- `ExternalMarketplaceProvider`
- `ProviderCapability`
- `ExternalProduct`
- `ExternalOffer`
- `ExternalSeller`
- `ExternalOrder`
- `ExternalOrderLine`
- `ShippingQuote`
- `TrackingEvent`
- `ImportMapping`
- `AffiliateProgram`
- `AttributionClick`
- `AttributedOrder`
- `PartnerCommission`
- `PartnerCommercialAgreement`

---

# 19. API et événements

Endpoints conceptuels :

```http
POST /content/assets
POST /content/titles
POST /content/titles/{id}/submit
GET  /content/titles/{id}
POST /content/orders/{id}/entitlement
GET  /content/entitlements/{id}
POST /content/entitlements/{id}/download-link

GET  /marketplaces/providers
GET  /marketplaces/search
GET  /marketplaces/products/{provider}/{externalId}
POST /marketplaces/affiliate-link
POST /marketplaces/checkout
GET  /marketplaces/orders/{id}
POST /marketplaces/orders/{id}/import-to-inventory

POST /partner-webhooks/{provider}
GET  /control/affiliate-performance
```

Événements conceptuels :

```text
content.submitted
content.approved
content.published
content.takedown_requested
content.taken_down
content.purchase_confirmed
content.entitlement_issued
content.download_started
content.download_completed
content.entitlement_revoked

marketplace.product.viewed
marketplace.affiliate.clicked
marketplace.order.reported
marketplace.order.updated
marketplace.order.received
marketplace.inventory_imported

partner.commission.pending
partner.commission.validated
partner.commission.rejected
partner.commission.paid
partner.commission.reconciled
```

Webhooks : signature, timestamp, anti-replay, idempotency key, version de schéma, dead-letter queue et replay contrôlé.

---

# 20. Sécurité, fichiers et privacy

Uploads vidéo/audio/image :

- allowlist MIME/extension ;
- taille maximale configurable ;
- validation réelle du type de fichier ;
- scan anti-malware si applicable ;
- stockage privé ;
- chiffrement approprié ;
- URLs signées ;
- isolation tenant ;
- permissions fines ;
- logs d’accès ;
- rétention ;
- suppression ;
- purge CDN/cache lors d’un takedown lorsque nécessaire.

Ne jamais utiliser les fichiers créateurs ou données d’achat pour entraînement/marketing hors base légale/consentement et règles MANSA applicables.

---

# 21. Réseau faible et résilience

Contenu numérique :

- brouillon/local cache autorisé ;
- reprise de téléchargement si supportée ;
- intégrité hash ;
- expiration d’URL ;
- état explicite `DOWNLOADING`, `PAUSED`, `FAILED`, `COMPLETE` ;
- entitlement revalidé selon politique.

Marketplace :

- cache catalogue avec timestamp/freshness ;
- prix/stock/checkout critiques revalidés avant achat ;
- provider indisponible = fallback/deeplink/indisponibilité claire selon capability ;
- retry idempotent ;
- circuit breaker ;
- backoff.

---

# 22. Observabilité

Mesures minimales :

- taux de publication contenu ;
- erreurs upload/transcodage si utilisé ;
- succès d’entitlement ;
- succès/échec téléchargement ;
- abus/quota ;
- taux de takedown ;
- conversion par provider ;
- latence recherche marketplace ;
- erreurs API provider ;
- webhook lag ;
- taux de doublons rejetés ;
- commandes sans attribution ;
- commissions attendues vs validées ;
- écarts reconciliation ;
- import stock en erreur.

---

# 23. Tests d’acceptation

Le périmètre est validé lorsque les tests couvrent au minimum :

- producteur upload film -> validation -> publication -> achat -> commission -> entitlement -> download ;
- ouverture externe ;
- quota téléchargement ;
- URL expirée ;
- contrat expiré ;
- territoire interdit ;
- contenu sans preuve de droits rejeté ;
- takedown immédiat ;
- watermark activé/désactivé ;
- remboursement séparé de l’entitlement ;
- marketplace `CATALOG_ONLY` ;
- `DEEPLINK` ;
- `AFFILIATE` ;
- `PARTNER_CHECKOUT` ;
- `NATIVE_CHECKOUT` uniquement si capability autorisée ;
- recherche local/national/international ;
- commande B2B avec MOQ ;
- RFQ si provider compatible ;
- réception partielle ;
- produit endommagé ;
- import stock idempotent ;
- publication Hub ;
- FX/taxes estimées clairement indiquées ;
- provider indisponible ;
- double webhook ;
- signature webhook invalide ;
- click attribué puis commande remboursée ;
- commission rejetée ;
- commission payée puis reconciliée ;
- isolation multi-tenant ;
- permissions ;
- réseau faible.

---

# 24. Règle finale

MANSA ne doit jamais dépendre commercialement ou techniquement d’un seul fournisseur. Alibaba, AliExpress, SHEIN, 1688 et les futurs partenaires utilisent le même socle de connecteurs, de capabilities, d’attribution et de reconciliation. Une intégration peut être activée, limitée, remplacée ou coupée sans refonte de MANSA Hub ou MANSA Pro.