# MANSA Communication & Notification Studio

## 1. Statut et portée

Ce document est la spécification canonique du **MANSA Communication & Notification Studio**. Il complète le Notification Engine central sans le remplacer. Il couvre e-mail, push, Inbox MANSA, SMS et tout autre canal contractuellement autorisé, avec administration depuis MANSA Control, design system MANSA, consentements, sécurité, temps réel, audit et observabilité.

Aucune exigence antérieure n’est supprimée ou affaiblie. Toute règle plus stricte déjà définie dans les documents existants reste applicable.

## 2. Catégories normatives

`TRANSACTIONAL`, `SECURITY`, `SERVICE`, `LEGAL`, `SUPPORT`, `MARKETING`, `PROMOTIONAL`, `SURVEY`, `PARTNER_B2B`, `SYSTEM_INCIDENT`.

Les communications essentielles, transactionnelles, de sécurité ou légalement requises ne peuvent pas être désactivées lorsque le service ou la conformité l’exige. Les communications marketing et promotionnelles restent soumises aux consentements, préférences, règles pays et fréquence.

## 3. Architecture

```text
Domain Event / Campaign Request
  -> Audience & Eligibility Resolver
  -> Consent / Preference / Legal Policy
  -> Template & Variable Resolver
  -> Localisation & Brand Resolver
  -> Approval / Maker-Checker
  -> Scheduler / Event Trigger
  -> Notification Engine central
  -> Inbox / Push / Email / SMS / autres canaux
  -> Provider adapters / failover
  -> Delivery events / analytics / audit / Control realtime
```

Le Studio ne contacte jamais directement un fournisseur : il passe par le Notification Engine central et ses adaptateurs.

## 4. Modèle de données

### CommunicationTemplate
- `id`, `key`, `name`, `category`, `channel`, `countryScope`, `localeScope`, `brandProfileId`, `status`, `createdBy`, `createdAt`.

### CommunicationTemplateVersion
- `templateId`, `version`, `subject`, `preheader`, `bodySchema`, `renderedHtml?`, `allowedVariables[]`, `fallbackRules`, `legalBlockRules`, `assetRefs[]`, `status: DRAFT|REVIEW|APPROVED|PUBLISHED|ARCHIVED`, `approvedBy?`, `publishedAt?`.
- une version déjà envoyée reste immuable et traçable.

### TemplateVariableDefinition
- `key`, `classification: PUBLIC|PROFILE|FINANCIAL|SENSITIVE`, `dataType`, `source`, `allowedChannels[]`, `required`, `fallback`, `formatter`, `maskingPolicy`.
- interdits : PAN complet, CVV, PIN, secrets, tokens, mots de passe et toute donnée réglementée non nécessaire.

### BrandProfile
- `id`, `name`, `logoAsset`, `palette`, `fontStack`, `senderProfiles[]`, `footerProfile`, `socialLinks`, `defaultHero`, `fallbackAssets`.

### LegalBlockVersion
- `id`, `country`, `legalEntity`, `product`, `partner?`, `communicationCategory`, `locale`, `version`, `content`, `status`, `approvedBy`, `effectiveFrom`, `effectiveTo?`.

### SenderProfile
- `id`, `displayName`, `replyTo`, `domainRef`, `country`, `category`, `brandProfileId`, `status`, `approvalLevel`.

### AudienceSegment
- `id`, `name`, `definition`, `estimatedSize`, `sensitivityLevel`, `owner`, `status`, `lastEvaluatedAt`.

### Campaign
- `id`, `name`, `category`, `templateVersionId`, `segmentId`, `status`, `scheduleType`, `scheduledAt?`, `timezonePolicy`, `frequencyPolicyId`, `abTestId?`, `createdBy`, `approvedBy?`.

### CampaignRecipient
- `campaignId`, `recipientId`, `eligibilityStatus`, `suppressionReason?`, `resolvedLocale`, `resolvedCountry`, `resolvedTemplateVersion`, `idempotencyKey`.

### SuppressionEntry
- `recipientId|addressHash`, `channel`, `reason: HARD_BOUNCE|COMPLAINT|INVALID|UNSUBSCRIBED|POLICY`, `source`, `createdAt`, `expiresAt?`, `reversible`.

### Experiment
- `id`, `campaignId`, `dimension`, `variants`, `split`, `successMetric`, `startAt`, `endAt`, `guardrails`, `winnerPolicy`, `winnerVariant?`.

### ProviderQuotaSnapshot
- `providerId`, `channel`, `country?`, `planRef?`, `periodStart`, `periodEnd`, `quotaTotal?`, `used`, `remaining?`, `providerReportedRemaining?`, `averageDailyUsage`, `projectedExhaustionAt?`, `renewalAt?`, `lastSyncedAt`, `source`.
- les valeurs provider sont distinguées des estimations MANSA ; une estimation n'est jamais présentée comme une valeur contractuelle certaine.

### CommunicationRateLimitPolicy
- `id`, `purpose`, `channel`, `countryScope`, `productScope`, `segmentScope?`, `perUserWindow`, `perUserLimit`, `perDestinationWindow`, `perDestinationLimit`, `perDeviceWindow?`, `perIpWindow?`, `adminConfiguredLimit`, `securityHardCeiling`, `cooldown?`, `enabled`, `effectiveFrom`, `version`.
- `adminConfiguredLimit` ne peut jamais dépasser `securityHardCeiling`. Toute modification est auditée et peut exiger maker-checker.

## 5. Personnalisation dynamique

Variables supportées : `{{first_name}}`, `{{last_name}}`, `{{full_name}}`, `{{company_name}}`, `{{plan_name}}`, `{{amount}}`, `{{currency}}`, `{{country}}`, `{{city}}`, `{{transaction_date}}`, `{{merchant_name}}`, `{{card_name}}`, `{{service_name}}` et extensions validées.

Les valeurs proviennent automatiquement des données autorisées du profil et du contexte métier. Aucun opérateur ne saisit manuellement le prénom de chaque destinataire.

Variables permises dans corps, objet, préheader et blocs autorisés. Chaque variable possède un fallback. Exemple : `Bonjour {{first_name}}` devient `Bonjour,` si la donnée manque. Fallbacks obligatoires aussi pour langue, logo, hero image, CTA, bloc légal et sender profile.

Le rendu ne doit jamais afficher un placeholder brut non résolu.

## 6. Localisation

Templates versionnés par pays et langue. FR et bambara supportés, autres langues activables par configuration et rollout. Résolution locale de : texte, CTA, date, montant, devise, fuseau, contacts, mentions légales et sender profile.

Les mentions réglementaires critiques ne sont jamais traduites automatiquement sans version validée humainement/configurée.

## 7. Familles visuelles MANSA

- `Security` : sobre, rassurant, hiérarchie forte.
- `Transaction` : factuel, lisible, données structurées.
- `Marketing` : visuel premium, hero, offre, CTA.
- `Survey` : humain, simple, faible friction.
- `Partner/B2B` : institutionnel, crédible.
- `Incident` : prioritaire, lisible, état et prochaine information.

Toutes les familles utilisent les tokens officiels du design system MANSA et leurs variantes dark/light si pertinentes.

## 8. Email Studio dans MANSA Control

Éditeur bloc par bloc contrôlé : logo, hero, titre, texte, CTA, grille, bloc offre, QR, disclaimer, réseaux sociaux, footer, bloc légal, séparateur, liens et pièces jointes référencées.

L’éditeur interdit : HTML arbitraire dangereux, scripts, CSS non autorisé, suppression des règles d’accessibilité, structures non responsive et domaines non allowlistés.

Fonctions : sauvegarde, duplication, preview, test send, draft/review/publish, scheduling, archivage, versioning et rollback prospectif.

## 9. Preview et validation avant envoi

Prévisualisations ciblées : iPhone, Android mail, Gmail, Outlook, webmail, desktop, mobile, clair/sombre si applicable. Vérifications automatiques : liens, variables, fallbacks, legal footer, images, alt text, tracking, responsive, sanitization et sender profile.

Test send limité à des adresses internes autorisées et auditées.

## 10. Segmentation et déclencheurs

Segments autorisés : pays, langue, produit, plan, KYC/KYB, activité, type client, organisation, rôle, abonnement, cohorte, comportement, inscription, appareil, entitlement et historique campagne, sous contrôle RBAC/ABAC.

Déclencheurs via bus d’événements : inscription, vérification contact, KYC validé/refusé, première transaction, paiement échoué, carte commandée/expédiée/activée, abonnement renouvelé/expiré, commande/réservation, remboursement, incident, anniversaire avec consentement, inactivité, enquête post-interaction et extensions versionnées.

### 10.1 Welcome automation normative

Une première inscription réellement finalisée émet un événement canonique `user.onboarding.completed` ou son équivalent versionné. Cet événement ne doit être produit qu'après réussite des étapes considérées obligatoires par le produit/pays ; un simple début d'inscription ne déclenche pas le welcome.

Une règle `WELCOME_ON_FIRST_COMPLETED_SIGNUP` configurable dans MANSA Control peut alors produire automatiquement, sans action opérateur :

1. un e-mail de bienvenue personnalisé lorsque l'adresse est disponible, vérifiée ou utilisable selon la policy ;
2. une notification Inbox MANSA de bienvenue ;
3. un push de bienvenue si le device/token et les permissions le permettent.

Le contenu utilise le Studio existant : template publié/versionné, `{{first_name}}` et autres variables autorisées, langue/pays, BrandProfile, CTA/deep link et bloc légal. L'absence d'une variable facultative applique son fallback et ne bloque pas le parcours.

La règle est configurable par produit, pays, segment et canal : `enabled`, canaux, template/version publiée, délai éventuel, quiet-hours applicables, priorité et fallback. La désactivation du welcome n'affecte jamais les messages de sécurité, transactionnels ou légalement requis.

L'événement est idempotent par `userId + onboardingGeneration + automationVersion`. Retry ou failover ne peut envoyer deux welcome logiques identiques. Une réinstallation, reconnexion, changement d'appareil ou modification du profil ne constitue pas une nouvelle première inscription.

MANSA Control expose pour cette automation : état actif/inactif, template courant, dernières exécutions, `queued/sent/delivered/failed/suppressed`, cause de suppression, coût, provider et audit des modifications.

## 11. Planification, quotas et quiet hours

Support envoi immédiat, différé, progressif ou par cohortes. Pause, reprise et annulation. Politique par fuseau avec quiet hours, jours exclus, fenêtres de maintenance, fréquence maximale, quotas canal/pays/provider et budget.

Les messages de sécurité/urgence peuvent contourner certaines quiet hours uniquement via politique documentée. Le marketing ne les contourne pas.

### 11.1 Quotas fournisseur, restant et prévision

Lorsque le fournisseur expose l'information, MANSA synchronise quota contractuel, consommation, restant et date de renouvellement. Sinon, MANSA calcule uniquement les métriques qu'il peut déduire de ses propres envois et marque explicitement la donnée comme `ESTIMATED`.

MANSA Control affiche par provider/canal/pays/plan : quota total, utilisé, restant, pourcentage consommé, période, date de renouvellement, consommation moyenne journalière, tendance récente et date estimée d'épuisement. La prévision doit afficher son horodatage et sa nature estimative.

Alertes configurables minimum : 70 %, 90 %, 100 %, épuisement prédit avant renouvellement, accélération anormale, divergence entre comptage MANSA et fournisseur, absence de synchronisation et provider rate-limited. Ces alertes alimentent Control et les canaux internes autorisés.

Les décisions de routage peuvent tenir compte du quota restant, du coût, de la qualité et de la criticité, sans contourner contrat, conformité ni règles de sécurité.

### 11.2 Limites des e-mails système par utilisateur

Les communications système susceptibles d'être déclenchées volontairement ou répétitivement par un utilisateur — notamment `ACCOUNT_RECOVERY`, `PASSWORD_RESET`, `EMAIL_VERIFICATION`, magic-link, invitation/activation lorsque pertinente et renvoi de code — utilisent `CommunicationRateLimitPolicy`.

MANSA Control permet de configurer, par purpose/pays/produit/canal, des plafonds tels que X demandes par heure, X par jour, cooldown et nombre maximal de renvois. Les valeurs exactes sont de la configuration versionnée et ne sont pas codées en dur dans les apps.

Un plafond sécurité serveur `securityHardCeiling` reste non dépassable par la configuration métier. Les contrôles combinent au minimum user/destination et, selon risque, device/IP/tenant afin d'éviter qu'un attaquant contourne la limite en changeant un seul identifiant. Les réponses publiques restent anti-enumeration.

Un dépassement ne crée aucun nouvel envoi provider. Il retourne un résultat générique approprié, journalise un événement sécurité/audit sans secret, et peut déclencher Risk Engine/bot protection. Les compteurs et fenêtres sont appliqués atomiquement pour résister aux requêtes concurrentes.

## 12. A/B testing

Dimensions : objet, préheader, hero, CTA, texte, heure d’envoi, variante template. Chaque test définit population, split, métrique de succès, durée, seuils, garde-fous, exclusions, politique de gagnant et audit.

## 13. Consentement, préférences et suppression

Centre de préférences par catégorie et canal lorsque légalement possible. Désabonnement marketing simple. Preuve de consentement : version politique, timestamp, source, base légale/opt-in selon cas et retrait.

Suppression globale pour hard bounces, plaintes spam, adresses invalides et désabonnements. Aucun réabonnement automatique sans base légitime/consentement approprié.

## 14. Idempotence, retry et failover

Clé d’idempotence par `event/campaign + recipient + logicalVersion`. Déduplication avant envoi et au failover. Retry avec backoff et jitter, DLQ, classification permanent/transitoire, failover contrôlé selon criticité, coût, pays et politique.

Un failover ne doit jamais créer un double message.

## 15. Canaux

### Inbox MANSA
Archive durable avec lu/non lu, priorité, catégorie, deep link, expiration éventuelle, historique et contenu adapté au canal.

### Push
Titre/corps courts, données minimisées écran verrouillé, actions rapides, deep links, image optionnelle, collapse key, priorité et fallback Inbox.

### SMS
Usage ciblé/fallback critique selon coût/pays. Texte court, variables limitées, aucune donnée sensible, opt-out marketing si requis, quotas et provider abstraction.

### WhatsApp/autres
Uniquement avec contrat/partenariat réel, template validé par canal et contraintes fournisseur propres.

## 16. Liens, deep links et documents

Liens signés, expiration si nécessaire, domaines allowlistés, anti-open-redirect, paramètres sans donnée sensible en clair. Deep links vers MANSA Client, Pro, Hub, Services ou surface autorisée.

Reçus, relevés, factures et PDF via pièce jointe contrôlée ou URL temporaire sécurisée. Autorisation/entitlement revérifié à l’ouverture.

## 17. Analytics

Mesures : `queued`, `sent`, `delivered`, `soft_bounce`, `hard_bounce`, `opened` lorsque techniquement/contractuellement fiable, `clicked`, `converted`, `unsubscribed`, `spam_complaint`, `failed`, `suppressed`, `provider_error`, `deep_link_open`, conversion/revenue attribués lorsque valides.

Les opens ne sont jamais présentés comme une vérité absolue si le client ou canal les rend peu fiables.

## 18. Temps réel MANSA Control

MANSA Control affiche en quasi temps réel : queued, sending, delivered, failed, bounce, click, unsubscribe, provider degradation, rate limit, queue lag et alertes. Drill-down jusqu’au message individuel uniquement si permission autorisée.

Work queues : campagne bloquée, legal review, incident provider, template error, variable missing, audience anomaly, bounce/complaint spike, link failure, approval pending, quota provider critique, quota bientôt épuisé et anomalie de consommation.

## 19. Maker-checker et audit

Approbation séparée configurable pour : grosses audiences, legal blocks, sender profiles sensibles, messages réglementaires, campagnes à risque et relèvement des limites de communication sensibles.

Audit : création, modification, approbation, publication, annulation, diff, raison, ticket/justification, identité, timestamp.

## 20. Anti-spam et sécurité

Frequency capping par utilisateur, canal, catégorie, campagne et période. Détection boucles de trigger et campagnes similaires. Auto-pause si plainte, bounce ou taux d’erreur dépasse un seuil configurable.

HTML sanitization, CSP/allowlists applicables, assets versionnés, vérification de liens, contrôle des variables sensibles, RBAC/ABAC, chiffrement et absence de secrets exposés dans les apps.

Les rate limits de sécurité sont appliqués côté serveur avant création de l'envoi et avant consommation de quota provider. Les apps ne peuvent ni augmenter ni contourner `securityHardCeiling`.

## 21. APIs et événements

APIs internes principales :
- `POST /communications/templates`
- `POST /communications/templates/{id}/versions`
- `POST /communications/templates/{id}/preview`
- `POST /communications/templates/{id}/test-send`
- `POST /communications/campaigns`
- `POST /communications/campaigns/{id}/approve`
- `POST /communications/campaigns/{id}/schedule`
- `POST /communications/campaigns/{id}/pause|resume|cancel`
- `GET /communications/campaigns/{id}/analytics`
- `GET /communications/work-queues`
- `GET /communications/providers/{id}/quota`
- `GET /communications/providers/quotas`
- `GET /communications/rate-limit-policies`
- `PUT /communications/rate-limit-policies/{id}`
- `GET /communications/automations/welcome`
- `PUT /communications/automations/welcome/{scope}`

Événements : `communication.template.published`, `campaign.approved`, `campaign.started`, `campaign.paused`, `campaign.completed`, `message.queued`, `message.delivered`, `message.failed`, `message.bounced`, `message.clicked`, `message.unsubscribed`, `provider.degraded`, `audience.anomaly.detected`, `user.onboarding.completed`, `welcome.communication.queued`, `welcome.communication.completed`, `provider.quota.threshold_reached`, `provider.quota.exhaustion_predicted`, `communication.rate_limit.exceeded`.

## 22. Permissions minimales

Permissions séparées : `communications.template.read`, `template.write`, `template.publish`, `campaign.create`, `campaign.approve`, `campaign.send`, `campaign.cancel`, `segment.manage`, `legal.manage`, `sender.manage`, `analytics.read`, `message.read_sensitive`, `suppression.manage`, `provider_quota.read`, `rate_limit.read`, `rate_limit.manage`, `automation.read`, `automation.manage`.

Les permissions sensibles peuvent exiger ABAC pays/entité/produit et maker-checker. Aucun rôle métier ne possède la capacité de dépasser un hard ceiling de sécurité.

## 23. Tests obligatoires

Couvrir : variables profil/entreprise/montant, données manquantes et fallbacks, langue/pays, legal block, dark mode, images bloquées, Gmail/Outlook/mobile, sanitization HTML, liens signés/deep links, unsubscribe/consentement, quiet hours, A/B, duplicate event, retry/failover, hard bounce, complaint, suppression list, pause, grande audience, panne provider, fuite de permission, variable sensible interdite, expiration PDF et cohérence analytics/audit.

Tests supplémentaires obligatoires : première inscription finalisée -> welcome email + Inbox/push selon policy ; début d'inscription abandonné -> aucun welcome ; retry du même événement -> aucun doublon ; reconnexion/réinstallation -> aucun second welcome ; quota provider synchronisé/estimé correctement distingué ; renouvellement quota ; prévision d'épuisement ; alertes 70/90/100 ; recovery/password reset/email verification sous limites ; requêtes concurrentes ne dépassant pas le plafond ; tentative admin au-dessus du hard ceiling refusée et auditée ; dépassement de rate limit ne consommant aucun quota provider.

## 24. Critères d’acceptation

1. Aucun placeholder brut ne peut atteindre un destinataire.
2. Une campagne marketing ne peut contourner consentement, suppression list ou quiet hours applicables.
3. Un même event/campagne ne crée pas de double envoi lors des retries/failovers.
4. Toute campagne garde la version exacte du template, legal block, sender profile, segment et règles utilisées.
5. MANSA Control permet preview, test, approbation, scheduling, pause/reprise/annulation, analytics, work queues et audit.
6. Les variables sensibles sont bloquées par schéma et canal.
7. Les assets, legal blocks et sender profiles sont versionnés.
8. Les métriques provider et files sont visibles en quasi temps réel.
9. Une première inscription finalisée déclenche au maximum une automation welcome logique par version/scénario et ses canaux sont administrables.
10. Control distingue quota fournisseur observé et estimation MANSA, affiche restant/renouvellement lorsque disponibles et prédit l'épuisement sans présenter l'estimation comme certaine.
11. Recovery, password reset, email verification et autres communications système répétables sont soumis à des limites configurables et à un hard ceiling serveur non contournable.
12. Un dépassement de limite est bloqué avant tout appel provider.
13. Les deux dépôts MANSA doivent conserver ce document fonctionnellement identique.