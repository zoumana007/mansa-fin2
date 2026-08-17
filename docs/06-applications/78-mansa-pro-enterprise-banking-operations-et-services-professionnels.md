# 78 — MANSA Pro / Entreprise : comptes professionnels, sous-comptes, prélèvements, création d’entreprise, connectivité bancaire et services professionnels

## 1. Objet et statut canonique

Ce document est le cahier des charges transversal canonique pour les capacités **MANSA Pro / Entreprise** qui complètent les documents Application Commerce, Application Commerçant et Portail Web Commerçant.

Il ne remplace pas les documents existants : il formalise les capacités bancaires et administratives professionnelles qui doivent être réutilisées par les surfaces mobiles, web et MANSA Control.

Aucune capacité réglementée décrite ici ne doit être présentée comme disponible simplement parce qu’elle existe dans le code. L’activation dépend toujours du pays, de l’entité juridique MANSA concernée, du partenaire habilité, du contrat, de la réglementation applicable, de l’environnement et des contrôles de production.

## 2. Principes fondamentaux

1. MANSA ne doit jamais revendiquer un rôle réglementé qu’elle n’exerce pas juridiquement.
2. Les fonds, comptes bancaires, dépôts de capital, prélèvements, cartes, financements et assurances doivent être fournis ou exécutés par l’acteur habilité lorsqu’un partenaire réglementé est nécessaire.
3. Toute capacité possède un `CapabilityStatus` par pays, partenaire, entité juridique, environnement et produit.
4. Aucune valeur financière importante n’est hardcodée dans les applications clientes.
5. Toute opération financière passe par le ledger, le moteur de pricing/commission et les mécanismes de rapprochement applicables.
6. Les actions sensibles appliquent séparation des tâches, maker-checker, step-up authentication et audit immuable lorsque requis.
7. Les données multi-entités restent strictement isolées ; aucun sous-compte ne doit permettre de mélanger les fonds de deux entités juridiques distinctes.
8. Les workflows doivent supporter erreurs, retries idempotents, reprise après incident, réseau faible et statuts déterministes.

## 3. Capability Registry

Créer un registre central de capacités professionnelles administré depuis MANSA Control.

Exemples :

- `PRO_MULTI_ACCOUNT` ;
- `PRO_DEDICATED_BANK_COORDINATES` ;
- `PRO_DIRECT_DEBIT_COLLECTION` ;
- `PRO_CAPITAL_DEPOSIT` ;
- `PRO_COMPANY_FORMATION_ASSISTANCE` ;
- `PRO_BANK_CONNECTIVITY_API` ;
- `PRO_BANK_CONNECTIVITY_EBICS` ;
- `PRO_BANK_CONNECTIVITY_SFTP` ;
- `PRO_E_INVOICING` ;
- `PRO_SUPPLIER_BILLS` ;
- `PRO_EMPLOYEE_CARDS` ;
- `PRO_TAP_TO_PAY` ;
- `PRO_MOBILE_TERMINAL` ;
- `PRO_PAYMENT_LINKS` ;
- `PRO_FINANCING` ;
- `PRO_OVERDRAFT` ;
- `PRO_INSURANCE`.

Chaque capacité doit inclure : `country`, `legalEntity`, `provider`, `contractReference`, `environment`, `status`, `validFrom`, `validTo`, `requiredKYBLevel`, `requiredEntitlement`, `limitsPolicy`, `pricingPolicy`, `riskPolicy`, `supportPolicy`, `legalDisclosureVersion`.

Statuts recommandés : `NOT_CONFIGURED`, `SANDBOX_ONLY`, `PILOT`, `AVAILABLE`, `DEGRADED`, `SUSPENDED`, `RETIRED`.

## 4. Sous-comptes professionnels multiples

### 4.1 Objectif

Permettre à une entreprise de structurer sa trésorerie par équipe, projet, établissement, filiale autorisée, budget ou usage sans multiplier artificiellement les comptes externes.

### 4.2 Modèle

`BusinessAccount`
- `id`
- `organizationId`
- `legalEntityId`
- `currency`
- `ledgerAccountId`
- `providerAccountRef`
- `status`

`BusinessSubAccount`
- `id`
- `businessAccountId`
- `name`
- `purpose`
- `siteId?`
- `projectId?`
- `teamId?`
- `currency`
- `ledgerAccountId`
- `bankCoordinatesId?`
- `balanceVisibilityPolicy`
- `paymentPolicyId`
- `status`

`BankCoordinates`
- `id`
- `provider`
- `type`
- `country`
- `currency`
- `maskedDisplay`
- `externalReference`
- `validFrom`
- `validTo?`
- `status`

Les coordonnées bancaires dédiées ne sont créées que si le partenaire les supporte réellement.

### 4.3 Règles

- Un sous-compte appartient à une seule entité juridique.
- Les transferts internes entre sous-comptes d’une même entité sont tracés dans le ledger.
- Un transfert entre entités juridiques distinctes n’est jamais traité comme simple transfert interne : il doit utiliser un flux juridiquement adapté.
- Permissions possibles par utilisateur : `VIEW_BALANCE`, `VIEW_TRANSACTIONS`, `INITIATE_TRANSFER`, `APPROVE_TRANSFER`, `MANAGE_BENEFICIARIES`, `EXPORT_STATEMENTS`, `MANAGE_SUBACCOUNT`.
- Les limites peuvent être définies par sous-compte, équipe, utilisateur, canal, période et risque.

### 4.4 Relevés et rapprochement

Chaque sous-compte doit fournir : historique, relevé, solde disponible, solde comptable, opérations en attente, références externes et rapprochement avec la source partenaire lorsque applicable.

## 5. Encaissement par prélèvement / mandat

### 5.1 Objet

Permettre à une entreprise de collecter des paiements récurrents ou ponctuels via un rail de prélèvement disponible dans le pays.

### 5.2 Modèles

`DebitMandate`
- `id`
- `organizationId`
- `customerId`
- `provider`
- `scheme`
- `externalMandateRef`
- `mandateVersion`
- `consentEvidenceId`
- `signedAt`
- `validFrom`
- `revokedAt?`
- `status`

`DebitCollection`
- `id`
- `mandateId`
- `invoiceId?`
- `amount`
- `currency`
- `dueDate`
- `attemptNumber`
- `idempotencyKey`
- `providerReference?`
- `status`
- `failureCode?`

Statuts : `DRAFT`, `PENDING_MANDATE`, `SCHEDULED`, `SUBMITTED`, `PROCESSING`, `COLLECTED`, `FAILED`, `RETURNED`, `REFUNDED`, `DISPUTED`, `CANCELLED`.

### 5.3 Règles

- Conserver preuve de mandat, version et révocation.
- Ne jamais retenter automatiquement une opération non éligible au retry.
- Toute relance doit être idempotente et respecter les règles du rail.
- Gérer échec pour fonds insuffisants, compte fermé, mandat invalide, donnée incorrecte, indisponibilité partenaire et autres codes normalisés.
- Le client professionnel peut définir des règles de retry autorisées, mais MANSA doit appliquer les limites du partenaire et de la réglementation.
- Les remboursements et contestations créent des écritures de correction/reversal, jamais une modification de l’historique.

## 6. Dépôt de capital via partenaire habilité

### 6.1 Principe

MANSA peut orchestrer l’expérience mais ne doit pas prétendre recevoir, certifier ou bloquer juridiquement le capital si cette fonction appartient à un partenaire habilité.

### 6.2 Workflow

`DRAFT_CASE -> DOCUMENTS_REQUIRED -> DOCUMENTS_SUBMITTED -> PARTNER_REVIEW -> CAPITAL_PAYMENT_PENDING -> CAPITAL_RECEIVED_BY_PARTNER -> CERTIFICATE_PENDING -> CERTIFICATE_AVAILABLE -> COMPLETED`

Branches : `REJECTED`, `REFUND_PENDING`, `REFUNDED`, `CANCELLED`.

### 6.3 Données

`CapitalDepositCase` : organisation, fondateurs, forme juridique envisagée, montant, devise, partenaire, références externes, pièces, bénéficiaires effectifs, statut, dates, frais, preuves et audit.

### 6.4 Sécurité

- Documents chiffrés et accès limité.
- Step-up pour téléchargement de documents sensibles.
- Toute modification du montant, des fondateurs ou du compte de destination après validation exige une nouvelle revue.
- L’attestation de dépôt doit identifier clairement l’émetteur juridiquement habilité.

## 7. Création et accompagnement administratif d’entreprise

### 7.1 Scope

MANSA peut proposer un workflow d’accompagnement configurable par pays ou rediriger vers un partenaire spécialisé.

Le système doit gérer :

- choix du pays ;
- types/formes juridiques supportées ;
- checklist des pièces ;
- questionnaire fondateurs/dirigeants ;
- bénéficiaires effectifs ;
- adresse ;
- capital si applicable ;
- dépôt et suivi des pièces ;
- signatures électroniques seulement si supportées ;
- frais ;
- tâches et échéances ;
- statut du dossier ;
- demandes de compléments ;
- notifications ;
- remise des documents finaux fournis par l’autorité ou le partenaire.

MANSA ne doit pas fournir de conseil juridique personnalisé non autorisé ; les textes doivent distinguer information générale, checklist opérationnelle et conseil professionnel externe.

Statuts : `DRAFT`, `ELIGIBILITY_CHECK`, `DOCUMENTS_REQUIRED`, `READY_FOR_SUBMISSION`, `SUBMITTED`, `IN_REVIEW`, `ADDITIONAL_INFORMATION_REQUIRED`, `APPROVED`, `REGISTERED`, `REJECTED`, `CANCELLED`.

## 8. Connectivité bancaire entreprise

### 8.1 Architecture provider-agnostic

Créer `CorporateBankingConnector` avec capacités déclarées :

- `LIST_ACCOUNTS`
- `FETCH_BALANCES`
- `FETCH_STATEMENTS`
- `FETCH_TRANSACTIONS`
- `INITIATE_PAYMENT`
- `SUBMIT_PAYMENT_FILE`
- `FETCH_PAYMENT_STATUS`
- `FETCH_BANK_MESSAGES`

Adapters possibles : API/Open Banking, EBICS si réellement supporté, SFTP/fichiers, host-to-host, protocoles locaux équivalents.

### 8.2 EBICS

Ne jamais supposer qu’EBICS est disponible dans tous les pays. Si activé : gestion des certificats, clés, signatures, profils utilisateur, version du protocole, banques autorisées, permissions, fichiers, statuts, renouvellement et révocation.

### 8.3 Initiation d’ordres

Toute initiation de paiement doit passer par :

`DRAFT -> VALIDATED -> APPROVAL_REQUIRED -> APPROVED -> SUBMITTED -> ACCEPTED/REJECTED -> PROCESSING -> SETTLED/FAILED -> RECONCILIATION_PENDING -> RECONCILED`.

Maker-checker obligatoire selon politiques de montant/risque/organisation.

### 8.4 Imports et rapprochement

Les relevés et transactions externes sont normalisés, dédupliqués, horodatés, corrélés et envoyés au moteur de rapprochement. Conserver la provenance et le fichier/message source lorsque nécessaire.

## 9. Facturation professionnelle et factures fournisseurs

### 9.1 Facturation clients

La facture doit être reliée à : client, devis/commande, taxes configurables, moyens de paiement, lien de paiement, prélèvement si mandat valide, ledger, statut de paiement, avoirs et rapprochement.

Statuts : `DRAFT`, `ISSUED`, `SENT`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`, `CANCELLED`, `CREDITED`.

### 9.2 Factures fournisseurs

`SupplierBill` doit gérer fournisseur, document, date, échéance, montant, taxes, catégorie comptable, centre de coût, approbateurs, pièces, statut paiement, ordre de paiement et rapprochement.

Workflow : `RECEIVED -> EXTRACTED -> VALIDATION_REQUIRED -> APPROVAL_REQUIRED -> APPROVED -> PAYMENT_SCHEDULED -> PAID -> RECONCILED` avec branches `REJECTED`, `DISPUTED`, `CANCELLED`.

### 9.3 E-invoicing

Toute facturation électronique réglementée est activée uniquement si le pays, le partenaire et le statut réglementaire le permettent. Le système doit conserver schéma/version, identifiant de transmission, accusés, rejets et preuve d’envoi.

## 10. Cartes professionnelles et cartes employés

Supporter catalogue configurable : physique, virtuelle, éphémère lorsque le partenaire/réseau le permet.

Chaque carte employé peut avoir :

- titulaire ;
- sous-compte source ;
- plafond par transaction/jour/mois ;
- catégories marchands autorisées/interdites si supportées ;
- pays/devises ;
- online/offline/contactless ;
- fenêtre horaire ;
- statut ;
- règles de justificatif ;
- politique d’approbation ;
- freeze/unfreeze ;
- remplacement.

Apple Pay / Google Pay et autres wallets ne sont affichés que si l’émetteur, le réseau, le pays et le contrat les supportent.

## 11. Tap to Pay, TPE mobile et liens de paiement

### 11.1 Tap to Pay / SoftPOS

Capacité activable par modèle d’appareil, OS, pays, acquéreur et certification. Le système doit gérer device trust, attestation lorsque disponible, clés/certificats, limites, reçus, mise à jour forcée de sécurité et retrait à distance de la capacité.

### 11.2 TPE mobile

Provisioning, assignation magasin/employé, health, transactions, version logicielle, statut réseau, incident, mise en quarantaine et inventaire.

### 11.3 Liens de paiement

Montant fixe/libre, devise, expiration, nombre d’usages, client, référence, redirection autorisée, anti-open-redirect, signature, risque, statut, remboursement et analytics.

## 12. Financement, découvert et assurance professionnelle

Ces fonctions sont des **capabilities conditionnelles**.

### 12.1 Financement / découvert

MANSA peut afficher éligibilité, simulation, demande, documents, offre partenaire, acceptation et statut lorsque l’acteur habilité existe. Aucun scoring ou montant n’est présenté comme promesse ferme avant décision du prêteur autorisé.

### 12.2 Assurance professionnelle

Catalogue de produits, devis, souscription, documents, prime, statut, renouvellement, sinistre et support uniquement via assureur/courtier habilité selon le montage applicable.

## 13. Tableau de bord professionnel consolidé

Le dashboard Pro doit fournir, selon permissions :

- soldes comptes et sous-comptes ;
- encaissements jour/semaine/mois ;
- dépenses ;
- factures clients ouvertes ;
- factures fournisseurs à payer ;
- prélèvements à venir/en échec ;
- règlements/settlements ;
- cartes et dépenses employés ;
- cash-flow prévisionnel ;
- anomalies ;
- rapprochements non résolus ;
- alertes de limites ;
- incidents partenaires ;
- tâches d’approbation ;
- KPIs multi-sites.

Les chiffres doivent être sourcés : ledger, settlement, facturation, banque connectée, moteur de rapprochement et analytics certifiés selon le KPI.

## 14. API et événements

Événements minimaux :

- `business.subaccount.created`
- `business.subaccount.status_changed`
- `business.bank_coordinates.assigned`
- `debit.mandate.created`
- `debit.mandate.revoked`
- `debit.collection.submitted`
- `debit.collection.collected`
- `debit.collection.failed`
- `capital_deposit.case.updated`
- `company_formation.case.updated`
- `bank_connector.connected`
- `bank_connector.degraded`
- `bank_statement.imported`
- `bank_payment.approval_required`
- `bank_payment.submitted`
- `supplier_bill.approval_required`
- `supplier_bill.paid`
- `pro_card.limit_changed`
- `pro_card.frozen`
- `pro_dashboard.anomaly_detected`

Tous les événements doivent contenir `eventId`, `occurredAt`, `organizationId`, `legalEntityId`, `correlationId`, `schemaVersion` et minimiser les données sensibles.

## 15. RBAC / ABAC et séparation des tâches

Rôles possibles : `OWNER`, `FINANCE_ADMIN`, `ACCOUNTANT`, `TREASURER`, `PAYMENTS_MAKER`, `PAYMENTS_CHECKER`, `CARD_ADMIN`, `EXPENSE_MANAGER`, `BILL_APPROVER`, `VIEWER`, `AUDITOR`.

ABAC : entité juridique, sous-compte, site, projet, équipe, montant, devise, pays, risque, heure, appareil, statut KYB et niveau d’authentification.

Interdictions types :

- un utilisateur ne doit pas modifier ses propres limites puis approuver immédiatement une opération si la politique l’interdit ;
- un utilisateur ayant changé un compte de destination sensible ne doit pas approuver seul le premier paiement ;
- un auditeur ne doit pas disposer de droits opérationnels de mutation.

## 16. Sécurité et confidentialité

- chiffrement au repos et en transit ;
- secrets/certificats en gestionnaire sécurisé ;
- rotation ;
- step-up pour coordonnées bancaires, mandats, paiements, cartes et exports sensibles ;
- détection de changement inhabituel ;
- DLP pour exports ;
- audit de consultation des documents sensibles ;
- conservation configurable selon pays et type de preuve ;
- suppression logique ou archivage lorsque la loi impose conservation ;
- aucun PAN complet/CVV/PIN dans logs ou documents métier.

## 17. Idempotence, retries et réseau faible

Chaque création financière ou soumission externe utilise une `idempotencyKey` stable.

Retries uniquement sur erreurs techniques classées retriables, avec backoff, nombre maximum, DLQ et reprise manuelle contrôlée. Les timeouts ne doivent jamais être interprétés automatiquement comme échec final : vérifier l’état partenaire avant toute nouvelle soumission.

En réseau faible, autoriser lecture de données cachées avec indicateur de fraîcheur et préparation de brouillons ; interdire ou mettre en attente contrôlée les opérations qui exigent une confirmation temps réel du partenaire.

## 18. Rapprochement

Rapprochements requis selon le rail :

- ledger MANSA ↔ compte/sous-compte partenaire ;
- prélèvement ↔ retour partenaire ↔ facture ;
- facture fournisseur ↔ ordre de paiement ↔ relevé ;
- TPE/Tap to Pay ↔ acquéreur ↔ settlement ;
- dépôt de capital ↔ flux partenaire ↔ dossier ;
- carte employé ↔ authorization/capture/clearing ↔ ledger.

Les écarts créent un dossier d’exception avec propriétaire, SLA, raison, preuve et résolution auditée.

## 19. Observabilité

Métriques : taux de succès par rail, latence partenaire, mandats actifs, prélèvements rejetés, temps de règlement, imports relevés en retard, paiements en approbation, factures échues, rapprochements non résolus, incidents connecteurs, cartes bloquées, sous-comptes sans synchro, coût par fournisseur et marge produit.

Alertes : hausse anormale de rejets, doublons potentiels, certificat proche expiration, feed bancaire absent, webhook en retard, settlement bloqué, changement de coordonnées sensible, limite inhabituellement élevée.

## 20. MANSA Control

MANSA Control doit permettre :

- activer/désactiver chaque capability par pays/partenaire/environnement ;
- gérer contrats, dates d’effet et dépendances ;
- configurer pricing, commissions, limites et taxes ;
- gérer connecteurs bancaires et certificats sans exposer les secrets ;
- suivre onboarding et health des partenaires ;
- gérer règles de prélèvement et retry ;
- configurer formes juridiques/checklists de création par pays ;
- superviser dépôts de capital ;
- gérer politiques cartes employés ;
- consulter incidents, alertes, rapprochements et work queues ;
- lancer pause/kill switch d’un rail ;
- consulter audit et preuves ;
- simuler une configuration avant publication ;
- appliquer maker-checker aux changements sensibles.

## 21. Tests d’acceptation

Couvrir au minimum :

1. création de plusieurs sous-comptes d’une même entité ;
2. refus d’un mélange entre deux entités juridiques ;
3. coordonnées dédiées disponibles/indisponibles selon provider ;
4. permissions d’équipe et accès refusé ;
5. virement interne idempotent ;
6. mandat valide, révoqué, expiré ;
7. prélèvement collecté, rejeté, retourné, remboursé, contesté ;
8. retry autorisé/interdit ;
9. dépôt de capital accepté/rejeté/remboursé ;
10. attestation fournie par le partenaire habilité ;
11. création d’entreprise avec pièce manquante ;
12. connecteur API/EBICS/SFTP simulé ;
13. certificat expiré et rotation ;
14. import de relevé dupliqué ;
15. ordre de paiement nécessitant maker-checker ;
16. facture client partiellement payée ;
17. facture fournisseur approuvée puis rapprochée ;
18. e-invoicing désactivé dans pays non supporté ;
19. carte employé avec limite dépassée ;
20. freeze immédiat d’une carte ;
21. Tap to Pay désactivé sur appareil non éligible ;
22. lien de paiement expiré ;
23. provider indisponible et reprise sans double débit ;
24. financement/assurance invisibles si capability inactive ;
25. dashboard consolidé cohérent avec ledger ;
26. export sensible soumis à permission ;
27. incident partenaire visible dans MANSA Control ;
28. rollback prospectif d’une configuration sans réécriture historique.

## 22. Critères de disponibilité réelle

Une fonction Pro ne peut passer à `AVAILABLE` que si :

- le rôle juridique de MANSA est documenté ;
- le partenaire requis est contracté et configuré ;
- les obligations du pays ont été validées ;
- les flux sandbox/recette sont validés ;
- les tests fonctionnels, sécurité, fraude, charge et reprise sont satisfaisants ;
- le rapprochement fonctionne ;
- les runbooks incident/support sont prêts ;
- le pricing et les disclosures sont approuvés ;
- les droits MANSA Control sont configurés ;
- le go/no-go a été enregistré avec preuves.

## 23. Intégrations avec les documents existants

Ce document doit être appliqué conjointement avec :

- le document Application Commerce MANSA ;
- le document Application Commerçant MANSA ;
- le Portail Web Commerçant MANSA ;
- Ledger / Settlement / Reconciliation ;
- Pricing & Commission Engine ;
- Partner Management ;
- IAM / RBAC / ABAC ;
- Security & Trust Architecture ;
- Notification Engine ;
- Legal Entity / Regulatory Obligations ;
- Data Governance / Audit / Evidence ;
- MANSA Control.

En cas de conflit, la règle la plus stricte en matière de séparation des fonds, sécurité, conformité, preuve et disponibilité réelle prévaut tant que l’architecture canonique n’a pas été réconciliée formellement.
