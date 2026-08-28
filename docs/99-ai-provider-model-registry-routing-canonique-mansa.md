# 99 — AI Provider & Model Registry, routage multi-modèles et stratégie open-first MANSA

## 1. Statut et autorité

Ce document complète les spécifications Jini existantes et fixe le contrat canonique de sélection, d’administration et de remplacement des moteurs IA de MANSA.

Il ne remplace pas les règles de sécurité, de gouvernance, de Skills, de workflow, de données ou de séparation entre IA probabiliste et systèmes financiers déterministes. En cas de conflit, la règle la plus restrictive s’applique.

Principe directeur : **aucun modèle, fournisseur, endpoint, tarif, identifiant de modèle ou priorité de routage ne doit être codé en dur dans une application MANSA**.

MANSA doit pouvoir utiliser en priorité des solutions open-weight, open source ou auto-hébergées lorsque leur licence, leur qualité, leur sécurité et leur coût total sont compatibles avec la Production, tout en conservant la possibilité d’activer des fournisseurs payants depuis MANSA Control sans refonte applicative.

---

## 2. Objectifs

La plateforme IA doit permettre de :

- ajouter, désactiver ou remplacer un fournisseur depuis MANSA Control ;
- ajouter de nouveaux modèles d’un fournisseur déjà compatible sans modifier les applications ;
- router chaque requête vers la capacité la moins coûteuse satisfaisant les exigences de qualité et de sécurité ;
- séparer les modèles de chat, raisonnement, traduction, embeddings, STT, TTS, OCR/document AI, vision et modération ;
- configurer principal, fallback et secours ultime par capacité ;
- gérer pays, langues, tenant, canal, environnement, sensibilité des données et résidence ;
- limiter les dépenses par budget, quota, coût unitaire et circuit breaker ;
- tester un modèle en Sandbox/Shadow avant activation ;
- effectuer rollout, rollback et kill switch sans republier les applications ;
- conserver des preuves de benchmark, licence, sécurité et décision d’activation ;
- éviter la dépendance structurelle à un fournisseur unique.

---

## 3. Capacités abstraites obligatoires

Le code métier et les applications demandent une capacité, jamais un nom de modèle.

Exemples de `capabilityId` :

```text
CHAT_GENERAL
CHAT_LOW_COST
COMPLEX_REASONING
STRUCTURED_EXTRACTION
INTENT_CLASSIFICATION
RAG_ANSWERING
EMBEDDING_GENERAL
TRANSLATION_FR_BM
TRANSLATION_BM_FR
STT_FR_REALTIME
STT_BM_REALTIME
TTS_FR
TTS_BM
DOCUMENT_OCR
DOCUMENT_LAYOUT
VISION_GENERAL
CONTENT_MODERATION
FRAUD_CASE_SUMMARY
SUPPORT_SUMMARY
REPORT_GENERATION
```

Exemple interdit :

```text
useModel("qwen-...")
```

Exemple attendu :

```text
requestCapability("CHAT_GENERAL", context)
```

Le `Model Router` résout ensuite le modèle effectif selon la configuration active.

---

## 4. AI Provider Registry dans MANSA Control

Chaque fournisseur doit être administrable par fiche versionnée.

Champs minimaux :

- `providerId` stable ;
- nom commercial ;
- type : `SELF_HOSTED`, `OPENAI_COMPATIBLE`, `ANTHROPIC_COMPATIBLE`, `CUSTOM_API`, `MANAGED_CLOUD`, `LOCAL_EDGE` ;
- statut : `DRAFT`, `TESTING`, `APPROVED`, `ACTIVE`, `DEGRADED`, `SUSPENDED`, `RETIRED` ;
- endpoint logique ;
- référence de secret, jamais la clé elle-même ;
- régions disponibles ;
- pays autorisés/interdits ;
- politique de rétention du fournisseur ;
- politique d’utilisation des données ;
- capacités supportées ;
- SLA/health ;
- contraintes contractuelles ;
- propriétaire interne ;
- dates de revue sécurité et juridique.

### 4.1 Ajout sans recoder

Lorsqu’un fournisseur expose un protocole déjà supporté — notamment une API compatible OpenAI ou Anthropic — son onboarding doit pouvoir être fait par configuration : endpoint, secret, modèles, capacités, limites et politiques.

Un développement n’est requis que lorsqu’un fournisseur utilise un protocole réellement nouveau ou une fonction nécessitant un adaptateur spécifique. Cet adaptateur est ajouté une fois au Provider Layer ; les modèles ultérieurs de ce fournisseur restent administrables sans modification des applications.

---

## 5. Model Registry

Chaque modèle est une ressource indépendante du fournisseur.

Champs minimaux :

- `modelId` interne stable ;
- `providerId` ;
- identifiant fournisseur ;
- famille et version ;
- modalités : texte, image, audio, document ;
- capacités ;
- langues évaluées ;
- contexte maximal validé par MANSA ;
- support tool/function calling ;
- support sorties structurées ;
- coût entrée/sortie ou coût d’inférence interne ;
- latence p50/p95/p99 ;
- débit ;
- qualité par dataset MANSA ;
- licence et usage commercial ;
- classe de données maximale autorisée ;
- pays/régions autorisés ;
- statut et date de fin éventuelle ;
- version du benchmark ayant autorisé l’activation.

Un nouveau modèle ne devient jamais `ACTIVE` automatiquement après sa découverte.

---

## 6. Politique open-first, mais pas « gratuit à tout prix »

Ordre de préférence par défaut :

1. règle ou moteur déterministe sans LLM lorsque suffisant ;
2. modèle local/open-weight léger validé ;
3. modèle local/open-weight moyen validé ;
4. modèle open-weight plus puissant ;
5. API externe payante économique ;
6. modèle premium/fallback complexe ;
7. transfert humain si le risque ou l’incertitude l’exige.

Le coût à comparer est le **TCO réel**, pas seulement le prix par token : GPU, RAM/VRAM, électricité, exploitation, disponibilité, ingénierie, stockage, réseau et supervision doivent être pris en compte.

Une API payante peut donc être préférée temporairement si elle coûte réellement moins cher que l’auto-hébergement au volume courant.

---

## 7. Catalogue de référence initial — août 2026

Ce catalogue est un ensemble de **candidats**, pas une dépendance codée en dur. Les versions pourront être remplacées depuis MANSA Control.

### 7.1 Chat, extraction et raisonnement

- **Qwen3.8-27B** : candidat open-weight principal pour chat général, raisonnement et tâches multimodales ; la famille officielle Qwen3.8 est publiée sous Apache 2.0 et peut être servie via des endpoints compatibles OpenAI avec vLLM/SGLang.
- **Qwen3.5-4B / 9B** : candidats légers pour classification, extraction, reformulation, résumés simples et routage à fort volume.
- **Mistral Small 4** : candidat secondaire généraliste, multimodal et raisonnement, publié sous Apache 2.0.
- **Kimi K3** : candidat de classe frontier pour tâches rares et complexes uniquement après vérification officielle de la disponibilité des poids, de la licence applicable, des conditions commerciales, du coût d’inférence et de la politique de données au moment de l’activation. Il ne doit pas devenir le modèle par défaut pour les requêtes simples.

### 7.2 OCR et documents

- **PaddleOCR / PP-OCR / PP-Structure / PaddleOCR-VL** : candidats prioritaires pour OCR, extraction de structure et préparation de documents avant recours éventuel à un grand modèle multimodal. Le pipeline documentaire doit éviter d’envoyer systématiquement des pièces KYC complètes à un LLM externe.

### 7.3 Bambara et traduction

- Les modèles NLLB/MMS de Meta peuvent servir de référence de prototypage et d’évaluation pour le Bambara/Bamanankan.
- Toute variante sous licence non commerciale, notamment `CC-BY-NC`, est **interdite en Production commerciale MANSA sans droit/licence complémentaire explicite**.
- MANSA doit construire ses propres jeux d’évaluation FR, BM et FR-BM mixte : paiements, Mobile Money, cartes, support, commerce, lieux, noms propres et expressions locales.

### 7.4 STT/TTS

Le routage voix reste séparé du LLM conversationnel. Une session Jini Voice suit au minimum :

```text
Telephony -> VAD/segmentation -> STT -> Language Service -> Jini Core -> Skill/Workflow -> TTS
```

STT et TTS peuvent avoir des fournisseurs différents selon langue, pays, latence et qualité. Le modèle conversationnel ne doit jamais imposer le fournisseur audio.

---

## 8. Routage coût/qualité

Le `Model Router` calcule une route à partir de :

- capacité demandée ;
- langue détectée/préférée ;
- pays ;
- tenant ;
- canal ;
- niveau de risque ;
- classification de données ;
- coût maximal ;
- latence cible ;
- santé fournisseur ;
- qualité minimale ;
- disponibilité régionale ;
- contexte requis ;
- feature flags ;
- budget restant.

Exemple de stratégie :

```text
INTENT_CLASSIFICATION -> petit modèle local
CHAT_GENERAL -> modèle moyen open-weight
COMPLEX_REASONING -> modèle puissant
TRANSLATION_FR_BM -> moteur spécialisé
STT_FR_REALTIME -> moteur STT spécialisé
DOCUMENT_OCR -> OCR spécialisé
FRAUD_CASE_SUMMARY -> LLM de résumé, jamais moteur de décision fraude
```

Le routeur doit pouvoir refuser une route si aucune option ne satisfait la politique de données ou de sécurité.

---

## 9. Fallbacks et dégradation contrôlée

Chaque capacité possède :

- route principale ;
- fallback 1 ;
- fallback 2 facultatif ;
- mode dégradé ;
- politique de transfert humain ;
- timeout ;
- nombre maximal de retries ;
- circuit breaker.

Un fallback ne doit jamais élargir silencieusement la classe de données transmise. Par exemple, si un modèle local autorise des données sensibles mais que le fallback cloud ne les autorise pas, la requête doit être redacted, réduite ou refusée au lieu d’être envoyée telle quelle.

---

## 10. Budgets et Cost Guardrails

MANSA Control doit afficher par fournisseur, modèle, capacité, tenant, pays et canal :

- requêtes ;
- tokens/unités ;
- minutes STT/TTS ;
- pages OCR ;
- coût estimé ;
- coût réel rapproché lorsque disponible ;
- coût moyen par interaction ;
- coût par utilisateur actif ;
- latence ;
- taux d’erreur ;
- taux de fallback.

Contrôles : budget journalier/mensuel, alerte 50/75/90/100 %, hard cap, throttling, désactivation automatique non critique, bascule vers une route moins chère, exemption approuvée et journalisée.

---

## 11. Sandbox, shadow, benchmark et activation

Cycle obligatoire :

```text
DISCOVERED
-> LEGAL_REVIEW
-> SECURITY_REVIEW
-> SANDBOX
-> EVALUATED
-> SHADOW
-> APPROVED
-> CANARY
-> ACTIVE
```

Avant Production, évaluer au minimum : précision, hallucination, refus, prompt injection, tool calling, JSON structuré, français, bambara si concerné, mélange FR-BM, latence, coût, stabilité, PII leakage, jailbreak et comportement en contexte financier.

Un modèle payant peut être testé avec un faible quota sans devenir route par défaut.

---

## 12. Rollout, rollback et kill switches

MANSA Control doit permettre un rollout par : pays, tenant, cohorte, canal, capacité, langue, pourcentage de trafic et environnement.

Kill switches minimaux :

```text
ai.global.enabled
ai.provider.<id>.enabled
ai.model.<id>.enabled
ai.capability.<id>.enabled
ai.external_sensitive_data.enabled
ai.jini.mutations.enabled
ai.voice.enabled
ai.rag.enabled
```

Toute activation sensible suit maker-checker. Rollback vers la dernière configuration approuvée sans redéploiement des applications.

---

## 13. Fraude, risque, crédit, AML et argent réel

Les LLM ne sont jamais la source de vérité ni l’autorité finale pour :

- autoriser/refuser une transaction ;
- calculer un solde ;
- poster une écriture ledger ;
- décider seul un blocage fraude ;
- décider seul une alerte AML ;
- accorder/refuser seul un crédit ;
- établir un taux, frais ou FX ;
- valider juridiquement un KYC.

Priorité pour fraude : règles déterministes + vélocité + signaux device/comportement + modèles ML spécialisés + graphe/anomalies. Un LLM peut résumer un dossier, expliquer des signaux à un analyste ou préparer une investigation, mais ne remplace pas le Risk Engine.

---

## 14. RAG et mémoire

Le RAG doit utiliser un `EmbeddingProvider` configurable séparément du LLM génératif. Les sources conservent ACL, tenant, pays, langue, version, validité et provenance.

Le routeur ne doit envoyer au modèle que les passages nécessaires. Les secrets, PAN complet, PIN, CVV, OTP, clés, mots de passe et données d’un autre utilisateur sont exclus.

La mémoire Jini reste opt-in/policy-driven, limitée, révocable et avec expiration. Le changement de modèle ne doit pas entraîner une migration automatique de données vers le nouveau fournisseur.

---

## 15. Écran MANSA Control attendu

Navigation cible :

```text
MANSA Control
  -> AI
      -> Providers
      -> Models
      -> Capabilities
      -> Routing
      -> Fallbacks
      -> Languages
      -> Countries
      -> Data Policies
      -> Benchmarks
      -> Sandbox
      -> Rollouts
      -> Budgets & Costs
      -> Health
      -> Kill Switches
      -> Audit
```

L’administrateur autorisé doit pouvoir changer une route, tester le nouveau modèle, comparer qualité/coût, planifier le rollout et revenir en arrière sans changer le code des apps.

---

## 16. Contrat de non-régression

L’ajout d’un modèle ne doit jamais :

- donner de nouvelles permissions métier ;
- contourner un Skill ou Workflow ;
- augmenter automatiquement l’accès aux données ;
- modifier les règles de confirmation ;
- modifier les limites financières ;
- modifier le Ledger ;
- rendre un fournisseur externe source de vérité ;
- activer une licence incompatible.

Le Provider/Model Registry configure **comment une capacité IA est satisfaite**, pas **ce que l’utilisateur est autorisé à faire**.

---

## 17. Règle finale

MANSA doit rester capable de remplacer Qwen, Mistral, Kimi, un modèle interne ou tout fournisseur futur sans refonte produit. Les noms de modèles sont des données de configuration versionnées. Les contrats stables sont les capacités, Skills, politiques et APIs internes de MANSA.

La stratégie économique par défaut est : **déterministe quand possible, open/self-hosted quand pertinent, payant quand meilleur en TCO ou nécessaire, premium uniquement quand la valeur justifie le coût**.
