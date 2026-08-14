# Core Platform — Transaction Engine, Ledger et Reconciliation

## 1. Objet
Ce document devient le contrat d’exécution central pour les flux financiers MANSA et couvre explicitement les lacunes 1 à 6 : ledger en partie double, rapprochement automatique, décision risque en amont, statuts transactionnels complets, reprises après erreur/panne et idempotence. Il complète les documents financiers déjà présents sans les dupliquer.

## 2. Invariants
- Toute conséquence financière validée est écrite en partie double.
- Pour chaque journal et devise : somme débits = somme crédits.
- Une écriture postée est immuable ; une correction crée une écriture compensatrice.
- Les soldes financiers proviennent du Ledger, pas des tables métier.
- Toute commande monétaire possède une clé d’idempotence.
- Un webhook ou callback reçu plusieurs fois ne provoque jamais plusieurs débits.
- Les montants utilisent des entiers en unité minimale de devise.
- Références, timestamps et statuts MANSA et partenaire sont conservés séparément.

## 3. Composants
`TransactionCommandService`, `IdempotencyService`, `TransactionStateMachine`, `RiskDecisionGateway`, `PricingGateway`, `ProviderOrchestrator`, `LedgerPostingService`, `BalanceService`, `RecoveryCoordinator`, `ReconciliationEngine`, `ExceptionCaseService`, `TransactionAuditService`.

Le Transaction Engine orchestre ; le Pricing Engine calcule et fige les frais ; le moteur Risk/Limits décide ; le Provider Orchestrator appelle les rails externes ; le Ledger comptabilise ; le Reconciliation Engine contrôle la concordance avec les partenaires.

## 4. États transactionnels canoniques
Le backend doit représenter au minimum :
`CREATED`, `VALIDATING`, `RISK_REVIEW`, `AUTHORIZED`, `PENDING`, `PROCESSING`, `SUCCEEDED`, `FAILED`, `EXPIRED`, `TIMEOUT`, `CANCELLED`, `REVERSAL_PENDING`, `REVERSED`, `REFUND_PENDING`, `PARTIALLY_REFUNDED`, `REFUNDED`, `DISPUTED`, `CHARGEBACK_PENDING`, `CHARGEDBACK`, `DUPLICATE_BLOCKED`, `MANUAL_REVIEW`.

Une matrice de transitions explicite est obligatoire. Une confirmation fournisseur tardive après `TIMEOUT` doit pouvoir régulariser l’état sans double débit. Les applications clientes ne modifient jamais un statut financier directement.

## 5. Idempotence
Chaque endpoint monétaire accepte `Idempotency-Key`. Le serveur conserve clé, périmètre, hash du payload, transaction, réponse logique et état.
- même clé + même payload : renvoyer le même résultat logique ;
- même clé + payload différent : `409 IDEMPOTENCY_CONFLICT` ;
- concurrence sur la même clé : une seule exécution ;
- webhook partenaire : déduplication par identifiant fournisseur ou empreinte stable.

Le TTL technique d’un cache ne doit jamais permettre de réutiliser dangereusement une clé associée à une transaction financière historique.

## 6. Ledger double entrée
Entités minimales :
- `LedgerAccount(id, accountCode, ownerType, ownerId?, accountType, currency, countryCode, legalEntityId, status)` ;
- `JournalEntry(id, journalCode, transactionId, postingDate, valueDate, currency, sourceType, sourceId, correlationId, reversalOf?, metadataHash)` ;
- `JournalLine(id, journalEntryId, ledgerAccountId, direction, amountMinor, descriptionCode)` ;
- `BalanceProjection` reconstruisible pour lecture rapide.

Comptes à prévoir : wallets/passifs clients, caisse et float agent, règlement commerçant, créances/dettes fournisseurs, revenus frais, commissions à payer, taxes, suspense, réserves commerçants, chargebacks, cantonnement, clearing.

## 7. Soldes et holds
Distinguer solde comptable, disponible, réservé et en attente de règlement. Un hold possède montant, devise, raison, transaction, expiration et état. Aucun montant déjà réservé ne peut être dépensé une seconde fois.

## 8. Parcours standard
1. commande + idempotence ;
2. validations identité/pays/devise ;
3. limites et risque ;
4. quote Pricing Engine + snapshot ;
5. réservation éventuelle ;
6. appel partenaire avec référence MANSA stable ;
7. résultat ou `PENDING` ;
8. webhook/polling ;
9. écriture ledger finale, release ou compensation ;
10. événement transactionnel ;
11. notification ;
12. rapprochement asynchrone ;
13. régularisation si écart.

## 9. Erreurs, retries et reprise
Classer les erreurs : validation, auth, risque, fonds insuffisants, rejet définitif fournisseur, indisponibilité, timeout, réseau, réponse ambiguë, erreur interne, conflit d’idempotence.

Retry automatique uniquement si le rail est idempotent ou protégé par une référence unique contractuelle. Sinon : requête de statut ou `MANUAL_REVIEW`. Utiliser backoff exponentiel + jitter, circuit breaker et dead-letter queue.

Après redémarrage, `RecoveryCoordinator` reprend les transactions non terminales via `queryStatus`, `poll`, `reconcile`, `reverse` ou `escalate` selon le rail.

## 10. Rapprochement automatique
Sources : banques, Mobile Money, cartes/acquéreurs, processeurs, agents, commerçants, cash operators et partenaires publics. Ingestion par API, SFTP/fichier signé, webhook ou relevé contrôlé.

Pipeline : ingestion -> validation intégrité -> normalisation -> matching -> classification -> action -> clôture.

Statuts : `MATCHED`, `PARTIAL_MATCH`, `MISSING_INTERNAL`, `MISSING_EXTERNAL`, `AMOUNT_MISMATCH`, `STATUS_MISMATCH`, `DUPLICATE_EXTERNAL`, `DUPLICATE_INTERNAL`, `DATE_MISMATCH`, `CURRENCY_MISMATCH`, `UNRESOLVED`, `RESOLVED`.

Les écarts matériels créent un `ReconciliationCase` avec sévérité, exposition, rail, partenaire, preuves, propriétaire, SLA et historique. Une régularisation comptable passe par écriture compensatrice et approbation, jamais par mutation du ledger.

## 11. Risque et limites
Avant tout engagement irréversible : contrôle limites, vélocité, KYC, pays, device/session si pertinent, listes de surveillance, risque fraude et état fournisseur.

Décisions canoniques : `ALLOW`, `ALLOW_WITH_STEP_UP`, `HOLD_FOR_REVIEW`, `DENY`, `LIMIT`, `DELAY`. La décision, sa version de règles et ses principales raisons sont snapshotées.

## 12. Multi-pays et multi-devises
Séparer entités juridiques, juridictions et devises. Une écriture ne compense pas deux devises différentes. Les FX utilisent des jambes équilibrées par devise et un snapshot de taux. Cantonnement, clearing et comptes de règlement sont configurés par pays/partenaire.

## 13. Hors ligne/faible réseau
Le hors ligne est limité aux flux explicitement autorisés, plafonds faibles et devices approuvés. Le terminal conserve une intention signée et idempotente ; il ne crée pas un ledger local faisant foi. À la synchronisation, le serveur accepte, refuse ou met en revue selon risque, limites et validité.

## 14. API et événements
API internes indicatives :
`POST /internal/transactions`, `GET /internal/transactions/:id`, `POST /internal/transactions/:id/refund`, `POST /internal/transactions/:id/reverse`, `GET /internal/ledger/accounts/:id/balance`, `POST /internal/reconciliation/runs`, `GET /internal/reconciliation/cases`.

Événements : `transaction.created`, `transaction.pending`, `transaction.succeeded`, `transaction.failed`, `transaction.reversed`, `transaction.refunded`, `ledger.entry.posted`, `ledger.entry.reversed`, `reconciliation.case.opened`, `reconciliation.case.resolved`.

Utiliser une outbox transactionnelle pour éviter le dual-write DB/bus.

## 15. RBAC/ABAC et maker-checker
Rôles : Finance Read, Finance Ops, Reconciliation Analyst, Reconciliation Approver, Risk Ops, Auditor, Platform Admin. ABAC par pays, entité juridique, rail, partenaire, montant et environnement.

Support ne modifie pas le ledger. Un développeur ne corrige pas manuellement une écriture production. Le créateur d’une régularisation sensible ne l’approuve pas lui-même.

## 16. Audit et sécurité
Auditer commande, acteur/service, payload hash, décision risque/limites, pricing snapshot, appels partenaires sans secrets, transitions, webhook IDs, retries, écritures, rapprochements, actions manuelles et approbations. Minimiser PII et secrets dans les journaux.

## 17. Observabilité
Métriques : transactions par état, âge des `PENDING`, taux succès/timeout par rail, retries, doublons bloqués, montant non rapproché, écarts, écritures suspense, divergence projection/ledger, backlog de cas. Alertes sur transactions anciennes, fournisseur dégradé, croissance des écarts ou incohérence de solde.

## 18. Tests obligatoires
Concurrence même clé ; crash avant/après appel partenaire ; crash avant publication d’événement ; webhooks dupliqués/hors ordre ; confirmation après timeout ; remboursements partiels ; reversal ; double dépense ; propriété débit=crédit ; reconstruction de soldes ; rapprochement incomplet/dupliqué ; multi-devise ; permissions ; chaos tests.

## 19. Critères d’acceptation
Le Core est accepté si aucun double débit n’est reproduit sous concurrence/retry, chaque journal équilibre débit/crédit, les corrections sont compensatoires, tous les statuts sont audités, une opération ambiguë survit à un redémarrage, les partenaires configurés sont rapprochables, les écarts génèrent des dossiers, les soldes sont reconstruisibles et maker-checker protège les corrections sensibles.

## 20. Ordre de développement
1. idempotence + modèle transaction ; 2. state machine ; 3. ledger + soldes ; 4. outbox/events ; 5. provider orchestration ; 6. recovery/retries ; 7. risk/limits/pricing ; 8. refunds/reversals ; 9. reconciliation ; 10. back-office des écarts ; 11. observabilité ; 12. chaos/performance/security hardening.

Références existantes à conserver : `docs/02-architecture-financiere/10-architecture-du-ledger-financier-de-mansa.md`, `docs/03-plateforme-transverse/111-rapprochement-reglement-tresorerie-mansa.md`, les documents risque/limites et résilience. Ce fichier fixe l’orchestration centrale commune à implémenter.