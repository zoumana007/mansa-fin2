# 92 — MANSA AI / Jini / Media & Creative Engine — canonique

## Statut

Document canonique transverse. Il complète, sans remplacer ni affaiblir, les référentiels existants relatifs aux partenaires, commissions, settlement/reconciliation, pricing, entitlements, sécurité, confidentialité, feature flags, analytics, gouvernance et production readiness.

Ce document verrouille l’architecture IA, Jini Assistant, Image & Creative Engine, media pipeline MANSA Pro / MANSA Hub / Marketing, ainsi que leur administrabilité depuis MANSA Control.

---

## 1. Principe d’architecture non négociable

Une fonctionnalité IA MANSA n’est jamais liée directement à un fournisseur, un modèle ou une API.

La surface produit demande une **capability**. Le **MANSA AI Provider Engine** choisit l’exécution selon :

- capability demandée ;
- disponibilité ;
- coût ;
- qualité minimale ;
- latence ;
- confidentialité ;
- pays / territoire ;
- plan / entitlement ;
- politique organisationnelle ;
- contraintes contractuelles ;
- hard gates Legal / Risk / Trust / Security ;
- quota et budget restant ;
- état de santé du provider ;
- fallback autorisé.

Changer demain de modèle open source, self-hosted ou API externe ne doit pas imposer une nouvelle version de MANSA Pro ou MANSA Hub lorsque la capability et le contrat d’interface restent compatibles.

---

## 2. MANSA AI Provider Engine

### 2.1 Types de providers

Le registre doit supporter au minimum les catégories conceptuelles suivantes :

- `ON_DEVICE`
- `LOCAL_OPEN_SOURCE`
- `SELF_HOSTED`
- `EXTERNAL_PROVIDER`

Ces valeurs ne constituent pas une promesse de disponibilité réelle. Aucun provider externe ne doit être considéré actif sans configuration, contrat, secrets, conditions de traitement et validation appropriée.

### 2.2 Provider Capability Matrix

Chaque provider / modèle / version expose une matrice déclarative comprenant notamment :

- `providerId`
- `modelId`
- `modelVersion`
- capabilities supportées ;
- formats d’entrée/sortie ;
- résolution / taille maximale ;
- CPU / GPU requis si self-hosted ;
- classe de latence ;
- coût estimé par unité ;
- pays / régions autorisés ;
- contraintes de transfert de données ;
- politique de rétention ;
- indicateur contractuel `noTraining` lorsque applicable ;
- disponibilité ;
- santé ;
- rate limits ;
- SLA si contractuel ;
- fallback compatibles.

Une capability indisponible ne produit jamais un faux succès : l’UI la masque, l’opération échoue proprement ou un fallback autorisé est proposé.

### 2.3 Routing

Le moteur de routage doit pouvoir choisir selon des politiques administrables :

- coût minimal sous contrainte de qualité ;
- meilleure qualité sous budget ;
- exécution locale prioritaire ;
- privacy-first ;
- faible latence ;
- territoire imposé ;
- fournisseur contractuellement imposé ;
- fallback ordonné ;
- circuit breaker ;
- kill switch.

---

## 3. Jini Assistant économique et contrôlé

Jini Assistant est une capacité MANSA, pas le nom d’un fournisseur de modèle.

### 3.1 Ordre de traitement recommandé

Avant tout appel LLM coûteux, Jini doit privilégier :

1. FAQ / base de connaissances MANSA ;
2. recherche documentaire contrôlée / RAG ;
3. intent detection ;
4. réponses structurées ;
5. navigation interne / deep links ;
6. actions MANSA enregistrées ;
7. seulement ensuite un LLM si nécessaire et autorisé.

### 3.2 Sources autoritatives

Un LLM ne doit jamais inventer :

- solde ;
- statut d’un paiement ;
- statut KYC ;
- statut carte ;
- montant dû ;
- décision de risque ;
- état d’un virement ;
- entitlement ;
- frais réellement appliqués.

Ces informations proviennent des services MANSA autoritatifs. Jini peut les expliquer, mais ne les crée pas.

### 3.3 Actions

Toute action déclenchée depuis Jini passe par les mêmes contrôles que l’UI normale :

- RBAC / ABAC ;
- Action Engine ;
- Eligibility Engine ;
- Capability Engine ;
- Entitlement Engine ;
- Risk / Fraud ;
- country rules ;
- confirmations requises ;
- limites / quotas ;
- idempotence ;
- audit.

### 3.4 Réduction des coûts

Prévoir :

- cache des réponses fréquentes ;
- contexte minimal nécessaire ;
- récupération ciblée ;
- limitation des tokens ;
- réponses structurées lorsque suffisantes ;
- fallback sans LLM ;
- rétention conversationnelle limitée et administrable ;
- métriques coût / requête / capability.

---

## 4. AI Cost Router / AI FinOps

Le coût interne MANSA et le prix facturé à l’utilisateur sont deux notions séparées.

Une capability peut être gratuite pour l’utilisateur même si MANSA supporte un coût technique.

Le moteur doit supporter :

- budget journalier / mensuel ;
- budget par produit ;
- budget par organisation ;
- quota par utilisateur ;
- quota par plan ;
- coût estimé ;
- coût réel ;
- alertes ;
- plafond ;
- dérive de coût ;
- cost-per-image ;
- cost-per-Jini-request ;
- GPU utilization self-hosted ;
- cache hit rate ;
- appels externes évités ;
- rapprochement facture provider si externe ;
- fallback vers moteur moins coûteux uniquement si quality/privacy/capability gates restent satisfaits.

MANSA Control doit pouvoir stopper rapidement une capability ou un provider si un budget, une anomalie ou un incident l’exige.

---

## 5. Image & Creative Engine transverse

Le moteur média est partagé par :

- MANSA Pro ;
- MANSA Hub ;
- Marketing / Creative Studio ;
- futures surfaces autorisées.

Les mêmes assets validés doivent pouvoir être réutilisés entre catalogue, profil Hub, galerie, promotion et marketing sans ré-upload inutile.

### 5.1 Capabilities minimales

- `CROP`
- `ROTATE`
- `RESIZE`
- `COMPRESS`
- `BRIGHTNESS_ADJUST`
- `CONTRAST_ADJUST`
- `COLOR_ADJUST`
- `SHARPEN`
- `DENOISE`
- `THUMBNAIL_GENERATE`
- `BACKGROUND_REMOVE`
- `BACKGROUND_EDIT`
- `UPSCALE`
- `PHOTO_ENHANCE`
- `WATERMARK`
- `BRAND_APPLY`
- `SOCIAL_FORMAT`
- `GENERATIVE_EDIT`

Aucune capability n’implique qu’elle soit activée partout ou pour tous.

---

## 6. On-device first

Les traitements simples exécutables raisonnablement sur le téléphone doivent pouvoir être locaux :

- crop ;
- resize ;
- compression ;
- rotation ;
- ajustements basiques ;
- watermark ;
- conversions supportées.

Objectifs :

- réduire les coûts serveur ;
- réduire l’upload ;
- améliorer la latence ;
- améliorer l’usage en réseau faible ;
- limiter le transfert de données.

Le backend ne doit pas être obligatoire pour une opération purement locale non sensible.

---

## 7. Open-source / self-hosted first, sans verrouillage

Lorsque pertinent, MANSA peut privilégier un moteur open source / self-hosted.

Cette préférence n’autorise aucun hardcode irréversible. L’application demande une capability et le Provider Engine résout le moteur.

Un external provider peut servir de fallback ou de moteur principal uniquement selon configuration, disponibilité contractuelle, privacy policy et budget.

---

## 8. Before / After et validation explicite

Pour toute transformation importante :

- afficher l’original ;
- afficher le résultat ;
- permettre comparaison avant/après ;
- demander validation avant remplacement ou publication ;
- ne jamais écraser silencieusement l’original.

Les traitements purement techniques invisibles comme génération de thumbnail ou transcodage peuvent suivre une politique automatique distincte.

---

## 9. Original, dérivés et versioning

Le modèle média doit distinguer :

- original ;
- brouillon ;
- dérivé ;
- version validée ;
- version publiée ;
- version rejetée ;
- cache temporaire.

Prévoir :

- hash / content addressing lorsque pertinent ;
- versioning ;
- déduplication ;
- parent-child relation ;
- rollback ;
- conservation configurable ;
- purge ;
- legal hold si applicable.

---

## 10. Hub low-bandwidth media pipeline

MANSA Hub doit être optimisé pour faible réseau et appareils Android modestes.

Le pipeline doit supporter :

- plusieurs tailles ;
- plusieurs résolutions ;
- thumbnails ;
- WebP / AVIF lorsque clients compatibles ;
- fallback format ;
- compression adaptative ;
- lazy loading ;
- chargement progressif lorsque disponible ;
- CDN / cache ;
- placeholder ;
- budget de poids ;
- sélection de variante selon device / réseau ;
- URLs signées pour médias privés.

Une vignette ne doit pas télécharger inutilement l’original haute résolution.

---

## 11. Brand Kit professionnel

Chaque organisation professionnelle peut avoir un Brand Kit administrable comprenant notamment :

- logo principal ;
- variantes ;
- couleurs ;
- watermark ;
- ratios ;
- cadres ;
- templates ;
- assets autorisés ;
- règles d’application.

Le même Brand Kit doit pouvoir être réutilisé dans MANSA Pro, Hub et Marketing selon entitlement.

---

## 12. Adaptation métier générique

Le moteur reste générique. Des templates métier peuvent accélérer l’usage pour :

- boutique / produits ;
- coiffeur / portfolio ;
- restaurant / plats ;
- hôtel / chambres ;
- immobilier / biens ;
- artisan / réalisations ;
- créateur / œuvres ;
- autres métiers futurs.

Un template ne doit pas créer un hardcode métier impossible à administrer.

---

## 13. Truthful Image Policy

Les transformations doivent être classées au minimum conceptuellement :

- `BASIC_EDIT`
- `ENHANCEMENT`
- `BACKGROUND_EDIT`
- `GENERATIVE_EDIT`

### 13.1 Catalogue / commerce

Pour un produit ou service vendu, la politique par défaut doit empêcher les modifications génératives pouvant tromper sur :

- couleur réelle ;
- quantité ;
- dimensions ;
- état ;
- caractéristiques ;
- accessoires inclus ;
- contenu réel du produit.

### 13.2 Marketing

Les créations marketing peuvent autoriser davantage de génération lorsque la policy, les droits, le pays et le contexte le permettent.

### 13.3 Hard gates

Certaines règles Legal / Trust / Marketplace peuvent être non contournables même par un admin produit.

---

## 14. Content Provenance

Lorsque pertinent, conserver :

- `originalAssetId`
- hash original ;
- `derivedAssetId`
- opérations appliquées ;
- provider ;
- modèle ;
- version ;
- timestamp ;
- actor ;
- paramètres non sensibles ;
- validation humaine ;
- destination de publication.

L’architecture doit pouvoir accueillir ultérieurement des standards de provenance / content credentials sans les rendre obligatoires pour le MVP.

---

## 15. Media Safety & Rights

Tout upload doit être traité comme non fiable.

Prévoir :

- validation MIME réelle ;
- validation extension ;
- taille ;
- dimensions ;
- scan malware / fichier ;
- isolation tenant ;
- URLs signées ;
- contrôles d’accès ;
- droits / licences ;
- copyright / takedown ;
- signalement ;
- modération ;
- suppression ;
- audit approprié.

Une photo business ou client ne doit jamais être utilisée automatiquement pour entraîner une IA sans base juridique / consentement / contrat approprié.

---

## 16. MANSA Control — administrabilité complète

MANSA Control doit permettre, dans les limites des composants déjà supportés :

- ON/OFF global ;
- ON/OFF par produit ;
- pays ;
- business type ;
- organisation ;
- utilisateur ;
- plan ;
- entitlement ;
- environnement ;
- provider ;
- capability ;
- date d’effet ;
- rollout ;
- scheduling ;
- kill switch.

Chaque outil photo doit être activable séparément.

Exemple : crop gratuit, background removal inclus Pro, upscale désactivé, generative edit marketing-only.

---

## 17. Placement administration

L’activation d’une capability ne signifie pas apparition partout.

Les placements doivent être configurables :

- création produit MANSA Pro ;
- édition produit ;
- catalogue ;
- galerie ;
- profil Hub ;
- portfolio ;
- promotion ;
- Creative Studio ;
- réseaux sociaux ;
- campagne ;
- autres surfaces enregistrées.

---

## 18. Quality / Format Controls

Configurer notamment :

- résolution min / max ;
- aspect ratios ;
- poids max ;
- compression cible ;
- formats sortie ;
- presets thumbnails ;
- watermark taille / position ;
- background presets ;
- stripping / preservation des metadata ;
- workflow alt-text / accessibilité lorsque pertinent.

---

## 19. Quotas, Entitlements et Pricing

Les quotas peuvent porter sur :

- images / jour ;
- images / mois ;
- stockage ;
- poids ;
- temps GPU ;
- upscale ;
- background removal ;
- génération ;
- organisation ;
- utilisateur ;
- plan.

Modes commerciaux :

- Free ;
- inclus ;
- quota ;
- add-on ;
- usage-based ;
- custom contract ;
- promotion ;
- unavailable.

Aucun prix ni quota n’est hardcodé dans l’application.

Les coûts techniques provider restent séparés du prix facturé au professionnel.

---

## 20. Storage & Retention

Configurer séparément :

- originaux ;
- dérivés ;
- brouillons ;
- rejected outputs ;
- fichiers temporaires ;
- cache / CDN ;
- provenance ;
- logs opérationnels.

Supporter :

- rétention par pays ;
- rétention par organisation ;
- suppression utilisateur si applicable ;
- legal hold ;
- purge automatique des temporaires ;
- minimisation.

---

## 21. Privacy

Ne pas envoyer un média à un provider externe si la combinaison suivante ne l’autorise pas :

- policy ;
- pays ;
- type de donnée ;
- consentement lorsque nécessaire ;
- contrat ;
- entitlement ;
- provider privacy capability ;
- no-training requirement ;
- localisation / transfert autorisé.

Les photos privées liées à une réservation, un dossier ou un échange ne doivent pas être mélangées avec les assets marketing/publics.

---

## 22. Security

Le moteur doit appliquer au minimum :

- isolation tenant ;
- chiffrement en transit ;
- chiffrement au repos selon policy ;
- secrets provider hors code ;
- RBAC / ABAC ;
- signed URLs ;
- expiration ;
- anti-replay pour callbacks ;
- idempotency ;
- rate limits ;
- validation des destinations ;
- journalisation adaptée ;
- contrôle des uploads.

---

## 23. Résilience

Si un provider IA externe tombe :

- les fonctions locales continuent ;
- les fonctions basiques continuent si indépendantes ;
- un fallback peut être utilisé si autorisé ;
- seule la capability affectée peut être désactivée proprement ;
- aucun écran ne doit prétendre qu’une transformation a réussi si elle a échoué.

Les traitements serveur doivent supporter :

- queue ;
- retry ;
- backoff ;
- dead-letter si nécessaire ;
- idempotence ;
- reprise upload ;
- absence de double quota / double facturation sur retry idempotent.

---

## 24. Audit

Journaliser les changements sensibles de configuration :

- qui ;
- quand ;
- scope ;
- ancienne valeur ;
- nouvelle valeur ;
- raison ;
- approbateur si requis ;
- date d’effet.

Sont notamment audités :

- provider ;
- routing ;
- quota ;
- prix ;
- entitlement ;
- quality policy ;
- retention ;
- truthful-image rule ;
- privacy policy ;
- placement ;
- kill switch.

---

## 25. Analytics

Mesures minimales :

- images traitées ;
- capability utilisée ;
- succès / échec ;
- temps traitement ;
- acceptance rate avant/après ;
- publication Hub / Marketing ;
- stockage ;
- bande passante économisée ;
- coût estimé / réel ;
- provider health ;
- fallback usage ;
- erreurs ;
- cache hit ;
- appels externes évités.

Les analytics doivent respecter minimisation et privacy.

---

## 26. Modèle de données conceptuel

Réutiliser les modèles existants lorsqu’ils couvrent le besoin. Sinon introduire des équivalents cohérents aux concepts suivants :

- `AIProvider`
- `AIModel`
- `ModelVersion`
- `AICapability`
- `AIRoutingPolicy`
- `AIBudget`
- `MediaAsset`
- `MediaDerivative`
- `ImageTransformJob`
- `ImageTransformOperation`
- `BrandKit`
- `MediaPolicy`
- `TruthfulImagePolicy`
- `ContentProvenance`
- `MediaUsageBinding`

Les events et callbacks exposés doivent être versionnés, idempotents et minimiser les données sensibles.

---

## 27. Interaction avec MANSA Pro et MANSA Hub

### MANSA Pro

Le professionnel peut :

- prendre / importer une photo ;
- appliquer les capacités autorisées ;
- comparer avant/après ;
- valider ;
- appliquer son Brand Kit ;
- publier la version validée ;
- revenir à une version précédente selon policy.

### MANSA Hub

Hub réutilise la version publiée / optimisée :

- catalogue ;
- fiche établissement ;
- galerie ;
- portfolio ;
- promotion ;
- autres surfaces autorisées.

Hub choisit automatiquement la variante média adaptée au contexte et au réseau.

---

## 28. Interaction avec le socle partenaire / bannières / transparence / sécurité

Ce document ne remplace aucun des blocs précédemment définis.

Restent obligatoires et pleinement applicables :

- Partner Registry et Partner Capability Model ;
- Partner Page Builder ;
- Dynamic Form Builder ;
- catégories et placements ;
- favoris / récents / saved identifiers ;
- Universal Search ;
- transparence client / partenaire ;
- attribution affiliate ;
- Partner Transaction ;
- settlement ;
- reconciliation ;
- pricing / commissions ;
- bannières universelles cliquables ;
- safe dependency / dead-link prevention ;
- contests / challenges / draws / rewards ;
- anti-fraud ;
- Sensitive Screen Policy ;
- Digital Rights Protection Policy ;
- screenshot / screen-recording events ;
- Share Safe Mode ;
- RBAC / ABAC ;
- maker-checker ;
- audit ;
- country rules ;
- entitlement ;
- feature flags / rollout.

Les médias de partenaires doivent en plus respecter les droits contractuels, la provenance et les politiques du partenaire concerné.

---

## 29. Tests d’acceptation obligatoires

Au minimum :

1. photo produit Pro -> crop local -> enhance -> before/after -> validation -> Hub ;
2. photo coiffeur -> logo -> galerie / portfolio ;
3. restaurant -> background cleanup autorisé ;
4. produit e-commerce -> generative misleading edit refusé ;
5. creative marketing -> generative edit autorisé selon policy ;
6. provider externe OFF -> fallback local/self-hosted ;
7. provider down ;
8. quota épuisé ;
9. entitlement modifié depuis Control -> effet sans nouvelle release ;
10. changement provider -> apps inchangées ;
11. réseau faible ;
12. upload interrompu -> reprise ;
13. duplicate job -> idempotence ;
14. aucun double quota sur retry ;
15. restauration original ;
16. purge retention ;
17. cross-tenant isolation ;
18. URL signée expirée ;
19. MIME / fichier invalide ;
20. malware / upload rejeté ;
21. analytics et coûts remontés ;
22. country privacy block ;
23. changement de model version avec provenance conservée ;
24. provider ne supportant pas capability -> UI/fallback propre ;
25. Brand Kit appliqué uniquement sur surfaces autorisées ;
26. thumbnail Hub n’utilise pas l’original haute résolution ;
27. Jini répond à une FAQ sans LLM si possible ;
28. Jini lit le statut réel d’un paiement depuis la source autoritative ;
29. Jini ne contourne jamais Eligibility / Risk / Entitlement ;
30. circuit breaker provider ;
31. budget AI dépassé -> policy conforme ;
32. média privé non envoyé au provider externe non autorisé.

---

## 30. Critères de sortie production

Le bloc AI / Jini / Media n’est prêt pour production réelle que si :

- le provider routing est testé ;
- les hard gates privacy/security fonctionnent ;
- les coûts sont mesurables ;
- les quotas sont idempotents ;
- les originaux ne sont pas écrasés silencieusement ;
- la provenance minimale existe lorsque requise ;
- les médias privés/publics sont séparés ;
- les URLs privées expirent ;
- les assets sont tenant-isolated ;
- le fallback est testé ;
- les politiques truthful-image sont appliquées ;
- les changements Control sont audités ;
- MANSA Pro et Hub ne dépendent d’aucun provider concret dans leur contrat produit.

---

## 31. Règle finale

**Les produits MANSA consomment des capabilities, jamais des fournisseurs.**

Le fournisseur, le modèle, la version, le coût, la localisation, la politique de confidentialité, le quota, le plan et le fallback sont des décisions de plateforme administrables et auditées.
