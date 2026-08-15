# MANSA Core Platform — Funds Control, Account Lifecycle & Beneficiaries

## 1. Objectif

Ce document est la référence centrale pour les exigences transversales suivantes de MANSA : suspension et gel de fonds sans perte d’historique, bénéficiaires enregistrés et de confiance, récupération et continuité d’un compte à travers son cycle de vie, comptes dormants, décès/succession et comptes mineurs ou sous contrôle lorsque le cadre réglementaire et les partenaires les autorisent.

Il complète sans remplacer `docs/account-lifecycle-closure.md`, `docs/account-recovery-trusted-access.md`, `docs/payments/transferts-p2p-et-beneficiaires.md`, les documents KYC/AML, le ledger, le moteur de risque, le moteur de notifications et les règles de rapprochement financier.

Les règles relatives au décès et à la succession sont volontairement configurables par juridiction. MANSA ne doit jamais inventer une qualité d’héritier, un document obligatoire, un délai légal ou un ordre successoral universel.

## 2. Principes non négociables

1. Aucune suspension, clôture ou procédure successorale ne supprime l’historique financier.
2. Aucun solde ne doit être « corrigé » par modification ou suppression d’une écriture ledger existante : toute correction est une nouvelle écriture compensatrice immuable.
3. Le gel porte sur la disponibilité des fonds ou sur des capacités transactionnelles, pas sur l’existence comptable du solde.
4. Toute décision sensible doit être explicable, auditée et reliée à une règle, un dossier, une autorité compétente ou une action humaine identifiée.
5. Les règles sont configurables par pays, entité légale, partenaire, produit, niveau KYC et profil de risque.
6. Une décision de blocage automatisée doit prévoir un parcours d’escalade et, lorsque requis, une revue humaine.
7. Le système applique la minimisation des données et ne stocke jamais plus d’informations successorales, familiales ou de tutelle que nécessaire.
8. **MANSA ne demande, ne récupère, ne réinitialise et n’utilise jamais le PIN, mot de passe, secret, biométrie ou session du défunt pour traiter une succession.**
9. Aucun employé ne doit « se connecter comme le client » ou usurper sa session afin de consulter le solde ou déplacer les fonds.
10. Le solde d’un compte décédé est consulté par des fonctions back-office dédiées, autorisées et auditées.
11. Un bénéficiaire enregistré, favori ou `TRUSTED` dans MANSA n’est jamais automatiquement considéré comme héritier légal.
12. Tout paiement successoral est une instruction administrative explicite, reliée au dossier, au ledger et aux preuves juridiques applicables.
13. Si les fonds sont juridiquement détenus ou cantonnés chez un établissement partenaire, MANSA ne contourne jamais ce partenaire : l’instruction suit le processus/API contractuellement autorisé puis fait l’objet d’un rapprochement.
14. La clôture définitive d’un compte décédé n’intervient qu’après règlement ou traitement de toutes les obligations et réconciliation des mouvements.

## 3. Types de contrôle des fonds et du compte

### 3.1 AccountStatus

- `ACTIVE`
- `RESTRICTED`
- `SUSPENDED`
- `DORMANT`
- `UNDER_REVIEW`
- `DECEASED_PENDING_SUCCESSION`
- `DECEASED_RESTRICTED`
- `CONTROLLED_MINOR`
- `CLOSURE_PENDING`
- `CLOSED`

`DECEASED_PENDING_SUCCESSION` peut être utilisé pendant la phase initiale de vérification. Après validation suffisante du signalement selon la politique locale, le compte passe à `DECEASED_RESTRICTED` ou à un état équivalent configuré.

### 3.2 FundsRestrictionType

- `OUTGOING_BLOCK`
- `INCOMING_BLOCK`
- `CASH_OUT_BLOCK`
- `TRANSFER_BLOCK`
- `CARD_BLOCK`
- `WITHDRAWAL_BLOCK`
- `PARTIAL_AMOUNT_HOLD`
- `FULL_BALANCE_HOLD`
- `LEGAL_HOLD`
- `FRAUD_HOLD`
- `COMPLIANCE_HOLD`
- `CHARGEBACK_RESERVE_HOLD`
- `MANUAL_OPERATIONAL_HOLD`
- `DECEASED_ACCOUNT_HOLD`

Une restriction précise obligatoirement : portée, montant si partiel, devise, motif normalisé, origine, date de début, date d’expiration éventuelle, règle ou dossier source, acteur initiateur, acteur approbateur si maker-checker, et conditions de levée.

## 4. Modèle de données canonique

### FundsRestriction

- `id`
- `accountId`
- `walletId?`
- `type`
- `scope`
- `amount?`
- `currency?`
- `reasonCode`
- `caseId?`
- `ruleId?`
- `legalReference?`
- `startsAt`
- `expiresAt?`
- `status: ACTIVE | RELEASED | EXPIRED | SUPERSEDED`
- `createdBy`
- `approvedBy?`
- `releasedBy?`
- `createdAt`
- `releasedAt?`

### Beneficiary

- `id`
- `ownerAccountId`
- `type: MANSA_ACCOUNT | BANK_ACCOUNT | MOBILE_MONEY | CARD_PAYOUT | OTHER`
- `displayName`
- `destinationTokenOrReference`
- `country`
- `currency?`
- `trustedStatus: STANDARD | TRUSTED | BLOCKED`
- `verificationStatus`
- `riskStatus`
- `createdAt`
- `lastUsedAt?`

Les coordonnées sensibles sont tokenisées/chiffrées selon leur nature. Un bénéficiaire supprimé de l’interface reste référencé dans l’historique des transactions déjà exécutées.

### AccountLifecycleCase

- `id`
- `accountId`
- `caseType: DORMANCY | DEATH | SUCCESSION | MINOR_CONTROL | CLOSURE | RECOVERY | LEGAL_HOLD`
- `status`
- `country`
- `assignedTeam`
- `requiredEvidence[]`
- `decisionLog[]`
- `openedAt`
- `resolvedAt?`

### DeceasedAccountCase

Un dossier décès spécialisé peut étendre `AccountLifecycleCase` ou être matérialisé comme agrégat dédié.

- `id`
- `accountId`
- `caseType: DECEASED_ACCOUNT_CASE`
- `country`
- `legalEntityId`
- `status: REPORTED | EVIDENCE_PENDING | UNDER_REVIEW | VERIFIED | RESTRICTED | CLAIMANTS_REVIEW | PAYOUT_PENDING | PAYOUT_IN_PROGRESS | RECONCILIATION_PENDING | READY_TO_CLOSE | CLOSED | REJECTED`
- `reporterIdentityRef`
- `reportingChannel: AGENCY | AUTHORIZED_POINT | SUPPORT | DIGITAL_PREDECLARATION | PARTNER | AUTHORITY`
- `reportingPointId?`
- `deathEvidenceRefs[]`
- `claimantRefs[]`
- `legalEntitlementRefs[]`
- `partnerCustodyRefs[]`
- `restrictionIds[]`
- `estatePayoutInstructionIds[]`
- `assignedTeam`
- `complianceReviewStatus`
- `legalReviewStatus`
- `riskFlags[]`
- `openedAt`
- `verifiedAt?`
- `closedAt?`

Les pièces sont stockées dans un espace documentaire sécurisé. Les logs métier ne doivent pas contenir les documents bruts ni leurs données sensibles complètes.

### EstatePayoutInstruction

- `id`
- `caseId`
- `accountId`
- `walletId?`
- `amountMinor`
- `currency`
- `destinationType`
- `destinationReferenceToken`
- `legalEntitlementRef`
- `ledgerInstructionRef?`
- `partnerInstructionRef?`
- `idempotencyKey`
- `status: DRAFT | PENDING_APPROVAL | APPROVED | DISPATCHED | PARTNER_PENDING | PARTNER_CONFIRMED | LEDGER_POSTED | RECONCILIATION_PENDING | RECONCILED | FAILED | CANCELLED | REVERSED`
- `createdBy`
- `approvedBy?`
- `executedBy?`
- `createdAt`
- `approvedAt?`
- `dispatchedAt?`
- `reconciledAt?`

Une instruction ne doit jamais contenir le PIN, mot de passe ou une session du défunt.

## 5. Bénéficiaires et listes de confiance

La création d’un bénéficiaire peut déclencher : authentification renforcée, confirmation hors bande, délai de sécurité configurable, scoring de risque, contrôle de sanctions lorsque pertinent et notification à l’utilisateur.

Un bénéficiaire `TRUSTED` n’exonère jamais les contrôles AML/fraude. Il peut seulement modifier certains contrôles d’expérience utilisateur dans les limites autorisées. Le passage à `TRUSTED`, la modification des coordonnées ou la suppression d’un bénéficiaire de confiance doivent être auditables et peuvent imposer un délai de refroidissement.

Les plafonds peuvent distinguer nouveau bénéficiaire, bénéficiaire standard et bénéficiaire de confiance.

**Règle succession :** un bénéficiaire technique enregistré avant le décès n’obtient aucun droit successoral automatique. Toute personne recevant des fonds dans le cadre d’une succession doit être autorisée par le processus juridique applicable au pays et reliée à une preuve validée dans le dossier.

## 6. Gel, suspension et dégel

Le moteur d’autorisation consulte les restrictions avant toute opération. L’ordre logique recommandé est : statut compte -> restrictions de fonds -> conformité/sanctions -> risque/fraude -> limites -> disponibilité ledger -> pricing -> exécution partenaire.

Le dégel ne modifie aucune écriture comptable historique. Il change uniquement l’état de la restriction. Toute libération manuelle de montant important utilise maker-checker avec rôles séparés.

Les motifs sensibles internes ne doivent pas être exposés tels quels au client. L’API utilisateur renvoie un code public sûr tandis que l’admin conserve le motif opérationnel complet.

Pour un compte décédé, la restriction doit au minimum empêcher les opérations initiées avec les anciennes authentifications client jusqu’à décision explicite. L’autorisation ou non des crédits entrants, remboursements, règlements tardifs, intérêts ou autres flux dépend de la politique pays/produit et doit être gérée sans perdre l’historique.

## 7. Comptes dormants

La dormance est définie par politique pays/produit à partir de signaux configurables : absence de transaction initiée par le client, absence de connexion, absence d’activité sur instrument, ou critères réglementaires locaux.

États : `ACTIVE -> DORMANCY_WARNING -> DORMANT -> REACTIVATION_REVIEW -> ACTIVE`.

Avant dormance, le système peut notifier le client selon les obligations locales. La dormance n’efface ni le compte ni le solde. Les revenus/charges automatiques autorisés doivent être explicitement définis. La réactivation impose un niveau d’authentification et éventuellement une remise à jour KYC selon la durée d’inactivité et le risque.

## 8. Décès et succession — parcours renforcé

### 8.1 Déclaration

Le signalement crée de façon idempotente un `DECEASED_ACCOUNT_CASE`. Une déclaration peut être initiée par une agence, un point MANSA habilité, le support, un partenaire ou un canal de pré-déclaration numérique si activé.

Au lancement, lorsque la politique pays le requiert, la **finalisation** du dossier se fait en agence ou dans un point MANSA habilité. Une pré-déclaration à distance ne vaut jamais à elle seule décision successorale définitive.

Le déclarant est identifié selon le niveau de preuve requis. MANSA collecte seulement les informations nécessaires pour ouvrir et instruire le dossier.

### 8.2 Interdiction d’utiliser les identifiants du défunt

Le personnel et les systèmes MANSA ne doivent jamais demander à la famille « le code du défunt », son PIN, son mot de passe ou sa biométrie.

Le traitement ne dépend pas de la connaissance de ces secrets. Si le défunt n’a transmis aucun code à sa famille, cela ne bloque pas le processus : le back-office autorisé accède aux informations financières via les permissions administratives prévues, sans usurpation du client.

Toute tentative d’impersonation est interdite, journalisée et traitée comme incident de sécurité.

### 8.3 Vérification du décès

Le dossier doit permettre de vérifier, selon la juridiction :

- identité du déclarant ;
- identité du titulaire ;
- preuve de décès ;
- cohérence des informations ;
- éventuels signaux de fraude documentaire ;
- qualité juridique de la ou des personnes demandant le règlement ;
- documents ou décisions requis localement.

Aucune liste universelle de documents n’est codée en dur. Les exigences sont configurées par pays et validées avec les partenaires/conseils compétents.

### 8.4 Restriction du compte

Après le niveau de vérification défini par politique, le compte passe à `DECEASED_RESTRICTED` et reçoit les restrictions applicables : cartes, retraits, cash-out, transferts, paiements ou autres capacités sortantes.

Les cartes/tokens/sessions peuvent être suspendus ou révoqués selon la politique sécurité. Le compte et les wallets restent présents ; le ledger reste intact.

Le système doit distinguer :

- solde comptable ;
- solde disponible avant restriction ;
- montants sous hold/réserve/litige ;
- opérations encore en pending ;
- flux postérieurs au signalement ;
- montant potentiellement distribuable, calculé uniquement après règles financières et juridiques.

### 8.5 Identification des ayants droit

MANSA ne choisit pas un héritier sur la base d’un bénéficiaire enregistré, d’un contact favori, d’un lien familial déclaré dans l’application ou d’une simple affirmation orale.

Le dossier référence les personnes juridiquement habilitées seulement après vérification conformément au pays concerné. Plusieurs ayants droit, représentants, mandataires ou autorités peuvent être gérés si le droit applicable le prévoit.

### 8.6 Accès au solde sans accès client

Les équipes autorisées utilisent une vue back-office dédiée :

- lecture des wallets ;
- solde comptable et disponible ;
- holds/réserves ;
- opérations pending ;
- obligations non réglées ;
- position par devise ;
- établissement partenaire détenant les fonds si applicable.

Cette vue ne fournit aucune capacité d’authentification comme le défunt. Chaque consultation sensible est auditée.

### 8.7 Instruction `ESTATE_PAYOUT`

Une fois les preuves, la qualité juridique, les obligations et le montant distribuable validés, un opérateur crée une `EstatePayoutInstruction`.

Le payout :

- est lié au dossier et à la preuve d’habilitation ;
- est idempotent ;
- utilise maker-checker ;
- est limité au montant réellement autorisé ;
- respecte la devise et les règles FX applicables ;
- n’édite jamais le solde directement ;
- produit les écritures ledger officielles ;
- produit une piste d’audit complète ;
- peut être réparti entre plusieurs destinations si juridiquement permis et explicitement approuvé.

Le maker ne peut jamais approuver sa propre instruction.

### 8.8 Fonds détenus chez un partenaire

Si MANSA n’est pas juridiquement le détenteur direct des fonds, le système génère une instruction selon le contrat et l’API/processus autorisé du partenaire financier.

Le flux cible est :

```text
EstatePayoutInstruction APPROVED
        -> instruction partenaire
        -> accusé / statut pending
        -> confirmation partenaire
        -> écritures ledger / settlement attendues
        -> rapprochement
        -> RECONCILED
```

Un timeout, un webhook dupliqué ou un statut inconnu ne doit jamais provoquer un deuxième paiement. L’idempotency key doit être propagée lorsque le partenaire le permet ; sinon MANSA maintient sa propre protection de non-répétition et rapproche les références externes.

### 8.9 Rapprochement avant clôture

Le dossier ne peut passer à `READY_TO_CLOSE` tant que les paiements successoraux ne sont pas rapprochés avec les écritures ledger et, lorsqu’applicable, les confirmations/settlements partenaires.

Les écarts créent une exception de rapprochement. Ils ne sont pas corrigés en modifiant l’historique.

### 8.10 Clôture

Avant `CLOSED`, vérifier au minimum selon pertinence :

- opérations pending résolues ;
- remboursements/reversals tardifs traités ;
- litiges et chargebacks traités ;
- holds/réserves justifiés ou libérés ;
- règlements carte/merchant éventuels terminés ;
- obligations légales/fiscales applicables traitées ;
- tous les `ESTATE_PAYOUT` finalisés ;
- rapprochements sans exception bloquante ;
- preuves et décisions archivées selon rétention ;
- décision de clôture approuvée.

La clôture ne détruit jamais l’historique financier.

## 9. Mineurs et comptes sous contrôle

Cette fonction reste derrière feature flag et n’est activée que dans les pays/partenariats où elle est juridiquement autorisée.

Le modèle sépare : titulaire économique, représentant légal/tuteur, droits de consultation, droits de paiement, plafonds spécifiques et date/condition de transition vers autonomie.

Aucune règle universelle d’âge n’est codée en dur : l’âge, les documents requis, les pouvoirs du représentant et le changement de régime sont paramétrés par juridiction.

## 10. Recovery et changement d’identité de contact

Le changement de téléphone, SIM, numéro ou appareil ne doit jamais reposer uniquement sur la possession du nouveau numéro. Les parcours utilisent un niveau de preuve proportionné au risque : appareil de confiance existant, biométrie locale, document/identité, facteurs antérieurs, délai de sécurité, revue manuelle ou combinaison de ces éléments.

Une récupération sensible peut déclencher : révocation des sessions, invalidation de tokens, suspension temporaire de certains paiements, retrait de la confiance d’anciens appareils, notification multicanale et surveillance renforcée.

Un compte en état `DECEASED_RESTRICTED` ne peut pas suivre le parcours standard de recovery afin de redonner les capacités transactionnelles du titulaire.

## 11. RBAC / ABAC et maker-checker

Rôles minimum :

- `SUPPORT_READ`
- `SUPPORT_CASE`
- `RISK_ANALYST`
- `COMPLIANCE_ANALYST`
- `LEGAL_OPERATOR`
- `FINANCE_OPERATOR`
- `FUNDS_RESTRICTION_MAKER`
- `FUNDS_RESTRICTION_APPROVER`
- `SUCCESSION_CASE_OFFICER`
- `SUCCESSION_EVIDENCE_REVIEWER`
- `SUCCESSION_MAKER`
- `SUCCESSION_APPROVER`
- `ESTATE_PAYOUT_MAKER`
- `ESTATE_PAYOUT_APPROVER`
- `PARTNER_RECONCILIATION_OPERATOR`
- `SECURITY_ADMIN`
- `AUDITOR`

ABAC : pays, entité légale, montant, devise, niveau de risque, sensibilité du dossier, équipe, statut du dossier, niveau de preuve, partenaire détenteur, type d’opération et séparation maker/approver.

Aucun rôle support général ne reçoit par défaut le droit de créer ou d’approuver un payout successoral.

## 12. API et événements

### API génériques

- `POST /internal/accounts/{id}/restrictions`
- `POST /internal/restrictions/{id}/approve`
- `POST /internal/restrictions/{id}/release`
- `GET /accounts/me/beneficiaries`
- `POST /accounts/me/beneficiaries`
- `POST /accounts/me/beneficiaries/{id}/trust`
- `POST /internal/lifecycle/cases`
- `POST /internal/lifecycle/cases/{id}/decision`

### API décès/succession

- `POST /internal/deceased-account-cases`
- `GET /internal/deceased-account-cases/{id}`
- `POST /internal/deceased-account-cases/{id}/evidence`
- `POST /internal/deceased-account-cases/{id}/verify-claimant`
- `POST /internal/deceased-account-cases/{id}/restrict`
- `GET /internal/deceased-account-cases/{id}/balance-view`
- `POST /internal/deceased-account-cases/{id}/estate-payouts`
- `POST /internal/estate-payouts/{id}/approve`
- `POST /internal/estate-payouts/{id}/dispatch`
- `POST /internal/estate-payouts/{id}/reconcile`
- `POST /internal/deceased-account-cases/{id}/close`

Toutes les mutations sensibles exigent idempotency key, autorisation, validation de statut et audit.

### Événements

- `account.restricted`
- `funds.hold.created`
- `funds.hold.released`
- `beneficiary.created`
- `beneficiary.trust.changed`
- `account.dormant`
- `account.reactivated`
- `account.death.reported`
- `deceased_account.case.opened`
- `deceased_account.restricted`
- `deceased_account.claimant.verified`
- `estate_payout.created`
- `estate_payout.approved`
- `estate_payout.dispatched`
- `estate_payout.partner_confirmed`
- `estate_payout.reconciled`
- `deceased_account.closed`
- `succession.case.resolved`
- `minor.control.changed`

Les webhooks externes ne doivent jamais révéler de pièces successorales, motifs fraude internes ou informations non nécessaires. Les callbacks partenaires sont authentifiés et idempotents.

## 13. Feature flags et configuration pays

Prévoir au minimum :

- `deceased_account_case_management`
- `deceased_online_predeclaration`
- `deceased_agency_finalization`
- `estate_payout`
- `estate_payout_partner_dispatch`
- `deceased_incoming_funds_policy`
- `deceased_notifications`

Les flags ne remplacent pas une autorisation juridique. L’activation combine pays, entité légale, partenaire, procédure opérationnelle et permissions.

## 14. Notifications liées au décès

Le Notification Engine peut informer les parties autorisées de : dossier ouvert, pièce manquante, rendez-vous, décision disponible, payout initié/confirmé ou clôture.

Règles :

- ne jamais envoyer le détail complet de la succession sur écran verrouillé ;
- ne pas révéler la qualité d’un ayant droit à un tiers non autorisé ;
- ne pas envoyer un document sensible en pièce jointe non protégée ;
- limiter les notifications vers les anciens appareils du défunt à ce qui est juridiquement et sécuritairement approprié ;
- privilégier un message générique invitant à ouvrir l’espace sécurisé ;
- conserver la preuve d’envoi lorsque requise.

## 15. Hors ligne et réseau faible

Aucune levée de gel, modification de bénéficiaire de confiance, succession ou recovery critique n’est finalisée hors ligne.

Une agence ou un point habilité peut préparer un brouillon hors connexion si la politique opérationnelle le permet, mais :

- aucune décision `VERIFIED`, `RESTRICTED`, `APPROVED`, `RECONCILED` ou `CLOSED` n’est confirmée localement ;
- aucune instruction partenaire n’est envoyée avant synchronisation serveur ;
- les uploads sont repris de façon idempotente ;
- les doublons de déclaration sont fusionnés ou reliés, jamais exécutés deux fois.

## 16. Administration

Le portail admin doit offrir : recherche dossier, timeline immuable, restrictions actives, solde comptable vs solde disponible, position par devise, preuves et pièces avec contrôle d’accès, vérification des demandeurs, maker-checker, création/suivi `ESTATE_PAYOUT`, statut partenaire, rapprochement, échéances, SLA, motifs normalisés, historique des décisions, exports audités et indicateurs de volume.

Les actions sensibles doivent afficher clairement la séparation entre :

- consulter ;
- constituer les preuves ;
- approuver ;
- exécuter ;
- rapprocher ;
- clôturer.

## 17. Sécurité, fraude et confidentialité

Le parcours doit résister notamment à : faux certificat, faux ayant droit, collusion interne, remplacement de destination de payout, réutilisation d’un dossier clôturé, double callback partenaire, réouverture abusive, exfiltration de documents, changement de coordonnées juste avant signalement et tentative de recovery frauduleuse.

Contrôles :

- MFA forte pour opérateurs sensibles ;
- séparation des tâches ;
- accès least privilege ;
- pièces chiffrées et journalisées ;
- téléchargement/export limité ;
- destination de payout vérifiée ;
- changement de destination après approbation => nouvelle approbation ;
- détection de doublons dossier/personne/document lorsque proportionnée ;
- audit immuable de toute consultation/action critique.

## 18. Multi-pays et multi-devises

Aucune règle d’héritage n’est globale. Chaque juridiction définit, après validation compétente : pièces acceptées, autorités reconnues, niveaux de preuve, restrictions, délais, canaux de finalisation, règles d’information et conservation.

Un compte multi-devises conserve une position par devise. Un payout FX ne peut être réalisé que si le produit et le partenaire autorisent la conversion, avec taux, frais et écriture séparés selon les règles financières MANSA. Le système ne mélange jamais silencieusement des devises pour produire un montant successoral.

## 19. Ordre de développement recommandé

1. modèle `DECEASED_ACCOUNT_CASE` et statuts ;
2. restriction `DECEASED_RESTRICTED` et révocation des capacités client ;
3. stockage des preuves + RBAC/ABAC ;
4. vue back-office du solde sans impersonation ;
5. `ESTATE_PAYOUT` + maker-checker ;
6. adaptateur partenaire + idempotence ;
7. rapprochement obligatoire avant clôture ;
8. notifications sécurisées ;
9. administration complète ;
10. tests fraude, sécurité, concurrence, résilience et multi-pays.

## 20. Tests obligatoires

- impossibilité de dépenser un montant gelé ;
- conservation exacte du ledger après gel/dégel ;
- absence de double libération concurrente ;
- séparation maker/approver ;
- relecture idempotente d’une commande ;
- changement SIM/appareil hostile ;
- récupération sans ancien téléphone ;
- bénéficiaire modifié juste avant paiement ;
- passage dormance puis réactivation ;
- décès avec paiement entrant pendant restriction ;
- succession avec approbations multiples ;
- compte mineur et transition de régime ;
- fuite de données dans logs/webhooks ;
- tests multi-pays/multi-devises ;
- tests de charge sur lecture des restrictions dans le chemin critique de paiement ;
- aucune API ou procédure ne demande le PIN, mot de passe ou biométrie du défunt ;
- login/session historique du défunt ne permet pas de contourner `DECEASED_RESTRICTED` ;
- double signalement de décès reste idempotent ;
- deux déclarants contradictoires créent une revue, pas deux payouts ;
- bénéficiaire `TRUSTED` n’est pas accepté automatiquement comme héritier ;
- maker incapable d’approuver son propre `ESTATE_PAYOUT` ;
- montant payout supérieur au distribuable rejeté ;
- changement de destination après approbation invalide l’approbation ;
- webhook partenaire dupliqué ne crée pas un second mouvement ;
- timeout partenaire n’entraîne pas de retry financier aveugle ;
- échec/reversal produit de nouvelles écritures sans supprimer l’ancien ledger ;
- rapprochement obligatoire avant clôture ;
- flux entrant après décès correctement classé ;
- dossier multi-devises ne mélange pas les soldes ;
- accès aux pièces successorales interdit aux rôles non autorisés ;
- notification lock-screen ne révèle pas d’information successorale sensible ;
- brouillon hors ligne ne peut pas finaliser un payout.

## 21. Critères d’acceptation

Le bloc est accepté lorsque :

- toute restriction est appliquée de manière déterministe avant exécution ;
- le ledger reste immuable et les soldes comptable/disponible restent cohérents ;
- chaque action sensible est auditée ;
- les workflows successoraux/mineurs sont activables par juridiction ;
- les bénéficiaires sont protégés contre la substitution et ne sont jamais assimilés automatiquement à des héritiers ;
- les parcours recovery révoquent correctement les accès compromis ;
- les comptes dormants restent financièrement traçables ;
- toutes les décisions sensibles sont couvertes par RBAC/ABAC et maker-checker ;
- un décès peut être traité sans connaître aucun secret d’authentification du défunt ;
- l’accès au solde se fait uniquement via le back-office autorisé, jamais par impersonation ;
- `ESTATE_PAYOUT` est idempotent, doublement validé et relié aux preuves ;
- tout partenaire détenteur de fonds est utilisé uniquement via le processus contractuel autorisé ;
- le payout est rapproché avant clôture ;
- les pièces et notifications successorales sont minimisées et protégées ;
- aucune fermeture ne supprime l’historique financier ou les preuves requises.
