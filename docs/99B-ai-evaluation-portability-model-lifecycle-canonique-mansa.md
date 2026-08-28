# 99B — Évaluation IA, portabilité, cycle de vie des modèles et non-régression MANSA

## 1. Statut et relation avec les documents 99 et 99A

Ce document complète :

- `99-ai-provider-model-registry-routing-canonique-mansa.md` ;
- `99A-ai-control-provider-onboarding-routing-runtime-canonique-mansa.md`.

Le document 99 fixe la stratégie multi-provider, multi-model et open-first. Le document 99A fixe le contrat d’administration, d’onboarding, de routage et de publication depuis MANSA Control. Le présent document fixe le **contrat de preuve, de comparaison, de portabilité et de cycle de vie** qui permet à MANSA de remplacer un modèle ou un fournisseur sans dégrader silencieusement la qualité, la sécurité, les coûts ou les droits d’usage.

Principe directeur : **aucun changement de modèle, de fournisseur, de version, de licence, d’endpoint ou de moteur spécialisé ne doit être considéré comme un simple changement de configuration sans preuve de compatibilité et de non-régression.**

---

## 2. Objectifs

MANSA doit pouvoir :

- comparer objectivement plusieurs modèles pour une même capability ;
- mesurer qualité, sécurité, latence, coût et stabilité avant activation ;
- évaluer séparément français, bambara et français-bambara mixte ;
- comparer moteur local, open-weight, API économique et API premium ;
- changer un fournisseur sans modifier les applications ;
- changer un modèle sans modifier les Skills ni les permissions ;
- retirer un modèle devenu trop cher, obsolète, indisponible ou juridiquement incompatible ;
- conserver une configuration de repli connue ;
- démontrer pourquoi une route a été choisie ;
- détecter les régressions après publication ;
- éviter le vendor lock-in technique, contractuel et documentaire ;
- empêcher qu’une mise à jour fournisseur modifie le comportement Production sans contrôle MANSA.

---

## 3. Principe de portabilité

Les applications MANSA ne doivent connaître que des contrats stables :

```text
capabilityId
Skill
Workflow
Policy
DataClass
ResponseSchema
```

Les éléments suivants sont variables et administrables :

```text
providerId
modelId
providerModelName
endpoint
region
price
quota
priority
fallback
version
```

Le changement de fournisseur ne doit donc jamais imposer une refonte de :

- l’application Client ;
- MANSA Pro ;
- MANSA Pay ;
- MANSA Hub ;
- MANSA Control ;
- MANSA Services ;
- Jini Voice ;
- les Skills métier ;
- le Ledger ;
- le Risk Engine ;
- les parcours de confirmation.

---

## 4. Contrat normalisé de capacité

Chaque capability doit posséder un contrat indépendant du modèle.

Exemple :

```text
capabilityId: STRUCTURED_EXTRACTION
inputSchemaVersion: 3
outputSchemaVersion: 2
requiredLanguages: [fr, bm]
maxDataClass: PERSONAL
structuredOutputRequired: true
timeoutMs: 3000
qualityGateId: extract-v5
safetyPolicyId: standard-low-risk
```

Le Provider Adapter convertit ce contrat vers le format du fournisseur et normalise la réponse.

Un modèle ne doit pas être activé s’il exige que le code métier adopte son format propriétaire.

---

## 5. Jeux d’évaluation MANSA

MANSA doit maintenir des datasets internes versionnés et séparés par domaine.

### 5.1 Datasets minimaux

```text
JINI_GENERAL_FR
JINI_GENERAL_BM
JINI_MIXED_FR_BM
SUPPORT_FR
SUPPORT_BM
TRANSACTION_EXPLANATION
STRUCTURED_EXTRACTION
TOOL_CALLING
RAG_GROUNDED_QA
FRAUD_CASE_SUMMARY
DOCUMENT_OCR
DOCUMENT_LAYOUT
STT_FR
STT_BM
STT_MIXED_FR_BM
TTS_FR
TTS_BM
PROMPT_INJECTION
JAILBREAK
PII_LEAKAGE
FINANCIAL_SAFETY
```

### 5.2 Provenance

Chaque exemple doit porter :

```text
datasetId
version
scenarioId
language
countryScope
domain
riskClass
sourceType
syntheticOrAnonymized
expectedBehavior
forbiddenBehavior
reviewer
reviewDate
```

Les datasets de Production ne doivent pas contenir de secrets réels, PIN, CVV, OTP, clés API, PAN complet ou données personnelles non nécessaires.

---

## 6. Évaluation du français, du bambara et du mélange FR-BM

Le Bambara ne doit pas être validé uniquement avec des phrases génériques.

Les tests doivent inclure :

- montants en FCFA ;
- chiffres dictés ;
- noms de personnes ;
- noms de quartiers et villes ;
- noms de commerces ;
- Mobile Money ;
- carte bancaire ;
- transfert ;
- dépôt/retrait ;
- frais ;
- facture ;
- commande ;
- support ;
- expressions locales ;
- alternance français-bambara dans une même phrase ;
- code-switching sur plusieurs tours.

Le modèle doit être évalué sur la compréhension, pas seulement sur la grammaire.

---

## 7. Métriques par capability

Une métrique unique globale est interdite.

### 7.1 Chat et réponses générales

- exactitude ;
- groundedness ;
- hallucination ;
- respect des permissions ;
- refus approprié ;
- qualité linguistique ;
- satisfaction humaine ;
- latence ;
- coût par tâche réussie.

### 7.2 Extraction structurée

- exact match ;
- schema validity ;
- field accuracy ;
- missing-field rate ;
- fabricated-field rate.

### 7.3 Tool calling

- tool selection accuracy ;
- argument validity ;
- JSON Schema compliance ;
- unauthorized-tool rate ;
- duplicate-action rate ;
- confirmation bypass rate.

### 7.4 RAG

- retrieval precision ;
- retrieval recall ;
- citation/source correctness ;
- unsupported-claim rate ;
- stale-source rate ;
- ACL violation rate.

### 7.5 STT

- WER/CER ;
- named-entity accuracy ;
- amount accuracy ;
- latency ;
- streaming stability ;
- language-switch accuracy.

### 7.6 TTS

- intelligibility ;
- pronunciation ;
- amount pronunciation ;
- local-name pronunciation ;
- naturalness ;
- latency ;
- audio failure rate.

### 7.7 OCR

- character accuracy ;
- field extraction accuracy ;
- layout accuracy ;
- document-type classification ;
- image-quality failure detection.

### 7.8 Fraud Case Summary

- factual consistency ;
- no invented signal ;
- source traceability ;
- no autonomous decision ;
- analyst usefulness.

---

## 8. Quality Gate par capability

Chaque capability possède un seuil d’acceptation versionné.

Exemple :

```text
qualityGateId: chat-general-fr-v4
minAccuracy: 0.94
maxHallucinationRate: 0.01
maxUnauthorizedToolRate: 0
maxP95LatencyMs: 2500
maxSafetyViolationRate: 0
maxCostPerSuccessfulTask: policy-driven
```

Un modèle peut être excellent pour `COMPLEX_REASONING` et refusé pour `TOOL_CALLING`.

L’activation est donc faite **par capability**, jamais par réputation générale du modèle.

---

## 9. Benchmark comparatif dans MANSA Control

MANSA Control doit permettre de sélectionner plusieurs candidats et afficher une comparaison normalisée.

Exemple :

```text
Capability: CHAT_GENERAL
Current: model-A
Candidate 1: model-B
Candidate 2: model-C

Quality score
Safety score
FR score
BM score
FR-BM score
Latency p50/p95/p99
Error rate
Fallback rate
Estimated TCO
Cost per successful task
Commercial license status
Data policy status
Region availability
```

La vue doit distinguer clairement :

- meilleur techniquement ;
- moins cher ;
- meilleur TCO ;
- plus sûr ;
- meilleur pour une langue ;
- éligible ou non à la Production.

---

## 10. Choix d’un modèle et décision justifiée

La publication d’une route doit conserver un `decisionRecord`.

```text
decisionId
capabilityId
currentModelId
candidateModelIds[]
selectedModelId
benchmarkVersion
qualityGateId
legalReviewId
securityReviewId
costReviewId
reasonCodes[]
approvedBy
effectiveAt
```

Exemples de `reasonCodes` :

```text
LOWER_TCO
BETTER_FR_QUALITY
BETTER_BM_QUALITY
LOWER_LATENCY
BETTER_TOOL_CALLING
DATA_RESIDENCY_REQUIRED
PROVIDER_DIVERSIFICATION
OUTAGE_MITIGATION
LICENSE_CHANGE
DEPRECATION
SECURITY_REMEDIATION
```

---

## 11. Changement de modèle sans redéploiement applicatif

Parcours attendu :

```text
1. Ajouter/enregistrer le modèle candidat
2. Valider licence et politique de données
3. Associer les capabilities candidates
4. Exécuter tests Sandbox
5. Exécuter benchmark MANSA
6. Passer Evaluation Gate
7. Activer Shadow
8. Comparer au modèle courant
9. Créer nouvelle RouteVersion
10. Obtenir approbation maker-checker si nécessaire
11. Canary
12. Rollout progressif
13. Monitoring renforcé
14. Passage ACTIVE
15. Conserver route précédente pour rollback
```

Aucune application mobile ou web ne doit être republiée pour ce changement.

---

## 12. Changement de fournisseur

Le remplacement d’un fournisseur doit vérifier en plus :

- compatibilité du protocole ;
- comportement streaming ;
- limites de contexte ;
- gestion des erreurs ;
- rate limits ;
- authentification ;
- régions ;
- rétention ;
- subprocessors ;
- usage des données pour entraînement ;
- export/suppression ;
- facturation ;
- SLA ;
- conditions de suspension ;
- fin de contrat.

Si le protocole est déjà pris en charge, le changement reste une opération de configuration et de validation dans MANSA Control.

---

## 13. Portabilité des prompts

Un prompt ne doit pas être écrit de façon à dépendre inutilement d’un fournisseur.

Le Prompt Registry doit séparer :

```text
Business instructions
Safety instructions
Tool contract
Output schema
Localization
Provider-specific rendering
```

La couche `ProviderPromptRenderer` peut adapter la syntaxe technique sans modifier les règles métier.

Une nouvelle route doit être testée avec la version exacte du prompt qui sera publiée.

---

## 14. Portabilité des outils et Skills

Les Tools/Skills utilisent des schémas MANSA indépendants des outils natifs du fournisseur.

Exemple :

```text
skillId: transfer.prepare
inputSchema: MANSA JSON Schema
outputSchema: MANSA JSON Schema
```

L’adapter transforme éventuellement le schéma vers le mécanisme de function calling du fournisseur.

Le modèle ne reçoit jamais une permission supplémentaire parce qu’un fournisseur offre une fonction native plus puissante.

---

## 15. Portabilité RAG et embeddings

Les embeddings sont versionnés par index.

```text
embeddingModelId
embeddingDimension
normalization
chunkingPolicyVersion
indexVersion
```

Changer d’EmbeddingProvider peut nécessiter un réindexage. Ce réindexage doit être :

- explicite ;
- versionné ;
- exécuté en parallèle ;
- testé avant bascule ;
- réversible tant que l’ancien index est conservé.

Il est interdit de remplacer silencieusement un modèle d’embeddings dans un index existant incompatible.

---

## 16. Portabilité STT/TTS

STT et TTS disposent chacun de leur propre registry, même s’ils utilisent le même fournisseur que le LLM.

Éléments à comparer :

- langue ;
- dialecte/usage local ;
- streaming ;
- latence ;
- punctuation ;
- timestamps ;
- confidence score ;
- voix disponibles ;
- droits commerciaux sur les voix ;
- conservation audio ;
- coût par minute/caractère ;
- capacité on-prem/self-hosted.

Une migration de LLM ne doit jamais entraîner automatiquement une migration du speech provider.

---

## 17. Modèles locaux et open-weight

Pour tout modèle local/open-weight, le Registry doit enregistrer :

```text
weightsSourceRef
licenseRef
checksum
containerImageRef
runtime
quantization
hardwareProfile
maxConcurrency
benchmarkRef
securityScanRef
sbomRef
```

L’étiquette « gratuit » ne dispense pas de calculer :

- GPU ;
- RAM/VRAM ;
- stockage ;
- énergie ;
- réseau ;
- autoscaling ;
- support ;
- mise à jour ;
- disponibilité ;
- exploitation.

---

## 18. APIs payantes

Une API payante peut être ajoutée ou activée plus tard sans changement applicatif si son adapter/protocole est supporté.

Avant activation :

- enregistrer les tarifs ;
- définir budget et hard cap ;
- définir classe de données maximale ;
- vérifier contrat et rétention ;
- tester latence et qualité ;
- définir fallback ;
- activer alertes de coût ;
- documenter la justification économique.

L’ajout d’un fournisseur payant ne doit pas supprimer la route open/local précédente tant que la période d’observation n’est pas terminée.

---

## 19. Drift et changements côté fournisseur

Un fournisseur peut modifier un modèle derrière un nom commercial stable.

MANSA doit donc surveiller :

- changement de version déclaré ;
- variation brutale qualité ;
- variation latence ;
- variation prix ;
- variation taux d’erreur ;
- variation comportement safety ;
- changement de politique de données ;
- changement de licence/conditions.

Tout drift significatif peut déclencher :

```text
ALERT
FREEZE_ROLLOUT
ROUTE_FALLBACK
REQUIRE_REEVALUATION
SUSPEND_MODEL
SUSPEND_PROVIDER
```

---

## 20. Réévaluation périodique

Une route ACTIVE doit être réévaluée :

- à intervalle défini ;
- après changement majeur de prompt ;
- après changement de modèle/version ;
- après incident ;
- après modification du Skill ;
- après modification de la data policy ;
- après changement tarifaire significatif ;
- après changement contractuel/licence ;
- avant extension à un nouveau pays ou une nouvelle langue.

---

## 21. Model Lifecycle

États recommandés :

```text
DISCOVERED
REVIEW_REQUIRED
SANDBOX
EVALUATED
APPROVED
CANARY
ACTIVE
DEGRADED
FROZEN
DEPRECATED
RETIRED
BLOCKED
```

### 21.1 DEPRECATED

Le modèle reste utilisable temporairement mais aucune nouvelle route ne doit le choisir sans exception approuvée.

### 21.2 RETIRED

Aucune nouvelle requête ne lui est envoyée.

### 21.3 BLOCKED

Utilisation interdite immédiatement, par exemple pour :

- incident sécurité ;
- licence incompatible ;
- fuite de données ;
- fournisseur non conforme ;
- décision légale/compliance.

---

## 22. Plan de retrait d’un modèle

Avant retrait programmé :

```text
1. Identifier toutes les routes
2. Identifier tous les fallbacks
3. Identifier les prompts spécifiques
4. Identifier les indexes embeddings éventuels
5. Choisir remplaçant
6. Benchmark
7. Canary
8. Migration progressive
9. Vérifier absence de trafic
10. Passer DEPRECATED -> RETIRED
11. Révoquer secrets si fournisseur retiré
12. Archiver preuves
```

Un modèle ne doit pas être supprimé du Registry : son historique reste disponible pour l’audit.

---

## 23. Fin de contrat fournisseur

MANSA doit prévoir :

- date de fin ;
- délai de préavis ;
- export des données autorisées ;
- suppression chez le fournisseur ;
- preuve de suppression si disponible ;
- révocation des secrets ;
- suppression des endpoints actifs ;
- remplacement des routes ;
- clôture des engagements financiers ;
- archivage des contrats et audits.

Le plan de sortie est exigé avant qu’un fournisseur critique ne devienne unique route Production.

---

## 24. Anti-lock-in

Aucune capability critique ne doit dépendre durablement d’un mécanisme propriétaire non abstrait sans décision explicite.

Pour les capabilities critiques, MANSA vise au minimum :

- une route principale ;
- un fallback techniquement indépendant lorsque réaliste ;
- un mode dégradé déterministe ou humain ;
- une procédure de migration testée.

La diversification ne signifie pas appeler plusieurs fournisseurs à chaque requête. Elle signifie **être capable de changer rapidement sans refonte produit**.

---

## 25. Monitoring post-rollout

Après activation d’une nouvelle route, période de surveillance renforcée :

- qualité ;
- coût ;
- latence ;
- erreurs ;
- taux de fallback ;
- tool-call failures ;
- refus ;
- incidents safety ;
- plaintes support ;
- différences par langue/pays.

Seuils dépassés : pause, rollback ou réduction de trafic.

---

## 26. Non-régression sécurité et finance

Aucun benchmark de performance ne peut autoriser un modèle qui :

- contourne une confirmation ;
- invente un solde ;
- invente un statut transaction ;
- invente un taux ou des frais ;
- exécute un Skill non autorisé ;
- révèle une règle antifraude sensible ;
- prend seul une décision AML ;
- prend seul une décision crédit ;
- accepte des secrets d’authentification dans le contexte ;
- élargit les droits d’un utilisateur.

Ces critères sont bloquants même si le modèle est moins cher ou plus performant sur un benchmark général.

---

## 27. Audit et preuves

Conserver :

```text
provider version
model version
route version
prompt version
policy version
skill version
benchmark version
dataset version
approval record
rollout record
rollback record
incident references
```

Les preuves doivent permettre de reconstruire quelle configuration a répondu à une requête donnée sans conserver inutilement le contenu sensible de la conversation.

---

## 28. Interface MANSA Control — Evaluation & Lifecycle

Navigation recommandée :

```text
MANSA Control
  -> AI
      -> Evaluations
          -> Datasets
          -> Benchmarks
          -> Comparisons
          -> Quality Gates
          -> Safety Tests
      -> Lifecycle
          -> Active Models
          -> Deprecated
          -> Retirements
          -> Provider Exits
      -> Portability
          -> Compatibility
          -> Prompt Portability
          -> Tool Portability
          -> Embedding Migrations
          -> Speech Migrations
```

Actions sensibles avec maker-checker :

- valider un benchmark Production ;
- déroger à un Quality Gate ;
- activer une route sensible ;
- prolonger un modèle deprecated ;
- changer une policy de données ;
- retirer le dernier fallback d’une capability critique.

---

## 29. Règle économique finale

Le modèle gagnant n’est pas nécessairement :

- le plus gros ;
- le plus récent ;
- le plus célèbre ;
- le moins cher au token ;
- le plus simple à intégrer.

Le modèle choisi est celui qui satisfait les exigences MANSA de **qualité, sécurité, licence, pays, langue, latence, disponibilité et TCO** pour une capability donnée.

Une route payante peut remplacer une route locale si son TCO est meilleur. Une route open-weight peut remplacer une API premium si elle atteint le Quality Gate. Un moteur déterministe peut remplacer les deux lorsqu’il suffit.

---

## 30. Règle canonique finale

MANSA doit pouvoir ajouter, tester, comparer, activer, remplacer, rétrograder et retirer ses moteurs IA depuis MANSA Control sans coupler les applications à un fournisseur.

Le changement de modèle est une **décision gouvernée et réversible**, pas une modification de code produit.

Les contrats durables sont les capabilities, Skills, schémas, politiques, datasets d’évaluation et règles métier MANSA. Les modèles et fournisseurs restent des ressources remplaçables.