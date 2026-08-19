# MANSA Document Delivery Contract — Reçus, factures et documents commerciaux

## 1. Rôle

Ce document complète le cahier canonique `docs/modules/invoicing/facturation-recus-et-devis.md` sans créer de moteur parallèle. Il formalise uniquement la couche de **remise, diffusion et preuve de livraison** des reçus, factures, avoirs, devis et autres documents commerciaux.

Les objets financiers restent autoritatifs dans Payment, Ledger, Settlement et Reconciliation. Le présent contrat ne transforme jamais une tentative de communication en preuve de paiement.

## 2. Principe de séparation

Distinguer obligatoirement :

- le document métier (`Receipt`, `Invoice`, `CreditNote`, `Quote`, etc.) ;
- son rendu (`PDF`, ticket, QR, vue web) ;
- une intention de remise (`DocumentDeliveryIntent`) ;
- une tentative réelle (`DocumentDeliveryAttempt`) ;
- le provider/canal utilisé ;
- le coût technique ;
- la responsabilité économique du coût ;
- le statut de remise ;
- la preuve/audit de la tentative.

Un reçu peut être valide même si son e-mail échoue. Une facture peut être `PAID` même si le SMS n'a pas été livré. Inversement, un e-mail `DELIVERED` ne prouve jamais que la facture est payée.

## 3. Modes de diffusion

### 3.1 `DEVICE_MANUAL`

Actions initiées depuis le terminal/appareil du commerçant :

- `OPEN_DEVICE_EMAIL` ;
- `OPEN_DEVICE_SMS` ;
- `SHARE_RECEIPT` / partage natif ;
- `PRINT_RECEIPT` ;
- `DOWNLOAD_RECEIPT` ;
- `QR_RECEIPT`.

MANSA prépare le contenu ou le fichier, mais le système de messagerie local, la SIM, l'imprimante ou le partage natif réalise l'action finale. Ce mode ne doit pas être comptabilisé comme un envoi provider MANSA.

### 3.2 `BYOP`

Provider appartenant à l'organisation utilisatrice : e-mail, SMS, WhatsApp ou autre canal réellement supporté. Les credentials sont chiffrés/vaultés, les scopes minimaux, l'isolation tenant stricte, avec test de connexion, health, quotas, rotation, revoke et audit.

Par défaut, les coûts externes du provider BYOP sont supportés par l'organisation propriétaire du contrat, sauf convention commerciale explicite différente.

### 3.3 `MANSA_MANAGED`

Provider géré par MANSA lorsque cette capability est réellement activée. Le Pricing Engine décide du coût fournisseur, de la marge, du quota inclus, du pay-per-use, du forfait ou de l'inclusion dans un plan. Aucun prix ne doit être hardcodé.

Au lancement, ce mode peut rester désactivé (`MANSA_EMAIL_PROVIDER = OFF`, `MANSA_SMS_PROVIDER = OFF` ou équivalent) sans empêcher QR, impression, PDF, partage et composeurs locaux.

## 4. Modèle `DocumentDeliveryIntent`

Champs conceptuels minimaux :

- `id` ;
- `organizationId` ;
- `legalEntityId` / `locationId` lorsque pertinent ;
- `documentType` ;
- `documentId` ;
- `documentVersion` ;
- `recipientType` ;
- `recipientReference` minimisée ;
- `channel` ;
- `deliveryMode` (`DEVICE_MANUAL`, `BYOP`, `MANSA_MANAGED`) ;
- `providerConnectionId` nullable ;
- `locale` ;
- `country` ;
- `templateVersion` ;
- `consentPolicyVersion` / `communicationPreferenceSnapshot` lorsque applicable ;
- `entitlementSnapshot` ;
- `pricingSnapshot` si facturable ;
- `costResponsibility` (`MERCHANT`, `MANSA`, `PARTNER`, `INCLUDED_IN_PLAN`, `NOT_APPLICABLE`) ;
- `idempotencyKey` ;
- `requestedBy` ;
- `requestedAt` ;
- `expiresAt` lorsque pertinent.

Aucun secret provider, PAN, CVV, PIN ou donnée non nécessaire ne doit être stocké dans l'intention.

## 5. Modèle `DocumentDeliveryAttempt`

Chaque tentative réelle conserve au minimum :

- `id` ;
- `deliveryIntentId` ;
- `attemptNumber` ;
- `providerType` / `providerConnectionId` lorsque applicable ;
- `externalMessageId` lorsque disponible ;
- `status` ;
- `reasonCode` ;
- `requestedAt` ;
- `submittedAt` ;
- `deliveredAt` / `failedAt` lorsque connu ;
- `providerCostAmount` et devise si disponible ;
- `mansaPriceAmount` et devise si facturable ;
- `correlationId` ;
- `retryAfter` ;
- `metadata` strictement minimisée ;
- hash/version du document rendu ou du lien remis lorsque nécessaire pour la preuve.

Les coûts doivent être enregistrés selon la donnée réellement fournie par le provider ou le Pricing Engine. Ne pas inventer un coût réel lorsque le provider ne l'expose pas.

## 6. États

États recommandés pour une tentative provider :

`CREATED -> QUEUED -> SUBMITTED -> ACCEPTED_BY_PROVIDER -> DELIVERED`

avec branches possibles :

- `FAILED_RETRYABLE` ;
- `FAILED_FINAL` ;
- `BOUNCED` ;
- `REJECTED` ;
- `CANCELLED` ;
- `EXPIRED` ;
- `UNKNOWN` lorsque le provider ne fournit pas de confirmation fiable.

Pour `DEVICE_MANUAL`, MANSA peut seulement garantir la préparation/l'ouverture locale : par exemple `PREPARED` ou `HANDED_OFF_TO_DEVICE`. Il ne faut jamais afficher `DELIVERED` simplement parce que le composeur e-mail/SMS a été ouvert.

## 7. Idempotence, retries et anti-doublon

- une action utilisateur répétée avec la même idempotency key ne crée pas plusieurs envois facturables ;
- les retries provider réutilisent la même intention et créent des tentatives numérotées ;
- retry avec backoff et limite configurable ;
- DLQ / work queue pour erreurs persistantes ;
- callbacks dupliqués ou hors ordre doivent être tolérés ;
- un changement de provider/failover ne doit pas envoyer deux fois silencieusement le même document ;
- un renvoi manuel explicite peut créer une nouvelle intention clairement auditée.

## 8. Consentement et préférences

Les reçus, factures et communications légales/transactionnelles ne doivent pas être assimilés automatiquement au marketing. Le moteur de privacy/consent doit déterminer la base et les préférences applicables par canal et juridiction.

Pour les communications facultatives : vérifier opt-in/opt-out, canal, quiet hours et préférences avant soumission. Pour les documents essentiels ou juridiquement requis, appliquer la politique légale applicable sans détourner le consentement marketing.

## 9. Sécurité des liens

Les liens vers reçu/facture doivent utiliser :

- token opaque à forte entropie ;
- expiration/revocation ;
- anti-guessing et rate limit ;
- minimisation du contenu public ;
- step-up si le contexte est sensible ;
- aucune donnée sensible dans l'URL ;
- audit de consultation lorsque pertinent et légal.

Le QR pointe vers ce mécanisme sécurisé ; il ne contient pas les données du document en clair.

## 10. MANSA Control

MANSA Control doit permettre, selon RBAC/ABAC :

- activer/désactiver chaque canal ;
- choisir modes disponibles (`DEVICE_MANUAL`, `BYOP`, `MANSA_MANAGED`) ;
- définir pays, organisation, plan, segment, site, environnement et dates ;
- configurer quotas et pricing ;
- affecter la responsabilité des coûts ;
- voir health provider ;
- suspendre un provider ;
- définir retry/backoff ;
- voir erreurs, bounces, files bloquées et coûts ;
- simuler avant publication ;
- versionner et auditer chaque changement ;
- appliquer maker-checker aux changements à impact financier ou global.

Un entitlement d'`auto-send` ne suffit pas si aucun provider automatisable n'est connecté ou si la capability/provider/legal gate est OFF.

## 11. Observabilité

Mesurer au minimum :

- intentions créées ;
- tentatives par canal/mode/provider ;
- delivered/failed/bounced/unknown ;
- latence de remise ;
- retries ;
- coût provider ;
- revenu MANSA lié aux communications ;
- marge lorsque calculable ;
- taux d'échec par tenant/provider ;
- files bloquées ;
- erreurs de template ;
- consent/preference denials ;
- liens expirés/révoqués ;
- doublons évités par idempotence.

Les logs et dashboards ne doivent pas exposer le corps intégral d'un document ou des PII non nécessaires.

## 12. Événements

Événements conceptuels :

- `document.delivery.requested` ;
- `document.delivery.prepared` ;
- `document.delivery.queued` ;
- `document.delivery.submitted` ;
- `document.delivery.delivered` ;
- `document.delivery.failed` ;
- `document.delivery.bounced` ;
- `document.delivery.cancelled` ;
- `document.delivery.retry_scheduled` ;
- `document.delivery.cost_recorded`.

Événements versionnés, corrélés, idempotents côté consommateur et sans données sensibles inutiles.

## 13. Tests d'acceptation

Tester au minimum :

1. reçu QR sans compte MANSA ;
2. ouverture e-mail locale -> statut `HANDED_OFF_TO_DEVICE`, jamais `DELIVERED` inventé ;
3. ouverture SMS locale avec coût supporté par la SIM du commerçant ;
4. BYOP valide/invalide, rotation et revoke ;
5. MANSA Managed désactivé au lancement ;
6. activation Managed + pricing configurable ;
7. auto-send sans provider automatisable -> refus explicite ;
8. auto-send avec entitlement mais capability OFF -> refus serveur ;
9. retry provider et absence de double facturation ;
10. callback provider dupliqué/hors ordre ;
11. failover sans double envoi ;
12. consentement/préférences ;
13. lien expiré/révoqué ;
14. QR anti-guessing ;
15. erreur de template ;
16. tenant isolation ;
17. aucun PAN/CVV/PIN/secret dans logs/URL/QR ;
18. coût provider et prix MANSA séparés ;
19. document payé mais e-mail échoué : statut financier inchangé ;
20. e-mail livré mais facture impayée : statut financier inchangé.

## 14. Références canoniques

Ce contrat doit être lu avec :

- `docs/modules/invoicing/facturation-recus-et-devis.md` ;
- les documents canoniques Notification/Communication ;
- MANSA Capability & Feature Control Center ;
- Entitlement/Subscription/Pricing ;
- Payment Orchestration ;
- Ledger/Settlement/Reconciliation ;
- Privacy/Consent ;
- Legal/Tax ;
- MANSA Commerce / MANSA Pro ;
- MANSA Pay / TPE.

En cas de conflit, les moteurs financiers autoritatifs et les hard gates Legal/Compliance/Security/Provider/Risk priment toujours.