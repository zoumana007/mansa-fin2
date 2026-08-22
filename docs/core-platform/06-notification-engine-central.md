# MANSA Core Platform — Notification Engine central

## 1. Objet et statut normatif

Ce document définit le **contrat central** du Notification Engine MANSA. Il consolide et rend normatives les exigences transversales déjà décrites dans `docs/03-plateforme-transverse/108-notifications-multicanales-mansa.md`, `docs/03-plateforme-transverse/12-systeme-global-de-notifications-et-communications-de-mansa.md`, `docs/03-plateforme-transverse/87-notifications-intelligentes-mansa.md`, `docs/06-applications/58-systeme-notifications-communications-omnicanales-mansa-push-sms-emails-messages-in-app-campagnes-alertes-preferences-et-supervision.md` et `docs/modules/notifications/01-notifications-multicanales.md`.

Il ne remplace pas leurs détails d’implémentation ; il fixe les invariants communs, le catalogue d’événements métier, la hiérarchie de criticité, l’Inbox MANSA, les règles de préférences/fallback et les critères d’acceptation qui doivent être respectés par toutes les applications et tous les services.

Aucun fournisseur externe n’est considéré disponible par défaut. Tout canal dépendant d’un tiers reste derrière adaptateur, configuration, feature flag, contrat et validation par pays.

## 2. Objectifs

Le Notification Engine doit :

- transformer les événements métier en communications cohérentes, localisées et auditables ;
- fonctionner même si l’utilisateur est temporairement hors ligne grâce à une Inbox serveur persistante ;
- privilégier le push pour l’instantané lorsque disponible, sans en faire une source de vérité ;
- utiliser l’e-mail pour reçus, relevés, documents, sécurité et communications adaptées ;
- réserver le SMS, plus coûteux, aux parcours configurés et aux fallbacks critiques autorisés ;
- permettre WhatsApp ou d’autres messageries uniquement avec cadre contractuel réel ;
- empêcher doublons, spam, fuite de données et saturation des files critiques ;
- supporter FR, bambara et extensions par pays/langue ;
- fournir administration, métriques, coûts, audit et kill switches ;
- séparer strictement messages essentiels, opérationnels et marketing.

## 3. Architecture logique

```text
Domain Event / Internal API
        |
Notification Event Normalizer
        |
Policy + Criticality + Consent + Preference
        |
Template Resolver + Localisation
        |
Inbox Persistence
        |
Channel Router
   |      |      |       |        |
 PUSH   EMAIL   SMS   WHATSAPP   WEBHOOK/VOICE
   |      |      |       |        |
Provider adapters / mock / failover policies
        |
Delivery events + audit + analytics + cost ledger
```

Le domaine source émet une intention structurée et ne connaît ni le fournisseur, ni les identifiants secrets, ni le texte fournisseur final.

## 4. Modèle de données canonique

### NotificationEvent

- `id`
- `eventType`
- `eventVersion`
- `sourceDomain`
- `sourceResourceId`
- `tenantId?`
- `recipientId`
- `country`
- `currency?`
- `occurredAt`
- `idempotencyKey`
- `priority: CRITICAL | HIGH | NORMAL | LOW | BULK`
- `essentiality: MANDATORY | OPERATIONAL | OPTIONAL | MARKETING`
- `variables` limitées et classifiées
- `correlationId`
- `expiresAt?`

### Notification

- `id`
- `eventId`
- `recipientId`
- `category`
- `templateKey`
- `templateVersion`
- `locale`
- `status: CREATED | VALIDATED | QUEUED | SCHEDULED | SENDING | SENT | DELIVERED | READ | FAILED | CANCELLED | EXPIRED | SUPPRESSED`
- `deepLink?`
- `createdAt`
- `readAt?`

### NotificationInboxItem

- `id`
- `notificationId`
- `recipientId`
- `title`
- `bodySafe`
- `category`
- `iconKey?`
- `deepLink?`
- `isRead`
- `isArchived`
- `createdAt`
- `expiresAt?`
- `groupKey?`

### NotificationAttempt

- `id`
- `notificationId`
- `channel`
- `providerRouteId`
- `attemptNo`
- `status`
- `providerReference?`
- `normalizedErrorCode?`
- `providerStatusRaw?`
- `costMinor?`
- `costCurrency?`
- `startedAt`
- `finishedAt?`

### NotificationPreference

- `recipientId`
- `category`
- `eventType?`
- `channel`
- `enabled`
- `quietHours?`
- `locale?`
- `updatedAt`

### NotificationTemplateVersion

- `templateKey`
- `channel`
- `locale`
- `country?`
- `version`
- `status: DRAFT | REVIEW | APPROVED | ACTIVE | DEPRECATED | ARCHIVED`
- `subject?`
- `body`
- `allowedVariables[]`
- `sensitivityRules`
- `effectiveFrom`
- `effectiveTo?`
- `approvedBy?`

## 5. Inbox MANSA persistante

L’Inbox MANSA est la copie applicative durable des communications qui doivent rester consultables, indépendamment du succès d’un push, d’un SMS ou d’un e-mail.

Elle doit fournir :

- groupes `Aujourd’hui`, `Cette semaine`, `Plus ancien` ou équivalent localisé ;
- lu/non lu, lecture globale, archivage et pagination ;
- recherche et filtres par catégorie, lorsque le volume le justifie ;
- synchronisation multi-appareils ;
- compteur non lu cohérent ;
- deep links vers la ressource métier autorisée ;
- possibilité de masquer le détail sensible tout en gardant une entrée générique ;
- conservation distincte du contenu et des métadonnées d’audit ;
- absence de dépendance à la réception effective du push.

Un push perdu ne supprime jamais l’Inbox. Une reconnexion doit permettre au client de récupérer les éléments serveur manquants.

## 6. Catalogue fonctionnel obligatoire

Le catalogue ci-dessous est extensible et versionné. Chaque événement possède une politique pays, une criticité, des canaux permis, une durée de conservation et un template localisé.

### 6.1 Transactions et transferts

- paiement initié, accepté, refusé, en attente, expiré, timeout ;
- transfert envoyé, reçu, en attente, échoué, annulé, reversed ;
- dépôt, retrait, cash-in, cash-out ;
- paiement QR et TPE ;
- virement bancaire ou Mobile Money lorsque contractuellement disponible ;
- remboursement total/partiel, reversal et correction ;
- duplication détectée et débit doublon bloqué ;
- frais/commission prélevés ;
- reçu ou justificatif disponible.

### 6.2 Cartes

- paiement carte, retrait DAB/GAB, sans contact, en ligne ;
- paiement refusé ou contrôle supplémentaire ;
- carte créée, activée, gelée, dégelée, remplacée, expirante ;
- tentative avec carte gelée ;
- PIN échoué sans jamais exposer le PIN ;
- plafond atteint ;
- tokenisation ou wallet tiers uniquement lorsque disponible contractuellement.

### 6.3 Sécurité et accès

- nouvelle connexion ;
- nouvel appareil ;
- changement de téléphone, SIM, numéro ou e-mail ;
- récupération de compte ;
- changement mot de passe/PIN ou facteur MFA ;
- biométrie locale réenrôlée lorsque l’application peut le détecter de façon sûre ;
- session révoquée ;
- tentative inhabituelle ou action bloquée.

Ces événements sont généralement `MANDATORY` ou `OPERATIONAL` selon la juridiction et ne sont jamais transformés en marketing.

### 6.4 Fraude, KYC et conformité

- opération bloquée ou sous revue ;
- vérification supplémentaire requise ;
- KYC/KYB à compléter, expirant, accepté ou refusé ;
- restriction de compte ;
- document demandé ;
- changement de plafond lié au risque lorsque communicable ;
- résolution d’un dossier lorsque la communication est autorisée.

Les motifs internes fraude/AML ne sont jamais exposés lorsqu’ils doivent rester confidentiels.

### 6.5 Budgets, coffres et épargne

- seuil budget 50/80/100 % configurable ;
- solde faible ;
- dépense inhabituelle si la politique produit l’autorise ;
- contribution coffre/objectif réussie ou échouée ;
- objectif atteint ;
- résumé périodique opt-in ou configurable.

### 6.6 Factures et abonnements

- facture créée, échéance proche, paiement programmé ;
- paiement automatique réussi ou échoué ;
- nouvel abonnement détecté lorsque la donnée existe ;
- renouvellement imminent ;
- essai gratuit bientôt terminé ;
- changement de prix détecté uniquement si la source permet une détection fiable.

### 6.7 Tontines, cagnottes et dons

- contribution reçue ;
- cotisation attendue/en retard ;
- prochain tour ou bénéficiaire ;
- décaissement effectué ;
- objectif cagnotte atteint ;
- nouveau don ou changement de statut de collecte.

### 6.8 Crédit

- demande reçue ;
- information complémentaire requise ;
- offre disponible ;
- décision partenaire ;
- décaissement ;
- échéance ;
- remboursement reçu ;
- retard et régularisation selon règles responsables et droit local.

### 6.9 Investissements et crypto

Uniquement si les produits sont légalement et contractuellement activés : ordre reçu/exécuté/annulé/refusé, dividende ou coupon, échéance, dépôt/retrait crypto, nombre de confirmations, alerte de prix opt-in. Aucune notification ne doit laisser croire qu’un rendement est garanti.

### 6.10 Assurance

- police émise ;
- prime ou renouvellement ;
- document disponible ;
- sinistre reçu/en cours/accepté/refusé ;
- indemnisation, lorsque le partenaire confirme l’état.

### 6.11 Commerçants

- vente ;
- remboursement ;
- chargeback/litige ;
- règlement initié/confirmé/échoué ;
- réserve constituée/libérée ;
- TPE dégradé ou hors ligne ;
- anomalie de caisse ou stock uniquement si le module concerné est activé.

### 6.12 Agents

- cash ou float sous seuil ;
- seuil critique ;
- réapprovisionnement ;
- transaction importante ;
- clôture de caisse ;
- écart ou anomalie ;
- suspension/limitation opérationnelle.

### 6.13 Entreprises

- dépense employé ;
- demande d’approbation ;
- deuxième approbateur requis ;
- budget dépassé ;
- carte employé utilisée/bloquée ;
- paiement de masse terminé/partiellement échoué.

### 6.14 État, institutions et Mansa Pass

- facture/amende/taxe ou paiement public ;
- pass/document disponible ou expirant ;
- billet/pass utilisé ;
- contrôle effectué lorsque juridiquement communicable ;
- bourse ou versement institutionnel confirmé.

### 6.15 Jini et Jini Voice

- appel manqué ;
- appel pris par Jini ;
- message laissé ;
- résumé disponible ;
- transfert humain échoué ;
- action demandant validation humaine.

Les notifications verrouillées ne doivent pas révéler de transcription, contenu vocal sensible ou donnée confidentielle.

### 6.16 Support, litiges et réclamations

- ticket créé ;
- nouvelle réponse ;
- dossier escaladé ;
- remboursement ou décision ;
- étape réglementaire ou échéance ;
- clôture du dossier.

### 6.17 Partenaires, API et développeurs

- webhook en échec ;
- quota ou limite ;
- clé/certificat proche expiration lorsque le système gère ce cycle ;
- incident sandbox/production ;
- indisponibilité d’une intégration.

### 6.18 Incidents, maintenance et système

- maintenance prévue ;
- incident majeur ;
- service dégradé/rétabli ;
- version minimale obligatoire ;
- action sécurité requise.

### 6.19 Marketing

Promotions, cashback, offres partenaires, nouveautés, campagnes et parrainage sont toujours séparés des notifications essentielles. Ils respectent consentement, désabonnement, quiet hours, fréquence, budget et réglementation locale.

## 7. Essentialité et désactivation

La décision n’est jamais codée uniquement dans l’UI.

- `MANDATORY` : communication légalement, contractuellement ou sécuritairement indispensable ; l’utilisateur ne peut pas supprimer l’obligation de communication, mais le canal peut être adapté selon la politique applicable.
- `OPERATIONAL` : nécessaire au fonctionnement du produit ; préférences limitées selon pays.
- `OPTIONAL` : désactivable par l’utilisateur.
- `MARKETING` : opt-in/opt-out selon le cadre local, toujours séparé des opérations.

L’administration ne peut reclasser une campagne commerciale en `MANDATORY` pour contourner un consentement.

## 8. Stratégie de canal et fallback

Ordre typique, configurable par événement et pays :

```text
Inbox MANSA = persistance applicative
PUSH = instantané principal
EMAIL = reçus, relevés, documents, sécurité et communications adaptées
SMS = fallback critique ou cas explicitement configuré
WHATSAPP/VOICE = uniquement si contrat + consentement/base légale + feature flag
```

Le fallback est une nouvelle tentative de livraison du même événement, jamais une nouvelle opération métier. Un succès tardif doit empêcher un double fallback inutile grâce à une décision atomique/idempotente.

## 9. Données sur écran verrouillé

La politique de rendu push doit supporter au moins :

- `PUBLIC_SAFE` : détail limité ;
- `PRIVATE_GENERIC` : « Une activité nécessite votre attention » ;
- `APP_ONLY` : aucun détail hors de l’application.

PIN, mot de passe, numéro carte complet, secret, documents KYC, motifs fraude, données successorales, transcription Jini Voice et données médicales/assurance sensibles ne sont jamais exposés en clair sur écran verrouillé.

## 10. Idempotence, déduplication et ordre

Clé recommandée : `eventType + sourceResourceId + recipientId + logicalVersion`.

Le moteur doit résister à :

- événement domaine reçu plusieurs fois ;
- worker concurrent ;
- webhook fournisseur dupliqué ;
- retry manuel et automatique simultanés ;
- succès fournisseur tardif ;
- replay après panne ;
- campagne lancée deux fois.

Une tentative technique supplémentaire ne crée pas un second `NotificationEvent` métier.

## 11. Retry, backoff et DLQ

- erreurs transitoires : retry avec backoff exponentiel + jitter ;
- erreurs permanentes : arrêt et classification ;
- nombre maximal de tentatives par canal/provider ;
- DLQ durable ;
- replay administratif audité ;
- circuit breaker ;
- timeout ;
- provider failover seulement si politique et contrat l’autorisent.

## 12. Scheduling, quiet hours et rate limits

- planification immédiate ou différée ;
- timezone fiable et stratégie de fallback timezone ;
- quiet hours pour catégories non critiques ;
- événements `CRITICAL` autorisés à contourner quiet hours lorsque la politique le prévoit ;
- rate limits par utilisateur, appareil, tenant, événement, canal, pays et campagne ;
- files séparées de sorte qu’un envoi marketing massif ne retarde jamais sécurité/paiements.

## 13. API et événements

API internes minimales :

```text
POST /internal/notification-events
GET  /internal/notifications/{id}
POST /internal/notifications/{id}/retry
POST /internal/notifications/{id}/cancel
GET  /internal/notification-providers/health
```

API utilisateur :

```text
GET   /me/notifications
GET   /me/notifications/{id}
POST  /me/notifications/{id}/read
POST  /me/notifications/read-all
POST  /me/notifications/{id}/archive
GET   /me/notification-preferences
PATCH /me/notification-preferences
```

Événements sortants : `notification.queued`, `notification.sent`, `notification.delivered`, `notification.failed`, `notification.read`, `notification.suppressed`, `notification.dead_lettered`.

Les webhooks fournisseurs sont authentifiés, schéma-validés, horodatés lorsque possible et idempotents.

## 14. RBAC / ABAC et maker-checker

Permissions minimales :

- `notifications.read`
- `notifications.retry`
- `notifications.cancel`
- `notifications.templates.read/write/approve`
- `notifications.providers.read/manage`
- `notifications.campaigns.read/manage/approve`
- `notifications.analytics.read`
- `notifications.audit.read`

ABAC : pays, tenant, canal, type d’événement, environnement et niveau de sensibilité.

Publication d’un template critique, changement massif de route fournisseur, relance d’une campagne importante ou override d’une politique essentielle peuvent imposer maker-checker.

## 15. Administration

Le back-office doit fournir : templates et versions, aperçu par locale/canal, simulation, validation, publication, routes providers, statut santé, coûts, files, DLQ, retry contrôlé, campagnes, pause/annulation, consentements/suppressions, métriques, audit, kill switches et historique des changements.

Les secrets fournisseurs restent dans un gestionnaire de secrets et ne sont jamais affichés en clair.

## 16. Multi-pays, langues et devises

Les règles sont configurables par juridiction : canaux autorisés, sender IDs, langues, mentions, consentement, quiet hours, coûts, fournisseur, rétention, format monétaire et politique de fallback.

Pour le Mali, `fr-ML` et `bm-ML` sont des locales de première classe. Les templates bambara critiques nécessitent une validation linguistique humaine avant publication. Aucun texte bambara critique ne doit être improvisé automatiquement en production sans règle approuvée.

Les montants utilisent la valeur financière confirmée du domaine source et son currency code ; le Notification Engine ne recalcule jamais un solde ou un frais.

## 17. Réseau faible et hors ligne

- l’Inbox serveur reste source de vérité ;
- les clients peuvent mettre en cache des éléments récents ;
- le compteur lu/non lu se resynchronise ;
- aucun accusé de lecture local ne doit écraser un état serveur plus récent sans résolution de conflit ;
- le push n’est jamais requis pour qu’une transaction soit valide ;
- le SMS fallback peut être utilisé pour certains événements critiques selon coût, consentement/base légale et politique pays.

## 18. Sécurité, confidentialité et rétention

- chiffrement transport et stockage adapté ;
- payload minimal aux fournisseurs ;
- masquage dans logs ;
- séparation métadonnées/contenu ;
- pièces jointes rares, scannées et de préférence via URL signée expirante ;
- politique de rétention par catégorie et juridiction ;
- suppression possible du corps avant les métadonnées d’audit ;
- aucune donnée carte complète, PIN, mot de passe, clé privée, secret API ou motif fraude interne ;
- exports admin tracés et limités.

## 19. Anti-abus et anti-spam

Quotas, déduplication, suppressions, consentement, limites, revue campagne, détection de volume anormal et kill switches sont obligatoires. Les endpoints internes d’envoi sont authentifiés et autorisés par service, afin d’empêcher qu’un service compromis transforme MANSA en relais de spam.

## 20. Métriques et SLO

Suivre au minimum : volume créé/envoyé/délivré/lu, taux d’échec, retry, fallback, DLQ, latence p50/p95/p99, profondeur et âge des files, santé provider, coûts par canal/pays/tenant/eventType, suppression, bounce, plainte, tokens push invalides.

Les seuils critiques déclenchent alerte : provider indisponible, chute de délivrabilité, file sécurité en retard, hausse anormale des coûts, taux d’échec soudain ou webhook invalide massif.

## 21. Feature flags et kill switches

Feature flags par canal, pays, application et eventType. Kill switches minimum : `ALL_MARKETING`, `CHANNEL_SMS`, `CHANNEL_EMAIL`, `CHANNEL_PUSH`, `PROVIDER_<ID>`, `COUNTRY_<CODE>`, `CAMPAIGN_<ID>`.

Une coupure globale des communications critiques requiert procédure d’incident autorisée, justification et audit.

## 22. Ordre de développement recommandé

1. schéma canonique + Inbox + idempotence ;
2. templates/versioning/i18n ;
3. push + provider mock ;
4. e-mail ;
5. SMS + coûts + fallback ;
6. webhooks de délivrabilité ;
7. préférences/consentements/quiet hours ;
8. admin, métriques, DLQ et kill switches ;
9. WhatsApp/Voice uniquement après besoins et contrats ;
10. optimisation de routage/failover.

## 23. Tests obligatoires

- événement dupliqué n’envoie pas deux notifications métier ;
- webhook fournisseur rejoué reste idempotent ;
- Inbox disponible après push perdu ;
- lecture synchronisée multi-appareils ;
- marketing désactivé mais sécurité essentielle reçue ;
- quiet hours respectées et bypass critique testé ;
- e-mail bounced et suppression list ;
- SMS multi-segments et coût ;
- succès tardif empêchant double fallback ;
- panne provider + circuit breaker + failover autorisé ;
- DLQ puis replay audité ;
- template FR/BM versionné ;
- tentative d’injection de template ;
- fuite de données sur lock screen impossible ;
- isolation cross-tenant ;
- tests de charge campagne vs file critique ;
- tests réseau faible/reconnexion ;
- tests multi-pays et formats monétaires ;
- tests RBAC/ABAC et maker-checker admin.

## 24. Critères d’acceptation

Le Notification Engine est accepté lorsque :

- tous les domaines peuvent émettre un événement sans dépendre d’un fournisseur ;
- l’Inbox MANSA persiste les communications applicatives indépendamment du push ;
- le catalogue des catégories de ce document possède des templates/politiques ou une stratégie explicite de non-activation ;
- les notifications essentielles et marketing sont séparées techniquement et juridiquement ;
- FR/bambara sont versionnés et validables ;
- push/e-mail/SMS sont routés derrière adaptateurs et aucun fournisseur n’est affirmé actif sans contrat ;
- idempotence, retry, backoff, DLQ, fallback, quiet hours, rate limits et kill switches sont testés ;
- les données lock-screen sont minimisées ;
- coûts, délivrabilité, audit et métriques sont exploitables ;
- les règles multi-pays sont configurables ;
- la panne d’un provider ne fait pas perdre l’événement métier ni l’Inbox ;
- les tests fonctionnels, sécurité, concurrence, charge et résilience passent.
