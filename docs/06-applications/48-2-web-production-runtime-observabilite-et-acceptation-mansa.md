# 48.2 — MANSA Web Production Runtime, observabilité et contrat d’acceptation

## 1. Statut

Ce document complète obligatoirement :

- `48-site-web-officiel-mansa-vitrine-produits-confiance-chiffres-partenaires-recrutement-et-conversion.md` ;
- `48-1-web-experience-cms-seo-motion-canonique-mansa.md` ;
- `49-portail-admin-web-mansa-super-admin-operations-conformite-finance-securite-configuration-et-gouvernance.md`.

Il ne remplace aucun contenu valide existant. Il formalise la partie **runtime de production, propagation, observabilité, qualité, sécurité et critères d’acceptation** du Web public MANSA.

Règle absolue : ne jamais réintroduire de mécanismes de sécurité intrusifs basés sur localisation, Wi-Fi ou réseau de confiance. Une éventuelle localisation de contenu ne sert qu’à proposer une variante éditoriale/pays et ne modifie jamais automatiquement des limites financières ou un niveau de sécurité utilisateur.

---

## 2. Architecture runtime

Stack cible du Web public :

```text
Next.js App Router
TypeScript
Tailwind CSS
GSAP + ScrollTrigger
Framer Motion
Three.js/WebGL uniquement lorsque pertinent
Lottie pour animations vectorielles légères
```

Les composants marketing et éditoriaux sont codés et validés dans le Design System. MANSA Control ne publie que des **configurations et contenus sûrs**, jamais du JavaScript arbitraire, shader arbitraire, HTML actif non contrôlé ou CSS pouvant casser la sécurité/accessibilité.

Les pages publiques doivent supporter :

- SSR/SSG/ISR ou rendu dynamique selon le besoin réel ;
- cache CDN ;
- invalidation ciblée à la publication ;
- fallback sur dernière version publiée saine ;
- gestion d’erreur contrôlée ;
- comportement déterministe si le CMS ou le service de configuration est temporairement indisponible.

---

## 3. Modèles runtime complémentaires

```text
WebPublicationSnapshot
- id
- websitePageVersionId
- navigationVersionId
- footerVersionId
- campaignVersionIds[]
- seoVersionId
- countryCode
- languageCode
- publishedAt
- publishedBy
- approvedBy?
- checksum
- status

WebRuntimeConfig
- id
- environment
- countryCode
- languageCode
- capabilityProfileId
- experiencePresetId
- motionIntensity
- reducedMotionPolicy
- lowEndDevicePolicy
- assetManifestVersion
- configVersion
- effectiveFrom
- effectiveUntil?

WebPerformanceBudget
- routePattern
- deviceTier
- maxLcpMs
- maxInpMs
- maxCls
- maxJsKb
- maxCssKb
- maxHeroMediaKb
- maxWebglInitMs?
- maxThirdPartyKb
- status

WebExperiment
- id
- key
- status
- hypothesis
- audience
- countryScopes[]
- languageScopes[]
- variants[]
- allocation
- startAt
- endAt
- metricIds[]
- guardrailMetricIds[]
- owner
- approvedBy?

WebRuntimeEvent
- id
- eventType
- pageId?
- campaignId?
- version
- countryCode
- languageCode
- deviceTier
- networkTier?
- timestamp
- correlationId
```

Aucune donnée financière personnelle ou identifiant sensible ne doit être placé dans des événements analytics publics si ce n’est pas strictement nécessaire et autorisé.

---

## 4. États de publication et propagation

Cycle éditorial canonique :

```text
DRAFT -> REVIEW -> APPROVED -> SCHEDULED? -> PUBLISHED -> RETIRED
```

États runtime complémentaires :

```text
PUBLISHING
PROPAGATING
ACTIVE
PARTIALLY_PROPAGATED
DEGRADED
ROLLBACK_PENDING
ROLLED_BACK
FAILED
```

Chaque publication doit produire une version immutable. Une modification future crée une nouvelle version prospective.

La console MANSA Control affiche :

- version demandée ;
- version active ;
- régions/CDN propagées ;
- erreurs ;
- temps de propagation ;
- fallback utilisé ;
- possibilité de rollback vers dernière version saine.

---

## 5. API et événements

APIs internes conceptuelles :

```text
GET  /web/runtime-config
GET  /web/pages/:slug
GET  /web/navigation
GET  /web/footer
GET  /web/campaigns/active
GET  /web/search
GET  /web/help/search
POST /admin/web/pages/:id/publish
POST /admin/web/campaigns/:id/publish
POST /admin/web/publications/:id/rollback
POST /admin/web/preview-token
```

Événements :

```text
web.page.created
web.page.versioned
web.page.approved
web.page.published
web.page.retired
web.campaign.published
web.campaign.paused
web.campaign.expired
web.runtime.propagation.started
web.runtime.propagation.completed
web.runtime.propagation.failed
web.runtime.rollback.started
web.runtime.rollback.completed
web.asset.invalid
web.seo.validation.failed
web.deep_link.validation.failed
web.performance.budget.exceeded
web.cwv.degraded
```

Tous les événements doivent avoir schéma versionné, identifiant stable et correlation ID.

---

## 6. SEO de production

Avant publication d’une page indexable, valider automatiquement lorsque applicable :

- title ;
- meta description ;
- canonical ;
- hreflang ;
- Open Graph ;
- social preview ;
- breadcrumb ;
- structured data appropriée ;
- robots policy ;
- inclusion sitemap ;
- langue ;
- pays ;
- intention SEO ;
- absence de duplicate canonical ;
- absence de lien vers MANSA Control ou surface interne.

Prévoir :

- sitemap index par langue/pays/type ;
- sitemap actualités/aide si nécessaire ;
- robots public distinct des surfaces internes ;
- `noindex` explicite pour preview, staging, Control et pages internes ;
- contrôle de redirections en boucle ;
- contrôle canonical/hreflang incohérent ;
- validation JSON-LD avant publication.

---

## 7. Universal Links, App Links et deep links

Association Website ↔ iOS ↔ Android :

- fichier Apple App Site Association ;
- Digital Asset Links Android ;
- routes allowlistées ;
- fallback web ;
- fallback store lorsque pertinent ;
- validation automatisée des domaines ;
- aucune redirection ouverte ;
- pas de token ou donnée sensible dans l’URL ;
- signature/expiration pour liens sensibles lorsque nécessaire ;
- environnement test séparé de production.

Un changement de route profonde doit être compatible avec les versions d’app encore supportées ou posséder un fallback stable.

---

## 8. Performance et Core Web Vitals

Le Web MANSA doit suivre explicitement les Core Web Vitals et des budgets techniques par route et device tier.

Mesures minimum :

- LCP ;
- INP ;
- CLS ;
- TTFB ;
- taille JS ;
- taille CSS ;
- poids média hero ;
- temps d’initialisation WebGL ;
- erreurs JS ;
- erreurs asset/CDN ;
- taux de fallback 2D ;
- taux d’activation reduced-motion ;
- taux de rendu dégradé low-end.

Le monitoring RUM doit être privacy-safe et minimiser les données. Les métriques ne doivent pas contenir de PAN, données KYC, contenu libre sensible ou identifiants financiers inutiles.

Budgets à définir par l’équipe avant production et versionner dans MANSA Control/observabilité. Une campagne ou animation ne doit pas pouvoir ignorer silencieusement ces budgets.

---

## 9. Réduction automatique de complexité

Le runtime peut choisir un niveau d’expérience selon :

- puissance appareil estimée localement ;
- disponibilité WebGL ;
- mémoire/CPU exposées de manière standard et non intrusive ;
- `prefers-reduced-motion` ;
- préférences d’accessibilité ;
- qualité réseau générique lorsque disponible ;
- erreurs répétées de rendu.

Ce mécanisme sert uniquement à **optimiser l’expérience**. Il ne crée jamais un profil de sécurité, ne change pas les limites financières, ne décide pas d’une éligibilité produit et ne construit pas une surveillance géographique.

Niveaux suggérés :

```text
FULL
BALANCED
LIGHT
STATIC
```

Chaque composant premium possède un fallback cohérent dans les quatre niveaux lorsque pertinent.

---

## 10. Reduced motion et accessibilité

La variante reduced-motion n’est pas un simple `animation-duration: 0`.

Elle doit préserver :

- hiérarchie ;
- progression narrative ;
- compréhension ;
- feedback ;
- navigation ;
- contrôle manuel.

Exemples :

- object morph -> crossfade lisible ;
- route draw -> route statique progressive ;
- parallax -> empilement fixe ;
- card spin -> carte statique avec changement contrôlé ;
- scroll-driven video -> poster + CTA lecture manuel.

Tester clavier, lecteur d’écran, focus, zoom, contraste, textes agrandis, dark/light, images bloquées et absence WebGL.

---

## 11. RUM, analytics et heatmaps

Outils analytics/funnel/heatmaps possibles uniquement avec gouvernance privacy.

Interdictions :

- enregistrement de champs identité ;
- enregistrement de champs financiers ;
- replay d’informations privées ;
- masquage insuffisant ;
- corrélation avec données sensibles sans base légitime ;
- heatmap sur formulaire KYC/paiement/authentification sensible.

Les analytics web doivent utiliser des identifiants fonctionnels stables (`pageKey`, `campaignKey`, `componentKey`, `version`) et non les textes affichés afin de conserver la continuité après renommage.

A/B testing :

- hypothèse documentée ;
- population et durée ;
- métrique primaire ;
- garde-fous ;
- pays/langue ;
- variante de contrôle ;
- possibilité d’arrêt anticipé ;
- audit ;
- aucune expérience trompeuse sur frais, consentement, sécurité ou produit réglementé.

---

## 12. Live / real-time web

Une donnée live publique doit avoir :

- source identifiée ;
- fraîcheur ;
- timestamp ;
- qualité ;
- règle d’agrégation ;
- seuil minimal d’anonymisation ;
- fallback statique ;
- message de dégradation.

Exemples autorisés si validés :

- disponibilité service ;
- compteurs agrégés ;
- nombre de zones actives ;
- couverture géographique agrégée ;
- état d’incident ;
- activité agrégée non identifiable.

Aucune carte publique ne montre l’activité d’un utilisateur individuel.

---

## 13. Brand Governance et assets

Chaque asset public possède :

- identifiant ;
- propriétaire ;
- licence/droit ;
- provenance ;
- pays autorisés ;
- campagnes autorisées ;
- version ;
- checksum ;
- date d’expiration si nécessaire ;
- statut APPROVED/RETIRED.

Une marque tierce ne peut être publiée sans droit vérifié. Les campagnes utilisent les assets du registre officiel.

Le digital museum/histoire MANSA est une capacité future séparée du parcours produit principal et doit réutiliser la Corporate Memory sans transformer le site transactionnel en musée.

---

## 14. Permissions MANSA Control

Exemples conceptuels :

```text
WEB_VIEWER
WEB_EDITOR
WEB_SEO_EDITOR
WEB_CAMPAIGN_EDITOR
WEB_MEDIA_MANAGER
WEB_TRANSLATION_EDITOR
WEB_APPROVER
WEB_PUBLISHER
WEB_ROLLBACK_OPERATOR
WEB_ANALYTICS_VIEWER
WEB_BRAND_APPROVER
```

Les permissions doivent être scopées par pays/langue/surface/campagne lorsque nécessaire.

Changements sensibles :

- page légale ;
- pricing public ;
- page partenaire réglementé ;
- campagne nationale ;
- redirect global ;
- changement domaine/store link ;
- publication de marque tierce ;
- emergency banner.

Ils peuvent exiger maker-checker, justification et step-up authentication selon politique.

---

## 15. Preview sécurisé

La preview :

- utilise token court ;
- n’est pas indexable ;
- n’est pas publiquement devinable ;
- peut être révoquée ;
- affiche version/pays/langue ;
- simule device tiers ;
- simule reduced-motion ;
- simule réseau faible ;
- simule capability indisponible ;
- ne donne jamais accès à MANSA Control au visiteur.

---

## 16. Erreurs et fallbacks

Cas minimum :

```text
CMS_UNAVAILABLE
CONFIG_UNAVAILABLE
ASSET_NOT_FOUND
VIDEO_FAILED
WEBGL_UNAVAILABLE
SEARCH_UNAVAILABLE
LIVE_DATA_STALE
DEEP_LINK_UNSUPPORTED
COUNTRY_NOT_AVAILABLE
PRODUCT_NOT_AVAILABLE
SEO_CONFIG_INVALID
PREVIEW_EXPIRED
CAMPAIGN_EXPIRED
```

Règles :

- conserver navigation ;
- conserver CTA alternatif sûr ;
- ne jamais bloquer tout le site pour un asset décoratif ;
- désactiver localement l’effet fautif ;
- fallback 2D/statique ;
- journaliser sans PII inutile ;
- afficher un message humain si l’information est utile au visiteur.

---

## 17. Sécurité web

Prévoir :

- CSP stricte ;
- headers sécurité ;
- HSTS ;
- protection XSS ;
- validation/sanitization CMS ;
- allowlist domaines médias ;
- anti-open-redirect ;
- CSRF sur surfaces authentifiées ;
- cookies sécurisés ;
- secret-free client bundles ;
- séparation public/Admin ;
- aucune clé privée dans le frontend ;
- rate limits formulaires/recherche lorsque pertinent ;
- protection upload médias ;
- scan antivirus/fichier si pipeline le requiert ;
- audit publications.

Aucune surface interne comme MANSA Control ne doit être exposée dans sitemap, navigation publique ou indexation.

---

## 18. Tests obligatoires

### 18.1 Fonctionnels

- création page ;
- versioning ;
- traduction ;
- pays ;
- publication planifiée ;
- campagne ;
- pause ;
- expiration ;
- rollback ;
- preview ;
- redirect ;
- Universal Link ;
- App Link ;
- fallback web ;
- recherche ;
- Help Center ;
- Web Jini ;
- live data fallback.

### 18.2 Motion et rendu

- GSAP scenes ;
- ScrollTrigger refresh ;
- route draw ;
- object morph ;
- 3D carte/téléphone/TPE ;
- reduced-motion ;
- fallback sans WebGL ;
- low-end device ;
- orientation ;
- background tab ;
- retour arrière ;
- restauration scroll.

### 18.3 Performance

- Core Web Vitals ;
- bundle budget ;
- images ;
- vidéo ;
- CDN ;
- lazy loading ;
- dynamic import ;
- WebGL init ;
- mémoire ;
- longue session ;
- campagne lourde refusée/warned.

### 18.4 Accessibilité

- clavier ;
- focus ;
- screen reader ;
- contrastes ;
- zoom ;
- textes agrandis ;
- reduced-motion ;
- autoplay pause ;
- carrousel clavier ;
- alternative audio/vidéo.

### 18.5 Sécurité/privacy

- XSS CMS ;
- HTML interdit ;
- SVG malveillant ;
- open redirect ;
- preview leak ;
- sitemap interne ;
- analytics PII ;
- heatmap masking ;
- deep-link malveillant ;
- upload fichier ;
- permissions Admin ;
- maker-checker.

---

## 19. Critères d’acceptation production

Le lot Web n’est READY que si :

1. le site public est dynamique, multi-pays et multi-langues ;
2. pages, contenus, navigation, SEO, banners et campagnes sont administrables dans les limites sûres ;
3. les versions publiées sont immuables et rollbackables ;
4. MANSA Control n’est jamais indexé ;
5. Universal Links/App Links/deep links ont fallback et validation ;
6. Motion System possède reduced-motion et fallback 2D ;
7. le Mali est représenté nationalement et de façon équilibrée ;
8. les données territoriales/live sont agrégées et privacy-safe ;
9. RUM et Core Web Vitals sont instrumentés ;
10. budgets performance sont définis et monitorés ;
11. une campagne ne peut injecter du code arbitraire ;
12. Brand Governance empêche l’utilisation d’assets non autorisés ;
13. analytics/heatmaps respectent privacy et masquage ;
14. A/B testing ne peut manipuler frais, sécurité, consentements ou statut réglementaire ;
15. les erreurs asset/CMS/WebGL ne bloquent pas la navigation ;
16. le Web Jini reste borné et n’exécute pas silencieusement d’action financière ;
17. le site reste utilisable sur appareil modeste, faible réseau, sans WebGL et avec reduced-motion ;
18. les changements sensibles sont audités et approuvés selon politique ;
19. aucune capacité réglementée n’est présentée comme disponible si pays/partenaire/contrat ne le permettent pas ;
20. les tests fonctionnels, performance, accessibilité, sécurité et privacy passent avant go-live.

---

## 20. Checklist Codex / implémentation

Avant de considérer le Web implémenté, Codex doit vérifier :

- routes publiques ;
- schémas CMS ;
- modèles campagne ;
- versioning publication ;
- APIs runtime ;
- cache/invalidation ;
- deep links ;
- SEO metadata ;
- sitemap/robots ;
- Search/Knowledge Graph ;
- Help Center ;
- Web Jini ;
- Motion presets ;
- reduced-motion ;
- 3D fallback ;
- performance budgets ;
- RUM/Core Web Vitals ;
- privacy analytics ;
- Brand Governance ;
- permissions Admin ;
- preview sécurisé ;
- rollback ;
- tests E2E ;
- absence totale de sécurité intrusive basée sur localisation/Wi-Fi de confiance.
