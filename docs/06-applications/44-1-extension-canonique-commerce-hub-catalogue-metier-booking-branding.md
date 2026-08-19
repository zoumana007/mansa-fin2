# 44.1 — Extension canonique MANSA Pro/Commerce + Hub : catalogue métier, booking et branding

## Statut

Ce document complète les documents canoniques `44-application-commerce-mansa-gestion-entreprise-ventes-catalogue-stock-employes-paiements-et-reglements.md` et `47-application-hub-annuaire-mansa-decouverte-recherche-locale-commerces-services-mini-sites-promotions-et-visibilite.md`. Il ne crée pas un produit séparé : il précise les contrats fonctionnels transverses à implémenter dans MANSA Pro/Commerce, MANSA Hub/Annuaire, MANSA Control, Pricing/Commission, Entitlements, Media/Uploads, Privacy et Real-Time.

## 1. Catalogue universel métier

Le catalogue professionnel ne doit jamais être limité au triplet `produit + quantité + prix`. Le modèle canonique supporte au minimum `PRODUCT`, `SERVICE`, `PACKAGE`, `FEE`, `OTHER`, avec extension future sans migration destructive.

Chaque `CatalogItem`/équivalent peut porter : nom, description, catégorie, type, prix, devise, unité, durée éventuelle, taxe si applicable, image/photo facultative, variantes, options, suppléments, remises, disponibilité, canaux, établissement, employés/ressources compétents, règles de réservation, métadonnées métier et statut.

Une vente rapide peut créer un item ponctuel sans l’enregistrer. L’utilisateur choisit `Enregistrer dans le catalogue` ou conserve l’usage unique. La persistance est explicite et idempotente.

## 2. Variantes et champs personnalisés

Le professionnel définit lui-même ses variantes et champs métier sans nouvelle release : texte, texte long, choix unique, choix multiple, nombre, durée, unité, taille, couleur, modèle, tissu, cuisson, longueur, véhicule, type de prestation et autres types déjà supportés par le moteur.

Chaque champ peut avoir : clé stable, label, aide, ordre, obligatoire/facultatif, valeurs, valeur par défaut, validation, visibilité, prix additionnel, durée additionnelle, disponibilité et logique conditionnelle.

Exemples non hardcodés :
- coiffeur : Dégradé Bas/Moyen/Haut, Dégradé + barbe, Modèle de coupe ;
- tailleur : tissu, mesures, modèle ;
- restaurant : cuisson, taille, suppléments ;
- garage : véhicule, problème, immatriculation si nécessaire ;
- artisan : intervention, lieu, photos ;
- hôtel : type chambre, personnes, extras.

Les exemples servent de templates et jamais de branches métier codées en dur.

## 3. Templates métier

L’onboarding peut proposer des templates pour coiffeur, restaurant, boutique, hôtel, garage, artisan, salon esthétique, freelance et autres segments. Un template accélère la configuration mais ne verrouille jamais le professionnel.

Le système supporte versioning, duplication, import/export, restauration, dépréciation et administration depuis MANSA Control par pays, segment, organisation, plan, date d’effet, environnement et version applicative si pertinent.

Un nouveau métier sans template dédié doit pouvoir fonctionner immédiatement avec le moteur générique.

## 4. Branding professionnel

Chaque organisation/établissement autorisé peut définir `BrandProfile` : nom commercial, logo, bannière éventuelle, couleurs/thème éventuels, éléments de contact et variantes d’assets.

À l’ouverture de MANSA Pro, l’identité du professionnel est visible de manière premium : logo + nom de l’établissement/organisation, tout en restant clairement dans l’écosystème MANSA.

Le branding peut être réutilisé, selon configuration et droits, sur reçus, factures, devis, commandes, réservations, catalogue, fiche/mini-site Hub, QR/paiement et documents PDF.

Multi-enseignes/multi-établissements : un branding distinct est autorisé si l’entitlement et les permissions le permettent.

Les assets gèrent : fallback par défaut, recadrage/redimensionnement, formats allowlist, limite poids/dimensions, validation sécurité, alt/accessibilité, stockage privé/public selon usage, CDN/cache, versioning, historique, rollback, audit et permissions. Un asset indisponible ne doit jamais casser le parcours : fallback MANSA/commerce déterministe.

## 5. Entitlements branding

Aucun plan ni prix n’est hardcodé. Les capacités de personnalisation passent par Entitlement Engine + Pricing Engine + Capability/Legal/Provider gates.

Chaque capacité peut être FREE, incluse dans un plan, add-on, one-time purchase, quota, promo ou custom contract, avec portée pays/segment/organisation, date d’effet et versioning/audit.

Exemples purement configurables : logo gratuit, bannière/couleurs premium, domaine personnalisé, suppression de `Propulsé par MANSA` uniquement si contractuellement autorisée.

## 6. Booking Form Builder générique dans Hub

La réservation Hub ne se limite pas à date/heure. Un `BookingForm` configurable par métier, service et établissement supporte au minimum : `TEXT`, `TEXTAREA`, `PHOTO`, `FILE`, `SINGLE_SELECT`, `MULTI_SELECT`, `DATE`, `TIME`, `DURATION`, `NUMBER`, `ADDRESS`, `PHONE`, `NOTE`, `CUSTOM_QUESTION`.

Chaque `BookingField` porte label, aide, ordre, obligatoire/facultatif, valeur par défaut, validation, visibilité, consentement si nécessaire, logique conditionnelle, effet éventuel sur prix/durée et portée service/établissement.

Le moteur est no-code dans les limites des types de champs supportés. L’ajout d’un nouveau champ déjà supporté ne nécessite pas de release mobile.

## 7. Cas coiffeur de référence

Un salon peut proposer : service/coupe, modèle, coiffeur préféré, date, heure, durée estimée, galerie de modèles, photo de référence envoyée par le client, options barbe/coloration/lavage, notes et instructions.

Le prix affiché est explicitement `FIXED`, `FROM`, `ESTIMATE`, `VARIABLE_CONFIRM_LATER` ou `FREE`. Une estimation n’est jamais présentée comme prix garanti.

La photo de référence peut être facultative ou obligatoire selon configuration. Le salon peut proposer une galerie existante ou permettre l’upload d’une photo client.

Exemple de logique conditionnelle :
- `Service = Tresses` -> afficher Longueur souhaitée + Photo du modèle, durée indicative 4 h, acompte éventuel ;
- `Service = Coupe simple` -> masquer la photo si configuré, durée 30 min.

Les pièces jointes de réservation appliquent formats et tailles autorisés, validation MIME, consentement si requis, accès restreint, rétention et suppression configurables.

## 8. Adaptation à tous les métiers

Le même moteur générique couvre sans branche métier obligatoire :
- garage : type de véhicule, problème, photos, immatriculation seulement si nécessaire ;
- tailleur : modèle, tissu, mesures, photos ;
- restaurant : nombre de personnes, date, heure, table/zone, occasion, préférences ;
- hôtel : dates arrivée/départ, type de chambre, nombre de personnes, extras ;
- artisan : type d’intervention, photos, lieu, créneau ;
- salon esthétique : prestation, technicien, options, durée ;
- professions/cabinets réglementés : uniquement les champs strictement nécessaires, soumis aux règles pays/privacy/legal.

Les templates sont des accélérateurs. La structure de données, les règles et les APIs restent génériques.

## 9. Planning, ressources et employés

Le professionnel configure : disponibilités, jours/heures, jours spéciaux, fermetures exceptionnelles, durée par service, buffers avant/après, capacité, employés/ressources capables d’exécuter le service, pauses, congés, retards, no-show, délai minimum, fenêtre maximale future, annulation, report, waitlist et politique de surbooking.

Les ressources peuvent représenter une personne, une chaise, une salle, une table, un véhicule, un équipement ou toute autre capacité réservable. Les compétences/capacités lient service et ressource sans hardcode métier.

Le client ne voit que des créneaux validés par le serveur comme réellement disponibles. Toute réservation concurrente est protégée contre le double booking par verrouillage/transaction/version ou mécanisme équivalent.

Les créneaux multi-capacité, rendez-vous simultanés, buffers, pauses et congés doivent tous être pris en compte dans le calcul serveur.

## 10. Prix, acompte et paiement

Chaque réservation/service peut supporter : prix fixe, à partir de, estimation, prix variable confirmé plus tard, gratuit, acompte, paiement complet, paiement sur place ou combinaison, uniquement si les capabilities réelles l’autorisent.

Le Pricing/Commission Engine reste la source des calculs officiels, avec taxes, promotions, quotas, plans et snapshot historique au moment de la réservation/commande.

Le snapshot conserve au minimum le mode de prix, la devise, les composantes tarifaires, taxes/remises pertinentes, règle d’acompte et version de configuration appliquée.

Un `Booking` n’est jamais marqué `PAID` sur la seule base d’un état UI ou d’une confirmation locale. Le statut financier autoritatif vient du Payment/Ledger concerné.

## 11. Source de vérité MANSA Pro -> Hub

Services, variantes, disponibilités, employés/ressources, galerie, tarifs et règles de réservation sont configurés dans MANSA Pro et alimentent Hub via une source de vérité partagée ou des projections synchronisées. Il ne doit pas exister deux catalogues indépendants.

Prévoir versioning, événements, projections, cache, état de fraîcheur, retry, idempotence, conflits, invalidation et SLO de propagation. Hub doit pouvoir connaître l’âge/fraîcheur de sa projection et forcer une revalidation serveur avant une réservation engageante.

Les conflits d’édition utilisent une version/révision explicite ; aucune projection ancienne ne doit écraser silencieusement une version plus récente.

Événements conceptuels minimum : `catalog.item.updated`, `service.updated`, `booking.form.published`, `availability.updated`, `booking.created`, `booking.confirmed`, `booking.rescheduled`, `booking.cancelled`, `booking.no_show`, `brand.updated`.

Les événements exposés sont versionnés ; webhooks signés et idempotents lorsqu’ils quittent le périmètre interne. Les consommateurs doivent accepter replay, doublon et livraison différée sans corruption.

## 12. Administrabilité MANSA Control

Chaque capacité de catalogue, service, variante, champ, booking, photo, acompte, branding, logo, galerie, ressource, waitlist et paiement peut être administrée si pertinent : ON/OFF, visible/hidden, plan, quota, add-on, custom contract, pays, segment, organisation, date d’effet, app version, environnement.

Les changements sensibles utilisent versioning, audit et maker-checker si la politique l’exige. Les hard gates sécurité, legal, privacy, provider et risk ne sont jamais contournables par entitlement ou override commercial.

## 13. Sécurité, uploads et privacy

Tous les uploads logo/photo/fichier passent par allowlist de formats, limites de poids/dimensions, validation MIME réelle, scan anti-malware si nécessaire, stockage approprié, URLs signées pour contenu privé, isolation tenant, RBAC/ABAC, protection anti-IDOR et audit.

Une photo client de réservation est une donnée contextuelle privée, pas un asset marketing. Elle a une rétention configurable, accès limité aux personnes autorisées, suppression selon politique et aucune réutilisation marketing/entraînement sans base légale/consentement approprié.

Les galeries publiques professionnelles sont explicitement publiées et séparées des pièces jointes privées client. Une suppression logique ne remplace pas les règles de purge physique lorsque celles-ci s’appliquent.

Les formulaires de professions réglementées appliquent minimisation, finalité, rétention, restrictions d’accès et règles pays avant exposition du champ au professionnel ou au client.

## 14. UX simple et progressive

Le professionnel peut démarrer rapidement avec `+ Ajouter produit/service`, duplication, presets, recherche, catégories, drag/drop si pertinent, preview et test booking.

Prévoir progressive disclosure ou modes `Simple`/`Avancé`. Les concepts internes complexes (ERP, règles, projection, entitlements) ne sont pas exposés inutilement à un petit commerce.

Le parcours doit rester cohérent sur mobile, tablette et web et accessible : libellés explicites, focus/clavier sur web, lecteurs d’écran, contrastes et erreurs de validation compréhensibles.

## 15. Faible réseau et offline

Catalogue/services et brouillons peuvent être consultés ou édités localement avec état de synchronisation explicite. Une disponibilité partagée n’est jamais garantie offline sans revalidation serveur.

À la reconnexion : revalider disponibilité, prix, entitlements, règles et paiement ; traiter retries idempotents ; détecter conflits de version ; empêcher double réservation et double écriture financière.

Un brouillon offline ne devient pas réservation confirmée tant que le serveur n’a pas accepté la commande avec clé d’idempotence et revalidation des contraintes.

## 16. Modèles conceptuels minimum

À définir ou réutiliser : `CatalogItem`, `ServiceDefinition`, `Variant`, `CustomFieldDefinition`, `BookingForm`, `BookingField`, `BookingRule`, `Resource`, `EmployeeSkill`/`ServiceCapability`, `AvailabilitySchedule`, `Booking`, `BookingAttachment`, `BrandProfile`, `BrandAsset`.

Chaque entité porte les identifiants tenant/organisation/établissement appropriés, version, timestamps et statut. Les écritures sensibles sont auditables.

`BookingAttachment` doit distinguer clairement contenu privé client, contenu professionnel/public et éventuelle pièce réglementée ; cette classe influe sur visibilité, rétention, URL, chiffrement et permissions.

## 17. Permissions indicatives

Ajouter ou réutiliser des permissions explicites :
- `commerce.catalog.manage` ;
- `commerce.service.manage` ;
- `commerce.booking.manage` ;
- `commerce.booking.form.manage` ;
- `commerce.availability.manage` ;
- `commerce.resource.manage` ;
- `commerce.brand.manage` ;
- `commerce.media.manage` ;
- `hub.booking.read` ;
- `hub.booking.create` ;
- `control.template.manage` ;
- `control.entitlement.manage`.

Les noms finaux respectent le référentiel RBAC canonique existant et les permissions sont vérifiées côté serveur, pas seulement dans l’UI.

## 18. Observabilité

Mesurer au minimum : temps de propagation Pro->Hub, taux d’échec projection/cache, âge des projections, conflits de réservation, double-booking empêchés, échecs d’upload, taux de formulaire abandonné, temps de confirmation, erreurs entitlement/pricing, purge de pièces jointes, erreurs provider et événements DLQ/replay.

Les alertes distinguent panne fonctionnelle, provider externe, incohérence de projection et incident de sécurité/privacy. Les SLO de booking doivent inclure disponibilité, latence de confirmation et fraîcheur projection.

## 19. Critères d’acceptation obligatoires

Le système est acceptable lorsque les scénarios suivants passent :
1. coiffeur crée un service à la volée, choisit sauvegarde ou usage unique ;
2. variantes avec prix/durée additionnels ;
3. champ personnalisé sans release app ;
4. upload logo, rollback et fallback ;
5. deux établissements avec logos distincts ;
6. entitlement branding ON/OFF ;
7. client Hub réserve coiffure avec photo ;
8. logique conditionnelle Tresses/Coupe simple ;
9. choix employé/ressource ;
10. concurrence sur dernier créneau sans double booking ;
11. distinction prix fixe/estimé ;
12. acompte puis solde ;
13. annulation, report, waitlist et no-show ;
14. profession réglementée avec minimisation des champs ;
15. upload malveillant rejeté ;
16. cache Hub ancien détecté/invalide ;
17. offline puis reconnexion avec revalidation ;
18. webhook/event dupliqué traité idempotemment ;
19. changement service Pro propagé vers Hub ;
20. suppression d’une photo privée après rétention ;
21. isolation tenant/anti-IDOR ;
22. accessibilité clavier/lecteur d’écran sur web et composants mobiles pertinents ;
23. expérience cohérente mobile/tablette/web ;
24. restaurant configure nombre de personnes + zone/table + occasion sans code spécifique ;
25. hôtel configure arrivée/départ + chambre + extras avec le même moteur ;
26. garage configure véhicule/problème/photos et réutilise la même API ;
27. ressource devenue indisponible invalide le créneau avant confirmation ;
28. projection Hub ancienne ne peut pas confirmer un prix ou créneau sans revalidation ;
29. pièce jointe privée ne peut pas être lue par un autre tenant ;
30. conflit d’édition de formulaire est détecté par version et ne produit pas d’écrasement silencieux.

## 20. Règle de conception finale

MANSA Pro/Commerce fournit un moteur métier générique et configurable ; MANSA Hub consomme les projections publiées pour découverte et réservation ; MANSA Control gouverne capacités, templates, entitlements et règles ; Pricing/Payment/Ledger restent autoritatifs pour l’argent ; Media/Privacy gouvernent les fichiers ; le backend reste autoritatif pour disponibilité et concurrence.

Aucun métier n’est codé en dur. Les templates sont des accélérateurs, jamais des architectures parallèles. Toute évolution doit préserver cette règle : nouveau métier = configuration et données, pas nouveau moteur.