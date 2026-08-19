# 44.1 — Extension canonique MANSA Pro/Commerce + Hub : catalogue métier, booking et branding

## Statut

Ce document complète les documents canoniques `44-application-commerce-mansa-gestion-entreprise-ventes-catalogue-stock-employes-paiements-et-reglements.md` et `47-application-hub-annuaire-mansa-decouverte-recherche-locale-commerces-services-mini-sites-promotions-et-visibilite.md`. Il ne crée pas un produit séparé : il précise les contrats fonctionnels transverses à implémenter dans MANSA Pro/Commerce, MANSA Hub/Annuaire, MANSA Control, Pricing/Commission, Entitlements, Media/Uploads, Privacy et Real-Time.

## 1. Catalogue universel métier

Le catalogue professionnel ne doit jamais être limité au triplet `produit + quantité + prix`. Le modèle canonique supporte au minimum `PRODUCT`, `SERVICE`, `PACKAGE`, `FEE`, `OTHER`, avec extension future sans migration destructive.

Chaque `CatalogItem`/équivalent peut porter : nom, description, catégorie, type, prix, devise, unité, durée éventuelle, taxe si applicable, image/photo facultative, variantes, options, suppléments, remises, disponibilité, canaux, établissement, employés/ressources compétents, règles de réservation, métadonnées métier et statut.

Une vente rapide peut créer un item ponctuel sans l’enregistrer. L’utilisateur choisit `Enregistrer dans le catalogue` ou conserve l’usage unique. La persistance est explicite et idempotente.

Les éléments récurrents, forfaits, packs et prestations composées peuvent référencer d’autres items sans dupliquer leurs définitions. Toute composition doit avoir une politique claire de prix, durée, stock/capacité et version appliquée.

## 2. Variantes et champs personnalisés

Le professionnel définit lui-même ses variantes et champs métier sans nouvelle release : texte, texte long, choix unique, choix multiple, nombre, durée, unité, taille, couleur, modèle, tissu, cuisson, longueur, véhicule, type de prestation et autres types déjà supportés par le moteur.

Chaque champ peut avoir : clé stable, label, aide, ordre, obligatoire/facultatif, valeurs, valeur par défaut, validation, visibilité, prix additionnel, durée additionnelle, disponibilité et logique conditionnelle.

La logique conditionnelle s’appuie sur des opérateurs bornés et validés côté serveur (`equals`, `not_equals`, `in`, `contains`, comparaisons numériques, présence/absence ou équivalents). Elle ne doit jamais exécuter du code arbitraire fourni par le professionnel.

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

Une mise à jour d’un template ne doit jamais écraser silencieusement les personnalisations d’un commerce déjà onboardé. Les migrations automatiques doivent être explicites, réversibles lorsque raisonnable et auditées.

## 4. Branding professionnel

Chaque organisation/établissement autorisé peut définir `BrandProfile` : nom commercial, logo, bannière éventuelle, couleurs/thème éventuels, éléments de contact et variantes d’assets.

À l’ouverture de MANSA Pro, l’identité du professionnel est visible de manière premium : logo + nom de l’établissement/organisation, tout en restant clairement dans l’écosystème MANSA.

Le branding peut être réutilisé, selon configuration et droits, sur reçus, factures, devis, commandes, réservations, catalogue, fiche/mini-site Hub, QR/paiement et documents PDF.

Multi-enseignes/multi-établissements : un branding distinct est autorisé si l’entitlement et les permissions le permettent.

Les assets gèrent : fallback par défaut, recadrage/redimensionnement, formats allowlist, limite poids/dimensions, validation sécurité, alt/accessibilité, stockage privé/public selon usage, CDN/cache, versioning, historique, rollback, audit et permissions. Un asset indisponible ne doit jamais casser le parcours : fallback MANSA/commerce déterministe.

## 5. Entitlements branding et capacités

Aucun plan ni prix n’est hardcodé. Les capacités de personnalisation passent par Entitlement Engine + Pricing Engine + Capability/Legal/Provider gates.

Chaque capacité peut être FREE, incluse dans un plan, add-on, one-time purchase, quota, promo ou custom contract, avec portée pays/segment/organisation, date d’effet et versioning/audit.

Exemples purement configurables : logo gratuit, bannière/couleurs premium, domaine personnalisé, suppression de `Propulsé par MANSA` uniquement si contractuellement autorisée.

Le même principe s’applique aux capacités métier : nombre de services, formulaires avancés, pièces jointes, galerie, employés/ressources, waitlist, acompte, réservation en ligne, export ou intégrations. Un entitlement commercial ne contourne jamais un hard gate légal, privacy, sécurité, provider ou risk.

## 6. Booking Form Builder générique dans Hub

La réservation Hub ne se limite pas à date/heure. Un `BookingForm` configurable par métier, service et établissement supporte au minimum : `TEXT`, `TEXTAREA`, `PHOTO`, `FILE`, `SINGLE_SELECT`, `MULTI_SELECT`, `DATE`, `TIME`, `DURATION`, `NUMBER`, `ADDRESS`, `PHONE`, `NOTE`, `CUSTOM_QUESTION`.

Chaque `BookingField` porte label, aide, ordre, obligatoire/facultatif, valeur par défaut, validation, visibilité, consentement si nécessaire, logique conditionnelle, effet éventuel sur prix/durée et portée service/établissement.

Le moteur est no-code dans les limites des types de champs supportés. L’ajout d’un nouveau champ déjà supporté ne nécessite pas de release mobile.

Le formulaire publié est versionné. Une réservation conserve la version exacte du formulaire, des règles et des réponses utilisées au moment de sa création pour préserver l’historique et éviter que des modifications futures changent rétroactivement un dossier existant.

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

Les horaires sont stockés avec timezone IANA de l’établissement et instant UTC lorsque nécessaire. Les changements de fuseau, heure d’été, voyage d’un utilisateur ou affichage cross-country ne doivent pas déplacer silencieusement un rendez-vous.

## 10. Lifecycle de réservation, hold et waitlist

Le lifecycle canonique distingue au minimum les concepts `DRAFT`, `PENDING_CONFIRMATION`, `HELD`, `CONFIRMED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, `NO_SHOW`, `EXPIRED` ou équivalents selon le moteur final. Les statuts financiers restent séparés.

Lorsqu’un parcours nécessite paiement/acompte avant confirmation, un créneau peut être placé en hold temporaire avec expiration explicite. Le hold ne devient réservation confirmée qu’après satisfaction des règles serveur et, si requis, confirmation financière autoritative. Un hold expiré libère atomiquement la capacité.

La waitlist est ordonnée par politique configurable et ne doit pas garantir une place. Lorsqu’un créneau se libère, une proposition peut être envoyée avec fenêtre d’acceptation ; l’expiration passe au candidat suivant sans double allocation.

Annulation, report, retard et no-show ont des fenêtres/règles versionnées. Les éventuels frais ou remboursements sont calculés par Pricing/Payment/Ledger ; l’UI ne déduit jamais seule qu’un montant est dû ou remboursé.

## 11. Prix, acompte et paiement

Chaque réservation/service peut supporter : prix fixe, à partir de, estimation, prix variable confirmé plus tard, gratuit, acompte, paiement complet, paiement sur place ou combinaison, uniquement si les capabilities réelles l’autorisent.

Le Pricing/Commission Engine reste la source des calculs officiels, avec taxes, promotions, quotas, plans et snapshot historique au moment de la réservation/commande.

Le snapshot conserve au minimum le mode de prix, la devise, les composantes tarifaires, taxes/remises pertinentes, règle d’acompte et version de configuration appliquée.

Un `Booking` n’est jamais marqué `PAID` sur la seule base d’un état UI ou d’une confirmation locale. Le statut financier autoritatif vient du Payment/Ledger concerné.

Les changements de prix après création suivent une politique explicite : ancien prix honoré, nouveau devis demandé ou revalidation obligatoire. Aucun recalcul silencieux d’un engagement déjà accepté.

## 12. Source de vérité MANSA Pro -> Hub

Services, variantes, disponibilités, employés/ressources, galerie, tarifs et règles de réservation sont configurés dans MANSA Pro et alimentent Hub via une source de vérité partagée ou des projections synchronisées. Il ne doit pas exister deux catalogues indépendants.

Prévoir versioning, événements, projections, cache, état de fraîcheur, retry, idempotence, conflits, invalidation et SLO de propagation. Hub doit pouvoir connaître l’âge/fraîcheur de sa projection et forcer une revalidation serveur avant une réservation engageante.

Les conflits d’édition utilisent une version/révision explicite ; aucune projection ancienne ne doit écraser silencieusement une version plus récente.

Événements conceptuels minimum : `catalog.item.updated`, `service.updated`, `booking.form.published`, `availability.updated`, `booking.created`, `booking.held`, `booking.confirmed`, `booking.rescheduled`, `booking.cancelled`, `booking.no_show`, `booking.completed`, `waitlist.joined`, `waitlist.offer.created`, `brand.updated`.

Les événements exposés sont versionnés ; webhooks signés et idempotents lorsqu’ils quittent le périmètre interne. Les consommateurs doivent accepter replay, doublon, livraison différée et ordre non garanti sans corruption. Les traitements non récupérables vont en DLQ avec replay contrôlé.

## 13. Administrabilité MANSA Control

Chaque capacité de catalogue, service, variante, champ, booking, photo, acompte, branding, logo, galerie, ressource, waitlist et paiement peut être administrée si pertinent : ON/OFF, visible/hidden, plan, quota, add-on, custom contract, pays, segment, organisation, date d’effet, app version, environnement.

Les changements sensibles utilisent versioning, audit et maker-checker si la politique l’exige. Les hard gates sécurité, legal, privacy, provider et risk ne sont jamais contournables par entitlement ou override commercial.

Les changements planifiés ont `effective_at`, auteur, motif, version, diff et rollback lorsque possible. Les kill switches peuvent désactiver une capacité exposée sans supprimer les données historiques.

## 14. Sécurité, uploads et privacy

Tous les uploads logo/photo/fichier passent par allowlist de formats, limites de poids/dimensions, validation MIME réelle, scan anti-malware si nécessaire, stockage approprié, URLs signées pour contenu privé, isolation tenant, RBAC/ABAC, protection anti-IDOR et audit.

Une photo client de réservation est une donnée contextuelle privée, pas un asset marketing. Elle a une rétention configurable, accès limité aux personnes autorisées, suppression selon politique et aucune réutilisation marketing/entraînement sans base légale/consentement approprié.

Les galeries publiques professionnelles sont explicitement publiées et séparées des pièces jointes privées client. Une suppression logique ne remplace pas les règles de purge physique lorsque celles-ci s’appliquent.

Les formulaires de professions réglementées appliquent minimisation, finalité, rétention, restrictions d’accès et règles pays avant exposition du champ au professionnel ou au client.

Les URLs signées ont durée courte et scope minimal. Les téléchargements privés sont autorisés côté serveur après vérification tenant, relation avec la réservation et permission. Les journaux n’enregistrent ni contenu de pièce jointe ni données sensibles inutiles.

## 15. UX simple et progressive

Le professionnel peut démarrer rapidement avec `+ Ajouter produit/service`, duplication, presets, recherche, catégories, drag/drop si pertinent, preview et test booking.

Prévoir progressive disclosure ou modes `Simple`/`Avancé`. Les concepts internes complexes (ERP, règles, projection, entitlements) ne sont pas exposés inutilement à un petit commerce.

Le parcours doit rester cohérent sur mobile, tablette et web et accessible : libellés explicites, focus/clavier sur web, lecteurs d’écran, contrastes et erreurs de validation compréhensibles.

Le client doit toujours comprendre l’action suivante : disponibilité, prix/estimation, acompte éventuel, politique d’annulation, lieu, prestataire choisi ou automatique, et état de confirmation. Les erreurs de concurrence proposent un autre créneau plutôt qu’un faux succès.

## 16. Faible réseau et offline

Catalogue/services et brouillons peuvent être consultés ou édités localement avec état de synchronisation explicite. Une disponibilité partagée n’est jamais garantie offline sans revalidation serveur.

À la reconnexion : revalider disponibilité, prix, entitlements, règles et paiement ; traiter retries idempotents ; détecter conflits de version ; empêcher double réservation et double écriture financière.

Un brouillon offline ne devient pas réservation confirmée tant que le serveur n’a pas accepté la commande avec clé d’idempotence et revalidation des contraintes.

Une requête de booking retryée avec la même clé ne crée pas deux réservations. Une clé réutilisée avec un payload incompatible est rejetée explicitement.

## 17. Modèles conceptuels minimum

À définir ou réutiliser : `CatalogItem`, `ServiceDefinition`, `Variant`, `CustomFieldDefinition`, `BookingForm`, `BookingField`, `BookingRule`, `Resource`, `EmployeeSkill`/`ServiceCapability`, `AvailabilitySchedule`, `Booking`, `BookingHold`, `WaitlistEntry`, `BookingAttachment`, `BrandProfile`, `BrandAsset`.

Chaque entité porte les identifiants tenant/organisation/établissement appropriés, version, timestamps et statut. Les écritures sensibles sont auditables.

`BookingAttachment` distingue clairement contenu privé client, contenu professionnel/public et éventuelle pièce réglementée ; cette classe influe sur visibilité, rétention, URL, chiffrement et permissions.

`Booking` conserve les snapshots utiles : service/variant sélectionné, formulaire/version, prix/version, politique d’annulation/no-show, timezone, ressource/prestataire si affecté et réponses client pertinentes.

## 18. Permissions indicatives

Ajouter ou réutiliser des permissions explicites :
- `commerce.catalog.manage` ;
- `commerce.service.manage` ;
- `commerce.booking.manage` ;
- `commerce.booking.form.manage` ;
- `commerce.availability.manage` ;
- `commerce.resource.manage` ;
- `commerce.brand.manage` ;
- `commerce.media.manage` ;
- `commerce.waitlist.manage` ;
- `hub.booking.read` ;
- `hub.booking.create` ;
- `hub.booking.attachment.create` ;
- `control.template.manage` ;
- `control.entitlement.manage`.

Les noms finaux respectent le référentiel RBAC canonique existant et les permissions sont vérifiées côté serveur, pas seulement dans l’UI.

Les employés ne voient que les réservations/champs nécessaires à leur rôle. Un prestataire affecté à un rendez-vous n’obtient pas automatiquement les droits d’administration du catalogue, du branding ou des autres établissements.

## 19. API et contrats d’écriture

Les APIs d’écriture utilisent validation stricte, version optimistic concurrency lorsque nécessaire, clés d’idempotence pour créations sensibles et erreurs métier stables. Une API publique ne reçoit jamais directement des expressions exécutables ou règles non validées.

Les réponses de disponibilité peuvent être considérées comme indicatives jusqu’à l’opération atomique de hold/confirm. Le contrat doit rendre visible une expiration ou `availability_version` lorsque le client doit revalider.

Les changements de ressource, heure, service ou options pouvant modifier prix/durée repassent par le moteur de validation avant confirmation.

## 20. Observabilité

Mesurer au minimum : temps de propagation Pro->Hub, taux d’échec projection/cache, âge des projections, conflits de réservation, double-booking empêchés, holds expirés, promotions waitlist, échecs d’upload, taux de formulaire abandonné, temps de confirmation, erreurs entitlement/pricing, purge de pièces jointes, erreurs provider et événements DLQ/replay.

Les alertes distinguent panne fonctionnelle, provider externe, incohérence de projection et incident de sécurité/privacy. Les SLO de booking incluent disponibilité, latence de confirmation, fraîcheur projection et taux de confirmation atomique réussie.

Tracer des corrélations `booking_id`, `request_id`, `idempotency_key_hash`, tenant et provider sans exposer les réponses privées du formulaire dans les logs.

## 21. Critères d’acceptation obligatoires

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
30. conflit d’édition de formulaire est détecté par version et ne produit pas d’écrasement silencieux ;
31. hold de créneau expire et libère la capacité sans réservation fantôme ;
32. deux paiements concurrents ne confirment pas deux clients sur une capacité unique ;
33. waitlist propose le créneau à un seul candidat à la fois selon sa politique ;
34. changement d’heure/fuseau n’altère pas l’instant réel d’un rendez-vous ;
35. mise à jour d’un template ne remplace pas les personnalisations existantes sans décision explicite ;
36. changement de prix après création suit la politique versionnée et ne recalcule pas silencieusement ;
37. même idempotency key + même payload renvoie le même résultat, payload différent est rejeté ;
38. employé affecté ne peut pas lire une réservation d’un autre établissement sans permission ;
39. logique conditionnelle invalide ou tentative de code arbitraire est rejetée ;
40. kill switch désactive une capacité exposée sans perdre l’historique métier.

## 22. Règle de conception finale

MANSA Pro/Commerce fournit un moteur métier générique et configurable ; MANSA Hub consomme les projections publiées pour découverte et réservation ; MANSA Control gouverne capacités, templates, entitlements et règles ; Pricing/Payment/Ledger restent autoritatifs pour l’argent ; Media/Privacy gouvernent les fichiers ; le backend reste autoritatif pour disponibilité et concurrence.

Aucun métier n’est codé en dur. Les templates sont des accélérateurs, jamais des architectures parallèles. Toute évolution doit préserver cette règle : nouveau métier = configuration et données, pas nouveau moteur.