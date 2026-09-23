# MANSA — Client Shell, navigation, cartes, Smart Banners et Mansa+

> Complément normatif de `00-revolut-pdf-traceability-master.md`, `02-rewards-brands-partners-marketplace.md` et `03-partner-brand-platform-data-driven-admin-catalogue-attribution-economics.md`.
> Ce document capture les décisions issues des captures de benchmark récentes sans reproduire l’identité, les textes ni le layout d’une autre application. Les patterns observés servent uniquement de référence fonctionnelle et comportementale.

## 1. Architecture finale de navigation Client

La navigation principale mobile comporte **5 espaces**. Le profil ne consomme pas un onglet inférieur. Crédit & Projets est accessible à l’intérieur de `Finances`, sans onglet inférieur séparé.

```text
1. Accueil
2. Virements
3. Finances
4. Crédit
5. Mansa+        [nom produit configurable]
6. Services
```

### 1.1 Accueil

Cockpit personnel : comptes, solde, actions rapides, tâches requises, activité récente, aperçu cartes, patrimoine, échéances, objectifs et recommandations.

Le premier pictogramme de navigation est un **M MANSA dessiné comme asset de marque**, jamais une simple lettre typographique par défaut. Son asset, son libellé autorisé et ses variantes sont administrables via Theme/Navigation Admin avec fallback embarqué sûr.

### 1.2 Virements

Espace transactionnel : envoyer, recevoir, MANSA-to-MANSA, banque, Mobile Money, diaspora/international, demandes d’argent, bénéficiaires, groupes/dépenses partagées et suivi de transfert.

### 1.3 Finances

Budget, dépenses cash + numériques, patrimoine consolidé, objectifs/coffres, épargne, investissement/BRVM et autres instruments uniquement si autorisés, tontines, cagnottes et analytics.

### 1.4 Crédit

Simulation, éligibilité, demande, pièces, décision, contrat, décaissement, échéancier, remboursement, remboursement anticipé, incidents, historique et offres de partenaires autorisés.

### 1.5 Mansa+

Nom recommandé pour l’espace fidélité/avantages/expériences. Le nom final reste configurable par pays/branding, mais `Mansa+` est la valeur produit recommandée.

Contenu : Mansa Points, marques/offres, boosts, avantages, voyages, Miles si disponibles, séjours, eSIM, événements et billets, expériences, cartes cadeaux et autres produits partenaires autorisés.

### 1.6 Services

Hub des services du quotidien : assurances générales, factures, abonnements, services publics, transport, dons/collectes, éducation, santé, Pass et autres services activés par pays.

## 2. Navigation inférieure adaptative au scroll

État initial : icône + libellé pour les 5 espaces.

Au défilement descendant, après seuil de mouvement :

```text
FULL_LABELS -> COMPACT_ICONS
```

Les libellés disparaissent progressivement et la barre se compacte. Les icônes restent visibles en permanence ; l’onglet actif conserve un état sélectionné clair.

Au retour vers le haut ou après remontée significative :

```text
COMPACT_ICONS -> FULL_LABELS
```

Contraintes :

- aucune navigation critique ne disparaît ;
- animation brève, fluide et non bloquante ;
- `prefers-reduced-motion` / réglage Accessibilité = transition simple ou instantanée ;
- hauteur tactile minimale conservée ;
- VoiceOver/TalkBack annonce toujours le libellé même lorsqu’il est visuellement masqué ;
- état compact identique dans tous les grands modules ;
- le scroll d’un sous-écran modal ne doit pas provoquer de sauts de navigation inattendus.

## 3. App Bar globale

Structure cible :

```text
[Avatar utilisateur] [Recherche universelle] [Action contextuelle] [Carte]
```

Cette structure est déjà décidée et ne doit pas être réinterprétée écran par écran. Chaque grand espace conserve ses actions supérieures prévues. **Sur Accueil, les deux accès concernés à droite sont `Analyse` puis `Carte`. `Sécurité` ne doit pas être ajouté comme nouvel accès supérieur de l’Accueil.** La sécurité reste accessible depuis Profil/Moi et les parcours contextuels déjà prévus.

### 3.1 Avatar utilisateur

À gauche, l’avatar représente le client.

- photo fournie -> photo du client ;
- aucune photo -> initiales calculées à partir du nom de la personne (`Zoumana Camara -> ZC`) ;
- jamais le M MANSA comme fallback d’un profil personnel ;
- contexte Business -> logo entreprise si configuré, sinon initiales de l’organisation.

Un badge discret peut signaler une action requise (KYC, sécurité, document, message prioritaire), sans exposer d’information sensible sur écran verrouillé.

Le clic ouvre Profil/Moi : identité, KYC, coordonnées, comptes, documents/relevés, sécurité, appareils, confidentialité, limites, notifications, langues, accessibilité, support et paramètres.

### 3.2 Recherche universelle

Recherche transaction, bénéficiaire, marque, offre, facture, service, document, événement ou montant. Recherche vocale/Jini seulement si autorisée et explicite.

### 3.3 Action contextuelle

Le bouton entre recherche et Carte change selon le contexte. Exemples :

```text
Accueil      -> Analyse
Virements    -> Nouveau transfert / calendrier selon sous-écran
Finances     -> Patrimoine / watchlist / analyse
Crédit       -> Simulateur / dossier
Mansa+       -> Historique points / scanner avantage selon contexte
Services     -> Mes services / action propre au service
```

La destination est déclarée via un registre de routes approuvées ; l’Admin peut sélectionner parmi des actions sûres, mais ne peut injecter une route arbitraire ou contourner des garde-fous.

### 3.4 Carte permanente

Le bouton le plus à droite reste au même emplacement dans les 5 espaces. Il ouvre **Portefeuille MANSA / Cartes** selon la route canonique déjà définie. Cette constance crée une mémoire musculaire et ne dépend pas du module actif.

Sur `Accueil`, ce bouton est l’accès `Carte`, distinct de `Analyse`. Les deux ne doivent pas être fusionnés.

## 4. Portefeuille MANSA

Écran racine : cartes existantes + fonctions de paiement associées + raccourcis éventuels (DAB si service disponible) + CTA `Ajouter`.

Chaque carte existante ouvre sa gestion :

- état et transactions ;
- geler/dégeler ;
- données sensibles après authentification appropriée ;
- limites ;
- paiement en ligne/international/sans-contact si disponible ;
- retraits ;
- PIN quand le fournisseur le permet ;
- Wallet Apple/Google lorsque disponible ;
- remplacement, renouvellement, opposition/résiliation ;
- signalement d’un problème.

### 4.1 Ajouter une carte

Le CTA `Ajouter` ouvre un catalogue piloté par backend. Catégories possibles :

```text
Personnelle
Pro
Jeune
Voyage
Collection
Crypto          [uniquement si légal, techniquement disponible et correctement présenté]
```

Ces catégories ne sont pas hardcodées comme vérité commerciale. Elles proviennent d’un `CardProductCatalogue` filtré par pays, KYC, âge, plan, statut, partenaire émetteur et feature flags.

Types de cartes possibles :

```text
PHYSICAL
VIRTUAL
DISPOSABLE_OR_ROTATING
SUPPLEMENTARY
YOUTH
BUSINESS
LIMITED_EDITION
OTHER_APPROVED
```

### 4.2 Configuration Admin du catalogue cartes

Pour chaque `CardProduct` :

- nom, description et locales ;
- catégorie ;
- type ;
- réseau/émetteur référencé sans secret ;
- pays/devise ;
- plans éligibles ;
- règles KYC/âge ;
- prix émission/livraison/remplacement ;
- limites configurables dans les bornes contractuelles ;
- disponibilité Wallet ;
- capacités ;
- designs/assets autorisés ;
- stock/quantité si édition limitée ;
- dates début/fin ;
- ordre ;
- statut ;
- feature flag ;
- version ;
- maker-checker pour changement sensible ;
- audit immuable.

Le client reçoit uniquement les produits réellement disponibles pour son contexte.

### 4.3 Collections et éditions limitées

Le moteur doit permettre des campagnes de cartes limitées sans nouveau code mobile :

- culture malienne / artistes sous licence ;
- villes/régions ;
- fête nationale ;
- diaspora ;
- événement sportif ;
- festival/concert ;
- collaboration partenaire.

Exemple conceptuel : une édition supporters liée à une compétition lorsque les droits nécessaires sont obtenus. Ne jamais utiliser marque, logo, trophée, nom officiel ou identité d’un événement sans droit contractuel.

Chaque édition peut porter avantages, période, quantité, prix et boost Mansa+ distincts.

## 5. Accueil — ordre de contenu recommandé

```text
Compte / solde principal
Actions rapides
À faire / conformité / sécurité
Activité récente
Mes cartes (aperçu horizontal)
Patrimoine total
Échéances à venir
Objectifs/coffres
Recommandations utiles
Smart Banner éventuel
```

### 5.1 Aperçu cartes sous activité

Sous l’activité récente, afficher un carrousel `Mes cartes` : cartes principales, virtuelle, temporaire/rotative, etc.

- toucher une carte -> détail carte ;
- toucher `Cartes` -> Portefeuille MANSA ;
- bouton `Carte` de l’App Bar -> même Portefeuille ;
- aucun doublon de logique métier, uniquement deux points d’entrée.

### 5.2 Accueil > Analyse — enrichissement UX issu du benchmark

`Analyse` est un écran d’intelligence financière personnelle relié aux transactions réelles. Il ne crée aucun solde parallèle et ne remplace ni `Finances` ni les modules Budget/Patrimoine. Il doit être rapide à consulter depuis l’Accueil et permettre un drill-down vers les sources de vérité.

Contenu attendu selon disponibilité des données :

- sélecteur de période : semaine, mois, trimestre, année, période personnalisée ;
- dépenses totales et revenus totaux clairement distingués ;
- comparaison avec la période précédente ou une période choisie ;
- évolution temporelle sous forme de courbe ou barres ;
- répartition par catégorie avec montants et pourcentages ;
- principaux commerçants et bénéficiaires ;
- dépenses récurrentes/abonnements détectés avec niveau de confiance ;
- moyenne par jour/semaine/mois selon période ;
- dépenses inhabituelles ou variations marquées, présentées comme insights et non comme certitudes ;
- budget consommé/restant lorsque l’utilisateur a activé un budget ;
- impact sur objectifs/coffres lorsqu’un lien existe ;
- filtres par compte/wallet, carte, devise, pays, ville, catégorie, commerçant et type de transaction ;
- drill-down d’un segment de graphique vers la liste exacte des transactions qui composent l’agrégat ;
- possibilité de corriger une catégorisation sans modifier l’écriture Ledger sous-jacente.

#### 5.2.1 Carte du monde analytique

Lorsque les transactions possèdent une géolocalisation fiable ou un pays marchand exploitable, `Analyse` peut proposer une **carte du monde des dépenses/paiements**. Cette vue est analytique, pas décorative.

Elle doit :

- agréger les dépenses par pays, puis permettre le drill-down pays -> ville -> commerçant -> transaction lorsque les données existent ;
- distinguer localisation du commerçant, pays de l’acquéreur et localisation de l’utilisateur lorsque ces notions diffèrent ;
- ne jamais inventer une position lorsque seules des données partielles sont disponibles ;
- afficher `Données partielles` ou une couverture géographique explicite si toutes les transactions ne sont pas localisables ;
- permettre la vue en devise source et dans une devise d’affichage choisie ;
- montrer le taux FX utilisé, sa source/référence et son horodatage pour les conversions d’affichage ;
- conserver le montant et la devise d’origine dans le détail de transaction ;
- éviter toute précision géographique inutile ou sensible ;
- respecter les réglages de confidentialité et les règles de minimisation des données.

La carte analytique dans `Analyse` ne remplace jamais le bouton `Carte` de l’App Bar, qui ouvre le Portefeuille MANSA / Cartes.

#### 5.2.2 Cohérence et réconciliation

Chaque agrégat affiché doit être réconciliable avec les transactions faisant autorité. Le client doit pouvoir comprendre les exclusions : opérations en attente, annulées, remboursées, retraits cash non catégorisés, transferts internes, conversions FX, frais ou opérations masquées selon filtre.

Une définition versionnée doit préciser pour chaque métrique :

```text
metricKey
metricVersion
includedTransactionStates
excludedTransactionTypes
referenceCurrency?
fxRateSource?
calculatedAt
sourceWatermark
```

Les montants convertis à des fins d’affichage ne modifient jamais le Ledger.

#### 5.2.3 États UX obligatoires

Chaque carte, graphique ou vue géographique doit traiter :

```text
LOADING_SKELETON
READY
EMPTY
PARTIAL
OFFLINE_CACHED
STALE
ERROR_RETRYABLE
UNAVAILABLE_DATA
```

- `EMPTY` explique comment générer des données utiles sans pousser artificiellement à dépenser ;
- `PARTIAL` explique quelles sources manquent ;
- `OFFLINE_CACHED` et `STALE` affichent la dernière synchronisation ;
- une erreur d’un widget ne doit pas rendre tout l’écran inutilisable ;
- les filtres restent visibles et réversibles ;
- les graphiques disposent d’une alternative textuelle accessible.

#### 5.2.4 Interaction et motion

- header compact/sticky au scroll si la plateforme le permet ;
- sélecteurs de période et filtres dans bottom sheet lorsque cela améliore l’usage mobile ;
- appui sur un segment -> détail ou panneau contextuel ;
- retour conservant période, filtres et position de scroll ;
- transitions courtes, sans animation décorative bloquante ;
- haptique discret uniquement pour une action utile ;
- reduced motion respecté ;
- skeletons stables pour éviter les sauts de layout ;
- lazy loading des graphiques lourds et de la carte ;
- cache des agrégats avec watermark de fraîcheur.

#### 5.2.5 Contrat API indicatif

```text
GET /client/analytics/summary?period=&accountIds=&displayCurrency=
GET /client/analytics/timeseries?metric=&period=&filters=
GET /client/analytics/categories?period=&filters=
GET /client/analytics/merchants?period=&filters=
GET /client/analytics/geography?period=&level=&filters=
GET /client/analytics/recurring?period=&filters=
GET /client/analytics/drilldown?aggregateId=&cursor=
PATCH /client/transactions/:id/category
```

Toutes les routes doivent dériver l’utilisateur du contexte authentifié, appliquer contrôle objet/périmètre côté serveur et pagination bornée. Aucun identifiant fourni par le client ne doit suffire à lire les données d’un autre utilisateur ou tenant.

#### 5.2.6 Événements et observabilité

Événements produit possibles, sans montant sensible inutile :

```text
client_analysis_opened
client_analysis_period_changed
client_analysis_filter_changed
client_analysis_chart_drilled_down
client_analysis_geography_opened
client_analysis_country_drilled_down
client_analysis_recurring_opened
client_transaction_category_corrected
```

Métriques techniques : latence par widget, taux d’erreur, fraîcheur des agrégats, retard du pipeline, cache hit ratio, erreurs FX, taux de données géographiques partielles et écart de réconciliation.

### 5.3 Accueil > Carte — séparation stricte

`Carte` est l’action supérieure distincte ouvrant le Portefeuille MANSA / Cartes. Elle ne doit pas être renommée en Sécurité, Analyse, Carte du monde ou autre fonction contextuelle. Toute sécurité liée aux cartes se trouve ensuite dans les écrans carte/portefeuille prévus ou dans Profil > Sécurité selon le domaine concerné.

## 6. MANSA Smart Banner

Composant transversal officiel pour information, marketing et campagnes partenaires. Il peut apparaître dans Accueil, Virements, Finances, Crédit & Projets, Mansa+, Services et sous-modules.

Usages :

- nouvelle fonctionnalité ;
- information produit ;
- campagne sécurité ;
- nouvelle carte ;
- offre partenaire ;
- événement ;
- assurance/voyage ;
- boost de points ;
- information locale ;
- publicité sponsorisée clairement identifiée si nécessaire.

### 6.1 Modèle

```text
SmartBanner
id
campaignId?
placementKey
moduleKey
position
localeContent
heroAssetId?
ctaType
ctaTarget
dismissible
frequencyCap
priority
startsAt
endsAt
countryScope
segmentScope
planScope
sponsoredDisclosure
status
version
```

### 6.2 Admin

Workflow : brouillon -> preview -> ciblage -> fréquence -> simulation -> approbation -> planification -> publication -> pause -> archivage.

L’Admin configure : titre, texte, asset, CTA, destination interne allowlistée ou URL partenaire sécurisée, pays, segment, module, position, dates, priorité, cap de fréquence et tracking.

Interdictions :

- aucune URL arbitraire non allowlistée ;
- aucune publicité trompeuse ;
- aucune offre présentée comme disponible sans contrat/intégration réelle ;
- aucune interruption forcée d’un parcours critique pour un contenu commercial.

Analytics : impression, vue réelle, clic, fermeture, conversion, revenu attribué si applicable, fréquence par utilisateur et fatigue de campagne.

## 7. Mansa+ — architecture enrichie

```text
Mansa+
├── Solde Mansa Points
├── Gagner
├── Utiliser
├── Avantages
├── Offres & Marques
├── Événements & Billets
├── Voyages
│   ├── Vols / partenaires voyage
│   ├── Séjours / hôtels
│   ├── Miles              [si disponible]
│   ├── eSIM               [si disponible]
│   ├── Avantages aéroport [si partenaire]
│   └── Assurance voyage   [si assureur/courtier partenaire]
├── Expériences
├── Cartes cadeaux         [si disponible]
└── Historique
```

L’assurance générale reste aussi accessible depuis `Services`. L’assurance voyage peut être contextualisée dans le parcours Voyage sans dupliquer la police ni le moteur de souscription.

## 8. Événements & Billets

Catégories : concerts, festivals, sport, spectacles, conférences, salons, cinéma, université, culture, tourisme et autres événements autorisés.

### 8.1 Event

```text
id
organizerId
name
localizedDescription
category
venue
city
country
startsAt
endsAt
heroAssetId
salesStartsAt
salesEndsAt
status
termsVersion
```

### 8.2 TicketProduct

```text
STANDARD
VIP
PREMIUM
STUDENT
EARLY_BIRD
GROUP
OTHER
```

Chaque produit possède prix, devise, quota, limites, règles transfert/revente, fenêtre d’accès et avantages éventuels.

### 8.3 Ticket lifecycle

```text
RESERVED
PAYMENT_PENDING
ISSUED
TRANSFERRED
USED
REFUNDED
CANCELLED
VOID
```

Billet numérique : identifiant, QR signé/dynamique lorsque pertinent, données minimales hors ligne, statut synchronisé, numéro de réservation, informations événement et règles d’accès.

Contrôle entrée : scanner autorisé, anti-double-usage, offline sécurisé avec fenêtre limitée et journal de resynchronisation. Un ticket utilisé ne peut pas être validé une deuxième fois.

## 9. Expérience autour d’un événement

Une page événement peut agréger, lorsque des partenaires réels existent :

```text
Billet
Transport
Hôtel / séjour
Restaurants/offres proches
eSIM
Assurance voyage
Carte/collection événementielle
Mansa Points / boost
Mansa Pass
```

Les modules restent indépendants au niveau métier ; la page événement agit comme orchestrateur de découverte et non comme couplage technique fort.

## 10. Voyage, compagnies et assurance

Les intégrations suivent le même principe provider/adapter que Partner Platform.

### 10.1 TravelProvider abstraction

```text
searchOffers()
getOffer()
createReservation()
confirmReservation()
cancelReservation()
getReservationStatus()
getCommissionStatement()
healthCheck()
```

Ne jamais afficher une compagnie aérienne, agence, hôtel ou assureur comme partenaire MANSA sans relation réelle ou source agrégateur explicitement autorisée.

### 10.2 InsuranceProvider abstraction

```text
quote()
getProduct()
startApplication()
submitApplication()
getPolicy()
renewPolicy()
startClaim()
getClaimStatus()
cancelPolicy()
healthCheck()
```

Types possibles selon licences/partenaires : voyage, achat, appareil, santé complémentaire, auto/moto, habitation, accident et autres produits légalement distribuables.

## 11. Configuration distante — limites de sécurité

L’Admin peut piloter contenu, catalogue, ordre, disponibilité, campagnes, assets, pays, segments et règles commerciales dans des bornes prévues.

L’Admin **ne peut pas** :

- contourner une obligation réglementaire ;
- activer un produit hors pays autorisé ;
- désactiver une authentification requise ;
- injecter du code ;
- créer une route arbitraire ;
- publier un asset sans validation de droits ;
- modifier rétroactivement une règle déjà snapshotée dans une transaction/récompense.

## 12. Réseau faible et offline

- catalogue et contenus éditoriaux cacheables avec version ;
- images adaptatives ;
- skeletons courts ;
- affichage clair `Dernière mise à jour` ;
- aucun CTA transactionnel ne prétend être terminé avant confirmation serveur ;
- billets : cache local chiffré + validation offline contrôlée ;
- Smart Banners non critiques ne bloquent jamais l’écran ;
- recherche fallback locale limitée sur données déjà synchronisées.

## 13. Motion, haptique et accessibilité

- transitions originales MANSA, pas de copie pixel-perfect ;
- barre basse compacte au scroll ;
- haptique léger lors d’un changement d’état important ;
- feedback distinct succès/échec ;
- animations publicitaires désactivables/réduites ;
- contrastes WCAG ;
- tailles dynamiques ;
- lecteur d’écran ;
- FR/Bambara au minimum sur marchés cibles, puis locales supplémentaires ;
- contenu Bambara relu humainement avant publication commerciale critique.

## 14. États et analytics communs

Tout module dynamique suit :

```text
LOADING
READY
EMPTY
OFFLINE_CACHED
STALE
PARTIAL
ERROR_RETRYABLE
ERROR_FINAL
UNAVAILABLE_COUNTRY
UNAVAILABLE_PLAN
UNAVAILABLE_COMPLIANCE
```

Events analytics indicatifs :

```text
nav_tab_opened
nav_compacted
profile_opened
universal_search_used
context_action_opened
wallet_opened
card_product_viewed
card_order_started
smart_banner_impression
smart_banner_click
smart_banner_dismissed
mansaplus_opened
event_viewed
ticket_purchase_started
ticket_issued
ticket_scanned
travel_offer_viewed
insurance_quote_started
```

Aucune donnée analytique sensible ne doit contenir PAN, secret, document d’identité brut ou contenu privé non nécessaire.

## 15. Matrice benchmark -> adaptation -> décision

| Observation benchmark | Adaptation MANSA | Décision |
|---|---|---|
| Profil accessible depuis avatar haut gauche | Avatar/photo ou initiales de la personne | Profil retiré de la barre basse |
| Recherche persistante | Recherche universelle MANSA | Conservée dans l’App Bar |
| Une action supérieure varie par module | Action contextuelle sûre | Route déclarative allowlistée |
| Accueil avec analyse financière détaillée | `Accueil > Analyse` | Graphiques, périodes, catégories, marchands, récurrences et drill-down réconciliables |
| Carte mondiale de dépenses | Vue géographique analytique dans `Analyse` | Pays -> ville -> commerçant -> transaction, données partielles explicites |
| Accès carte récurrent en haut droite | `Carte` / Portefeuille permanent | Même position dans les 5 espaces ; distinct de `Analyse` |
| Centre sécurité riche | Conserver l’espace Sécurité déjà défini dans Profil/Moi et parcours contextuels | Ne pas ajouter Sécurité en haut à droite de l’Accueil |
| Portefeuille puis ajout de carte par catégorie | CardProductCatalogue dynamique | Config Admin + filtrage pays/KYC |
| Carte aperçue sur Accueil | Carrousel `Mes cartes` après activité | Vue rapide, même source de données |
| Bloc éditorial/promo dans plusieurs modules | MANSA Smart Banner | Composant global administrable |
| Barre inférieure avec labels qui se compacte au scroll | Icônes seules après seuil | Accessibilité et reduced motion obligatoires |
| Rewards combine points et produits lifestyle | Mansa+ | Points + marques + voyage + événements |
| Billets/expériences comme extension du marketplace | Events/Tickets data-driven | QR signé + contrôle anti-réutilisation |

## 16. Critères d’acceptation

- les 5 espaces restent ceux définis dans ce document ;
- le profil est accessible par avatar et utilise les initiales de la personne sans photo ;
- sur Accueil, l’App Bar expose `Analyse` puis `Carte`, sans ajouter `Sécurité` comme troisième action supérieure ;
- `Analyse` fournit périodes, dépenses/revenus, catégories, commerçants, tendances, comparaison, récurrences, budget/impact, filtres et drill-down vers les transactions ;
- la carte du monde analytique repose sur des données transactionnelles réelles, indique les données partielles et permet un drill-down géographique lorsqu’il est justifié ;
- les conversions d’affichage conservent devise source et taux FX horodaté ;
- les agrégats sont réconciliables avec les transactions/ledger faisant autorité ;
- `Carte` reste l’accès distinct au Portefeuille MANSA au même emplacement dans chaque grand espace ;
- le centre Sécurité reste dans Profil/Moi et les parcours déjà définis ;
- les catégories et produits cartes sont filtrés côté backend et modifiables sans nouvelle version dans le cas standard ;
- l’Accueil affiche un aperçu cartes après activité selon configuration ;
- les libellés de navigation se compactent au scroll sans perdre accessibilité ;
- Smart Banner fonctionne dans tous les modules avec ciblage, fréquence et audit ;
- Mansa+ intègre marques, points, voyage et événements sans annoncer de partenaire inexistant ;
- les billets disposent d’un lifecycle et d’un contrôle anti-double-usage ;
- voyage et assurance utilisent des providers abstraits ;
- toutes les actions sensibles respectent RBAC/ABAC, audit et conformité pays ;
- les deux dépôts MANSA portent un contenu byte-identique de ce document.
