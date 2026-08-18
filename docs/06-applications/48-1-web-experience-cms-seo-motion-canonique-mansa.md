# 48.1 — MANSA Web Experience Platform : CMS, SEO, Motion, storytelling, territoires et campagnes

## 1. Statut et relation avec les documents existants

Ce document est une **extension canonique obligatoire** du document `48-site-web-officiel-mansa-vitrine-produits-confiance-chiffres-partenaires-recrutement-et-conversion.md` et du document `49-portail-admin-web-mansa-super-admin-operations-conformite-finance-securite-configuration-et-gouvernance.md`.

Il ne remplace ni n’affaiblit les exigences existantes. En cas de différence de niveau de détail, la règle la plus protectrice, la plus explicite et la plus récente s’applique sans supprimer l’historique.

Objectif : transformer le site public MANSA d’une simple vitrine en une **plateforme publique dynamique, multi-pays, multi-langues, administrable, premium, narrative, mesurable et résiliente**.

Aucune exigence de ce document ne doit réintroduire des mécanismes explicitement refusés ailleurs, notamment des profils de sécurité intrusifs fondés sur localisation ou Wi‑Fi de confiance.

---

# 2. Positionnement du Web public

Le Web MANSA doit être simultanément :

- vitrine institutionnelle ;
- catalogue de produits et services ;
- moteur d’acquisition ;
- centre de confiance ;
- centre d’aide indexable ;
- plateforme éditoriale ;
- portail d’entrée vers les applications ;
- surface de découverte des capacités disponibles par pays ;
- surface développeurs/API ;
- surface de campagnes ;
- surface de storytelling de marque ;
- surface de transparence tarifaire et réglementaire ;
- surface de recherche universelle.

Le Web public ne doit jamais exposer MANSA Control, des outils internes, des données privées, des secrets, des journaux internes ou des capacités non réellement disponibles.

---

# 3. Architecture de navigation publique

Navigation de premier niveau cible, configurable dans MANSA Control :

```text
Particuliers
MANSA Pro
MANSA Services
Agents
Développeurs/API
Sécurité
Aide
À propos
Connexion
```

Des entrées secondaires peuvent être activées selon pays/capabilities :

- Cartes ;
- Paiements ;
- Transferts ;
- Épargne/Objectifs ;
- Cagnottes ;
- Tontines ;
- Junior ;
- Pass ;
- Jini ;
- Jini Voice ;
- TPE/POS ;
- Checkout ;
- Open Banking ;
- Crédit ;
- Assurance ;
- Investissement ;
- Crypto ;
- Partenaires ;
- Tarification ;
- Statut ;
- Presse ;
- Carrières ;
- Legal Center.

Les menus doivent pouvoir utiliser des mega-menus sûrs et administrables, avec ciblage pays/langue/audience et fallback local si la configuration distante est indisponible.

---

# 4. Pages produits dédiées

Chaque capacité importante doit posséder une page dédiée ou un sous-parcours indexable lorsque cela a une valeur utilisateur/SEO réelle.

Une page produit comporte au minimum :

- proposition de valeur ;
- disponibilité réelle ;
- pays ;
- audiences ;
- fonctionnement ;
- captures ou démos réelles/validées ;
- frais ou lien vers tarification ;
- partenaire réglementé lorsque nécessaire ;
- sécurité ;
- FAQ ;
- CTA ;
- liens profonds vers l’application lorsque supportés ;
- metadata SEO ;
- structured data appropriée ;
- conditions légales pertinentes.

Aucune page ne doit laisser croire qu’une capacité réglementée est active simplement parce qu’elle existe dans le code ou la documentation.

---

# 5. Architecture multi-pays et pages territoriales

Le Web doit être conçu Mali-first mais multi-pays dès l’architecture.

Modèle conceptuel :

```text
WebsiteCountry
- id
- countryCode
- slug
- displayName
- defaultLanguage
- supportedLanguages[]
- currencies[]
- legalEntityId?
- capabilityProfileId
- pricingProfileId
- partnerProfileIds[]
- supportProfileId
- seoProfileId
- status
- launchDate?
- sunsetDate?
```

Une page pays/territoire ne peut être publiée que si le contenu est réel, utile et validé. Interdiction de générer massivement des pages locales pauvres uniquement pour le référencement.

Le choix manuel du pays doit toujours rester possible. Une détection réseau/géographique éventuelle ne sert qu’à suggérer une région de contenu et ne doit jamais déclencher un profil de sécurité ou modifier automatiquement des limites financières.

---

# 6. Représentation nationale du Mali

La représentation visuelle et narrative du Mali doit être nationale et équilibrée.

Inclure selon le contenu et les données réellement disponibles :

- Bamako ;
- Kayes ;
- Koulikoro ;
- Sikasso ;
- Ségou ;
- Mopti ;
- Gao ;
- Tombouctou ;
- Kidal ;
- Ménaka ;
- Taoudénit ;
- autres villes, villages et territoires pertinents.

Le Nord doit être explicitement présent, mais jamais utilisé comme unique symbole du Mali. Bamako ne doit pas non plus être la seule référence.

Règle narrative : une région n’est jamais un simple décor. Chaque scène doit correspondre à un usage réel : commerce, agriculture, éducation, transport, administration, famille, diaspora, PME, artisanat, technologie, service public, paiement, transfert, agent ou mobilité.

---

# 7. Carte narrative MANSA

Prévoir un composant `TerritoryStoryMap` capable de fonctionner en :

- 2D statique ;
- 2D interactive ;
- relief 3D léger ;
- mode reduced-motion ;
- mode réseau faible.

Couches possibles :

- villes ;
- régions ;
- fleuve Niger comme fil visuel abstrait lorsque pertinent ;
- routes ;
- rail ;
- air ;
- réseaux numériques ;
- zones de services disponibles ;
- agents/commerçants agrégés ;
- expansion internationale réellement ouverte/annoncée.

Les données publiques doivent être agrégées, privacy-safe, et ne jamais permettre d’inférer la localisation ou l’activité d’un utilisateur individuel.

---

# 8. Storytelling de marque

Le Web est la surface MANSA autorisée à porter la narration la plus immersive.

Le storytelling doit relier :

```text
héritage → commerce → circulation de valeur → confiance → modernité technologique → MANSA aujourd’hui → ambition future
```

Il ne doit pas copier Revolut, Qonto ou une identité concurrente.

L’or est un langage visuel dynamique et parcimonieux :

- reflets métalliques ;
- lumière ;
- halo ;
- gradients premium ;
- particules fines ;
- poussière dorée ;
- tracés lumineux ;
- lignes de flux ;
- transformation de matière.

Transitions narratives autorisées :

```text
sable → particules d’or → flux numérique → QR/carte/graphique/interface
route → ligne de données
marché → checkout
papier → service numérique
territoire → réseau
```

Aucun storytelling ne doit créer une promesse de richesse, de rendement, de souveraineté étatique ou une affiliation historique/gouvernementale inexistante.

---

# 9. MANSA Motion System pour le Web

Stack de référence :

```text
Next.js
TypeScript
Tailwind CSS
GSAP + ScrollTrigger
Framer Motion
Three.js/WebGL ciblé
Lottie ciblé
```

Rôles :

- GSAP/ScrollTrigger : scènes marketing, storytelling et scroll-driven transitions ;
- Framer Motion : transitions UI et micro-interactions ;
- Three.js/WebGL : uniquement quand une vraie 3D apporte de la valeur ;
- Lottie : petites animations vectorielles légères ;
- CSS : transitions simples et états de base.

Bibliothèque de signatures :

- `goldTrace` ;
- `flowLine` ;
- `mapPulse` ;
- `cardReveal` ;
- `ledgerFlow` ;
- `numberRise` ;
- `sectionMorph` ;
- `depthReveal` ;
- `glowSweep` ;
- `routeDraw` ;
- `particleTrail` ;
- `mapZoom` ;
- `parallaxDepth` ;
- `liquidTransition` ;
- `splitScreenTransition` ;
- `magneticHover` ;
- `animatedGradientMesh` ;
- `objectMorph` ;
- `appToReal` ;
- `realToApp`.

Chaque effet doit posséder :

- variante full ;
- variante compact ;
- variante reduced-motion ;
- variante low-end-device ;
- durée maximale ;
- budget CPU/GPU ;
- fallback statique/2D.

---

# 10. Scènes et démonstrations interactives

Prévoir des composants sûrs et réutilisables :

- scroll-driven app preview ;
- téléphone 3D léger ;
- carte MANSA 3D ;
- TPE 3D léger ;
- paiement animé ;
- QR validation demo ;
- flux utilisateur↔commerce↔TPE↔ledger ;
- avant/après interactif ;
- vidéo courte synchronisée au scroll ;
- day/night transition ;
- object morph téléphone→carte→TPE→QR→document→territoire.

Une démonstration ne doit jamais être confondue avec une transaction réelle. Le succès visuel d’un paiement ne peut pas être utilisé sur une surface connectée avant confirmation métier réelle.

---

# 11. Web Content & SEO Manager

MANSA Control doit fournir un module `Web Content & SEO Manager`.

Il gère :

- pages ;
- sections ;
- ordre ;
- titres ;
- textes ;
- images ;
- vidéos ;
- CTA ;
- navigation ;
- footer ;
- FAQ ;
- Help Center ;
- pays ;
- langues ;
- redirections ;
- store links ;
- metadata SEO ;
- Open Graph ;
- social previews ;
- canonical ;
- hreflang ;
- publication ;
- preview ;
- scheduling ;
- rollback ;
- versions.

Workflow :

```text
DRAFT → REVIEW → APPROVED → PUBLISHED → RETIRED
```

`SCHEDULED` peut être un état opérationnel intermédiaire associé à une version APPROVED.

Tout changement sensible doit être audité et peut nécessiter maker-checker.

---

# 12. Modèles CMS principaux

```text
WebsitePage
WebsitePageVersion
WebsiteSection
WebsiteSectionVersion
WebsiteNavigation
WebsiteNavigationItem
WebsiteFooter
WebsiteCountry
WebsiteLanguage
WebsiteLocalization
WebsiteMedia
WebsiteSeoMetadata
WebsiteSocialPreview
WebsiteRedirect
WebsiteStructuredDataConfig
WebsiteStoreLink
WebsitePublication
WebsiteApproval
WebsiteAudit
```

Une version publiée est immuable. Une modification crée une nouvelle version prospective.

---

# 13. Visual Experience & Campaign Manager

MANSA Control doit permettre de créer et piloter :

- hero ;
- bannières ;
- carrousels ;
- images/vidéos défilantes ;
- storytelling ;
- campagnes saisonnières ;
- landing pages ;
- lancements pays ;
- lancements partenaires ;
- événements ;
- universités/salons ;
- maintenance ;
- annonces urgentes.

Attributs minimum :

```text
Campaign
- id
- name
- type
- status
- audience
- countryScopes[]
- languageScopes[]
- segmentScopes[]
- planScopes[]
- surfaces[]
- startAt
- endAt
- presetId
- intensity
- autoplay
- duration
- transitionPreset
- ctas[]
- desktopVariant
- tabletVariant
- mobileVariant
- analyticsKey
- createdBy
- approvedBy?
- version
```

Le code définit les blocs sûrs. MANSA Control ne doit jamais permettre d’injecter arbitrairement JavaScript, shader, CSS dangereux ou HTML non contrôlé.

---

# 14. Blocs approuvés

Catalogue minimal :

- Animated Hero ;
- Promo Banner ;
- Horizontal Swipe Banner ;
- Full-screen Carousel ;
- Scroll Story ;
- Animated KPI ;
- Narrative Timeline ;
- Territory Map ;
- Gallery ;
- Video ;
- Product Spotlight ;
- Testimonial avec provenance ;
- Comparison ;
- CTA ;
- Emergency/Maintenance Banner ;
- Editorial Section ;
- Campaign Landing ;
- Partner Launch ;
- Country Launch ;
- Event/University/Salon Landing ;
- Product Demo ;
- App Preview ;
- TPE Preview ;
- Pricing Summary ;
- Help/FAQ teaser.

Chaque bloc doit avoir des contraintes de contenu, responsive, accessibilité et performance.

---

# 15. Banners et carrousels

Le système doit supporter le pattern validé :

- grand banner horizontal ;
- swipe tactile ;
- points de pagination ;
- aperçu optionnel de la carte suivante ;
- plusieurs contenus administrables ;
- navigation clavier ;
- pause ;
- autoplay facultatif ;
- durée configurable ;
- reduced-motion ;
- analytics ;
- expiration automatique.

Aucun autoplay ne doit empêcher la lecture ni violer les exigences d’accessibilité.

---

# 16. Web Experience Preset System

Presets initiaux :

- `Institutionnel` ;
- `Premium Gold` ;
- `Campaign` ;
- `Minimal` ;
- `Launch` ;
- `Travel` ;
- `Pro`.

Un preset pilote :

- densité motion ;
- fonds ;
- transitions ;
- particules ;
- vitesse ;
- style du hero ;
- traitements de cartes ;
- effets de lumière ;
- dark/light par section ;
- audio optionnel.

Les presets ne sont que des combinaisons sûres du Design System. Aucun code arbitraire n’est administrable.

---

# 17. Audio branding

Le Web peut utiliser un chime MANSA léger et optionnel.

Règles :

- désactivable ;
- jamais requis pour comprendre ;
- ne démarre pas de façon agressive ;
- respecte les préférences navigateur ;
- possède une alternative visuelle ;
- fichiers versionnés et licenciés.

---

# 18. SEO technique et éditorial

Pour chaque page indexable :

- title ;
- meta description ;
- canonical ;
- hreflang ;
- Open Graph ;
- social preview ;
- breadcrumb lorsque utile ;
- structured data appropriée ;
- robots policy ;
- sitemap inclusion ;
- date de mise à jour ;
- pays/langue ;
- intention SEO ;
- statut d’indexation.

Le SEO doit être structuré par produit, pays et intention, sans créer de pages artificielles.

---

# 19. Structured data

Utiliser uniquement les schémas réellement applicables et conformes au contenu, par exemple :

- Organization ;
- WebSite ;
- BreadcrumbList ;
- FAQPage lorsque admissible ;
- Article/NewsArticle ;
- JobPosting ;
- SoftwareApplication lorsque pertinent ;
- Product/Offer uniquement si la donnée représente réellement une offre admissible.

Ne jamais injecter de données structurées trompeuses ou non visibles aux utilisateurs.

---

# 20. Sitemaps et robots

Prévoir :

- sitemap index ;
- sitemaps par langue/pays/type de contenu si utile ;
- regeneration contrôlée ;
- exclusion des brouillons ;
- exclusion des pages expirées ;
- exclusion des surfaces internes ;
- robots public explicite ;
- `noindex` obligatoire pour MANSA Control et surfaces non publiques.

MANSA Control ne doit jamais apparaître dans les sitemaps publics.

---

# 21. Association Website ↔ iOS ↔ Android

Prévoir :

- Universal Links iOS ;
- App Links Android ;
- deep links ;
- fichiers d’association officiels ;
- allowlist de routes ;
- fallback web ;
- fallback store ;
- pays/capability awareness ;
- anti-open-redirect ;
- monitoring des liens cassés.

Parcours conceptuel :

```text
URL publique → app installée : ouvrir la bonne vue
URL publique → app absente : afficher page web puis store officiel
capability indisponible : afficher explication réelle, pas un écran cassé
```

---

# 22. Help Center massif et indexable

Le Help Center doit être une vraie base publique :

- recherche ;
- catégories ;
- produits ;
- pays ;
- langues ;
- guides ;
- FAQ ;
- sécurité ;
- incidents ;
- cartes ;
- paiements ;
- transferts ;
- Pro ;
- Agents ;
- TPE ;
- réclamations ;
- Legal ;
- contact.

Chaque article : version, langue, pays, produit, auteur/reviewer, date, statut, related articles, metadata SEO, canonical et analytics.

---

# 23. Recherche universelle et Knowledge Graph MANSA

Créer une recherche unifiée reliant :

- produits ;
- services ;
- pays ;
- partenaires ;
- Help Center ;
- actualités ;
- tarifs ;
- documents légaux ;
- développeurs/API ;
- pages locales.

`KnowledgeGraphNode` et `KnowledgeGraphEdge` peuvent représenter les relations sans exposer de données privées.

Exemples de relations :

```text
Produit → disponible dans → Pays
Produit → fourni avec → Partenaire
Produit → expliqué par → HelpArticle
Produit → tarifé par → PricingView
Produit → régi par → LegalDocument
```

---

# 24. Web Jini

Jini sur le Web peut :

- orienter ;
- rechercher ;
- expliquer ;
- résumer un article public ;
- aider à trouver le bon produit ;
- préparer un parcours ;
- proposer un lien profond.

Il ne doit jamais exécuter silencieusement une action financière depuis le Web public.

Toute action nécessitant authentification, consentement ou autorisation doit basculer vers le moteur métier sécurisé approprié.

---

# 25. Command palette connectée

Pour les utilisateurs authentifiés sur des surfaces web appropriées, une command palette peut permettre :

- rechercher une page ;
- ouvrir une facture ;
- rechercher une aide ;
- naviguer vers un produit ;
- ouvrir un réglage ;
- lancer une action non sensible explicitement autorisée.

Les permissions sont évaluées côté serveur. Le client ne doit jamais être la source de vérité d’autorisation.

---

# 26. Personnalisation légère de homepage

La homepage peut adapter certains blocs selon audience :

- particulier ;
- commerçant ;
- entreprise ;
- institution/État ;
- développeur.

La personnalisation doit rester légère et explicable, sans créer des silos ni masquer arbitrairement des informations importantes.

Les contenus réglementaires, frais et risques ne doivent jamais être optimisés pour être moins visibles.

---

# 27. A/B testing

Tests autorisés :

- hero ;
- CTA ;
- ordre de sections ;
- wording non réglementaire ;
- visuel ;
- layout.

Garde-fous :

- ne pas tester la vérité d’une affirmation ;
- ne pas masquer frais/risques ;
- ne pas modifier consentement de manière trompeuse ;
- cohortes auditées ;
- version exacte enregistrée ;
- arrêt automatique si incident critique ;
- privacy-safe analytics.

---

# 28. Heatmaps et funnel analytics

Les outils d’analyse UX doivent respecter :

- consentement lorsque nécessaire ;
- masquage de données sensibles ;
- interdiction de capturer mots de passe, OTP, PIN, PAN, documents ou champs privés ;
- minimisation ;
- rétention ;
- possibilité de désactivation ;
- registre des fournisseurs.

---

# 29. Live / real-time web

Le Web peut afficher :

- chiffres agrégés réels ;
- disponibilité ;
- zones actives agrégées ;
- commerçants/agents agrégés ;
- activité territoriale agrégée ;
- status incidents/maintenance.

Conditions obligatoires :

- source fiable ;
- donnée privacy-safe ;
- autorisation de publication ;
- date/heure de référence ;
- fallback statique ;
- aucun faux temps réel.

---

# 30. API publique Web/CMS

Exemples conceptuels :

```http
GET /public/site/configuration
GET /public/site/pages/{slug}
GET /public/site/navigation
GET /public/site/footer
GET /public/site/campaigns
GET /public/site/presets
GET /public/site/search
GET /public/site/countries
GET /public/site/capabilities
GET /public/site/help/search
GET /public/site/status
GET /public/site/seo/{slug}
```

Administration :

```http
POST /admin/web/pages
POST /admin/web/pages/{id}/versions
POST /admin/web/pages/{id}/review
POST /admin/web/pages/{id}/approve
POST /admin/web/pages/{id}/publish
POST /admin/web/pages/{id}/retire
POST /admin/web/campaigns
POST /admin/web/campaigns/{id}/schedule
POST /admin/web/campaigns/{id}/pause
POST /admin/web/campaigns/{id}/rollback
POST /admin/web/seo/preview
POST /admin/web/presets/preview
```

Tous les endpoints sensibles exigent RBAC/ABAC, audit, anti-CSRF lorsque applicable, idempotence et contrôle d’environnement.

---

# 31. Événements métier Web

```text
website.page.version_created
website.page.review_requested
website.page.approved
website.page.published
website.page.retired
website.campaign.created
website.campaign.scheduled
website.campaign.started
website.campaign.paused
website.campaign.expired
website.campaign.rolled_back
website.asset.failed
website.webgl.fallback
website.deep_link.failed
website.search.executed
website.jini.opened
website.country.changed
website.reduced_motion.detected
website.performance_budget_exceeded
```

Aucune donnée sensible inutile ne doit être placée dans les events.

---

# 32. Permissions RBAC/ABAC

Permissions minimales additionnelles :

```text
website.page.preview
website.page.approve
website.campaign.read
website.campaign.create
website.campaign.update
website.campaign.approve
website.campaign.publish
website.campaign.pause
website.campaign.rollback
website.preset.read
website.preset.manage
website.asset.manage
website.asset.approve
website.motion.manage
website.country.publish
website.help.manage
website.search.manage
website.structured_data.manage
website.deep_link.manage
website.performance.read
website.experiment.manage
```

ABAC : pays, langue, marque, environnement, type de contenu, sensibilité, partenaire et campagne.

---

# 33. Maker-checker

Maker-checker obligatoire ou configurable pour :

- annonce d’un partenaire ;
- activation pays ;
- changement global de navigation ;
- redirection critique ;
- contenu légal ;
- pricing public ;
- déclaration réglementaire ;
- campagne à très grande audience ;
- changement de preset global ;
- changement de domaine/deep-link association ;
- publication de chiffres sensibles ;
- communication d’incident majeur.

---

# 34. Brand Governance et Asset Registry

Chaque asset doit stocker :

- propriétaire ;
- version ;
- type ;
- source ;
- licence ;
- droits territoriaux ;
- attribution ;
- date d’expiration ;
- surface autorisée ;
- pays autorisés ;
- campaignIds ;
- statut ;
- fallback ;
- hash.

Interdiction de publier automatiquement :

- logo partenaire non autorisé ;
- photo sans droits ;
- musique sans licence ;
- carte historique non validée ;
- motif culturel protégé/non maîtrisé ;
- asset expiré.

---

# 35. Digital Museum / histoire MANSA

Prévoir une capacité future distincte du parcours produit principal :

- histoire du nom ;
- mission ;
- héritage ;
- chronologie ;
- archives ;
- sources ;
- galerie ;
- corporate memory.

La timeline doit distinguer clairement :

- histoire documentée ;
- interprétation de marque ;
- histoire de l’entreprise MANSA ;
- vision future.

---

# 36. Performance budgets

Les budgets doivent être mesurés par template/page/device bucket.

Surveiller :

- LCP ;
- INP ;
- CLS ;
- TTFB ;
- JS initial ;
- poids images ;
- poids vidéo ;
- WebGL memory ;
- dropped frames ;
- time-to-interactive ;
- cache hit ;
- CDN failures.

Une campagne ou animation qui dégrade fortement les objectifs doit pouvoir être désactivée/rollbackée rapidement.

---

# 37. Progressive enhancement

Le site doit rester exploitable :

- sans WebGL ;
- avec JS partiellement indisponible lorsque possible ;
- avec images bloquées ;
- sur faible réseau ;
- sur faible RAM ;
- sur vieux Android ;
- en reduced-motion ;
- avec zoom texte ;
- avec navigation clavier.

Aucun CTA critique ne dépend d’une animation décorative.

---

# 38. Low-end et réseau faible

Stratégies :

- image responsive ;
- AVIF/WebP avec fallback ;
- vidéo non autoplay sur réseau faible ;
- poster statique ;
- lazy loading ;
- dynamic import ;
- réduction particules ;
- désactivation 3D ;
- réduction blur ;
- composants server-first lorsque pertinent ;
- cache local non sensible ;
- reprise formulaires sûre.

---

# 39. Accessibilité

Exigences :

- navigation clavier ;
- focus visible ;
- contrastes ;
- lecteurs d’écran ;
- ARIA approprié ;
- headings cohérents ;
- alt text ;
- transcripts ;
- captions ;
- pause carousel/vidéo ;
- reduced-motion ;
- aucune information uniquement par couleur ;
- zones tactiles adaptées ;
- zoom ;
- formulaires accessibles.

Les animations doivent être désactivables sans perte d’information.

---

# 40. Dark / light storytelling

Le site peut alterner intelligentement sections dark/light pour servir la narration.

Règles :

- pas de clignotement agressif ;
- contraste validé ;
- transition courte ;
- préférence système respectée lorsque applicable ;
- le mode visuel ne modifie pas la signification d’un statut financier.

---

# 41. Observabilité Web

MANSA Control doit afficher :

- version page active ;
- version preset active ;
- campagnes actives ;
- asset failures ;
- WebGL fallback rate ;
- frame drops ;
- LCP/INP/CLS ;
- crash correlation ;
- deep-link failures ;
- CDN errors ;
- search errors ;
- Jini errors ;
- conversions ;
- reduced-motion rate ;
- performance device buckets.

---

# 42. Rollback opérationnel

Rollback prospectif possible pour :

- page ;
- navigation ;
- campaign ;
- preset ;
- asset ;
- redirect ;
- metadata SEO ;
- structured data.

Le rollback ne réécrit jamais l’historique. Une nouvelle version réactive une configuration antérieure validée.

---

# 43. Sécurité Web

Conserver toutes les exigences de sécurité du document 48 et ajouter :

- CSP stricte ;
- trusted types lorsque pertinent ;
- sanitation CMS ;
- allowlist embeds ;
- signature/validation des configurations distantes lorsque pertinent ;
- anti-open-redirect ;
- protection formulaires ;
- rate limiting ;
- anti-spam adaptatif ;
- validation fichiers ;
- scanning assets ;
- isolation preview ;
- contrôle des domaines ;
- supply-chain monitoring ;
- permissions fines CMS.

Le CMS ne peut pas devenir un vecteur de code arbitraire.

---

# 44. Privacy

Interdictions :

- exposer des données individuelles dans les cartes publiques ;
- enregistrer du contenu sensible dans analytics ;
- utiliser heatmaps sur champs financiers/identité ;
- partager une audience sensible sans base autorisée ;
- transformer la géolocalisation de contenu en profil de sécurité financier.

Consentements, cookies et trackers doivent suivre les politiques applicables par juridiction.

---

# 45. Content availability et capability registry

Chaque produit affiché doit être résolu par :

```text
country
+ legal availability
+ partner contract
+ environment
+ capability flag
+ product status
+ channel
```

Le front ne doit jamais déduire une disponibilité à partir d’un simple slug ou d’un composant présent.

---

# 46. Status et maintenance contextualisés

Une bannière peut cibler :

- pays ;
- produit ;
- canal ;
- plateforme ;
- langue ;
- durée.

Elle indique :

- impact ;
- statut ;
- début ;
- dernière mise à jour ;
- alternatives lorsque disponibles ;
- lien status page.

---

# 47. Tests fonctionnels

Couvrir au minimum :

- homepage ;
- navigation ;
- mega-menu ;
- pages produits ;
- pages pays ;
- changement langue ;
- changement pays ;
- campagne programmée ;
- campagne expirée ;
- carousel ;
- banner swipe ;
- preview ;
- maker-checker ;
- rollback ;
- Help Center ;
- recherche ;
- Web Jini ;
- deep links ;
- store fallback ;
- real-time fallback ;
- status banner ;
- Legal Center ;
- pricing ;
- formulaires.

---

# 48. Tests motion/visuel

Couvrir :

- GSAP unavailable ;
- WebGL unavailable ;
- Lottie corrupted ;
- image missing ;
- CDN outage ;
- reduced-motion ;
- old Android ;
- faible RAM ;
- batterie faible si détectable sans fingerprinting invasif ;
- scroll rapide ;
- rotation tablette ;
- resizes ;
- interaction pendant animation ;
- keyboard focus pendant transition ;
- changement de page pendant animation ;
- cleanup des timelines/listeners.

---

# 49. Tests SEO

Couvrir :

- canonical ;
- hreflang ;
- sitemap ;
- robots ;
- noindex Control ;
- metadata ;
- Open Graph ;
- structured data ;
- redirections ;
- page supprimée ;
- page remplacée ;
- campagne expirée ;
- langue fallback ;
- pays non lancé ;
- contenu dupliqué ;
- status HTTP correct.

---

# 50. Tests sécurité/privacy

Couvrir :

- injection HTML/JS CMS ;
- upload malveillant ;
- open redirect ;
- XSS ;
- CSRF admin ;
- accès Admin non autorisé ;
- publication sans approbation ;
- fuite preview ;
- partenaire/logo non autorisé ;
- analytics PII ;
- heatmap fields masking ;
- config distante corrompue ;
- signature invalide si utilisée ;
- accès à surface interne depuis sitemap ;
- deep-link malveillant.

---

# 51. Critères d’acceptation avancés

La MANSA Web Experience Platform est conforme lorsque :

1. le Web est une plateforme publique dynamique et non une simple vitrine ;
2. Particuliers, Pro, Services, Agents, Developers/API, Sécurité, Aide, À propos et Connexion sont structurés ;
3. les pages produits et pays sont administrables ;
4. le Help Center est indexable et multi-pays/langues ;
5. Universal Links/App Links/deep links sont définis avec fallback ;
6. canonical/hreflang/robots/sitemaps/OG/structured data sont gérés ;
7. MANSA Control reste non indexé ;
8. le Web Content & SEO Manager est versionné et audité ;
9. le Visual Experience & Campaign Manager supporte banners, carrousels et campagnes ;
10. aucune injection de code arbitraire depuis Admin n’est permise ;
11. GSAP/Framer/Three/Lottie ont des rôles clairement séparés ;
12. le MANSA Motion System possède reduced-motion et low-end fallbacks ;
13. l’or est traité comme langage dynamique sans surcharge ;
14. la représentation du Mali est nationale et équilibrée, Nord inclus ;
15. les scènes racontent des usages réels ;
16. la carte territoriale reste privacy-safe ;
17. les presets sont administrables dans des limites sûres ;
18. la recherche universelle/Knowledge Graph est prévue ;
19. Web Jini n’exécute aucune action financière silencieuse ;
20. le live web possède source, date et fallback ;
21. performance/accessibilité sont testées ;
22. les assets sont versionnés et licenciés ;
23. les campagnes ont preview, scheduling, analytics, pause et rollback ;
24. les tests couvrent mobile/tablette/desktop/low-end/offline-like degradation ;
25. aucune fonction partenaire/réglementée indisponible n’est présentée comme active.

---

# 52. Matrice de responsabilité

| Domaine | Source de vérité | Pilotage | Publication | Audit |
|---|---|---|---|---|
| Pages/sections | CMS Web | Content/Marketing | Workflow Web | WebsiteAudit |
| SEO | SEO Manager | Content/SEO | Workflow Web | WebsiteAudit |
| Pays/langues | Capability + CMS | Product/Ops | Approval | Global Audit |
| Pricing public | Pricing Engine | Finance/Pricing | maker-checker | Pricing Audit |
| Partners | Partner Registry | Partnerships/Legal | approval | Partner Audit |
| Campaigns | Campaign Manager | Marketing | workflow | Campaign Audit |
| Brand assets | Asset Registry | Brand | approval | Asset Audit |
| Motion presets | Design System | Brand/Product | approval | Config Audit |
| Help Center | Knowledge CMS | Support/Content | workflow | Content Audit |
| Legal | Legal Document Registry | Legal/Compliance | legal approval | Legal Audit |
| Status | Incident/Status service | Ops | incident workflow | Incident Audit |

---

# 53. Règle finale

Le Web MANSA doit produire une expérience de grande marque sans sacrifier la vérité fonctionnelle.

Le niveau de finition attendu repose sur :

```text
identité + narration + motion + contenu réel + disponibilité réelle + performance + accessibilité + gouvernance
```

et non sur l’accumulation d’effets visuels.

Le site doit rester rapide, compréhensible et crédible même lorsque les animations, WebGL, images lourdes, campagnes ou données temps réel sont indisponibles.
