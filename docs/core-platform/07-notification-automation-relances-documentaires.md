# MANSA Core Platform — Automatisation des notifications, relances et pièces manquantes

## 1. Objet et statut normatif

Ce document complète `docs/core-platform/06-notification-engine-central.md` et rend explicites les règles d’automatisation des notifications, relances, échéances et demandes de pièces dans MANSA.

Il s’applique à tous les domaines susceptibles d’attendre une action utilisateur, commerçant, agent, entreprise, partenaire ou employé MANSA : KYC/KYB, conformité, support, crédit, assurance, investissement, succession, factures, contrats, litiges, onboarding, cartes/TPE, opérations entreprise, programmes publics et autres parcours activés.

Une relance est une conséquence d’un état métier existant. Elle ne doit jamais créer artificiellement une nouvelle obligation métier, modifier un statut financier, contourner un consentement ni inventer une exigence réglementaire.

## 2. Objectifs

Le moteur doit :

- déclencher automatiquement une notification quand une action ou un document est requis ;
- relancer selon une cadence configurable tant que l’action n’est pas satisfaite ;
- arrêter automatiquement les relances dès réception, validation, annulation, expiration ou clôture du besoin ;
- escalader vers un humain ou un canal supplémentaire lorsque la politique le prévoit ;
- éviter les doublons et le harcèlement ;
- gérer FR, bambara et langues/pays supplémentaires ;
- privilégier Inbox MANSA + push, utiliser l’e-mail pour documents et communications détaillées, puis SMS uniquement comme fallback/configuration critique ;
- fonctionner même si le client reste hors ligne plusieurs jours ;
- enregistrer chaque relance, tentative, résultat et décision dans l’audit.

## 3. Sources de déclenchement

Le système supporte quatre familles de déclencheurs.

### 3.1 Événement métier immédiat

Exemples :

- `KYC_DOCUMENT_REQUIRED` ;
- `KYB_DOCUMENT_REQUIRED` ;
- `ADDITIONAL_INFORMATION_REQUIRED` ;
- `ADDRESS_PROOF_REQUIRED` ;
- `SOURCE_OF_FUNDS_REQUIRED` lorsque juridiquement applicable ;
- `CONTRACT_SIGNATURE_REQUIRED` ;
- `DISPUTE_EVIDENCE_REQUIRED` ;
- `INSURANCE_CLAIM_DOCUMENT_REQUIRED` ;
- `CREDIT_APPLICATION_DOCUMENT_REQUIRED` ;
- `ESTATE_DOCUMENT_REQUIRED` ;
- `MERCHANT_ONBOARDING_DOCUMENT_REQUIRED` ;
- `AGENT_ONBOARDING_DOCUMENT_REQUIRED` ;
- `EMPLOYEE_APPROVAL_REQUIRED` ;
- `PARTNER_ACTION_REQUIRED`.

L’événement produit immédiatement une notification initiale si sa politique est active.

### 3.2 Échéance temporelle

Exemples :

- document expirant dans 30/15/7/3/1 jours ;
- facture arrivant à échéance ;
- carte ou justificatif arrivant à expiration ;
- contrat à renouveler ;
- délai de réponse support/réclamation ;
- échéance de remboursement ou de cotisation ;
- date limite de transmission d’une pièce ;
- date prévue de revue KYC/KYB.

Les jalons sont configurables par pays, domaine, niveau de risque et type de document.

### 3.3 Évaluation périodique

Un scheduler peut rechercher les obligations encore ouvertes à intervalles réguliers, sans générer de doublon lorsque l’événement initial a déjà été traité.

Exemple logique :

```text
si requirement.status = OPEN
et nextReminderAt <= now
et reminderPolicy.active = true
alors créer ReminderOccurrence idempotent
```

### 3.4 Détection automatique

Exemples :

- document expiré ;
- document rejeté après contrôle ;
- dossier incomplet ;
- signature absente ;
- justificatif illisible ou non conforme ;
- pièce demandée non reçue à la date prévue ;
- webhook partenaire confirmant qu’une information supplémentaire est nécessaire ;
- tentative d’envoi échouée nécessitant un canal alternatif.

La détection ne doit jamais exposer dans la notification un motif interne sensible qui doit rester confidentiel.

## 4. Modèle de données

### ActionRequirement

- `id`
- `requirementType`
- `sourceDomain`
- `sourceResourceId`
- `recipientId`
- `tenantId?`
- `country`
- `status: OPEN | SUBMITTED | UNDER_REVIEW | SATISFIED | REJECTED | WAIVED | EXPIRED | CANCELLED | CLOSED`
- `priority: CRITICAL | HIGH | NORMAL | LOW`
- `essentiality: MANDATORY | OPERATIONAL | OPTIONAL`
- `openedAt`
- `dueAt?`
- `expiresAt?`
- `satisfiedAt?`
- `closedAt?`
- `reasonCodeSafe`
- `sensitiveReasonInternal?`
- `createdBy`
- `correlationId`

### RequiredDocument

- `id`
- `requirementId`
- `documentType`
- `status: MISSING | REQUESTED | UPLOADED | UNDER_REVIEW | ACCEPTED | REJECTED | EXPIRED | REPLACED | WAIVED`
- `requestedAt`
- `uploadedAt?`
- `reviewedAt?`
- `expiresAt?`
- `rejectionReasonSafe?`
- `documentReferenceId?`

Le modèle de notification ne contient pas le document brut.

### ReminderPolicy

- `id`
- `scopeCountry?`
- `scopeDomain?`
- `requirementType?`
- `documentType?`
- `priority`
- `scheduleDefinition`
- `maxReminders?`
- `cooldown`
- `channels[]`
- `fallbackChannels[]`
- `quietHoursPolicy`
- `escalationPolicyId?`
- `stopConditions[]`
- `status: DRAFT | REVIEW | APPROVED | ACTIVE | SUSPENDED | ARCHIVED`
- `effectiveFrom`
- `effectiveTo?`
- `version`

### ReminderOccurrence

- `id`
- `requirementId`
- `policyVersion`
- `sequenceNo`
- `scheduledFor`
- `triggeredAt?`
- `status: SCHEDULED | TRIGGERED | SENT | DELIVERED | FAILED | CANCELLED | SUPPRESSED | SKIPPED`
- `notificationId?`
- `idempotencyKey`
- `suppressionReason?`

## 5. Cadence de relance

La cadence ne doit jamais être codée en dur dans chaque module.

Exemples de politiques configurables :

```text
initiale : immédiatement
rappel 1 : +24 h
rappel 2 : +72 h
rappel 3 : J-7 avant date limite
rappel 4 : J-3
rappel 5 : J-1
rappel final : jour J
post-échéance : selon politique domaine/pays
```

Autres profils possibles :

- faible priorité : 1 rappel hebdomadaire ;
- KYC critique : cadence plus rapprochée avec escalade ;
- marketing : jamais réutiliser ce moteur pour contourner les règles de consentement ;
- support : rappels alignés sur SLA ;
- entreprise : approbations avec relance du valideur puis de son backup ;
- succession : cadence prudente, destinée uniquement aux personnes autorisées.

Le nombre de rappels, l’espacement et la période totale doivent être plafonnés afin d’éviter le spam.

## 6. Arrêt automatique des relances

Toute relance future doit être annulée ou supprimée lorsque :

- le document attendu est reçu puis accepté ;
- l’action demandée est accomplie ;
- le dossier passe à `SATISFIED`, `WAIVED`, `CANCELLED`, `EXPIRED` ou `CLOSED` ;
- une nouvelle exigence remplace l’ancienne ;
- le compte ou produit n’est plus éligible ;
- l’autorité métier annule la demande ;
- le destinataire n’est plus autorisé à recevoir l’information.

Un upload seul peut mettre la pièce en `UNDER_REVIEW` et suspendre les rappels « document manquant ». Si la pièce est ensuite rejetée, une nouvelle relance peut être générée à partir du nouvel état, avec un motif sûr et compréhensible.

## 7. Cas KYC/KYB et pièces justificatives

Le système doit couvrir notamment :

- pièce d’identité manquante ;
- justificatif de domicile manquant ;
- document expiré ou proche expiration ;
- document rejeté ;
- selfie/liveness à refaire lorsque le parcours le prévoit ;
- documents société manquants ;
- représentant légal ou bénéficiaire effectif à documenter ;
- information complémentaire demandée par l’équipe conformité ;
- revue périodique KYC/KYB.

Exemple de notification :

```text
Titre : Une pièce est nécessaire pour finaliser votre vérification
Corps : Ouvrez MANSA pour voir le document demandé et l’envoyer en toute sécurité.
```

L’écran verrouillé ne doit pas exposer un détail sensible tel qu’un soupçon AML, une catégorie de risque ou un document confidentiel.

## 8. Documents rejetés

Lorsqu’une pièce est rejetée :

1. le statut du document passe à `REJECTED` ;
2. une raison utilisateur sûre et localisée peut être fournie, par exemple `DOCUMENT_EXPIRED`, `IMAGE_UNREADABLE`, `WRONG_DOCUMENT_TYPE`, si autorisé ;
3. une nouvelle exigence de remplacement est ouverte ou l’exigence existante est réactivée ;
4. le moteur notifie et planifie de nouvelles relances ;
5. la raison interne détaillée reste réservée aux rôles autorisés.

## 9. Escalade

Une politique peut prévoir :

```text
push + Inbox
  -> e-mail
  -> second e-mail/push
  -> SMS fallback si critique et autorisé
  -> création/actualisation d’un dossier back-office
  -> attribution à Support/Compliance/Ops
```

L’escalade ne signifie jamais qu’un employé doit envoyer manuellement tous les rappels. L’intervention humaine apparaît uniquement lorsque le dossier dépasse un seuil, devient sensible, reste bloqué ou nécessite une décision.

## 10. Relances internes MANSA

Le même moteur peut produire des tâches/alertes internes pour :

- dossier KYC sans revue depuis X heures ;
- document client reçu mais non traité ;
- remboursement en attente d’approbation ;
- rapprochement non résolu ;
- litige proche SLA ;
- succession en attente d’un second approbateur ;
- partenaire n’ayant pas répondu ;
- incident sans owner ;
- contrôle de conformité arrivant à échéance.

Ces alertes sont séparées des notifications client et suivent leurs propres RBAC, SLAs et canaux.

## 11. Notifications de documents générés par MANSA

Le moteur doit aussi prévenir lorsqu’un document devient disponible :

- reçu ;
- relevé ;
- facture ;
- attestation ;
- contrat ;
- police d’assurance ;
- échéancier ;
- justificatif de règlement ;
- rapport entreprise ;
- document administratif autorisé.

L’e-mail peut contenir un lien sécurisé ou informer que le document est disponible dans MANSA. Les pièces sensibles ne doivent pas être jointes en clair lorsque la politique de sécurité impose une consultation authentifiée.

## 12. Signature et acceptation

Relances possibles pour :

- CGU/politique nécessitant une nouvelle acceptation lorsque juridiquement valide ;
- contrat à signer ;
- mandat ;
- consentement spécifique ;
- avenant entreprise ;
- autorisation de prélèvement ou paiement programmé selon produit.

L’acceptation doit être versionnée et prouvable. Une notification ne constitue pas elle-même une acceptation.

## 13. Canaux

### Inbox MANSA

Toujours privilégiée comme historique applicatif lorsque la communication doit rester consultable.

### Push

Canal instantané par défaut lorsque l’appareil dispose d’un token valide.

### E-mail

Canal privilégié pour :

- demande de documents ;
- rappels d’échéance ;
- contrats ;
- reçus/relevés ;
- communications détaillées ;
- confirmation qu’une pièce a été reçue ou acceptée.

### SMS

Réservé aux parcours explicitement configurés : fallback critique, sécurité ou exigence locale. Le coût doit être mesuré.

### WhatsApp/voice

Uniquement si un fournisseur, contrat, consentement/base légale et feature flag existent réellement.

## 14. Réseau faible et hors ligne

- les obligations ouvertes sont stockées côté serveur ;
- un appareil hors ligne ne fait pas disparaître la relance ;
- Inbox synchronisée à la reconnexion ;
- upload de document reprenable lorsque techniquement possible ;
- pas de multiplication des relances parce que le client n’a pas accusé réception hors ligne ;
- en cas de deadline critique, un fallback autorisé peut être utilisé sans dépendre du push.

## 15. Idempotence et anti-spam

Clé indicative :

`requirementId + policyVersion + sequenceNo + recipientId`.

Le moteur doit empêcher :

- deux rappels identiques déclenchés par scheduler concurrents ;
- double e-mail après retry fournisseur ;
- rappel « pièce manquante » après upload ;
- nouvelle relance après clôture ;
- boucle infinie après rejet ;
- plusieurs domaines relançant séparément la même obligation canonique.

Des limites de fréquence par destinataire/catégorie doivent exister.

## 16. RBAC/ABAC et maker-checker

Rôles indicatifs :

- `NotificationOps` : supervision des envois et files ;
- `TemplateManager` : templates sans accès aux données métier sensibles ;
- `ComplianceAnalyst` : ouverture/gestion de demandes KYC autorisées ;
- `ComplianceApprover` : validation de changements sensibles ;
- `SupportAgent` : visibilité limitée aux dossiers attribués ;
- `SecurityAdmin` : politiques de sécurité/fallback ;
- `Auditor` : lecture audit sans mutation.

ABAC : pays, tenant, domaine, niveau de sensibilité, dossier attribué et purpose-of-use.

Une modification importante d’une cadence `MANDATORY`, d’un canal critique ou d’un template réglementaire doit pouvoir nécessiter maker-checker.

## 17. Administration

L’admin doit permettre sans redéploiement :

- activer/désactiver une politique ;
- définir cadence et nombre maximal de relances ;
- définir canaux et fallback ;
- définir pays, langue, domaine et type de document ;
- régler quiet hours ;
- simuler une chronologie de relance avant publication ;
- prévisualiser FR/Bambara ;
- voir les obligations ouvertes et relances futures ;
- annuler une relance erronée avec justification ;
- suspendre globalement une catégorie ;
- consulter taux de complétion, délai moyen et coût par canal ;
- auditer chaque changement de politique.

## 18. API internes indicatives

```text
POST /internal/action-requirements
GET  /internal/action-requirements/:id
POST /internal/action-requirements/:id/submit
POST /internal/action-requirements/:id/satisfy
POST /internal/action-requirements/:id/waive
POST /internal/action-requirements/:id/cancel
POST /internal/action-requirements/:id/documents
POST /internal/action-requirements/:id/documents/:documentId/review
GET  /internal/reminders/due
POST /internal/reminders/:id/trigger
POST /internal/reminders/:id/cancel
```

APIs client :

```text
GET  /v1/me/requirements
GET  /v1/me/requirements/:id
POST /v1/me/requirements/:id/documents
```

Les uploads utilisent des mécanismes de stockage sécurisés et ne transitent pas dans les payloads de notification.

## 19. Webhooks et événements

Événements internes possibles :

- `action_requirement.opened`
- `action_requirement.satisfied`
- `action_requirement.expired`
- `required_document.requested`
- `required_document.uploaded`
- `required_document.accepted`
- `required_document.rejected`
- `reminder.scheduled`
- `reminder.triggered`
- `reminder.suppressed`
- `reminder.escalated`

Les webhooks externes éventuels doivent être signés, idempotents et limités au strict nécessaire.

## 20. Feature flags

Exemples :

- `notification_reminders_enabled`
- `document_reminders_enabled`
- `kyc_expiry_reminders_enabled`
- `email_document_reminders_enabled`
- `sms_critical_reminder_fallback_enabled`
- `internal_sla_escalations_enabled`
- `reminder_policy_simulation_enabled`

Scopes possibles : global, pays, tenant, domaine et cohorte.

## 21. Sécurité et confidentialité

- minimisation des variables injectées dans templates ;
- aucune pièce d’identité brute dans notification ;
- aucune donnée secrète ou motif AML interne sur écran verrouillé ;
- deep links authentifiés et autorisés ;
- pièces chiffrées selon l’architecture sécurité ;
- accès back-office journalisé ;
- rétention par type de dossier et politique pays ;
- exports administratifs minimisés ;
- audit immuable des demandes, relances, revues et changements de politique.

## 22. Métriques

Mesures minimales :

- nombre d’obligations ouvertes ;
- taux de complétion après rappel 1/2/3 ;
- délai médian de complétion ;
- taux de documents rejetés ;
- relances supprimées car action déjà satisfaite ;
- notifications envoyées par canal ;
- delivery/read rate lorsque mesurable ;
- coût e-mail/SMS/provider ;
- taux d’escalade humaine ;
- dossiers dépassant SLA ;
- erreurs scheduler et DLQ.

## 23. Tests fonctionnels

Couvrir au minimum :

1. document manquant -> notification initiale ;
2. aucune action -> relance programmée ;
3. upload avant rappel -> rappel annulé ;
4. document accepté -> toutes relances futures stoppées ;
5. document rejeté -> nouvelle relance correcte ;
6. document expirant -> J-30/J-7/J-1 selon policy ;
7. scheduler exécuté deux fois -> une seule occurrence ;
8. push échoué -> e-mail/fallback selon policy ;
9. utilisateur hors ligne -> Inbox retrouvée à la reconnexion ;
10. dossier fermé -> aucun rappel ;
11. quiet hours -> report sauf critique ;
12. dépassement SLA -> escalade back-office ;
13. changement de policy -> ancienne occurrence conserve sa version ;
14. FR et bambara -> template correct ;
15. contenu sensible -> absent du lock-screen.

## 24. Tests sécurité, performance et résilience

- tests d’accès horizontal aux requirements ;
- tests de fuite de documents via deep links ;
- tests de template injection ;
- charge scheduler sur grand volume d’échéances ;
- panne provider e-mail/push ;
- panne Redis/queue si utilisée ;
- replay massif après indisponibilité ;
- reprise sans double relance ;
- DLQ et reprocessing contrôlé ;
- test de suppression immédiate après satisfaction concurrente.

## 25. Ordre de développement

1. `ActionRequirement` + `RequiredDocument` ;
2. scheduler et `ReminderPolicy` versionnée ;
3. intégration Notification Engine central ;
4. arrêt automatique/suppression atomique ;
5. KYC/KYB et onboarding ;
6. e-mail/push/Inbox puis fallback SMS ;
7. admin policy simulator ;
8. escalades internes/SLA ;
9. métriques/coûts ;
10. extension aux autres domaines.

## 26. Critères d’acceptation

Le dispositif est acceptable lorsque :

- toute obligation peut déclencher une notification automatiquement ;
- toute relance est idempotente et traçable ;
- la cadence est administrable et versionnée sans modification du code ;
- une pièce reçue/acceptée stoppe automatiquement les relances correspondantes ;
- un rejet peut générer une nouvelle demande compréhensible sans révéler d’information sensible ;
- les dossiers en dépassement peuvent être escaladés ;
- Inbox/push/e-mail fonctionnent comme canaux principaux ;
- SMS reste configurable et maîtrisé en coût ;
- les contenus sont localisables FR/Bambara et extensibles ;
- les documents sensibles ne sont jamais exposés dans les notifications ;
- les rôles, audits et maker-checker protègent les changements sensibles ;
- le fonctionnement reste correct en réseau faible, panne fournisseur et replay ;
- les tests de non-régression démontrent l’absence de spam et de double relance.
