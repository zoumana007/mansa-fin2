# 121 — Marketing, Social, Growth, CRM et Creative Studio canoniques MANSA

> **STATUT : CANONIQUE — COUCHE TRANSVERSE D’INTÉGRATION**
>
> Ce document relie sans les dupliquer les moteurs et surfaces déjà canoniques : MANSA, MANSA Pro, MANSA Hub, MANSA Control, Site public, Notifications, CRM/Lifecycle, Loyalty/Promotions, Pricing/Commission, Entitlements, Analytics/Attribution, Privacy/Consent, API/Connectors, Publicité/Sponsoring, Parrainage/Affiliation, Media/Branding et Content Ops.
>
> Il ne crée ni second CRM, ni second moteur de campagnes, ni second moteur de pricing, ni second ledger. Les domaines existants restent sources de vérité.

## 1. Principe directeur

MANSA dispose dans **MANSA Control -> Marketing & Growth** d’un workspace transverse pilotant : `Brand`, `Content`, `Social`, `Campaigns`, `CRM/Lifecycle`, `Paid Acquisition`, `Partnerships`, `Creators/Affiliates`, `Promotions`, `MANSA Ads`, `Analytics/Attribution` et `Creative Studio`.

RBAC/ABAC, least privilege, scopes pays/produit/organisation et audit sont obligatoires. Une équipe Marketing ne reçoit aucun accès implicite aux données financières, KYC/KYB, documents d’identité ou données sensibles. Tout accès exceptionnel passe par un droit explicite, limité et audité.

Les fonctions avancées ne suppriment jamais les fonctions simples : un business peut garder un simple lien social ou exporter une affiche même si une API de publication existe.

## 2. Liens sociaux officiels MANSA

Le site public MANSA et les surfaces applicatives autorisées peuvent afficher les comptes officiels MANSA : Instagram, TikTok, Facebook, YouTube, LinkedIn, X et futurs réseaux.

Chaque `OfficialSocialLink` ou équivalent contient au minimum : `id`, `brandId`, `countryScope`, `network`, `url`, `nativeDeepLink` éventuel, `iconRef`, `displayOrder`, `visibility`, `startsAt`, `endsAt`, `status`, `locale`, `verifiedOwnership` et audit.

Le clic tente l’application native via deep/universal link lorsque réellement supporté, sinon le navigateur. Les URLs, ordre, icônes, pays/marque locale, dates et ON/OFF sont administrables dans MANSA Control sans hardcode mobile/web.

Aucun compte n’est présenté comme officiel ou vérifié sans preuve de propriété validée.

## 3. Liens sociaux des business dans MANSA Hub

Chaque organisation éligible peut gérer depuis MANSA Pro ses liens publics : Instagram, TikTok, Facebook, YouTube, WhatsApp, site web et futurs réseaux/liens enregistrés par capability.

Chaque lien est indépendamment visible/masqué. Hub affiche uniquement les liens publiés et autorisés pour le pays, le plan et le type de business.

Le modèle générique supporte `network`, `url`, `displayLabel`, `visibility`, `ownershipStatus`, `verificationMethod`, `verifiedAt`, `revokedAt`, `countryScope`, `lastCheckedAt`, `moderationStatus` et audit.

## 4. Vérification de propriété et anti-usurpation

Statuts minimaux : `UNVERIFIED`, `VERIFIED`, `REJECTED`, `REVOKED` ou équivalents.

Méthodes selon capacités réelles : OAuth officiel, challenge/code, domaine/DNS/site, fichier/meta ou validation manuelle documentée. MANSA ne simule jamais une vérification de plateforme externe.

Exigences : anti-usurpation, détection de domaines trompeurs/phishing, signalement, modération, révocation, re-vérification périodique si nécessaire, historique et maker-checker pour les comptes MANSA officiels.

Un badge `Vérifié` de propriété ne doit jamais être dérivé d’un simple champ saisi par le business.

## 5. Analytics des clics sortants

MANSA peut mesurer les clics Hub/site/app -> réseau/site/WhatsApp avec minimisation et respect de la privacy.

Événement conceptuel : `outbound_link.clicked` avec `tenantId`, `entityId`, `linkId`, `network`, `surface`, `campaignId` éventuel, `timestamp`, `country`, `session pseudonymisée` si autorisée et signaux anti-bot minimaux.

Le business voit dans MANSA Pro des statistiques agrégées par lien, réseau, surface, période et campagne.

MANSA ne prétend jamais connaître ce qui s’est passé après la sortie vers un réseau externe sans retour autorisé par API/contrat/consentement. `clic sortant` n’est pas `vente attribuée`.

## 6. Social Connector Engine

Les intégrations sociales utilisent une abstraction provider unique : `SocialConnector` ou équivalent.

Réseaux préparés : Meta/Instagram/Facebook, TikTok, YouTube, LinkedIn, X, Google Business Profile, WhatsApp Business et futurs providers, **uniquement selon API officielle et autorisations réellement disponibles**.

Chaque provider expose une Capability Matrix versionnée : texte, image, vidéo, Reel/Short, Story, scheduling, edit/delete, analytics, comments, mentions, inbox, webhooks, etc.

Une capacité non supportée est masquée/désactivée ou bascule vers `EXPORT`, `SHARE_SHEET`, `DEEPLINK` ou workflow manuel explicite. Elle n’est jamais simulée comme réussie.

Tokens et credentials : coffre à secrets, chiffrement, scopes minimaux, rotation/révocation, séparation des environnements, health, rate limits, retries, webhooks signés lorsque disponibles, circuit breaker et audit.

Aucun provider n’est marqué `AVAILABLE` en Production sans credentials, scopes, tests, contrat/conditions et capability active.

## 7. Publication organique

MANSA et les professionnels peuvent préparer puis publier sur leurs **propres comptes** connectés lorsque l’API du réseau l’autorise.

Cycle : `DRAFT -> REVIEW optional -> APPROVED -> SCHEDULED -> PUBLISHING -> PUBLISHED | PARTIAL | FAILED | CANCELLED`.

Publication organique != publicité payante. Publier vers ses propres comptes/followers ne crée pas de budget média par défaut.

Les coûts techniques externes éventuels restent séparés du budget publicitaire. Entitlement/Pricing décide si l’outil MANSA est Free, inclus, quota, add-on, usage-based ou contrat ; rien n’est codé en dur.

Prévoir calendrier éditorial, brouillons, duplications, multi-réseaux, fuseaux horaires, localisation, approbation, retry idempotent, aperçu, erreurs provider explicites et journal de publication.

## 8. Creative Studio transverse

Creative Studio est partagé par MANSA Control et MANSA Pro ; il réutilise Brand Kit, catalogue, produits/services, prix, horaires, photos, promotions, QR et assets déjà présents.

Capacités : modèles post/story/reel/affiche/bannière/QR, redimensionnement par canal, sous-titres, traduction/localisation, exports, variantes, safe zones, preview et adaptation faible bande passante.

L’IA éventuelle pour texte/créatif utilise le AI Provider Engine central : validation humaine, quotas, coûts, privacy, provenance et policy. Aucun texte ou visuel IA n’est publié automatiquement sur un canal externe sans workflow autorisé.

Le business ne ressaisit pas inutilement les données existantes ; les templates référencent des données source versionnées et générent des dérivés.

Asset Library/DAM : droits d’usage, propriétaire, licence, expiry, territoire, alt text/accessibilité, hash/version, dérivés, copyright/takedown, modération, archivage et rétention.

## 9. Campaign Engine omnicanal

Une `Campaign` supporte : nom, objectif, audience, pays/zone, budget éventuel, dates, canaux, créatifs, CTA, deep link, landing page, promotion/coupon, QR, attribution, frequency cap, owner, approbateurs et statut.

Canaux possibles selon consent/capability : bannières app, site, push, in-app, social organique, social paid, email, SMS, WhatsApp Business, Hub, affiches/QR physiques et futurs canaux.

Une campagne peut orchestrer plusieurs canaux mais chaque exécution respecte le moteur autoritatif du canal : Notification Engine, Social Connector, Ads Engine, Hub Placement Engine, etc.

Budget média, budget incentive, coût provider et coût interne MANSA sont des concepts séparés.

## 10. CRM/Lifecycle business

Les audiences business utilisent uniquement des données que l’organisation peut légitimement traiter : clients consentants, nouveaux, inactifs, fidélité, anniversaires si légalement utilisables, segments d’achat pertinents et autres signaux autorisés.

Un paiement unique ne donne jamais automatiquement un consentement marketing.

Chaque audience conserve : finalité, base/consentement requis, source, date de calcul, règles, exclusions, fréquence, country policy et version.

Isolation tenant absolue : aucun business ne peut construire une audience à partir des données privées d’un autre business.

Transactionnel et marketing restent séparés ; une notification obligatoire de sécurité/paiement ne doit pas être bloquée par un opt-out marketing, et l’opt-out marketing ne doit pas être contourné en rebaptisant un message transactionnel.

## 11. Marketing Consent & Preference Engine

Consentement transversal par `channel + purpose + controller/tenant + country`.

Prévoir : opt-in/opt-out, preuve/version, timestamp, source, quiet hours si applicable, fréquence, listes d’exclusion, unsubscribe, suppression, préférences, changement de finalité, retrait de consentement, rétention et audit.

Les hard gates Legal/Privacy/Country ne sont pas contournables par un admin Marketing, une campagne ou un entitlement commercial.

Les listes d’exclusion sont appliquées au moment de l’envoi, pas seulement lors de la construction initiale de l’audience.

## 12. Fidélité, promotions et réactivation

Campaign Engine se connecte aux moteurs existants Loyalty/Rewards/Promotions/Coupons/Referral.

Support : coupons, fidélité, cashback/reward si autorisé, parrainage, réactivation, offres segmentées, expiration, limites, budget, financement MANSA ou partenaire et mesure de conversion réelle.

Anti-abus : coupon farming, multi-account, auto-référencement, cycles artificiels, remboursements post-récompense, duplications et botting.

Une promotion n’altère jamais rétroactivement le snapshot d’une transaction passée.

## 13. Creator / Affiliate Engine

Pour MANSA ou un business : liens, codes, QR et identifiants d’ambassadeur/créateur/campus/association/partenaire.

Attribution minimale : `affiliateId`, `campaignId`, `linkId/clickId`, `subId` éventuel, `conversionId/orderId`, attribution window, timestamps, source et statut.

Lifecycle économique conceptuel : `CLICKED -> CONVERSION_REPORTED -> PENDING -> VALIDATED -> PAYABLE -> PAID`, avec `REJECTED`, `REFUNDED`, `CLAWED_BACK`.

Commissions réelles passent par Pricing/Commission Engine puis Ledger/Settlement/Reconciliation selon nature du flux. Les remboursements/clawbacks suivent le contrat et ne sont jamais cachés.

## 14. Marketing physique et QR attribuables

Creative Studio peut générer QR boutique, QR paiement, affiche promo, sticker vitrine, flyer, QR événement, QR installation MANSA et autres supports.

Chaque QR/campagne a un identifiant stable signé/opaque et une destination sûre. Mesure possible : scan -> visite -> inscription/réservation/achat uniquement lorsque ces événements sont effectivement observables et légalement attribuables.

Protection : expiration optionnelle, domaines allowlistés, anti-phishing, redirects contrôlés, rate limits, détection bot, révocation et fallback.

## 15. MANSA Network Marketing et Follow System Hub

Les business peuvent publier organiquement dans leur présence MANSA/Hub et toucher followers/clients consentants selon préférences.

Les utilisateurs peuvent suivre commerces, artisans, restaurants, créateurs, marques, événements ou autres entités éligibles. Ils disposent de `follow`, `unfollow`, `mute`, préférences de fréquence et notifications.

Suivre une entité MANSA ne constitue pas un consentement automatique à l’email, SMS, WhatsApp ou autre canal externe.

Le feed et les promotions respectent fréquence, relevance, safety, blocages et anti-spam. Les avis et données factuelles ne changent jamais parce qu’un business paie.

## 16. MANSA Ads

Le socle publicitaire réutilise le moteur Publicité/Sponsoring existant et reste séparé de l’organique.

Support conceptuel : placements sponsorisés autorisés, objectifs, campagnes/ad groups/creatives, budgets, pacing, fréquence, CPM/CPC/CPA ou futurs modèles configurables, targeting prudent, brand safety, fraud detection, reporting, facturation, refunds/credits et kill switch.

Tout placement payé est clairement identifié `Sponsorisé` ou équivalent localisé.

Interdictions : ciblage basé sur données sensibles interdites, modification payante d’avis/ranking factuel, dark patterns, densité publicitaire excessive, camouflage d’une publicité comme résultat neutre.

MANSA Control peut imposer caps de densité, inventaire autorisé, segments interdits, pays, plans, budget max et arrêt d’urgence.

## 17. Paid Acquisition externe

Les campagnes sponsorisées sur réseaux externes utilisent leurs APIs/outils autorisés lorsque disponibles, ou un workflow d’export/deeplink explicite.

Le budget média appartient à la campagne paid et reste distinct des coûts MANSA. Les approbations de spend, plafonds, devise, taxes, account ownership, provider billing et anomaly alerts sont obligatoires selon seuil.

MANSA ne débite jamais silencieusement un budget publicitaire pour une publication organique.

## 18. Attribution Engine

Événements normalisés selon observabilité réelle : `impression`, `click`, `scan`, `deep_link_open`, `install`, `signup`, `kyc_step`, `activation`, `first_payment`, `booking`, `purchase`, `refund` et événements futurs autorisés.

Identifiants : UTM, deep-link ID, campaign ID, creative ID, placement ID, affiliate ID/sub ID et correlation ID.

Attribution windows configurables, déduplication, anti-bot, multi-touch éventuel, timezone, source priority, consent et retention.

Toujours distinguer :
- événement directement observé ;
- conversion reportée par provider ;
- conversion réconciliée ;
- corrélation ;
- attribution déterminée selon règle.

Pour réseaux externes, n’ingérer que les données autorisées par API/contrat/consentement.

## 19. Analytics & reporting

Dashboards MANSA Control : croissance, contenus, social, campagne, spend, CPA/CAC lorsque calculable, attribution, conversion, fraude, consent, opt-out, provider health, quotas, coûts et erreurs.

Dashboards MANSA Pro : clics sortants, followers Hub, performance posts lorsque données API disponibles, scans QR, campagnes, promotions, conversions et dépenses propres au tenant.

Aucune métrique externe n’est inventée lorsque le provider ne la fournit pas.

Privacy : agrégation, minimisation, seuils éventuels, rétention, séparation tenant et suppression/anonymisation selon politique.

## 20. Administrabilité MANSA Control

Tout ce qui est conçu comme configurable doit être pilotable sans nouvelle release lorsque le composant existe déjà :

- réseau/provider ;
- lien officiel ;
- publication organique ;
- capability par réseau ;
- analytics ;
- Creative Studio tools ;
- quotas ;
- nombre de comptes ;
- plan/add-on ;
- pays/segment/business ;
- campagnes ;
- placements ;
- prix/frais/commissions ;
- dates d’effet ;
- rollout/A-B test ;
- approbation maker-checker ;
- consent policy ;
- frequency caps ;
- spend caps ;
- kill switches.

La décision effective passe par `Capability + Entitlement + Pricing + Country + Legal/Privacy + Provider + RBAC/ABAC + Rollout`.

## 21. Data model conceptuel

Réutiliser les entités centrales existantes et ajouter seulement les concepts absents, par exemple :

`OfficialSocialLink`, `BusinessSocialLink`, `SocialAccountConnection`, `SocialProviderCapability`, `ContentDraft`, `SocialPublication`, `BrandKit`, `MediaAsset`, `Campaign`, `CampaignChannel`, `AudienceDefinition`, `MarketingConsent`, `ContactPreference`, `Follow`, `MutePreference`, `OutboundClickEvent`, `AttributionEvent`, `AffiliateLink`, `AffiliateConversion`, `AdCampaign`, `AdPlacement`, `Creative`, `PhysicalQrAsset`.

Tous les IDs publics sensibles sont opaques. Les événements sont versionnés et idempotents. Les secrets/tokens ne figurent jamais dans les modèles exposés aux clients.

## 22. Sécurité, modération et gouvernance contenu

Exigences : drafts, content approval workflow, calendrier, multi-brand/multi-country, localization, brand guidelines, DAM, media rights/expiry, copyright/takedown, moderation, comments/mentions/inbox uniquement si API autorisée, social listening limité aux données accessibles, crisis communications, link shortener contrôlé, domain safety, phishing protection, accessibility, faible bande passante, offline draft/export, retention, audit, observability/SLO, backups et provider fallback.

Un lien raccourci MANSA doit résoudre uniquement vers une destination allowlistée/validée selon contexte et conserver révocation + audit.

Les contenus retirés pour raison légale ou sécurité ne doivent pas être republiés automatiquement par un retry.

## 23. Resilience providers

Chaque connector supporte health, expiration token, rate limit, outage, retry/backoff, idempotence et erreurs catégorisées.

Si une API sociale tombe :
- les brouillons restent disponibles ;
- l’export/share peut rester utilisable ;
- aucune fausse publication réussie n’est affichée ;
- le système peut proposer retry/reconnexion ;
- les autres réseaux continuent indépendamment.

Un provider down n’arrête jamais les fonctions MANSA internes sans dépendance directe.

## 24. Critères d’acceptation obligatoires

1. Clic réseau MANSA depuis site/app -> bon profil, app native si possible, navigateur sinon.
2. Changement URL/ordre/visibilité depuis Control -> effet sans release lorsque la surface existe.
3. Business ajoute Instagram/site/WhatsApp dans Pro -> Hub affiche uniquement les liens publiés.
4. Faux compte reste `UNVERIFIED`; aucune marque de vérification sans preuve.
5. Vérification réussie puis révocation -> Hub reflète le nouveau statut.
6. Clic sortant -> analytics Pro agrégée sans prétendre connaître l’activité externe.
7. Publication organique -> aucun budget média créé automatiquement.
8. API ne supporte pas Story -> fonction masquée ou fallback export/share, jamais faux succès.
9. Token expiré -> reconnexion/retry contrôlé ; secrets non exposés.
10. Publication multi-réseaux -> résultat par provider, `PARTIAL` possible.
11. Campagne MANSA omnicanale -> chaque canal passe par son moteur autoritatif.
12. QR physique -> scan corrélé à la campagne ; conversion seulement si réellement observable.
13. Opt-out marketing -> exclusion lors de l’envoi ; transactionnel critique reste séparé.
14. Follower Hub mute -> réduction/arrêt des notifications selon préférence.
15. Placement payé -> label `Sponsorisé` visible.
16. Free/Pro/Custom entitlement modifié dans Control -> capacité effective recalculée sans hardcode.
17. Quota atteint -> blocage propre sans perte de brouillon.
18. Paid media -> budget séparé de l’organique et des coûts provider.
19. Affiliate conversion remboursée -> commission annulée/clawback selon contrat et réconciliation.
20. Marketing RBAC -> impossible de lire KYC/finance sans droit spécifique.
21. Provider down -> fonctions des autres providers et exports continuent.
22. Réseau faible -> drafts/export/preview dégradent proprement.
23. Isolation tenant -> aucun business ne voit audiences, tokens, analytics ou assets d’un autre.
24. Consentement retiré -> nouvelles activations marketing interdites selon policy.
25. Lien phishing/domaine compromis -> désactivation et audit.
26. Duplicate webhook/callback -> traitement idempotent, aucune double conversion/commission.
27. Campaign budget cap -> spend supplémentaire bloqué/alerté selon policy.
28. Paid placement ne modifie jamais avis, note ou vérité des données.

## 25. Règles de non-régression

- Ne jamais supprimer un simple lien public parce qu’un connecteur OAuth existe.
- Ne jamais supprimer export/share parce qu’une publication API existe.
- Ne jamais transformer follower Hub en consentement externe automatique.
- Ne jamais présenter une métrique externe non disponible comme connue.
- Ne jamais marquer un compte `VERIFIED` sans preuve.
- Ne jamais fusionner budget média, coûts techniques, promotions et commissions.
- Ne jamais contourner Privacy/Legal/Country par entitlement ou action Marketing.
- Ne jamais déclarer un provider/API/partenariat disponible sans preuve technique et contractuelle.

## 26. Références canoniques à réutiliser

Ce contrat doit être implémenté en cohérence avec les documents existants relatifs à : MANSA Pro/Commerce, MANSA Hub/Annuaire, Site public, MANSA Control, Notifications/Communications, Loyalty/Rewards/Promotions, Parrainage/Affiliation, Publicité/Sponsoring, Analytics/BI, Pricing/Commission, Data Privacy/Consent, Intégrations/API/Webhooks, Feature Flags/Capabilities, Brand/Design System et Observabilité/Resilience.

En cas de divergence, les hard gates Security/Privacy/Legal/Compliance/Country et les sources de vérité financières existantes restent prioritaires.