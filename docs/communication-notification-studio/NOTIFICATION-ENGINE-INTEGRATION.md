# Notification Engine — intégration Communication Studio

Le Notification Engine central reste l’unique couche d’exécution des communications automatisées. Le MANSA Communication & Notification Studio fournit les capacités d’authoring, segmentation, personnalisation, localisation, branding, approbation et campagne.

Ce document verrouille aussi la distinction entre les actions de partage **manuelles côté appareil**, les fournisseurs **BYOP** apportés par une organisation et les fournisseurs **MANSA Managed** éventuellement opérés/facturés plus tard par MANSA. Cette distinction s’applique notamment aux reçus, factures, devis, relances, support et campagnes.

## Invariants

- tout envoi automatisé passe par le moteur central et ses adaptateurs multi-provider ;
- idempotence, déduplication, retry, DLQ, failover et statuts restent centralisés ;
- les catégories `TRANSACTIONAL`, `SECURITY`, `SERVICE`, `LEGAL`, `SUPPORT`, `MARKETING`, `PROMOTIONAL`, `SURVEY`, `PARTNER_B2B`, `SYSTEM_INCIDENT` sont normatives ;
- les templates utilisent un schéma de variables autorisées et des fallbacks ;
- les événements métier déclenchent les campagnes événementielles via le bus MANSA ;
- les états campagne/message sont publiés vers MANSA Control en quasi temps réel ;
- les pièces jointes et documents utilisent des liens temporaires sécurisés et des contrôles d’entitlement ;
- un failover fournisseur ne crée jamais de doublon ;
- les opens e-mail ne sont pas assimilés à une preuve absolue de lecture ;
- le moteur applique consentements, suppression list, quiet hours, frequency caps, quotas et politiques pays avant dispatch ;
- aucun fournisseur, sender ID, canal WhatsApp ou service SMS/e-mail n’est considéré disponible sans adaptateur, configuration, contrat et activation réels ;
- aucun coût externe n’est absorbé implicitement par MANSA si le plan ou le contrat ne le prévoit pas ;
- le push natif est le canal numérique quotidien privilégié lorsqu’il est disponible, autorisé et approprié ; il ne remplace jamais une obligation légale, une preuve forte ou un canal imposé par une policy de sécurité ;
- l’Inbox MANSA est le fallback persistant par défaut des push applicatifs importants lorsque le message peut être conservé dans l’app.

## Push natif MANSA : FCM, APNs et politique de coût

Le canal `PUSH` reste une capacité du Notification Engine central. Il ne constitue pas une architecture parallèle et ne doit jamais être appelé directement depuis un domaine métier ou une campagne.

### Routage de référence

Le routage cible est :

```text
Domain Event / Campaign
  -> Notification Engine central
  -> Push Adapter
     -> Android : Firebase Cloud Messaging (FCM)
     -> iOS/iPadOS : FCM lorsque retenu comme couche d’orchestration, puis Apple Push Notification service (APNs)
        ou adaptateur APNs direct si une décision d’architecture validée l’exige
  -> Device
  -> Inbox MANSA en fallback/persistance selon policy
```

Sur Android, `FCM` est le transport push de référence. Sur iOS/iPadOS, APNs reste le service de livraison Apple ; FCM peut être utilisé comme couche serveur d’abstraction et transmet alors vers APNs. Le choix `FCM -> APNs` ou `APNs_DIRECT` doit rester encapsulé derrière l’adaptateur push pour éviter toute dépendance du métier à un fournisseur.

Les identifiants techniques de device/token sont des secrets opérationnels à minimiser : stockage chiffré ou protégé, rotation/refresh, révocation à la déconnexion ou invalidation, aucune exposition dans les logs, exports, analytics ou interfaces non autorisées.

### Gratuité du transport push et distinction Firebase

La politique économique canonique distingue explicitement le **transport push natif** des autres services cloud :

- Firebase Cloud Messaging est traité comme un transport sans facturation par notification dans le modèle de coût MANSA ;
- APNs n’est pas modélisé comme un canal pay-per-message ;
- MANSA ne crée donc pas de coût unitaire fictif `nombre_de_push × prix_par_push` pour FCM/APNs ;
- l’absence de coût par notification ne signifie pas absence de coût d’infrastructure : backend, files, observabilité, stockage, bande passante, analytics, images, workers et autres composants peuvent consommer des ressources ;
- les autres produits Firebase restent indépendants de FCM et peuvent être payants selon usage, quota ou plan, notamment lorsque MANSA choisit d’utiliser des services tels que Functions, Firestore, Storage, Authentication/SMS ou autres produits facturables ;
- aucun budget, quota commercial ou projection de coût ne doit assimiler automatiquement « Firebase » à « gratuit » : seul le comportement contractuel réel du service utilisé compte.

Dans MANSA Control, le coût du transport `FCM/APNs` peut donc être affiché comme `NO_PER_MESSAGE_FEE` ou équivalent, tandis que les coûts d’infrastructure associés restent observables séparément.

### Priorité de canal

Pour les communications courantes compatibles avec les permissions utilisateur et la criticité, l’ordre de préférence doit privilégier les canaux à faible coût et à bonne expérience :

```text
1. Inbox MANSA (persistance)
2. Push natif FCM/APNs (attention temps réel)
3. E-mail selon finalité, disponibilité, quota et policy
4. SMS selon criticité, fallback, pays, coût et contrat
5. WhatsApp/autres uniquement si contrat, template et policy du canal sont valides
```

Cet ordre n’est pas absolu. Une policy de sécurité, une exigence légale, un consentement, une préférence utilisateur, un défaut de permission push, un device sans token valide ou une indisponibilité fournisseur peuvent imposer un autre canal. Le moteur de routage doit expliquer la décision finale dans ses traces d’audit.

### Welcome après première inscription

L’automatisation canonique `WELCOME_ON_FIRST_COMPLETED_SIGNUP` reste définie dans `MANSA-COMMUNICATION-NOTIFICATION-STUDIO.md` et doit être exécutée par le même moteur central.

Après `user.onboarding.completed` ou événement versionné équivalent, les canaux peuvent être :

- Inbox MANSA de bienvenue ;
- push de bienvenue si permission + token/device valides ;
- e-mail de bienvenue si adresse disponible et policy autorisée ;
- SMS uniquement si une règle pays/sécurité/produit le justifie, jamais par défaut uniquement pour reproduire le push.

L’événement reste idempotent : une réinstallation, reconnexion, nouvelle session ou rotation de token ne doit pas recréer un « premier welcome » logique.

### Quotas, limites et anti-abus

L’absence de facturation par push ne supprime jamais les protections techniques. Les push utilisent les mêmes principes de `CommunicationRateLimitPolicy`, adaptés au canal :

- limites par utilisateur, device, destination logique, tenant, campagne et période ;
- cooldown pour actions répétitives ;
- plafonds spécifiques pour security prompts, login approvals, recovery, verification et autres flows déclenchables volontairement ;
- `securityHardCeiling` serveur non dépassable par configuration métier ;
- déduplication par événement logique et collapse/coalescing lorsque pertinent ;
- protection contre boucles d’événements et retry storms ;
- détection de device/token invalide et suppression ou désactivation contrôlée ;
- backoff, jitter et respect des limitations fournisseur ;
- compteurs atomiques pour éviter les contournements par concurrence ;
- audit des dépassements et intégration Risk/Bot Protection si un comportement suspect est détecté.

Les quotas fournisseur sont enregistrés uniquement lorsqu’ils existent réellement. MANSA Control ne doit jamais présenter un quota contractuel fictif pour FCM/APNs ; les rate limits techniques, limites documentées, métriques de débit et contraintes observées sont suivis séparément des quotas commerciaux des services payants.

## Modes de communication et responsabilité des coûts

Le routage doit distinguer explicitement les modes suivants, avec une valeur conceptuelle comme `deliveryOwnership` ou équivalent :

### `DEVICE_MANUAL`

Actions déclenchées manuellement depuis l’appareil de l’utilisateur/commerçant, sans provider MANSA :

- `OPEN_DEVICE_EMAIL` ouvre le client e-mail avec destinataire, sujet, corps, lien et/ou PDF préremplis ;
- `OPEN_DEVICE_SMS` ouvre le composeur SMS avec numéro/message/lien préremplis ;
- `SHARE_RECEIPT` / partage natif utilise la share sheet de l’OS ;
- `PRINT_RECEIPT`, `DOWNLOAD_RECEIPT` et `QR_RECEIPT` ne nécessitent pas de fournisseur de messagerie MANSA.

Dans ce mode, l’envoi réel est effectué par le compte e-mail, la SIM, le forfait ou l’application choisie par le commerçant/utilisateur. MANSA ne paie donc pas automatiquement le coût e-mail/SMS. Le moteur ne doit jamais marquer ce mode comme un envoi automatisé `DELIVERED` par un fournisseur MANSA : il peut seulement tracer l’action locale autorisée (`COMPOSER_OPENED`, `SHARE_STARTED` ou équivalent) sans prétendre connaître la délivrabilité externe.

### `BYOP`

`Bring Your Own Provider` : l’organisation apporte son propre contrat/fournisseur e-mail, SMS, WhatsApp ou autre canal réellement supporté.

Exigences minimales :

- credentials chiffrés et stockés dans vault/KMS ou mécanisme approuvé ;
- secrets jamais affichés en clair dans UI, logs, exports ou analytics ;
- scopes minimaux et isolation stricte par tenant ;
- ownership et responsabilité de facturation explicites ;
- test de connexion, health/status, quotas et limites ;
- rotation, révocation et désactivation d’urgence ;
- retries/failover uniquement selon les capacités et le contrat du provider ;
- audit des changements de configuration ;
- provider utilisé seulement pour les pays/canaux réellement autorisés.

Par défaut, les coûts externes d’un BYOP restent à la charge de l’organisation qui possède le contrat, sauf accord commercial explicite contraire.

### `MANSA_MANAGED`

Provider opéré ou revendu par MANSA uniquement lorsqu’un contrat réel, la conformité, l’exploitation et le modèle économique ont été validés.

Il doit pouvoir être activé plus tard sans refonte et être `OFF` par défaut au lancement pour les canaux où MANSA ne souhaite pas supporter le coût. Des flags/configurations équivalentes à `MANSA_EMAIL_PROVIDER = OFF` et `MANSA_SMS_PROVIDER = OFF` sont donc valides.

Le Pricing & Entitlement Engine doit pouvoir définir, sans hardcode :

- coût fournisseur ;
- marge MANSA ;
- forfait ;
- quota inclus ;
- pay-per-use ;
- gratuité explicite ;
- prix par plan, pays, segment, organisation, canal ou contrat ;
- date d’effet/fin et promotions ;
- qui supporte le coût : MANSA, organisation, client final, partenaire ou partage configuré lorsque juridiquement/commercialement permis.

Les snapshots de pricing/entitlement applicables doivent être conservés pour les usages facturables historiques.

## Reçus, factures et automatisation

Les actions manuelles de remise d’un reçu ou d’une facture sont distinctes de l’automatisation :

- voir/imprimer/QR/télécharger/partager/ouvrir e-mail/ouvrir SMS peuvent être disponibles sans provider automatisable ;
- `AUTO_SEND_RECEIPT`, relances automatiques de facture, campagnes ou séquences automatiques exigent un provider automatisable réellement connecté : `BYOP` ou `MANSA_MANAGED` ;
- disposer seulement de `DEVICE_MANUAL` ne doit jamais rendre `auto-send` éligible ;
- Capability Engine vérifie si le canal/provider existe réellement ;
- Entitlement Engine décide si l’organisation a droit à l’automatisation ;
- Pricing Engine décide du prix/coût ;
- Subscription/Billing confirme le plan/contrat actif ;
- consentement, Legal/Privacy, pays, risque et règles du canal restent des gates indépendants.

L’Admin MANSA peut modifier plans, quotas, prix, ciblage et provider route sans recoder les apps, mais ne peut pas contourner un hard gate légal, sécurité, consentement ou provider indisponible.

## Administration MANSA Control

MANSA Control doit exposer au minimum :

- mode `DEVICE_MANUAL | BYOP | MANSA_MANAGED` par canal/tenant/pays ;
- provider propriétaire et responsable du coût ;
- état `OFF | TESTING | ACTIVE | DEGRADED | SUSPENDED` ou équivalent ;
- health, quotas, usage, coûts et anomalies ;
- pour `PUSH`, état FCM/APNs, tokens invalides, erreurs de livraison, taux de succès, rate limiting et coût de transport distinct des coûts d’infrastructure ;
- test de connexion BYOP sans exposer le secret ;
- rotation/révocation ;
- pricing/entitlements liés ;
- simulation d’une route avant publication ;
- maker-checker pour changement sensible ou activation massive ;
- audit immuable de qui a activé, modifié ou désactivé une route ;
- kill switch par provider, canal, pays, organisation ou campagne.

## Tests d’acceptation complémentaires

- push Android route via FCM sans coût unitaire fictif par notification ;
- push iOS route vers APNs directement ou via FCM selon l’adaptateur configuré ;
- indisponibilité/permission push absente conserve l’Inbox MANSA lorsque la policy le prévoit ;
- aucun autre service Firebase n’est marqué gratuit uniquement parce que FCM l’est au niveau du transport ;
- welcome initial n’est pas dupliqué après réinstallation ou rotation du token push ;
- campagne ou boucle défectueuse ne peut pas dépasser `securityHardCeiling` ;
- quota commercial absent pour FCM/APNs n’empêche pas le suivi des rate limits et métriques techniques ;
- reçu partagé par QR sans provider externe ;
- e-mail manuel ouvre le composeur et ne crée pas un faux statut fournisseur `DELIVERED` ;
- SMS manuel utilise le device/SIM sans coût MANSA implicite ;
- automation refusée si seul `DEVICE_MANUAL` est disponible ;
- automation réussie avec BYOP valide ;
- BYOP secret absent des logs/UI ;
- BYOP révoqué bloque les nouveaux envois automatisés ;
- MANSA Managed `OFF` au lancement ne casse pas QR/print/download/share ;
- changement de pricing Managed Provider conserve les snapshots historiques ;
- tenant A ne peut jamais utiliser le provider BYOP du tenant B ;
- failover n’envoie pas deux fois le même reçu/message ;
- capability/provider OFF prime sur un entitlement ou plan actif.

APIs/events et modèles détaillés restent définis dans `MANSA-COMMUNICATION-NOTIFICATION-STUDIO.md`, le Notification Engine central et le cahier canonique `docs/modules/invoicing/facturation-recus-et-devis.md`.