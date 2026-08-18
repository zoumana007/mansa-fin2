# 48.3 — MANSA Web Search, Help Center, Knowledge Graph, Web Jini & Content Operations

## 1. Statut

Ce document complète obligatoirement les documents Web MANSA `48`, `48.1` et `48.2`, ainsi que MANSA Control `49`. Il ne remplace aucun contenu valide existant.

Objectif : transformer la recherche, l’aide, la connaissance produit et Web Jini en une couche opérationnelle de production, multi-pays, multi-langues, administrable, mesurable et cohérente avec les capacités réellement disponibles.

Règle absolue : ne jamais réintroduire de mécanismes de sécurité intrusifs fondés sur localisation, Wi-Fi ou réseau de confiance. La localisation éditoriale éventuelle sert uniquement au contenu/pays et ne modifie jamais automatiquement limites financières, niveau de sécurité ou droits utilisateur.

---

## 2. Recherche universelle MANSA

Le site public doit proposer une recherche transverse couvrant au minimum :

- produits ;
- services ;
- pays ;
- partenaires publiquement présentables ;
- Help Center ;
- tarification ;
- sécurité ;
- développeurs/API ;
- pages institutionnelles ;
- campagnes et annonces actives ;
- contenus éditoriaux validés.

La recherche ne doit jamais indexer :

- MANSA Control ;
- journaux internes ;
- tickets privés ;
- données utilisateurs ;
- documents contractuels non publics ;
- secrets ;
- environnements de preview/staging ;
- capacités non publiables.

Modèle conceptuel :

```text
SearchDocument
- id
- sourceType
- sourceId
- stableKey
- title
- summary
- body
- languageCode
- countryScopes[]
- audienceScopes[]
- productScopes[]
- capabilityKey?
- availabilityStatus
- canonicalUrl
- publishedVersion
- updatedAt
- searchBoost
- tags[]
- indexStatus
```

Les résultats doivent respecter langue, pays, publication et disponibilité réelle.

---

## 3. Indexation et fraîcheur

Pipeline conceptuel :

```text
contenu APPROVED/PUBLISHED
-> event de publication
-> extraction contrôlée
-> normalisation
-> enrichissement Knowledge Graph
-> indexation
-> validation
-> ACTIVE
```

États :

```text
PENDING_INDEX
INDEXING
ACTIVE
STALE
FAILED
REMOVED
```

MANSA Control doit afficher :

- dernière indexation ;
- version source ;
- erreurs ;
- documents stale ;
- temps de propagation ;
- possibilité de réindexation ciblée ;
- écart entre version publiée et version indexée.

Une page retirée doit disparaître de la recherche sans casser son historique d’audit.

---

## 4. Ranking et qualité

Le ranking peut considérer :

- correspondance sémantique ;
- correspondance exacte ;
- langue ;
- pays ;
- intention ;
- disponibilité produit ;
- fraîcheur ;
- importance éditoriale ;
- popularité agrégée ;
- qualité du contenu.

Interdictions :

- favoriser silencieusement un produit réglementé indisponible ;
- masquer une information tarifaire importante ;
- promouvoir un partenaire sans droit/contrat ;
- utiliser données personnelles sensibles pour classer les résultats publics.

Prévoir `SearchQualityEvaluation` avec jeux de requêtes de référence, taux de zéro résultat, taux de reformulation, taux de clic et satisfaction.

---

## 5. Help Center massif et indexable

Le Help Center doit être une vraie base de connaissance, structurée par :

- produit ;
- pays ;
- type d’utilisateur ;
- parcours ;
- problème ;
- sécurité ;
- frais ;
- cartes ;
- paiements ;
- transferts ;
- compte ;
- KYC/KYB ;
- Pro ;
- Agent ;
- Services ;
- Developer/API ;
- Jini/Jini Voice ;
- incidents et maintenance lorsque publiables.

Chaque article contient :

```text
HelpArticle
- id
- stableKey
- title
- summary
- body
- languageCode
- countryScopes[]
- audienceScopes[]
- productScopes[]
- capabilityScopes[]
- legalReviewRequired
- securityReviewRequired
- owner
- reviewer
- status
- version
- effectiveFrom
- effectiveUntil?
- lastVerifiedAt
- nextReviewAt
- canonicalUrl
- relatedArticles[]
```

Workflow :

```text
DRAFT -> REVIEW -> APPROVED -> PUBLISHED -> RETIRED
```

Un article publié doit être versionné et son historique conservé.

---

## 6. Anti-contenu obsolète

Chaque article doit avoir :

- owner ;
- date de dernière vérification ;
- date de prochaine revue ;
- dépendances produit ;
- dépendances pays ;
- dépendances partenaire ;
- dépendances légales ;
- dépendances pricing ;
- version de capability concernée.

MANSA Control doit détecter :

- article sans owner ;
- article expiré ;
- contenu qui décrit une fonction désactivée ;
- ancien tarif ;
- ancien partenaire ;
- ancienne étape de parcours ;
- traduction non synchronisée ;
- lien cassé ;
- screenshot obsolète.

Prévoir une queue `Content Freshness` avec priorité, responsable et SLA éditorial.

---

## 7. Knowledge Graph MANSA

Créer un Knowledge Graph public/éditorial reliant :

```text
Product
Service
Country
Audience
Partner
Capability
PricingPage
HelpArticle
DeveloperProduct
SecurityTopic
LegalDocumentPublic
Campaign
StatusIncidentPublic
AppRoute
WebPage
```

Relations conceptuelles :

```text
Product -> AVAILABLE_IN -> Country
Product -> REQUIRES -> Capability
Product -> PROVIDED_WITH -> Partner
Product -> EXPLAINED_BY -> HelpArticle
Product -> PRICED_BY -> PricingPage
Product -> OPENED_BY -> AppRoute
DeveloperProduct -> DOCUMENTED_BY -> WebPage
HelpArticle -> RELATED_TO -> SecurityTopic
```

Le graphe doit utiliser des IDs techniques stables, jamais le simple texte visible comme identité métier.

---

## 8. Disponibilité réelle et Knowledge Graph

Chaque nœud ou relation exposée doit respecter le Capability & Feature Control Center.

Exemple :

```text
Crédit codé
+ Mali visible
+ partnerReady=false
=> page informative possible si configuration autorisée
=> aucune CTA de souscription active
=> Web Jini ne doit pas dire « vous pouvez demander maintenant »
```

Distinguer :

```text
marketingVisible
informationallyAvailable
transactionallyAvailable
servicingAvailable
```

Le moteur de connaissance ne doit jamais transformer une capacité technique en promesse commerciale.

---

## 9. Web Jini

Web Jini est un assistant d’orientation, de recherche et d’explication du site public.

Il peut :

- rechercher ;
- expliquer un produit ;
- comparer des fonctionnalités MANSA de manière factuelle ;
- trouver un article d’aide ;
- expliquer un frais publié ;
- orienter vers une page pays ;
- préparer un parcours ;
- proposer un deep link ;
- expliquer une indisponibilité publique ;
- aider un développeur à trouver la bonne documentation.

Il ne doit jamais :

- exécuter silencieusement une opération financière ;
- contourner un capability flag ;
- inventer disponibilité, tarif, partenaire ou délai ;
- révéler des informations internes ;
- donner accès à MANSA Control ;
- transformer une réponse générative en décision financière automatique.

---

## 10. Grounding de Web Jini

Sources autorisées par défaut :

- contenu public PUBLISHED ;
- Help Center PUBLISHED ;
- pricing public actif ;
- status public ;
- docs développeurs publiques/privées selon session ;
- Knowledge Graph versionné ;
- capability state publiquement exposable.

Réponse Jini doit transporter en interne :

```text
answerVersion
sourceIds[]
contentVersions[]
countryCode
languageCode
capabilitySnapshotVersion
createdAt
```

Si les sources ne suffisent pas, Jini doit dire qu’il ne dispose pas d’une information fiable plutôt qu’inventer.

---

## 11. Web Jini et utilisateurs connectés

Pour utilisateur connecté, des capacités supplémentaires peuvent exister uniquement selon permissions explicites :

- ouvrir une page personnalisée ;
- retrouver une rubrique ;
- expliquer l’état d’un produit ;
- préparer une action ;
- transférer vers app mobile/Pro.

Toute action sensible doit passer par les moteurs métier sécurisés, authentification/step-up et capability checks. Le LLM ne détient jamais le pouvoir d’exécution final.

---

## 12. Search API / Knowledge API

APIs conceptuelles :

```text
GET /web/search
GET /web/search/suggest
GET /web/help/articles
GET /web/help/articles/:slug
GET /web/knowledge/entities/:key
GET /web/knowledge/related
POST /web/jini/query
```

Admin :

```text
POST /admin/web/search/reindex
POST /admin/web/help/:id/publish
POST /admin/web/help/:id/retire
POST /admin/web/knowledge/rebuild
POST /admin/web/content-freshness/:id/assign
```

Tous les endpoints doivent être versionnés, rate-limited lorsque pertinent, observables et protégés contre l’énumération de contenu privé.

---

## 13. Événements

```text
web.search.index.requested
web.search.index.completed
web.search.index.failed
web.search.zero_result
web.help.article.published
web.help.article.retired
web.help.article.review_due
web.help.article.stale
web.knowledge.rebuilt
web.knowledge.validation_failed
web.jini.answer.generated
web.jini.answer.ungrounded
web.jini.capability_blocked
```

Les événements analytics publics ne doivent pas embarquer de requêtes contenant des données sensibles sans minimisation/filtrage approprié.

---

## 14. Suggestions et autocomplete

Autocomplete doit :

- être rapide ;
- respecter langue/pays ;
- éviter suggestions sensibles ;
- exclure contenu interne ;
- résister aux injections de contenu ;
- proposer produits, aide, développeurs, pays et sujets sécurité.

Les requêtes populaires doivent être agrégées et privacy-safe.

---

## 15. Zéro résultat

Un zéro résultat ne doit jamais être une impasse.

Prévoir :

- correction orthographique prudente ;
- synonymes ;
- catégories suggérées ;
- Help Center ;
- Jini ;
- contact/support lorsque pertinent ;
- collecte agrégée des requêtes sans résultat pour amélioration éditoriale.

Aucune reformulation ne doit transformer un terme sensible en autre intention financière sans transparence.

---

## 16. Localisation et traduction

Le système doit supporter :

- langue source ;
- traduction humaine/validée ;
- statut de traduction ;
- fallback ;
- variante pays ;
- date de dernière synchronisation ;
- traduction légale séparée lorsque nécessaire.

États :

```text
NOT_TRANSLATED
IN_PROGRESS
REVIEW
APPROVED
PUBLISHED
OUTDATED
```

Une modification importante de la version source doit marquer les traductions concernées `OUTDATED` jusqu’à revue.

---

## 17. Search Console MANSA Control

Créer une vue `Web Search & Knowledge Operations` avec :

- volume de recherche ;
- top requêtes agrégées ;
- zéro résultat ;
- CTR ;
- contenus stale ;
- erreurs d’index ;
- articles à revoir ;
- trous de traduction ;
- entités orphelines du Knowledge Graph ;
- pages sans articles d’aide ;
- produits sans pricing/help/security links ;
- pages cassées ;
- disponibilité incohérente.

Filtres par pays, langue, audience, produit et période.

---

## 18. Content Operations

Rôles conceptuels :

```text
WEB_CONTENT_EDITOR
WEB_HELP_EDITOR
WEB_TRANSLATION_EDITOR
WEB_SEARCH_ADMIN
WEB_KNOWLEDGE_EDITOR
WEB_JINI_CONTENT_REVIEWER
WEB_APPROVER
WEB_PUBLISHER
```

ABAC : pays, langue, produit, domaine et criticité.

Une personne pouvant rédiger un contenu sensible ne doit pas nécessairement pouvoir le publier seule.

---

## 19. Maker-checker et contenus sensibles

Maker-checker recommandé/obligatoire selon politique pour :

- pricing ;
- sécurité ;
- produit réglementé ;
- partenaire réglementé ;
- incident majeur ;
- contenu légal ;
- page nationale ;
- claim marketing sensible ;
- changement massif de Knowledge Graph.

Audit : auteur, reviewer, approbateur, version, diff, raison, date d’effet.

---

## 20. Content Dependency Graph

Chaque page/article doit pouvoir déclarer ses dépendances :

```text
capabilityKeys[]
pricingKeys[]
partnerIds[]
countryProfiles[]
legalDocumentIds[]
appRouteIds[]
assetIds[]
```

Lorsqu’une dépendance change, MANSA Control crée une alerte de revue plutôt que modifier silencieusement le contenu.

---

## 21. Sécurité

Prévoir :

- sanitization ;
- anti-XSS ;
- validation Markdown/HTML contrôlé ;
- aucun script arbitraire ;
- aucune exécution depuis contenu indexé ;
- protection prompt injection pour Web Jini ;
- séparation instructions système/contenu récupéré ;
- allowlist des outils Jini ;
- redaction des données sensibles ;
- rate limit ;
- abuse detection ;
- logs minimisés ;
- aucune fuite de contenu preview/interne dans l’index public.

---

## 22. Observabilité

Mesures minimum :

- search latency ;
- index latency ;
- zero-result rate ;
- search error rate ;
- stale content count ;
- Help Center CTR ;
- article helpful/unhelpful agrégé ;
- Jini latency ;
- grounded-answer rate ;
- ungrounded-answer rate ;
- capability-blocked answer count ;
- Knowledge Graph validation failures ;
- broken links ;
- translation freshness.

Alertes sur dérive forte, index indisponible, réponses Jini non grounded anormales, contenu critique obsolète ou publication incohérente.

---

## 23. Analytics et privacy

Ne jamais utiliser les recherches publiques pour profiler financièrement une personne sans base légitime explicite.

Prévoir :

- agrégation ;
- minimisation ;
- rétention limitée ;
- suppression des chaînes sensibles ;
- consentement selon catégorie analytics ;
- séparation analytics produit / sécurité / marketing.

Pas de session replay sur champs de recherche pouvant contenir des données financières ou personnelles non masquées.

---

## 24. Performance

La recherche doit charger sans bloquer le rendu principal du site.

Prévoir :

- lazy loading ;
- index/search service indépendant du bundle principal ;
- cache suggestions ;
- fallback Help Center basique ;
- timeout court ;
- circuit breaker ;
- réponse dégradée si Knowledge Graph indisponible ;
- Jini non bloquant pour la navigation.

Aucune panne Jini ne doit rendre le site inutilisable.

---

## 25. États UX

Recherche :

```text
IDLE
TYPING
LOADING
RESULTS
NO_RESULTS
DEGRADED
ERROR
OFFLINE
```

Jini :

```text
READY
THINKING
ANSWER
SOURCE_LIMITED
CAPABILITY_UNAVAILABLE
RATE_LIMITED
ERROR
```

Help Center : loading, empty, translated fallback, outdated warning interne, unavailable, article retired.

---

## 26. Offline / réseau faible

Le site peut conserver en cache :

- navigation ;
- articles d’aide récemment consultés ;
- contenus institutionnels essentiels ;
- pages sécurité critiques non personnalisées.

Ne jamais faire croire qu’un tarif, partenaire ou produit dynamique est actuel si la donnée est potentiellement stale. Afficher la fraîcheur ou demander reconnexion lorsque nécessaire.

---

## 27. SEO du Help Center

Chaque article public indexable doit gérer :

- canonical ;
- hreflang ;
- structured data appropriée ;
- breadcrumb ;
- title/meta ;
- date de mise à jour ;
- liens internes ;
- sitemap Help Center ;
- retrait propre lors de retirement.

Éviter duplication massive par pays lorsque le contenu ne diffère pas réellement.

---

## 28. Critères d’acceptation

Le lot est accepté si :

1. recherche couvre pages/produits/aide/développeurs sans indexer Control ;
2. publication déclenche indexation versionnée ;
3. contenu retiré n’apparaît plus publiquement ;
4. pays/langue/capability modifient correctement les résultats ;
5. Help Center possède owner/review/version ;
6. contenu stale est détecté ;
7. Knowledge Graph relie produit/pays/help/pricing/capability ;
8. Web Jini cite uniquement des sources autorisées et n’invente pas une disponibilité ;
9. capability OFF empêche Jini de proposer une action active ;
10. absence Jini n’empêche pas la navigation ;
11. zéro résultat possède fallback utile ;
12. traductions outdated sont détectées ;
13. recherche et Jini respectent privacy/rate limits ;
14. aucune preview ou surface interne n’est indexée ;
15. analytics utilisent des IDs stables et données minimisées ;
16. les deux dépôts conservent exactement le même contenu fonctionnel.

---

## 29. Tests obligatoires

Tester au minimum :

- recherche FR ;
- recherche langue secondaire ;
- pays différent ;
- produit indisponible ;
- partnerReady=false ;
- article retiré ;
- article stale ;
- traduction outdated ;
- zéro résultat ;
- typo ;
- contenu preview ;
- tentative d’indexation Control ;
- index indisponible ;
- Knowledge Graph indisponible ;
- Jini indisponible ;
- réponse Jini non grounded ;
- prompt injection dans contenu ;
- injection HTML ;
- rate limit ;
- faible réseau ;
- offline cache ;
- ancien prix ;
- lien cassé ;
- reindex ciblé ;
- rollback publication ;
- audit maker-checker.

---

## 30. Principe final

Le Web MANSA ne doit pas être une juxtaposition de pages et d’animations. Il doit former un système cohérent où **contenu, disponibilité, aide, recherche, connaissance, Jini, SEO et capacités réelles utilisent les mêmes identifiants et les mêmes versions**.

La qualité attendue est celle d’une grande plateforme : une information trouvable, explicable, actuelle, traçable, localisée, accessible et impossible à confondre avec une capacité non réellement disponible.
