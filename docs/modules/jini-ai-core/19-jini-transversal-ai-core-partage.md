# 19 — Jini transversal / Jini AI Core partagé

## 1. Objet et vision

Jini AI Core est la couche d’intelligence artificielle transversale de Mansa. Elle ne doit pas être un chatbot isolé ni dupliquer Jini Voice : elle fournit un noyau commun, gouverné, observable et réutilisable par les applications Client, Commerce, TPE, Admin, Entreprise, État, Partenaires, API et Jini Voice.

Le Core orchestre compréhension, raisonnement encadré, recherche contextuelle, Skills, workflows et actions autorisées. Une réponse IA n’est jamais une autorisation financière : toute opération sensible reste soumise aux règles métier, permissions, contrôles de risque et mécanismes de confirmation du module concerné.

Aucun fournisseur IA, STT/TTS, traduction, banque, Mobile Money, téléphonie ou autre partenaire n’est considéré disponible sans contrat réel. Toutes les dépendances externes sont abstraites, configurables et remplaçables.

## 2. Objectifs

- offrir une expérience Jini cohérente sur tous les canaux ;
- mutualiser modèles, prompts, outils, Skills, mémoire autorisée et garde-fous ;
- supporter français, bambara et mélange français-bambara, puis d’autres langues par configuration ;
- permettre à Jini d’expliquer, rechercher, assister et déclencher des actions strictement autorisées ;
- séparer IA probabiliste et exécution financière déterministe ;
- minimiser les données transmises aux fournisseurs ;
- permettre routage multi-modèles, fallback, maîtrise des coûts et souveraineté progressive ;
- fournir audit, évaluation, sécurité, conformité et observabilité de niveau fintech.

## 3. Périmètre fonctionnel

Le Core comprend : AI Gateway, Model Router, Prompt Registry, Context Builder, Conversation Service, Skill Registry, Tool Gateway, Workflow Bridge, Knowledge/RAG Service, Language Service, Memory Policy, Safety & Policy Engine, Evaluation Service, Usage Metering, Cost Guardrails, Audit et administration.

Canaux : mobile Client, Commerce, Entreprise, web, portail Admin, Jini Voice, messagerie autorisée, API partenaires et interfaces État lorsque activées.

Hors périmètre : détention de fonds, ledger, décision de crédit finale, conseil financier réglementé autonome, passage d’ordre direct hors module Investissements, custody crypto, émission d’assurance, décision AML finale ou exécution téléphonique brute. Jini appelle les domaines concernés via contrats explicites.

## 4. Principes d’architecture

1. `AI Gateway` reçoit une requête normalisée avec tenant, canal, locale, contexte et niveau de risque.
2. `Policy Engine` détermine ce qui peut être envoyé, recherché, répondu ou exécuté.
3. `Context Builder` assemble uniquement le contexte nécessaire.
4. `Model Router` sélectionne une capacité abstraite selon langue, tâche, coût, latence, disponibilité et politique pays.
5. Le modèle peut proposer un `SkillCall`, jamais exécuter directement une mutation sensible.
6. `Tool Gateway` valide schéma, identité, consentement, RBAC/ABAC, limites, risque et idempotence.
7. Le service métier reste source de vérité et exécute ou refuse.
8. La réponse finale distingue clairement information, simulation et opération réellement exécutée.

## 5. Parcours principaux

### 5.1 Assistance financière personnelle
L’utilisateur demande « combien ai-je dépensé cette semaine ? ». Jini détecte la langue, vérifie la permission de lecture, récupère un agrégat minimisé du service Transactions/BI, répond dans la devise préférée et propose éventuellement un budget. Les transactions complètes ne sont pas envoyées au modèle si un agrégat suffit.

### 5.2 Français-bambara mixte
Une phrase peut contenir les deux langues. Le Language Service conserve le sens, évite une traduction forcée et choisit réponse française, bambara ou mixte selon préférence et confiance. Les variantes linguistiques sont évaluées par jeux de tests locaux avant activation production.

### 5.3 Action sensible
« Envoie 25 000 FCFA à X ». Jini extrait intention et paramètres, résout le bénéficiaire via un service autorisé, affiche montant, bénéficiaire, frais/taxes et total, puis délègue confirmation et authentification au parcours paiement. L’IA ne connaît ni PIN, ni secret, ni cryptogramme et ne contourne jamais les contrôles transactionnels.

### 5.4 Commerce/Entreprise
Jini peut résumer ventes, préparer facture, expliquer trésorerie, rechercher fournisseur, préparer paiement de masse ou workflow. Toute mutation respecte rôles, budgets, séparation des tâches et approbations.

### 5.5 Support
Jini consulte une base de connaissance versionnée, diagnostique sans inventer un statut, crée un ticket avec consentement et transfère à un humain avec résumé minimisé.

### 5.6 Jini Voice
Jini Voice consomme les mêmes Skills et politiques via API interne. STT/TTS/téléphonie restent des providers abstraits. Les règles BYOT et transfert humain du module 6 restent souveraines.

## 6. Skills et outils

Un Skill est un contrat versionné : `skillId`, domaine, description, intents, schéma entrée/sortie, permissions, niveau de risque, canaux, pays, langues, timeout, idempotence, feature flag, politiques de confirmation et propriétaire métier.

Catégories initiales : `accounts.read`, `transactions.search`, `spending.summarize`, `transfer.prepare`, `bill.prepare`, `invoice.create_draft`, `subscription.explain`, `savings.plan`, `investment.explain`, `merchant.sales_summary`, `support.ticket_create`, `state.service_explain`, `voice.transfer_prepare`.

Les Skills de mutation sont désactivables individuellement. Aucun Skill générique `execute_anything` n’est autorisé. Les paramètres produits par un LLM sont revalidés par JSON Schema et par le domaine métier.

## 7. Workflow Engine Bridge

Jini peut lancer ou poursuivre un workflow déterministe : collecte d’informations, branchement, approbation, attente, reprise, compensation et expiration. Chaque étape possède `workflowRunId`, état, acteur, données minimisées, deadline et trace d’audit.

États : `DRAFT`, `VALIDATING`, `WAITING_USER`, `WAITING_APPROVAL`, `RUNNING`, `PAUSED`, `COMPLETED`, `FAILED`, `CANCELLED`, `EXPIRED`, `COMPENSATING`, `COMPENSATED`.

Les workflows financiers utilisent idempotency keys, reprise après panne et saga/compensation quand nécessaire.

## 8. Modèle de données

### AIConversation
`id`, `tenantId`, `userId/pseudonymousActorId`, `channel`, `country`, `preferredLocale`, `status`, `retentionClass`, `createdAt`, `lastActivityAt`, `expiresAt`.

### AIMessage
`id`, `conversationId`, `role`, `contentRef/encryptedContent`, `detectedLanguages`, `sensitivityClass`, `tokenCount`, `createdAt`, `redactionState`.

### AIRequest
`id`, `conversationId`, `intent`, `riskLevel`, `modelRouteId`, `promptVersion`, `policyDecisionId`, `latencyMs`, `status`, `errorCode`, `usageId`.

### ModelProviderConfig
`id`, `providerType`, `capabilities`, `regions`, `allowedCountries`, `dataPolicyClass`, `enabled`, `priority`, `healthState`. Les secrets résident dans un secret manager, jamais en base ou dans ce document.

### PromptTemplate
`id`, `name`, `version`, `locale`, `template`, `status`, `riskClass`, `createdBy`, `approvedBy`, `effectiveAt`.

### SkillDefinition / SkillExecution
Contrat versionné et trace d’exécution avec paramètres redacted, décision de politique, statut, domaine cible, idempotency key et résultat minimisé.

### KnowledgeSource / KnowledgeDocument
Tenant, classification, version, pays, langue, ACL, validité, provenance, checksum, index status et dates de révision.

### MemoryItem
`scope`, `subjectId`, `category`, `valueRef`, `source`, `consentBasis`, `expiresAt`, `revokedAt`. Pas de mémoire permanente par défaut.

### AIEvaluation
Dataset/version, scénario, langue, métriques, résultat, reviewer et modèle/prompt testés.

### AIUsageRecord
Provider/capability, unités, coût technique estimé, tenant, canal, pays, sans contenu conversationnel inutile.

## 9. États

Conversation : `ACTIVE`, `HANDOFF`, `CLOSED`, `EXPIRED`, `BLOCKED`.
Requête : `RECEIVED`, `POLICY_CHECKED`, `ROUTED`, `GENERATING`, `TOOL_PENDING`, `COMPLETED`, `REFUSED`, `FAILED`, `TIMED_OUT`.
Skill : `PROPOSED`, `VALIDATED`, `AWAITING_CONFIRMATION`, `EXECUTING`, `SUCCEEDED`, `REJECTED`, `FAILED`, `EXPIRED`.
Prompt : `DRAFT`, `IN_REVIEW`, `APPROVED`, `ACTIVE`, `ROLLED_BACK`, `RETIRED`.

## 10. Règles métier critiques

- Le ledger et les services métier sont toujours sources de vérité.
- Le modèle ne fabrique jamais solde, frais, taux, cours, statut KYC ou statut transactionnel.
- Une information temps réel doit provenir d’un outil autorisé et indiquer son indisponibilité si l’outil échoue.
- Aucune donnée secrète d’authentification ne doit entrer dans le contexte IA.
- Les réponses à forte conséquence peuvent imposer disclaimer, source interne et transfert humain.
- Les outils de mutation exigent contrôle déterministe et confirmation selon politique du domaine.
- Les actions irréversibles ne sont jamais auto-exécutées sur simple interprétation conversationnelle.
- Toute réponse financière personnalisée réglementée est limitée selon pays et licences disponibles.

## 11. RBAC / ABAC

Rôles : utilisateur, commerçant, employé entreprise, approbateur, agent support, analyste risque, compliance, admin tenant, AI operator, AI auditor, super-admin restreint.

Attributs : tenant, pays, canal, type de compte, KYC/KYB, relation au compte, rôle entreprise, montant, sensibilité, horaire, device trust, risque, consentement, licence/produit disponible.

L’AI operator peut gérer modèles/prompts sans accéder par défaut aux conversations en clair. L’auditeur consulte traces redacted. Les changements de prompts ou politiques sensibles suivent maker-checker.

## 12. API internes

- `POST /internal/ai/v1/respond`
- `POST /internal/ai/v1/intents/resolve`
- `POST /internal/ai/v1/skills/{skillId}/prepare`
- `POST /internal/ai/v1/skills/{skillId}/execute`
- `GET /internal/ai/v1/conversations/{id}` selon permission
- `POST /internal/ai/v1/knowledge/search`
- `POST /internal/ai/v1/evaluations/run`
- `GET /internal/ai/v1/providers/health`

Toutes les mutations supportent correlation ID ; les exécutions idempotentes utilisent `Idempotency-Key`. Les API publiques ne doivent pas exposer directement un provider LLM.

## 13. Événements et webhooks

Événements internes : `ai.request.completed`, `ai.request.refused`, `ai.skill.proposed`, `ai.skill.executed`, `ai.handoff.created`, `ai.provider.degraded`, `ai.policy.violation`, `ai.budget.threshold_reached`, `ai.evaluation.regression`.

Les webhooks externes sont opt-in, signés, rejouables de façon contrôlée, sans prompt ni données sensibles par défaut. Retry exponentiel, dead-letter queue et identifiant d’événement unique.

## 14. Feature flags

Flags par pays/tenant/canal/cohorte : `jini.enabled`, `jini.voice_bridge`, `jini.mixed_fr_bm`, `jini.memory`, `jini.rag`, `jini.skill.<id>`, `jini.mutations`, `jini.provider.<type>`, `jini.streaming`, `jini.human_handoff`, `jini.offline_assist`.

Kill switch global et par Skill/provider, sans déploiement.

## 15. Administration

Console : providers et santé, routage, prompts versionnés, Skills, knowledge sources, langues, politiques, budgets techniques, quotas, taux d’erreur, latence, refus, handoffs, évaluations, incidents et audit.

Publication d’un prompt/policy sensible : brouillon → simulation → évaluation → approbation → activation progressive → monitoring → rollback possible.

## 16. Sécurité, confidentialité et données minimisées

- chiffrement en transit et au repos ;
- secrets hors prompts/logs ;
- redaction PII avant provider quand possible ;
- allowlist des champs par Skill ;
- défense prompt injection : séparation instructions/données, provenance RAG, filtrage des outils, aucune instruction issue d’un document ne modifie les permissions ;
- protection exfiltration et SSRF dans connecteurs ;
- validation stricte des sorties structurées ;
- rétention courte configurable des conversations ; export/suppression selon droit applicable ;
- télémétrie sans contenu brut par défaut ;
- fournisseurs évalués selon politique de résidence/transfert de données du pays.

## 17. Audit

Audit immuable : identité, tenant, canal, intention, versions modèle/prompt/policy/Skill, outils sollicités, décisions allow/deny, confirmations, exécutions, erreurs, handoffs et changements admin. Les contenus sensibles sont référencés/redacted ; les journaux ne deviennent pas une copie illimitée des conversations.

## 18. Fraude et abus

Détection : prompt injection, social engineering, extraction massive, enumeration de comptes, fraude au bénéficiaire, automatisation abusive, contournement KYC, tentatives d’obtenir secrets, spam et usage anormal de Skills.

Actions graduées : ralentir, challenge, bloquer Skill, exiger confirmation renforcée, transférer humain, créer signal Risk Engine. Jini ne révèle jamais règles antifraude détaillées à un acteur non autorisé.

## 19. Multi-pays / multi-devises

Chaque pays définit langues, produits autorisés, règles de données, capacités IA et disclaimers. Une fonctionnalité non contractée/licenciée reste masquée.

Les montants conservent devise ISO, précision et source. Jini ne convertit pas mentalement : il appelle le service Change pour un taux effectif/indicatif. Il distingue montant source, cible, taux, spread, frais et taxes.

## 20. Réseau faible et hors ligne

Mode dégradé : cache uniquement de contenus non sensibles autorisés, FAQ embarquée versionnée, file locale chiffrée pour demandes non transactionnelles et reprise réseau. Aucune opération financière n’est déclarée réussie hors ligne sans confirmation serveur. Les actions préparées expirent et sont revalidées à la reconnexion.

## 21. Intégrations abstraites

Interfaces : `LLMProvider`, `EmbeddingProvider`, `STTProvider`, `TTSProvider`, `TranslationProvider`, `KnowledgeConnector`, `ModerationProvider`, `ObservabilitySink`. Implémentations MOCK obligatoires pour développement/test. Aucun nom ou identifiant partenaire réel dans la logique métier.

## 22. Pricing & Commission Engine

Jini ne code aucun tarif en dur. Toute opération monétaire préparée par un Skill interroge le moteur central de pricing prévu au module 20.

Le moteur doit pouvoir appliquer : frais fixes, pourcentage, fixe + pourcentage, minimum, maximum, paliers, gratuité, nombre d’opérations gratuites, promotions, pays, devise, canal, type utilisateur, partenaire, volume, commissions Mansa/agent/commerçant/partenaire/apporteur, taxes séparées, dates d’effet/fin.

Jini présente uniquement le devis retourné par le moteur, avec version tarifaire. Avant confirmation, une simulation peut être recalculée si expirée. La transaction conserve son `PricingSnapshot` immuable : règles/version, base, frais, commissions, taxes, devise et total effectivement appliqués. Les changements sensibles exigent simulation, approbation, versioning et audit immuable.

Le coût technique IA (tokens, STT/TTS) est distinct des frais client. Il peut alimenter contrôle de marge/reporting sans devenir automatiquement un frais facturé.

## 23. Performance et résilience

Objectifs configurables par capacité : streaming rapide pour chat, timeout strict des outils, circuit breaker providers, retry uniquement si sûr, fallback modèle compatible, bulkhead par tenant, rate limits et quotas. Une panne IA ne doit jamais compromettre paiements/ledger.

Dégradation gracieuse : message clair, support humain ou parcours manuel. Pas de double mutation après retry.

## 24. Tests

### Fonctionnels
Intentions FR/BM/mixte, RAG, Skills lecture/mutation, confirmation, handoff, mémoire, expiration, multi-tenant, multi-pays, multi-devises et pricing snapshot.

### Sécurité
Prompt injection directe/indirecte, jailbreak, exfiltration, IDOR, tenant escape, tool poisoning, SSRF, secrets, replay, payload malformé, escalade RBAC/ABAC et abus de webhooks.

### IA/qualité
Golden datasets versionnés ; exactitude factuelle outillée ; taux d’hallucination ; tool-selection ; refus correct ; bambara/français mixte ; robustesse orthographique ; toxicité ; biais ; non-régression par prompt/modèle.

### Performance/résilience
Charge, streaming, provider timeout, panne totale, fallback, DLQ, reprise workflow, idempotence, chaos sur dépendances, saturation tenant et contrôle budget.

## 25. Ordre de développement

1. contrats domaine, AI Gateway et policy envelope ;
2. Model Provider abstraction + MOCK ;
3. Conversation Service et minimisation ;
4. Prompt Registry/versioning ;
5. Language Service FR/BM/mixte ;
6. Skill Registry + Tool Gateway read-only ;
7. RAG/Knowledge avec ACL ;
8. Skills de mutation en mode `prepare` ;
9. confirmation + Workflow Bridge ;
10. Jini Voice bridge ;
11. administration, audit et usage ;
12. evaluation harness/red-team ;
13. memory opt-in ;
14. routage multi-provider/fallback ;
15. déploiement progressif pays/tenant.

## 26. Critères d’acceptation

- un même Core sert au moins Client, Commerce et Jini Voice sans dupliquer les politiques ;
- aucune mutation sensible n’est exécutée directement par le modèle ;
- chaque Skill est versionné, permissionné, audité et désactivable ;
- FR, BM et FR/BM mixte disposent de tests de non-régression ;
- le contexte provider est minimisé et les secrets sont exclus ;
- RAG respecte tenant/ACL/provenance ;
- RBAC/ABAC empêche lecture et action inter-tenant ;
- provider indisponible entraîne fallback ou dégradation sûre ;
- les retries ne produisent aucune double transaction ;
- toute opération payante affiche le pricing déterministe du moteur central et conserve un `PricingSnapshot` historique ;
- prompts/policies sensibles suivent simulation, approbation, versioning et rollback ;
- audit permet de reconstruire la décision technique sans stocker inutilement les données brutes ;
- aucun partenaire externe n’est présenté comme actif sans configuration et contrat réel ;
- kill switches globaux, provider et Skill fonctionnent sans redéploiement ;
- tests fonctionnels, sécurité, IA, performance et résilience sont intégrés à la CI avant activation production.

## 27. Définition de terminé

Le module est considéré prêt à implémenter lorsque contrats API/événements, schémas de données, matrice RBAC/ABAC, politiques de données, Skill contracts, jeux d’évaluation FR/BM, mocks providers, règles de confirmation, intégration Risk/Pricing, dashboards SLO et runbooks d’incident sont versionnés et validés. Toute activation réelle dépend ensuite des licences, contrats, validations conformité et capacités partenaires applicables.