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
- aucun coût externe n’est absorbé implicitement par MANSA si le plan ou le contrat ne le prévoit pas.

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
- test de connexion BYOP sans exposer le secret ;
- rotation/révocation ;
- pricing/entitlements liés ;
- simulation d’une route avant publication ;
- maker-checker pour changement sensible ou activation massive ;
- audit immuable de qui a activé, modifié ou désactivé une route ;
- kill switch par provider, canal, pays, organisation ou campagne.

## Tests d’acceptation complémentaires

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