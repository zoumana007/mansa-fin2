# MANSA Core Platform — Rules Engine, Provider Orchestration & Liability Governance

## 1. Objectif

Ce document formalise trois capacités qui ne doivent pas rester dispersées dans les intégrations :

1. un moteur central de règles métier configurable sans recoder chaque cas ;
2. une couche d’orchestration des fournisseurs et de bascule contrôlée ;
3. une matrice de responsabilités entre MANSA, banques, Mobile Money, réseaux cartes, acquéreurs, fournisseurs KYC, SMS/email, partenaires techniques et autres prestataires.

Il complète les documents d’intégration, API développeurs, paramètres globaux, fraude, pricing, notifications, paiements et partenaires existants.

## 2. Principes

- aucune règle critique ne doit dépendre uniquement d’un `if` codé en dur dans un écran ou un connecteur ;
- toute règle publiée est versionnée, datée, auditée, testable et réversible ;
- toute décision doit conserver le `ruleVersion` appliqué au moment de la transaction ;
- les connecteurs partenaires sont abstraits derrière des contrats internes stables ;
- une bascule fournisseur n’est permise que si le produit, la réglementation, la contractualisation et la cohérence financière le permettent ;
- MANSA ne masque jamais une responsabilité réglementaire ou financière derrière une abstraction technique.

## 3. Rules Engine central

### 3.1 Domaines de règles

- limites et vélocité ;
- risque/fraude ;
- pricing et commissions ;
- eligibility KYC/KYB ;
- routage fournisseur ;
- disponibilité par pays/devise/canal ;
- contrôles de bénéficiaire ;
- réserves et règlements ;
- notifications ;
- feature activation ;
- récupération de compte ;
- dormance ;
- règles d’opérations hors ligne ;
- SLA opérationnels et escalades.

### 3.2 Modèle de règle

`Rule`
- `id`
- `domain`
- `name`
- `description`
- `countryScope[]`
- `currencyScope[]`
- `entityScope[]`
- `productScope[]`
- `channelScope[]`
- `priority`
- `status: DRAFT | REVIEW | APPROVED | ACTIVE | PAUSED | RETIRED`
- `effectiveFrom`
- `effectiveTo?`
- `version`
- `conditionExpression`
- `actionExpression`
- `fallbackAction`
- `createdBy`
- `approvedBy?`
- `createdAt`

Le DSL de règles doit être limité, déterministe, validable et sans capacité d’exécution de code arbitraire.

### 3.3 Évaluation

Entrée normalisée : identité transaction, utilisateur, compte, produit, pays, devise, canal, partenaire, appareil, niveau KYC, score risque, montant, heure, bénéficiaire, historique agrégé et feature flags nécessaires.

Sortie : décision, code raison, ruleId, version, paramètres calculés, obligations de contrôle supplémentaires et trace d’évaluation.

L’évaluation doit être idempotente pour un même snapshot de contexte et la même version de règles.

### 3.4 Gouvernance

Les changements sensibles passent par `DRAFT -> REVIEW -> APPROVED -> ACTIVE` avec maker-checker. Les règles de forte portée peuvent nécessiter une fenêtre d’activation, simulation préalable, échantillonnage et rollout progressif.

Aucun changement actif ne réécrit rétroactivement une transaction historique.

## 4. Provider Registry central

### Provider
- `id`
- `type: BANK | MOBILE_MONEY | CARD_NETWORK | ACQUIRER | KYC | SMS | EMAIL | PUSH | FX | OTHER`
- `countryScopes[]`
- `currencyScopes[]`
- `capabilities[]`
- `environment: SANDBOX | RECETTE | PRODUCTION`
- `status`
- `slaProfileId`
- `contractProfileId`
- `riskTier`
- `dataResidencyConstraints[]`
- `healthPolicyId`

Les secrets ne sont jamais stockés dans ce registre : uniquement des références vers KMS/secret manager.

### ProviderCapability
Exemples : `PAYIN`, `PAYOUT`, `CASHIN`, `CASHOUT`, `CARD_AUTH`, `REFUND`, `REVERSAL`, `KYC_VERIFY`, `SMS_SEND`, `FX_QUOTE`.

## 5. Routing et failover

Le moteur de routage reçoit une intention métier et sélectionne un fournisseur compatible selon : disponibilité, pays, devise, produit, capacité, coût, taux de succès, latence, quotas, limites contractuelles, risque, maintenance et règles actives.

Stratégies possibles :
- fournisseur fixe ;
- priorité ordonnée ;
- active/passive ;
- répartition pondérée ;
- préférence coût/succès ;
- partenaire imposé par client ou banque sponsor.

Un failover automatique est interdit lorsque :
- il créerait un double débit potentiel ;
- la transaction est déjà acceptée mais non confirmée chez le premier fournisseur ;
- la destination change juridiquement ou contractuellement ;
- la deuxième route ne garantit pas les mêmes exigences KYC/AML ;
- le ledger ne peut pas déterminer avec certitude l’état de la première tentative.

Dans les cas ambigus, l’état doit passer en `PENDING_RECONCILIATION` ou équivalent et être résolu par interrogation, webhook, fichier de rapprochement ou traitement opérationnel.

## 6. Sandbox / recette / production

Chaque fournisseur possède des environnements séparés. Les données de test ne doivent pas être mélangées à la production. Les clés, webhooks, certificats, URLs, quotas, règles et jeux de données sont isolés par environnement.

Le passage production exige checklist de readiness : sécurité, signature webhook, idempotence, erreurs, retries, timeouts, reconciliation, charge, SLA, monitoring, rollback, support et contacts d’incident.

## 7. Webhooks partenaires

Tout webhook entrant doit être authentifié/signé lorsque le fournisseur le permet, horodaté, dédupliqué et traité de manière idempotente. Les payloads bruts sensibles sont minimisés ou chiffrés et leur durée de rétention est définie.

Tout webhook sortant client/partenaire comporte : eventId stable, version de schéma, signature, timestamp, retry exponentiel borné, dead-letter queue, visibilité de statut et possibilité de replay contrôlé.

## 8. Versioning API

Les contrats externes sont versionnés. Une modification cassante ne remplace jamais silencieusement une version active. Chaque version définit : date de publication, date de dépréciation, compatibilité, schémas, erreurs, scopes et migration.

Les événements/webhooks ont eux aussi un versioning de schéma indépendant du transport.

## 9. Matrice Responsibility & Liability

Pour chaque produit/flux, un enregistrement de gouvernance décrit au minimum :

- propriétaire du produit ;
- détenteur ou teneur du compte ;
- responsable de l’émission monnaie électronique ou instrument, lorsque applicable ;
- responsable KYC/KYB ;
- responsable screening sanctions ;
- responsable monitoring AML ;
- responsable autorisation de paiement ;
- responsable fonds clients/cantonnement ;
- responsable settlement ;
- responsable chargebacks/disputes ;
- responsable fraude ;
- responsable support niveau 1/2/3 ;
- responsable disponibilité fournisseur ;
- responsable incident et communication ;
- responsable protection des données par traitement ;
- responsable conservation réglementaire ;
- porteur du risque financier ;
- détenteur du contrat réseau/opérateur ;
- coûts facturés à MANSA vs au client/partenaire ;
- SLA, RTO/RPO et escalade.

### ResponsibilityAssignment
- `flowType`
- `country`
- `product`
- `partnerId`
- `responsibilityType`
- `party: MANSA | PARTNER | SHARED | THIRD_PARTY`
- `legalBasisOrContractRef`
- `effectiveFrom`
- `effectiveTo?`
- `approvedBy`
- `version`

Cette matrice est de gouvernance et ne remplace pas un contrat juridique signé.

## 10. RBAC / ABAC

Rôles : `RULE_VIEWER`, `RULE_EDITOR`, `RULE_APPROVER`, `PROVIDER_OPERATOR`, `PROVIDER_ADMIN`, `INTEGRATION_ENGINEER`, `FINANCE_RECONCILIATION`, `COMPLIANCE_APPROVER`, `LEGAL_GOVERNANCE`, `AUDITOR`.

ABAC : pays, environnement, fournisseur, montant maximal impacté, domaine de règle et sensibilité.

Une personne ne peut pas seule créer puis approuver une règle critique de fraude, limite, pricing ou routage financier.

## 11. Observabilité

Métriques minimales : taux de succès par fournisseur/capacité, erreurs par code, latence p50/p95/p99, timeouts, retries, backlog DLQ, écart reconciliation, taux failover, décisions rules engine, règles les plus déclenchées, décisions fallback et erreurs d’évaluation.

Alertes : baisse brutale du success rate, hausse des timeouts, webhook invalide en volume, double notification potentielle, incohérence d’état, failover anormal, règle générant un blocage massif, fournisseur indisponible.

## 12. API internes

- `POST /internal/rules/simulate`
- `POST /internal/rules`
- `POST /internal/rules/{id}/approve`
- `POST /internal/rules/{id}/activate`
- `GET /internal/providers`
- `POST /internal/providers/{id}/health-check`
- `POST /internal/provider-routing/simulate`
- `GET /internal/responsibility-matrix`
- `POST /internal/responsibility-matrix/versions`

## 13. Résilience

Le rules engine doit disposer d’une stratégie de cache contrôlé et de fallback explicite. En panne, chaque domaine doit connaître son comportement : fail-closed pour certaines décisions sécurité/compliance, fail-open limité seulement lorsque juridiquement et financièrement acceptable.

Le provider router ne doit jamais transformer une incertitude de paiement en nouvelle tentative chez un second fournisseur sans preuve que la première tentative ne peut pas avoir réussi.

## 14. Tests obligatoires

- mêmes inputs + même version = même décision ;
- priorité de règles déterministe ;
- simulation avant activation ;
- rollback de version ;
- approbation maker-checker ;
- fournisseur en panne avant envoi ;
- timeout après envoi mais avant réponse ;
- webhook du premier fournisseur après déclenchement d’un incident ;
- absence de double débit lors de failover ;
- changement de pays/devise ;
- environnement sandbox incapable d’appeler une production ;
- signature/replay webhook ;
- incompatibilité API version ;
- traçabilité responsabilité par flux ;
- charge élevée sur rules engine et router.

## 15. Critères d’acceptation

Le bloc est accepté lorsque les règles critiques peuvent être configurées, simulées, approuvées, versionnées et auditées sans modification applicative ; les transactions conservent la version de règle ; les fournisseurs sont abstraits par capacité et environnement ; le failover ne crée pas de double exécution ; chaque webhook est idempotent et supervisé ; les API sont versionnées ; et chaque flux financier critique possède une responsabilité explicite et versionnée entre MANSA et ses partenaires.