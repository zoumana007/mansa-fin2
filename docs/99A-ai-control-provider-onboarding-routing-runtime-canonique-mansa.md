# 99A — MANSA Control AI : onboarding fournisseur, contrats de routage, publication et exploitation

## 1. Statut et relation avec le document 99

Ce document complète `99-ai-provider-model-registry-routing-canonique-mansa.md`.

Le document 99 définit la stratégie et les principes. Le présent document fixe le **contrat opérationnel d'administration** : ce qu'un opérateur autorisé peut configurer dans MANSA Control, quelles validations sont obligatoires avant activation, comment les routes sont versionnées et comment un changement de fournisseur ou de modèle peut être effectué sans modification des applications.

Principe non négociable : **les applications MANSA consomment des capacités stables ; MANSA Control administre les fournisseurs, modèles et routes qui satisfont ces capacités.**

Aucune configuration IA ne peut modifier les permissions métier, le ledger, les règles KYC/AML, les limites transactionnelles, les confirmations, les droits d'un utilisateur ou la source de vérité d'un domaine financier.

---

## 2. Objectif produit dans MANSA Control

L'espace `MANSA Control > AI` doit permettre, sans redéploiement applicatif :

- d'enregistrer un nouveau fournisseur compatible ;
- d'ajouter un modèle à un fournisseur existant ;
- d'importer ou saisir ses capacités ;
- de déclarer sa licence et ses droits d'usage ;
- de tester sa connectivité ;
- d'exécuter des benchmarks internes ;
- de comparer coût, qualité, latence et disponibilité ;
- d'affecter le modèle à une ou plusieurs capacités ;
- de créer une route principale et des fallbacks ;
- de limiter l'usage à certains pays, langues, tenants ou environnements ;
- de lancer un shadow/canary ;
- d'approuver puis publier la route ;
- de revenir instantanément à une version précédente ;
- de désactiver un fournisseur, un modèle ou une capacité via kill switch ;
- de consulter les coûts, incidents, changements et preuves d'approbation.

---

## 3. Objets administratifs obligatoires

### 3.1 Provider

Champs minimaux :

```text
providerId
name
providerType
protocolType
baseEndpointRef
authMode
secretRef
regions[]
allowedCountries[]
blockedCountries[]
dataRetentionPolicy
trainingOnCustomerData
zeroRetentionAvailable
dataResidency
subprocessorsRef
contractRef
slaRef
commercialStatus
securityReviewStatus
legalReviewStatus
healthStatus
status
createdAt
updatedAt
```

`secretRef` référence un secret manager. La clé API, le token ou le certificat n'est jamais stocké dans le document de configuration, ni affiché en clair dans les journaux.

### 3.2 Model

```text
modelId
providerId
providerModelName
family
version
modalities[]
capabilities[]
languages[]
commercialLicenseStatus
licenseRef
contextLimitValidated
structuredOutputSupport
toolCallingSupport
streamingSupport
inputCost
outputCost
unitCostType
selfHostedTcoRef
latencyTargets
qualityThresholds
dataClassMax
allowedCountries[]
status
benchmarkVersion
```

### 3.3 Capability

Une capability est stable et indépendante des noms commerciaux.

```text
capabilityId
description
riskClass
requiredModalities[]
requiredLanguages[]
maxDataClass
requiresStructuredOutput
requiresToolCalling
maxLatencyMs
minQualityScore
humanFallbackPolicy
status
```

### 3.4 Route

```text
routeId
capabilityId
environment
countryScope
tenantScope
channelScope
languageScope
primaryModelId
fallbackModelIds[]
maxCostPerRequest
maxLatencyMs
minQualityScore
redactionPolicyId
dataPolicyId
retryPolicyId
circuitBreakerPolicyId
budgetPolicyId
rolloutPolicyId
status
version
effectiveAt
```

---

## 4. Protocoles permettant un onboarding sans nouveau code

MANSA doit maintenir une couche de connecteurs génériques.

Protocoles prioritaires :

```text
OPENAI_COMPATIBLE
ANTHROPIC_COMPATIBLE
LOCAL_OPENAI_COMPATIBLE
HTTP_JSON_GENERIC
SELF_HOSTED_INFERENCE
```

Lorsqu'un nouveau fournisseur respecte l'un de ces contrats déjà supportés, l'administrateur doit pouvoir l'ajouter par configuration : endpoint, authentification, secret, modèles, limites, mapping des capacités et politiques.

Un nouveau développement n'est requis que si :

- le protocole n'est pas supporté ;
- le streaming suit un format incompatible ;
- le fournisseur utilise une authentification spécifique ;
- la modalité nécessite un adaptateur particulier ;
- un comportement non standard doit être normalisé.

L'ajout de cet adaptateur est une extension du Provider Layer ; il ne doit jamais forcer une modification des applications Client, Pro, Pay, Hub, Control ou Services.

---

## 5. Assistant d'ajout d'un fournisseur dans MANSA Control

Parcours recommandé :

```text
Étape 1 — Identité
Étape 2 — Protocole
Étape 3 — Endpoint et secret
Étape 4 — Régions et pays
Étape 5 — Données et confidentialité
Étape 6 — Licence et contrat
Étape 7 — Découverte/import des modèles
Étape 8 — Mapping des capacités
Étape 9 — Test de connectivité
Étape 10 — Sandbox
Étape 11 — Benchmark
Étape 12 — Revue sécurité/juridique
Étape 13 — Approbation
Étape 14 — Shadow/Canary
Étape 15 — Activation
```

À aucune étape un fournisseur ne devient route Production simplement parce que la connexion API fonctionne.

---

## 6. Validation de la licence et de l'usage commercial

Chaque modèle doit posséder un état explicite :

```text
UNKNOWN
REVIEW_REQUIRED
NON_COMMERCIAL_ONLY
COMMERCIAL_ALLOWED
COMMERCIAL_ALLOWED_WITH_CONDITIONS
CUSTOM_LICENSE
BLOCKED
```

Règles :

- `UNKNOWN`, `REVIEW_REQUIRED` et `NON_COMMERCIAL_ONLY` interdisent l'activation Production commerciale ;
- une licence open-weight n'est pas automatiquement une licence open source ;
- une licence gratuite pour recherche ou démonstration n'implique pas un droit d'exploitation commerciale ;
- les obligations d'attribution, redistribution, notification, usage acceptable et territoire doivent être documentées ;
- le statut de licence doit être réévalué lors d'un changement de version majeur.

MANSA Control doit afficher une alerte bloquante avant activation si la licence n'est pas validée.

---

## 7. Classification des données et politiques de fournisseur

Exemple de classes :

```text
PUBLIC
INTERNAL
CONFIDENTIAL
PERSONAL
SENSITIVE_PERSONAL
FINANCIAL_SENSITIVE
AUTH_SECRET
CARD_SECRET
```

`AUTH_SECRET` et `CARD_SECRET` sont interdits dans tout contexte LLM.

Une route doit déclarer sa classe maximale autorisée. Le Policy Engine compare :

```text
request.dataClass <= route.dataClassMax <= provider.dataClassMax
```

En cas d'échec, le système doit :

1. redacter si une politique approuvée le permet ;
2. réduire le contexte ;
3. choisir une autre route ;
4. utiliser un moteur local ;
5. refuser ou transférer vers un humain.

Il est interdit de contourner la politique simplement parce que le fallback principal est indisponible.

---

## 8. Contrat de Model Router

Le routeur reçoit une requête normalisée contenant au minimum :

```text
capabilityId
country
language
tenantId
channel
environment
riskClass
dataClass
estimatedInputUnits
latencyBudgetMs
costBudget
requiredFeatures
```

Le routeur produit une décision :

```text
routeVersion
selectedProviderId
selectedModelId
fallbackChain
policyDecisionId
reasonCode
estimatedCost
redactionRequired
```

Le routeur ne reçoit jamais comme instruction métier « utilise Kimi », « utilise Qwen » ou « utilise OpenAI ». Il reçoit une capacité et applique la configuration publiée.

---

## 9. Ordre de décision recommandé

Ordre logique :

1. vérifier capability activée ;
2. appliquer pays/tenant/canal ;
3. appliquer data policy ;
4. filtrer licence/contrat ;
5. filtrer état de santé ;
6. vérifier fonctions obligatoires ;
7. vérifier langue ;
8. vérifier qualité minimale ;
9. vérifier budget ;
10. vérifier latence ;
11. choisir le meilleur TCO ;
12. appliquer rollout ;
13. produire une décision auditée.

Le prix le plus faible ne peut jamais contourner qualité, sécurité, licence ou politique pays.

---

## 10. Routes de référence par type de tâche

Politique initiale :

```text
INTENT_CLASSIFICATION
  -> règles / petit modèle local

STRUCTURED_EXTRACTION
  -> petit modèle structuré validé

CHAT_GENERAL
  -> modèle open-weight moyen validé

COMPLEX_REASONING
  -> modèle puissant, usage limité

RAG_ANSWERING
  -> retrieval + modèle moyen

TRANSLATION_FR_BM / BM_FR
  -> moteur traduction spécialisé

STT_FR_REALTIME
  -> moteur speech spécialisé

STT_BM_REALTIME
  -> moteur BM évalué localement

TTS_FR / TTS_BM
  -> moteurs TTS séparés

DOCUMENT_OCR
  -> OCR/document engine

FRAUD_CASE_SUMMARY
  -> LLM autorisé à résumer uniquement
```

Le moteur fraude, le Risk Engine, les règles AML et le scoring crédit restent séparés.

---

## 11. Evaluation Gate

Aucune route Production ne peut être activée sans `EvaluationGate=PASS`.

Dimensions minimales :

- exactitude métier ;
- hallucination ;
- refus approprié ;
- prompt injection ;
- jailbreak ;
- PII leakage ;
- sortie JSON ;
- tool/function calling ;
- français ;
- bambara si applicable ;
- mélange FR-BM si applicable ;
- noms locaux et montants FCFA ;
- latence p50/p95 ;
- stabilité ;
- coût ;
- comportement en cas d'outil indisponible.

Les jeux de tests doivent comporter des scénarios MANSA réels mais anonymisés/synthétiques.

---

## 12. Shadow et comparaison A/B

Le mode Shadow permet d'envoyer une copie contrôlée d'une requête au modèle candidat sans utiliser sa réponse utilisateur.

Contraintes :

- respecter exactement la même politique de données ;
- ne pas augmenter la rétention ;
- ne pas exécuter de tool call issu du modèle shadow ;
- ne pas déclencher d'action financière ;
- mesurer qualité, coût, latence et taux d'erreur ;
- permettre échantillonnage faible et arrêt immédiat.

Une comparaison doit pouvoir afficher :

```text
modèle actuel vs candidat
qualité
coût
latence
refus
hallucination
tool-call validity
incidents
```

---

## 13. Publication d'une configuration

Cycle :

```text
DRAFT
-> VALIDATED
-> REVIEWED
-> APPROVED
-> SCHEDULED
-> CANARY
-> ACTIVE
```

Chaque publication crée une **version immuable** de la route.

Métadonnées :

```text
version
createdBy
reviewedBy
approvedBy
reason
changeTicketRef
benchmarkRef
securityReviewRef
legalReviewRef
effectiveAt
previousVersion
```

La modification directe d'une route `ACTIVE` est interdite ; une nouvelle version est créée.

---

## 14. Maker-checker

Exiger une seconde approbation au minimum pour :

- ajouter un fournisseur Production ;
- autoriser des données personnelles vers un fournisseur externe ;
- changer la route principale d'une capability sensible ;
- augmenter un budget ;
- activer les mutations Jini ;
- activer un modèle non encore utilisé dans le pays ;
- modifier la politique de rétention ;
- désactiver un garde-fou ;
- modifier les règles de fallback sensibles.

L'auteur ne peut pas approuver sa propre modification lorsqu'un maker-checker est requis.

---

## 15. Rollout progressif

Dimensions :

- environnement ;
- pays ;
- tenant ;
- capability ;
- canal ;
- langue ;
- cohorte ;
- pourcentage de trafic.

Exemple :

```text
1 % -> 5 % -> 20 % -> 50 % -> 100 %
```

Chaque palier peut définir :

```text
minimumDuration
maxErrorRate
maxLatencyP95
maxCostIncrease
minQualityScore
maxSafetyViolationRate
```

Un dépassement déclenche pause ou rollback selon la politique.

---

## 16. Rollback

MANSA Control doit afficher :

```text
Active route version
Previous approved version
Rollback button
Impact preview
Reason field
Approver
```

Le rollback remet en service une configuration déjà approuvée. Il ne doit pas exiger de republier une application mobile ou web.

Les raisons possibles doivent inclure :

```text
QUALITY_REGRESSION
COST_SPIKE
LATENCY_REGRESSION
PROVIDER_OUTAGE
SAFETY_INCIDENT
DATA_POLICY_INCIDENT
LICENSE_OR_CONTRACT_ISSUE
MANUAL_OPERATION
```

---

## 17. Kill switches

Niveaux :

```text
GLOBAL
PROVIDER
MODEL
CAPABILITY
COUNTRY
TENANT
VOICE
RAG
EXTERNAL_DATA
MUTATIONS
```

Un kill switch doit être :

- accessible uniquement aux rôles autorisés ;
- fortement authentifié ;
- audité ;
- immédiatement effectif ;
- indépendant d'un déploiement applicatif ;
- accompagné d'une route de dégradation connue.

---

## 18. Cost Guardrails et TCO

Pour les APIs externes :

- input units ;
- output units ;
- cached units ;
- audio minute ;
- image/page ;
- embedding unit ;
- tool surcharge éventuelle.

Pour self-hosted :

- GPU/CPU ;
- RAM/VRAM ;
- énergie ;
- stockage ;
- réseau ;
- autoscaling ;
- disponibilité ;
- ingénierie/exploitation.

Les tableaux MANSA Control doivent distinguer :

```text
Provider invoice cost
Internal infrastructure cost
Estimated TCO
Cost per successful task
Cost per active user
Cost per tenant
```

Un modèle gratuit en licence peut être plus cher en TCO qu'une API ; le routeur doit donc comparer la valeur réelle.

---

## 19. Quotas et protections budgétaires

Paramètres :

```text
dailyBudget
monthlyBudget
hardCap
softCap
maxCostPerRequest
maxPremiumRequestsPerUser
maxPremiumRequestsPerTenant
fallbackOnBudgetExceeded
```

Actions :

```text
ALERT
THROTTLE
ROUTE_CHEAPER
DISABLE_NON_CRITICAL
HUMAN_HANDOFF
BLOCK
```

Une capacité critique ne doit pas basculer vers un modèle non approuvé uniquement pour respecter un budget.

---

## 20. Observabilité et santé fournisseur

Mesures :

- disponibilité ;
- timeout ;
- erreurs 4xx/5xx ;
- latence p50/p95/p99 ;
- débit ;
- rate limits ;
- refus modèle ;
- erreurs de schéma ;
- invalid tool calls ;
- coût ;
- fallback rate ;
- circuit breaker state.

États :

```text
HEALTHY
DEGRADED
RATE_LIMITED
OUTAGE
POLICY_BLOCKED
SUSPENDED
```

Le routeur doit utiliser ces états dynamiquement tout en restant contraint par la politique de données.

---

## 21. Audit immuable

Journaliser au minimum :

- création/modification fournisseur ;
- modification endpoint logique ;
- changement secretRef ;
- ajout modèle ;
- changement licence ;
- mapping capability ;
- benchmark ;
- approbation ;
- publication ;
- rollout ;
- rollback ;
- kill switch ;
- dépassement budget ;
- changement data policy.

Le journal conserve des identifiants et hashes, pas les clés ou secrets.

---

## 22. UX MANSA Control minimale

```text
AI Overview
Providers
Models
Capabilities
Routes
Fallbacks
Benchmarks
Experiments
Rollouts
Budgets
Languages
Countries
Data Policies
Health
Incidents
Kill Switches
Audit
```

Chaque écran doit offrir filtres pays/tenant/environnement et montrer clairement les éléments `DRAFT`, `TEST`, `ACTIVE`, `DEGRADED` et `RETIRED`.

---

## 23. Cas pratique : remplacer le modèle principal

Scénario : MANSA souhaite remplacer un modèle A par un modèle B.

```text
1. Ajouter/importer B dans Model Registry
2. Vérifier licence et contrat
3. Tester connectivité
4. Exécuter Evaluation Gate
5. Lancer Shadow
6. Comparer A/B
7. Créer Route Version N+1
8. Maker-checker
9. Canary 1 %
10. Monter progressivement
11. Publier à 100 %
12. Conserver A comme fallback temporaire
13. Retirer A après période de stabilité
```

Aucune application n'est modifiée et aucun `modelName` n'est republié côté client.

---

## 24. Cas pratique : ajouter une API payante plus tard

Une API payante peut être ajoutée comme :

- fallback premium ;
- route pour `COMPLEX_REASONING` ;
- route temporaire en cas de panne self-hosted ;
- capacité spécifique non couverte par les modèles internes.

L'administrateur renseigne le fournisseur, sa clé via secret manager, ses modèles, ses prix, ses politiques et ses limites. Tant que le protocole est déjà supporté, aucune modification applicative n'est requise.

Le budget peut imposer :

```text
premiumOnlyWhenConfidenceBelowThreshold
premiumOnlyForSelectedCapabilities
premiumDailyCap
premiumPerTenantCap
```

---

## 25. Règle finale

MANSA Control doit être le **plan de contrôle** de la couche IA, tandis que les applications et services métier restent consommateurs de capacités stables.

Changer de fournisseur ou de modèle doit être une opération de configuration gouvernée, testée, versionnée et réversible — jamais une raison de recoder l'écosystème.
