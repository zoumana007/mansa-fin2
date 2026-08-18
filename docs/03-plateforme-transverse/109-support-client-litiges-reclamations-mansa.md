# 109 — Support client, litiges et réclamations Mansa

## 1. Objet

Ce document définit le cahier des charges du module Support client, litiges et réclamations Mansa. Le module centralise la réception, la qualification, l’affectation, le traitement, l’escalade, la résolution et l’audit des demandes provenant des clients, commerçants, agents, entreprises, partenaires et administrations autorisées.

## 2. Objectifs

- fournir un point d’entrée unique pour le support ;
- rattacher les demandes aux utilisateurs, produits et transactions concernés ;
- distinguer demande générale, incident, réclamation et litige financier ;
- prioriser les cas urgents ;
- suivre les SLA et escalades ;
- assurer une traçabilité complète ;
- permettre une intégration prudente de Jini ;
- mesurer qualité, délais, volumes et satisfaction.

## 3. Intégrations

Le module s’intègre avec Identity, KYC/KYB, Wallet, Ledger, paiements, transferts, cartes, QR, TPE, Mobile Money, facturation, abonnements, fidélité, fraude et risque, notifications, Jini, Jini Voice, analytics, administration et services publics.

## 4. Principes non négociables

1. Le support ne modifie jamais directement un solde ou une écriture comptable.
2. Toute action sensible est autorisée et auditée.
3. Les données affichées sont limitées selon le rôle.
4. Les litiges financiers suivent un workflow dédié.
5. Toute résolution financière est exécutée par le domaine financier compétent.
6. Les délais sont configurables par pays, produit et partenaire.
7. Les pièces jointes sont contrôlées et stockées de manière sécurisée.
8. Démo, Recette et Production sont séparés.

## 5. Concepts principaux

- `SupportCase`
- `SupportConversation`
- `SupportMessage`
- `SupportParticipant`
- `SupportCategory`
- `SupportReason`
- `SupportPriority`
- `SupportAssignment`
- `SupportQueue`
- `SupportSlaPolicy`
- `SupportAttachment`
- `SupportNote`
- `SupportEscalation`
- `SupportResolution`
- `Dispute`
- `DisputeEvidence`
- `DisputeDecision`
- `RefundRequest`
- `CustomerSatisfactionSurvey`
- `SupportAuditEvent`

## 6. Types de dossiers

```text
QUESTION
REQUEST
INCIDENT
COMPLAINT
FINANCIAL_DISPUTE
CARD_DISPUTE
MERCHANT_DISPUTE
KYC_REVIEW
ACCOUNT_ACCESS
FRAUD_ALERT
TECHNICAL_ISSUE
PUBLIC_SERVICE_CASE
PARTNER_ESCALATION
```

## 7. États support

```text
NEW
OPEN
PENDING_CUSTOMER
PENDING_INTERNAL
PENDING_PARTNER
ESCALATED
RESOLVED
CLOSED
CANCELLED
```

## 8. États d’un litige

```text
CREATED
ELIGIBILITY_CHECK
EVIDENCE_REQUIRED
UNDER_REVIEW
PARTNER_REVIEW
DECISION_PENDING
ACCEPTED
PARTIALLY_ACCEPTED
REJECTED
SETTLEMENT_PENDING
SETTLED
CLOSED
```

## 9. Priorités

```text
CRITICAL
URGENT
HIGH
NORMAL
LOW
```

La priorité dépend du motif, de l’impact financier, du risque, du statut du compte, du produit et du SLA applicable.

## 10. Canaux de création

Un dossier peut être créé depuis l’application Client, l’application Commerçant, le TPE, Admin Lite, le portail web, un canal e-mail autorisé, Jini Voice, un agent support, un webhook partenaire ou un événement interne.

Le canal d’origine est conservé dans l’historique.

## 11. Données minimales

Chaque dossier contient : identifiant, organisation, pays, type, catégorie, motif, priorité, statut, utilisateur ou entité concernée, canal d’origine, produit, transaction associée si applicable, date de création, SLA, équipe responsable et historique d’affectation.

## 12. Timeline unifiée

La timeline contient les messages, notes internes, changements de statut, affectations, escalades, pièces, événements partenaires, décisions, actions financières demandées, notifications et événements SLA.

Chaque entrée possède un auteur, une source, une date et un type.

## 13. Files de traitement

```text
GENERAL_SUPPORT
PAYMENTS
TRANSFERS
CARDS
MOBILE_MONEY
MERCHANTS
KYC_KYB
FRAUD_RISK
TECHNICAL
PUBLIC_SERVICES
PARTNER_OPERATIONS
```

Le routage utilise notamment le pays, la langue, le produit, la priorité, la compétence et la charge disponible.

## 14. SLA

Une politique SLA définit le délai de première réponse, le délai cible de résolution, le calendrier ouvré, les pauses autorisées, les règles d’escalade et les exceptions applicables.

Le système déclenche des alertes avant et après dépassement.

## 15. Contestation de transaction

Lorsqu’une transaction est contestée, le système vérifie l’appartenance de la transaction, son état, son type, sa date, l’éligibilité au litige, la présence éventuelle d’un dossier existant, le motif et les éléments nécessaires à l’instruction.

Le ticket ne modifie jamais directement la transaction d’origine.

## 16. Motifs de litige

```text
TRANSACTION_NOT_RECOGNIZED
DUPLICATE_TRANSACTION
WRONG_AMOUNT
CASH_NOT_RECEIVED
MERCHANT_NOT_PAID
SERVICE_NOT_RECEIVED
REFUND_NOT_RECEIVED
TRANSFER_TO_WRONG_RECIPIENT
PARTNER_TIMEOUT
TECHNICAL_ERROR
OTHER
```

## 17. Décision et règlement

Une décision de litige enregistre le résultat, le motif, la justification interne, le message destiné au client, le décideur, la date et l’éventuelle action financière requise.

Lorsqu’un remboursement est nécessaire, le module crée une `RefundRequest` vers le service financier compétent avec identifiant de transaction, montant, devise, motif, approbations et clé d’idempotence.

## 18. Séparation des responsabilités

Le support peut consulter, qualifier, demander une action et suivre son résultat. Il ne peut pas contourner les contrôles du domaine financier, du risque, du KYC ou des cartes.

Les opérations importantes peuvent exiger une validation à quatre yeux.

## 19. RBAC et isolation

Rôles prévus :

```text
SUPPORT_AGENT
SUPPORT_SENIOR
SUPPORT_SUPERVISOR
DISPUTE_AGENT
FRAUD_AGENT
COMPLIANCE_AGENT
OPERATIONS_AGENT
PARTNER_AGENT
PUBLIC_SERVICE_AGENT
SUPPORT_ADMIN
SUPER_ADMIN
```

Les droits sont également limités par pays, organisation, produit, file et sensibilité.

## 20. Jini et Jini Voice

Jini peut classer une demande, proposer une priorité, résumer l’historique, suggérer une réponse, identifier un article d’aide, relever les informations manquantes et proposer une escalade.

Jini Voice peut transmettre au dossier l’identifiant d’appel, la langue, la transcription autorisée, le résumé, l’intention et le résultat du routage.

Les décisions financières irréversibles restent soumises aux politiques métier et aux autorisations applicables.

## 21. API et événements

Opérations principales :

```text
createCase
getCase
searchCases
addMessage
addInternalNote
assignCase
changeStatus
escalateCase
createDispute
submitDisputeEvidence
decideDispute
requestRefund
closeCase
reopenCase
```

Événements principaux :

```text
support.case.created
support.case.assigned
support.case.escalated
support.case.resolved
support.case.closed
support.sla.at_risk
support.sla.breached
dispute.created
dispute.evidence.required
dispute.decided
refund.requested
customer.satisfaction.received
```

Les commandes et webhooks concernés doivent être idempotents.

## 22. Sécurité et audit

Le module applique authentification forte pour les agents, contrôle d’accès serveur, validation des entrées, chiffrement, scan des pièces jointes, limitation de débit, masquage des données et journalisation des opérations sensibles.

L’audit couvre notamment les consultations sensibles, affectations, changements de statut, escalades, décisions, demandes de remboursement, exports et changements de règles.

## 23. Observabilité

Métriques minimales : dossiers créés, backlog, première réponse, temps moyen de résolution, taux de réouverture, dépassements SLA, volume par motif, litiges acceptés ou rejetés, remboursements demandés, satisfaction et temps d’attente partenaire.

## 24. Tests

Les tests couvrent :

- transitions d’état ;
- calcul SLA ;
- routage ;
- permissions ;
- isolation multi-tenant ;
- création de litige ;
- idempotence ;
- escalades ;
- demande de remboursement ;
- webhooks partenaires ;
- notifications ;
- pièces jointes ;
- sécurité des accès.

## 25. Déploiement progressif

Ordre recommandé : support général, files et SLA, paiements/transferts, litiges, cartes et Mobile Money, fraude/conformité, commerçants et agents, services publics, automatisations Jini, analytics avancés.

## 26. Définition de terminé

Le module est terminé lorsque la documentation, les contrats, modèles de données, workflows, files, SLA, permissions, politiques de sécurité, événements, intégrations, observabilité, administration et tests sont cohérents avec le reste de Mansa, et qu’un nouveau pays, partenaire ou type de dossier peut être ajouté sans réécrire le cœur du support.

## 27. Intégration canonique MANSA Experience / Help / Action Engine

Le support est la couche d’escalade humaine et de gestion de dossier du moteur transversal défini dans `docs/90-advanced-controls-canonique-mansa.md`; il ne crée ni second Help Center, ni second Action Registry, ni moteur d’éligibilité concurrent. Le parcours de référence est `self-service contextuel → Jini si autorisé → humain → SupportCase`, avec possibilité d’entrer directement dans un chemin d’urgence lorsque la sécurité l’exige.

Une ouverture depuis `?`, `Aide`, `Un problème ?`, un statut cliquable, une transaction, une carte ou MANSA Pay transmet un `SupportContextEnvelope` minimisé et versionné. Il peut contenir les identifiants opaques de ressource/transaction/carte, produit, état autoritatif, pays, langue, surface, appVersion, reasonCode, actions déjà essayées, diagnostics et correlation IDs. Il ne transporte jamais PAN complet, CVV, PIN, OTP, secret, payload fournisseur brut ou donnée non nécessaire.

Le support réutilise obligatoirement :
- l’`Universal Action Registry` pour toute action déclenchable depuis une aide ou par un agent ;
- l’`Eligibility Engine` et les gates capability/legal/risk/provider/entitlement avant affichage et avant exécution ;
- le `Reason Engine` pour expliquer les échecs avec des codes stables/localisables sans dévoiler les règles antifraude ;
- les sources autoritatives transactionnelles pour statut, montant, frais, disponibilité et résultat provider ;
- le même `correlationId/causationId` de l’aide jusqu’au dossier, puis jusqu’à l’éventuelle commande métier.

L’agent ne doit jamais interpréter un CTA affiché comme une autorisation. Une action est réévaluée au moment de l’exécution et peut devenir `NOT_ELIGIBLE`, `PENDING_PROVIDER`, `FAILED` ou équivalent. L’interface doit refléter le résultat réel plutôt qu’un succès optimiste.

### Continuité et déduplication

Lors d’une escalade, le client ne ressaisit pas ce que MANSA connaît déjà de façon fiable. Le système conserve le diagnostic, l’article consulté, les actions tentées et leurs résultats. Avant création d’un nouveau dossier, une règle de déduplication recherche les cas ouverts compatibles par utilisateur/organisation, transaction/ressource, motif et fenêtre temporelle. La fusion éventuelle reste auditable ; les dossiers juridiquement distincts ne sont pas fusionnés artificiellement. Les incidents massifs peuvent créer une relation parent/enfant ou `IncidentLink` afin d’éviter des milliers d’enquêtes indépendantes tout en conservant chaque droit individuel de réclamation.

### Urgences et indépendance du content plane

Les parcours téléphone perdu, carte perdue/volée, compte compromis et opérations non reconnues disposent de routes natives prioritaires indépendantes du CMS/Experience. Une panne du contenu, de la recherche ou de Jini ne doit jamais empêcher un freeze/opposition, une révocation de session ou l’ouverture d’un dossier fraude lorsque ces actions sont disponibles. Les actions critiques continuent de passer par leurs services métier autoritatifs et leurs contrôles d’authentification/risque.

### Clients vulnérables, accessibilité et langues

Le support doit pouvoir marquer un besoin d’accessibilité ou d’assistance renforcée sans inférer ni exposer inutilement une donnée sensible. Les parcours critiques conservent une alternative sans animation/audio, un langage simple et une escalade humaine. La langue du dossier et la langue de réponse peuvent être distinctes ; toute traduction automatique d’un contenu critique reste soumise aux règles de validation prévues par le canon i18n/localisation.

## 28. Contrat opérationnel Experience-to-Support

Chaque passage de l’expérience vers le support doit produire une trace exploitable : `experienceContentVersion`, `actionDefinitionVersion?`, `reasonMappingVersion?`, `effectiveConfigVersion`, `supportContextVersion`, `correlationId`, `createdAt` et source/surface. Ces références permettent de reconstruire ce qui a été montré et proposé au moment du problème sans stocker inutilement le contenu complet dans le dossier.

Les pièces jointes entrantes restent en quarantaine jusqu’aux contrôles antivirus/type/taille ; les liens externes et deep links sont allowlistés. Les notes internes ne sont jamais réinjectées automatiquement dans un contenu client ou dans Jini. Les données de support utilisées pour analytics/recherche sont minimisées et séparées des données opérationnelles selon les politiques de rétention.

Les SLA définissent explicitement quand l’horloge démarre, se met en pause et reprend. `PENDING_PARTNER` ne suspend un délai réglementaire que si la règle applicable le permet. Une fermeture automatique pour silence client doit respecter les obligations de traitement et les recours disponibles.

Observabilité complémentaire : `self_service_resolution_rate`, `help_to_case_rate`, `jini_to_human_handoff_rate`, `duplicate_case_rate`, `action_from_support_success_rate`, `unknown_reason_rate`, `cms_degraded_support_entries`, `emergency_path_availability`, `context_handoff_loss_rate`. Une hausse anormale d’un reasonCode, d’un partenaire ou d’un article doit pouvoir ouvrir un signal Incident/Problem Management sans exposer de données personnelles dans les métriques.

Tests supplémentaires obligatoires : escalade depuis carte/transaction/MANSA Pay avec contexte prérempli ; action devenue inéligible entre affichage et clic ; provider pending/failure ; conservation des correlation IDs ; déduplication ; incident massif parent/enfant ; CMS indisponible avec urgence toujours accessible ; Jini indisponible avec transfert humain ; ancienne app/cache stale ; redaction des secrets ; fichier malveillant ; traduction/fallback ; accessibilité ; rétention/suppression ; séparation multi-tenant ; SLA en attente partenaire ; reconstruction de la version d’expérience affichée.
