# 48.4 — MANSA Web Browser Discovery, PWA Metadata & App Association

## 1. Statut

Ce document complète obligatoirement les documents Web MANSA `48`, `48.1`, `48.2`, `48.3` ainsi que MANSA Control `49`. Il ne remplace ni n’affaiblit aucune exigence existante.

Objectif : formaliser les artefacts publics de découverte navigateur, d’installation, de prévisualisation sociale, d’association Website↔iOS↔Android et de gouvernance de ces métadonnées, afin que le Web MANSA reste cohérent, multi-pays, multi-langues, administrable, versionné et sûr.

Règle absolue : aucune logique de sécurité intrusive fondée sur localisation, Wi‑Fi ou réseau de confiance ne doit être ajoutée. Les artefacts décrits ici servent à la découverte, l’expérience et l’ouverture contrôlée de routes, jamais à modifier silencieusement une politique financière ou de sécurité utilisateur.

---

## 2. Artefacts obligatoires

Le Web public doit gérer explicitement, selon les plateformes réellement supportées :

- `favicon.ico` ;
- icônes navigateur multi-tailles ;
- Apple touch icons ;
- `site.webmanifest` / Web App Manifest ;
- nom court et nom complet ;
- `theme_color` et `background_color` cohérents avec le Design System ;
- icônes maskable lorsque pertinentes ;
- Open Graph images ;
- social preview images ;
- Twitter/X card metadata lorsque pertinente ;
- canonical ;
- hreflang ;
- robots metadata ;
- sitemap index et sitemaps spécialisés ;
- structured data JSON-LD appropriée ;
- Apple App Site Association pour Universal Links ;
- Digital Asset Links Android pour App Links.

Aucun artefact public ne doit référencer MANSA Control, une URL privée, un environnement staging/preview ou un secret.

---

## 3. Web App Manifest

Le manifest doit être généré à partir d’une configuration contrôlée et validée.

Modèle conceptuel :

```text
WebManifestConfig
- id
- countryCode?
- languageCode?
- name
- shortName
- description
- startUrl
- scope
- displayMode
- orientation?
- themeColor
- backgroundColor
- iconAssetIds[]
- screenshotAssetIds[]
- relatedApplicationIds[]
- preferRelatedApplications
- version
- status
- effectiveFrom
- effectiveUntil?
```

Les valeurs sensibles comme `startUrl`, `scope` et associations d’applications doivent être allowlistées par le code. MANSA Control ne peut pas publier une URL arbitraire ou détourner le manifest vers un domaine tiers non approuvé.

---

## 4. Favicon, icônes et assets de marque

Les favicons et icônes appartiennent au registre `Brand Governance`.

Chaque asset possède :

- identifiant stable ;
- version ;
- format ;
- dimensions ;
- checksum ;
- propriétaire ;
- droits/licence ;
- usages autorisés ;
- pays/campagnes autorisés si nécessaire ;
- statut `DRAFT`, `REVIEW`, `APPROVED`, `PUBLISHED`, `RETIRED` ;
- date d’effet ;
- fallback officiel.

Une campagne ne doit jamais remplacer silencieusement l’identité officielle du navigateur sans approbation de marque.

---

## 5. Social previews

MANSA Control doit pouvoir gérer une preview sociale par :

- page ;
- produit ;
- pays ;
- langue ;
- campagne ;
- type de réseau si réellement nécessaire.

Modèle :

```text
WebSocialPreview
- id
- pageId
- countryCode
- languageCode
- title
- description
- imageAssetId
- imageAlt
- canonicalUrl
- status
- version
- approvedBy?
- publishedAt?
```

Les previews doivent refléter la capacité réellement disponible. Interdiction d’utiliser une preview pour annoncer une carte, un crédit, un partenaire, un rendement, un pays ou une fonctionnalité non effectivement ouverte/annoncée.

---

## 6. Sitemap et robots

Prévoir :

```text
/sitemap.xml
/sitemaps/pages-{country}-{language}.xml
/sitemaps/help-{country}-{language}.xml
/sitemaps/developers.xml
/sitemaps/news-or-editorial.xml   # seulement si cette surface existe réellement
/robots.txt
```

Règles :

- seulement les versions `PUBLISHED` et indexables ;
- exclusion systématique de MANSA Control, preview, staging, pages internes et routes authentifiées privées ;
- retrait rapide d’une URL `RETIRED` ou passée en `noindex` ;
- canonical cohérent ;
- hreflang symétrique ;
- aucune URL cassée ou redirection en boucle ;
- sitemap régénéré/incrémenté à chaque publication pertinente ;
- monitoring des erreurs de génération et de propagation.

---

## 7. Structured Data

Le JSON-LD doit être limité aux schémas appropriés au contenu réel, par exemple :

- `Organization` ;
- `WebSite` ;
- `WebPage` ;
- `BreadcrumbList` ;
- `FAQPage` lorsque les conditions d’usage sont satisfaites ;
- `Article`/`TechArticle` pour Help/Developers lorsque pertinent ;
- `SoftwareApplication` uniquement pour une application réellement distribuée ;
- `ContactPoint` lorsque les coordonnées sont publiques et maintenues.

Les structured data ne doivent jamais inventer note, avis, prix, disponibilité, partenaire, couverture pays ou statut réglementaire.

---

## 8. Universal Links et App Links

Les associations Website↔iOS↔Android doivent être versionnées et auditées.

Modèle conceptuel :

```text
AppAssociation
- id
- platform
- appId
- teamId?
- packageName?
- certificateFingerprints[]
- domain
- allowedPathPatterns[]
- deniedPathPatterns[]
- environment
- status
- version
- effectiveFrom
- effectiveUntil?
```

Règles :

- allowlist explicite de routes ;
- pas de wildcard dangereuse par défaut ;
- aucun secret/token permanent dans URL ;
- pas d’open redirect ;
- fallback web lisible ;
- fallback store seulement vers une URL officielle ;
- compatibilité avec anciennes versions d’app encore supportées ;
- séparation stricte test/production ;
- validation automatisée Apple/Android avant publication.

---

## 9. MANSA Control — Browser & App Discovery

Ajouter dans `Web Content & SEO Manager` une vue `Browser & App Discovery` permettant de gérer :

- favicon et icônes ;
- manifest ;
- social previews ;
- canonical/hreflang ;
- robots/indexation ;
- sitemaps ;
- structured data ;
- Universal Links ;
- App Links ;
- liens officiels App Store/Google Play ;
- diagnostics de validation ;
- versions actives ;
- prochaine version planifiée ;
- rollback vers dernière version saine.

L’Admin choisit uniquement des assets/configurations approuvés ; il ne peut injecter ni JavaScript, ni HTML arbitraire, ni JSON-LD libre non validé par schéma.

---

## 10. Workflow et gouvernance

Workflow canonique :

```text
DRAFT -> REVIEW -> APPROVED -> SCHEDULED? -> PUBLISHED -> RETIRED
```

Changements nécessitant potentiellement maker-checker :

- domaine principal ;
- App Store/Play Store link ;
- AASA ;
- Android Asset Links ;
- canonical global ;
- robots global ;
- sitemap root ;
- changement majeur de structured data ;
- favicon/logo corporate ;
- manifest production.

Audit immuable : auteur, diff, reviewer, approbateur, raison, version, date d’effet, résultat de validation et rollback éventuel.

---

## 11. API et événements

APIs internes conceptuelles :

```text
GET  /web/discovery/manifest
GET  /web/discovery/social-preview/:pageKey
GET  /web/discovery/app-association/:platform
GET  /web/discovery/sitemap-status
POST /admin/web/discovery/validate
POST /admin/web/discovery/publish
POST /admin/web/discovery/rollback
```

Événements :

```text
web.discovery.version.created
web.discovery.validation.failed
web.discovery.published
web.discovery.rolled_back
web.manifest.published
web.social_preview.published
web.sitemap.generated
web.sitemap.generation_failed
web.app_association.validation_failed
web.app_association.published
```

Chaque événement possède version de schéma, correlation ID et référence de version publiée.

---

## 12. Sécurité et privacy

Prévoir :

- validation stricte des domaines ;
- allowlist des URL de store ;
- validation MIME/dimensions/checksum des assets ;
- sanitization des metadata ;
- validation JSON-LD par schéma ;
- aucune donnée personnelle dans manifest, sitemap ou fichiers d’association ;
- aucune URL signée sensible dans sitemap/social preview ;
- CSP et politiques existantes inchangées ;
- séparation public/Admin ;
- journalisation sans secret.

---

## 13. Performance et cache

Les artefacts de découverte doivent être petits, cacheables et résilients.

Prévoir :

- compression ;
- cache CDN ;
- ETag/checksum ;
- invalidation ciblée ;
- fallback vers dernière version saine ;
- temps de propagation mesuré ;
- aucun manifest/icône lourd bloquant le rendu ;
- génération de social previews asynchrone lorsque nécessaire.

---

## 14. Observabilité

Mesures minimum :

- génération sitemap success/failure ;
- âge de la version sitemap ;
- erreurs robots/canonical/hreflang ;
- manifest fetch errors ;
- AASA fetch/validation errors ;
- Asset Links fetch/validation errors ;
- broken store links ;
- preview image failures ;
- structured data validation errors ;
- version active par pays/langue ;
- propagation CDN.

Alertes sur artefact absent, version incohérente, association d’app cassée ou domaine invalide.

---

## 15. Tests obligatoires

### Fonctionnels

- favicon présent ;
- manifest valide ;
- icônes correctes ;
- preview sociale correcte par langue/pays ;
- canonical stable ;
- hreflang symétrique ;
- sitemap contient uniquement URLs publiées ;
- MANSA Control absent des sitemaps ;
- robots bloque les surfaces non publiques ;
- structured data valide ;
- Universal Link ouvre l’app attendue ;
- App Link ouvre l’app attendue ;
- fallback web/store ;
- ancienne version app supportée ;
- staging non indexable.

### Sécurité

- open redirect impossible ;
- domaine tiers non allowlisté refusé ;
- JSON-LD arbitraire refusé ;
- script/HTML injecté refusé ;
- secret dans URL refusé ;
- cross-tenant publication refusée ;
- RBAC/ABAC appliqué ;
- maker-checker appliqué quand requis.

### Résilience

- CDN partiellement propagé ;
- sitemap generation failure ;
- asset manquant ;
- store indisponible ;
- association Apple/Android invalide ;
- rollback dernière version saine.

---

## 16. Critères d’acceptation

Le bloc est accepté lorsque :

1. favicon, manifest, icônes et metadata sociales sont explicitement versionnés et gouvernés ;
2. sitemap/robots/canonical/hreflang excluent réellement toute surface interne ;
3. Universal Links et App Links sont validés sur domaines officiels et disposent de fallbacks sûrs ;
4. aucune configuration de découverte ne permet une injection de code ou une redirection arbitraire ;
5. les assets utilisent Brand Governance et des droits vérifiés ;
6. chaque changement sensible est previewable, audité, rollbackable et maker-checker selon politique ;
7. les mêmes règles multi-pays/multi-langues et capability checks que le reste du Web sont respectées ;
8. les erreurs et propagations sont observables ;
9. le système reste performant et fonctionnel sans WebGL/motion ;
10. aucun mécanisme de localisation/Wi‑Fi de confiance n’est ajouté.
