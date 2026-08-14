# MANSA Core Platform — Funds Control, Account Lifecycle & Beneficiaries

## 1. Objectif

Ce document devient la référence centrale pour les exigences transversales suivantes de MANSA : suspension et gel de fonds sans perte d’historique, bénéficiaires enregistrés et de confiance, récupération et continuité d’un compte à travers son cycle de vie, comptes dormants, décès/succession et comptes mineurs ou sous contrôle lorsque le cadre réglementaire et les partenaires les autorisent.

Il complète sans remplacer les documents existants `docs/account-lifecycle-closure.md`, `docs/account-recovery-trusted-access.md`, `docs/payments/transferts-p2p-et-beneficiaires.md`, les documents KYC/AML, le ledger et le moteur de risque.

## 2. Principes non négociables

1. Aucune suspension, clôture ou procédure successorale ne supprime l’historique financier.
2. Aucun solde ne doit être « corrigé » par modification ou suppression d’une écriture ledger existante : toute correction est une nouvelle écriture compensatrice immuable.
3. Le gel porte sur la disponibilité des fonds ou sur des capacités transactionnelles, pas sur l’existence comptable du solde.
4. Toute décision sensible doit être explicable, auditée et reliée à une règle, un dossier, une autorité compétente ou une action humaine identifiée.
5. Les règles sont configurables par pays, entité légale, partenaire, produit, niveau KYC et profil de risque.
6. Une décision de blocage automatisée doit prévoir un parcours d’escalade et, lorsque requis, une revue humaine.
7. Le système applique la minimisation des données et ne stocke jamais plus d’informations successorales, familiales ou de tutelle que nécessaire.

## 3. Types de contrôle des fonds et du compte

### 3.1 AccountStatus

- `ACTIVE`
- `RESTRICTED`
- `SUSPENDED`
- `DORMANT`
- `UNDER_REVIEW`
- `DECEASED_PENDING_SUCCESSION`
- `CONTROLLED_MINOR`
- `CLOSURE_PENDING`
- `CLOSED`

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

## 5. Bénéficiaires et listes de confiance

La création d’un bénéficiaire peut déclencher : authentification renforcée, confirmation hors bande, délai de sécurité configurable, scoring de risque, contrôle de sanctions lorsque pertinent et notification à l’utilisateur.

Un bénéficiaire `TRUSTED` n’exonère jamais les contrôles AML/fraude. Il peut seulement modifier certains contrôles d’expérience utilisateur dans les limites autorisées. Le passage à `TRUSTED`, la modification des coordonnées ou la suppression d’un bénéficiaire de confiance doivent être auditables et peuvent imposer un délai de refroidissement.

Les plafonds peuvent distinguer nouveau bénéficiaire, bénéficiaire standard et bénéficiaire de confiance.

## 6. Gel, suspension et dégel

Le moteur d’autorisation consulte les restrictions avant toute opération. L’ordre logique recommandé est : statut compte -> restrictions de fonds -> conformité/sanctions -> risque/fraude -> limites -> disponibilité ledger -> pricing -> exécution partenaire.

Le dégel ne modifie aucune écriture comptable historique. Il change uniquement l’état de la restriction. Toute libération manuelle de montant important utilise maker-checker avec rôles séparés.

Les motifs sensibles internes ne doivent pas être exposés tels quels au client. L’API utilisateur renvoie un code public sûr tandis que l’admin conserve le motif opérationnel complet.

## 7. Comptes dormants

La dormance est définie par politique pays/produit à partir de signaux configurables : absence de transaction initiée par le client, absence de connexion, absence d’activité sur instrument, ou critères réglementaires locaux.

États : `ACTIVE -> DORMANCY_WARNING -> DORMANT -> REACTIVATION_REVIEW -> ACTIVE`.

Avant dormance, le système peut notifier le client selon les obligations locales. La dormance n’efface ni le compte ni le solde. Les revenus/charges automatiques autorisés doivent être explicitement définis. La réactivation impose un niveau d’authentification et éventuellement une remise à jour KYC selon la durée d’inactivité et le risque.

## 8. Décès et succession

Le signalement d’un décès crée un dossier dédié et place le compte dans un état restreint adapté à la réglementation. MANSA ne désigne pas automatiquement un héritier sur simple déclaration utilisateur.

Le processus doit permettre : réception du signalement, vérification de l’identité du déclarant, collecte minimale des justificatifs requis, gel adapté, revue Compliance/Legal, identification des personnes légalement habilitées, instructions de transfert ou clôture, écritures ledger traçables, décision et conservation réglementaire.

Toute sortie de fonds successorale importante exige maker-checker. Aucun employé ne peut à la fois constituer seul la preuve, approuver la décision finale et exécuter le paiement.

## 9. Mineurs et comptes sous contrôle

Cette fonction reste derrière feature flag et n’est activée que dans les pays/partenariats où elle est juridiquement autorisée.

Le modèle sépare : titulaire économique, représentant légal/tuteur, droits de consultation, droits de paiement, plafonds spécifiques et date/condition de transition vers autonomie.

Aucune règle universelle d’âge n’est codée en dur : l’âge, les documents requis, les pouvoirs du représentant et le changement de régime sont paramétrés par juridiction.

## 10. Recovery et changement d’identité de contact

Le changement de téléphone, SIM, numéro ou appareil ne doit jamais reposer uniquement sur la possession du nouveau numéro. Les parcours utilisent un niveau de preuve proportionné au risque : appareil de confiance existant, biométrie locale, document/identité, facteurs antérieurs, délai de sécurité, revue manuelle ou combinaison de ces éléments.

Une récupération sensible peut déclencher : révocation des sessions, invalidation de tokens, suspension temporaire de certains paiements, retrait de la confiance d’anciens appareils, notification multicanale et surveillance renforcée.

## 11. RBAC / ABAC et maker-checker

Rôles minimum : `SUPPORT_READ`, `SUPPORT_CASE`, `RISK_ANALYST`, `COMPLIANCE_ANALYST`, `LEGAL_OPERATOR`, `FINANCE_OPERATOR`, `FUNDS_RESTRICTION_MAKER`, `FUNDS_RESTRICTION_APPROVER`, `SUCCESSION_MAKER`, `SUCCESSION_APPROVER`, `SECURITY_ADMIN`, `AUDITOR`.

ABAC : pays, entité légale, montant, niveau de risque, sensibilité du dossier, équipe, horaire, type d’opération et séparation maker/approver.

## 12. API et événements

Exemples internes :

- `POST /internal/accounts/{id}/restrictions`
- `POST /internal/restrictions/{id}/approve`
- `POST /internal/restrictions/{id}/release`
- `GET /accounts/me/beneficiaries`
- `POST /accounts/me/beneficiaries`
- `POST /accounts/me/beneficiaries/{id}/trust`
- `POST /internal/lifecycle/cases`
- `POST /internal/lifecycle/cases/{id}/decision`

Événements : `account.restricted`, `funds.hold.created`, `funds.hold.released`, `beneficiary.created`, `beneficiary.trust.changed`, `account.dormant`, `account.reactivated`, `account.death.reported`, `succession.case.resolved`, `minor.control.changed`.

Les webhooks externes ne doivent jamais révéler de données successorales ou motifs fraude internes non nécessaires.

## 13. Hors ligne et réseau faible

Aucune levée de gel, modification de bénéficiaire de confiance, succession ou recovery critique n’est finalisée hors ligne. Les clients peuvent préparer une demande localement, mais la décision doit être confirmée par le backend. Les opérations offline déjà autorisées par d’autres modules doivent encore respecter une politique locale de limites et être réconciliées avant toute nouvelle capacité sensible.

## 14. Administration

Le portail admin doit offrir : recherche dossier, timeline immuable, restrictions actives, solde comptable vs solde disponible, preuves et pièces avec contrôle d’accès, maker-checker, échéances, SLA, motifs normalisés, historique des décisions, exports audités et indicateurs de volume.

## 15. Tests obligatoires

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
- tests de charge sur lecture des restrictions dans le chemin critique de paiement.

## 16. Critères d’acceptation

Le bloc est accepté lorsque : toute restriction est appliquée de manière déterministe avant exécution, le ledger reste immuable, les soldes comptable/disponible sont cohérents, chaque action sensible est auditée, les workflows successoraux/mineurs sont activables par juridiction, les bénéficiaires sont protégés contre la substitution, les parcours recovery révoquent correctement les accès compromis, les comptes dormants restent financièrement traçables et toutes les décisions sensibles sont couvertes par RBAC/ABAC et maker-checker.