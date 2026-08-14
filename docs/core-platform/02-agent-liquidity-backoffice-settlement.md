# Core Platform — Agent Liquidity, Back-office Ops, Disputes, Reserves & Settlement

## 1. Objet
Ce cahier consolide les lacunes transversales 7 à 15 : liquidité agents, back-office opérationnel, double validation, frais/commissions via le Pricing Engine, rentabilité par transaction, plafonds avancés, litiges/chargebacks, réserves commerçants et règlements commerçants. Il relie les documents agents, commerce, support, risque, finance et pricing déjà présents.

## 2. Liquidité agents
Chaque agent possède au minimum : `cashBalance`, `electronicFloat`, `availableFloat`, `reservedFloat`, limites journalières, seuil bas/haut, statut opérationnel et historique de caisse.

Entités : `AgentTill`, `AgentFloatAccount`, `CashMovement`, `FloatMovement`, `RebalancingRequest`, `TillSession`, `TillClosure`, `LiquidityAlert`.

Parcours à supporter : ouverture de caisse, dépôt client, retrait client, transfert de float, réapprovisionnement, collecte de cash, correction approuvée, clôture, déclaration d’écart et audit.

Règles : aucun solde négatif non autorisé ; pas de retrait si cash insuffisant ; pas de dépôt si float insuffisant ; seuils et plafonds par agent/pays/niveau de risque ; toute correction manuelle financière passe par maker-checker et écritures ledger compensatrices.

## 3. Back-office opérationnel
Le back-office central gère des `Case` typés : KYC, fraude, transaction bloquée, paiement ambigu, remboursement, rapprochement, litige, chargeback, incident agent, incident commerçant, réclamation réglementaire et support escaladé.

Champs minimaux : `id`, `caseType`, `priority`, `status`, `subjectType`, `subjectId`, `transactionIds`, `countryCode`, `assignedTeam`, `assignedUser`, `slaDueAt`, `riskLevel`, `evidenceRefs`, `decision`, `createdAt`, `closedAt`.

Statuts : `OPEN`, `TRIAGED`, `ASSIGNED`, `INVESTIGATING`, `WAITING_CUSTOMER`, `WAITING_PARTNER`, `WAITING_APPROVAL`, `RESOLVED`, `REJECTED`, `CLOSED`, `REOPENED`.

Aucune suppression physique d’un dossier financier ou conformité ; politique d’archivage/rétention applicable.

## 4. Maker-checker
Actions sensibles nécessitant approbation configurable : remboursement manuel important, régularisation ledger, déblocage de fonds, modification de réserve, override de limite, modification tarifaire, clôture d’un écart matériel, ajustement de float, changement de settlement, dérogation fraude.

Entité `ApprovalRequest` : action, ressource, payload hash, maker, checker(s), seuil, justification, expiration, décision et audit. Le maker ne peut pas être checker de sa propre demande.

## 5. Pricing et rentabilité
Le Pricing & Commission Engine module 20 est la seule source de vérité des frais. Ce Core Ops consomme ses snapshots et expose la rentabilité réelle : revenus, commissions, taxes, coûts fournisseur estimés/confirmés et marge nette. Les coûts confirmés issus du rapprochement créent des régularisations si nécessaire sans modifier l’historique du snapshot initial.

## 6. Plafonds avancés
Le Limits Engine doit permettre des plafonds par utilisateur, agent, commerçant, pays, devise, rail, type de transaction, niveau KYC, segment, device, jour/semaine/mois, valeur et nombre d’opérations.

Actions possibles à l’atteinte : refuser, réduire montant, step-up, mise en attente, revue manuelle. Les overrides sont limités dans le temps, justifiés, auditables et soumis à approbation selon criticité.

## 7. Litiges et chargebacks
Entités : `Dispute`, `DisputeEvidence`, `DisputeEvent`, `Chargeback`, `ChargebackStage`, `RefundDecision`.

Parcours : ouverture -> validation éligibilité -> collecte preuves -> décision/contestation partenaire -> remboursement provisoire éventuel -> chargeback/représentation -> décision finale -> écritures ledger -> clôture.

Statuts : `OPEN`, `EVIDENCE_REQUIRED`, `UNDER_REVIEW`, `SUBMITTED`, `PROVISIONAL_CREDIT`, `WON`, `LOST`, `PARTIALLY_WON`, `REFUNDED`, `CLOSED`.

Les délais, motifs, preuves obligatoires et droits du client sont configurables par rail/pays. Le support ne doit pas pouvoir forcer seul un remboursement au-delà d’un seuil.

## 8. Réserves commerçants
Le moteur de réserve permet : réserve fixe, pourcentage, rolling reserve, réserve par transaction, réserve déclenchée par risque, réserve exceptionnelle approuvée.

Entités : `MerchantReservePolicy`, `MerchantReserveBalance`, `ReserveHold`, `ReserveRelease`.

Chaque hold indique montant, transaction, raison, politique/version, date de libération prévue et état. Toute libération anticipée importante passe par maker-checker. Une réserve est comptabilisée distinctement dans le Ledger et n’est jamais simulée par simple champ de solde applicatif.

## 9. Settlements commerçants
Modes : instantané si rail/risk le permet, intraday, journalier, hebdomadaire ou calendrier contractuel. Destinations : wallet MANSA, compte bancaire, partenaire de paiement ou autre destination autorisée.

Entités : `SettlementProfile`, `SettlementBatch`, `SettlementItem`, `SettlementInstruction`, `SettlementAttempt`, `SettlementReconciliation`.

Statuts : `PLANNED`, `CALCULATING`, `HELD`, `READY`, `SUBMITTED`, `PROCESSING`, `PAID`, `PARTIALLY_PAID`, `FAILED`, `RETRYING`, `REVERSED`, `RECONCILED`.

Calcul net : ventes éligibles - remboursements - chargebacks - réserves - commissions/frais/taxes contractuels + ajustements approuvés. Le détail doit être explicable ligne par ligne au commerçant et à Finance.

## 10. Intégration Ledger/Reconciliation
Cash agent, float, commissions, réserves, refunds, chargebacks et settlements génèrent exclusivement des écritures via le Ledger central. Les rapprochements vérifient banque/Mobile Money/carte/agent/commerçant. Toute différence ouvre un dossier, jamais une mutation silencieuse.

## 11. RBAC/ABAC
Rôles indicatifs : `AGENT_OPS`, `LIQUIDITY_MANAGER`, `MERCHANT_OPS`, `SUPPORT_AGENT`, `SUPPORT_LEAD`, `DISPUTE_ANALYST`, `FINANCE_OPS`, `SETTLEMENT_ANALYST`, `SETTLEMENT_APPROVER`, `RISK_OPS`, `COMPLIANCE`, `AUDITOR`.

ABAC : pays, partenaire, portefeuille agent/commerçant, montant, type de dossier et entité juridique.

## 12. API internes
- `GET /internal/agents/:id/liquidity`
- `POST /internal/agents/:id/rebalancing`
- `POST /internal/agent-tills/:id/close`
- `POST /internal/cases`
- `POST /internal/approvals`
- `POST /internal/disputes`
- `POST /internal/disputes/:id/evidence`
- `POST /internal/merchant-reserves/holds`
- `POST /internal/settlements/run`
- `GET /internal/settlements/:id`

Toutes les commandes financières sont idempotentes.

## 13. Événements
`agent.liquidity.low`, `agent.till.closed`, `case.opened`, `case.escalated`, `approval.requested`, `approval.approved`, `dispute.opened`, `chargeback.received`, `reserve.held`, `reserve.released`, `settlement.created`, `settlement.paid`, `settlement.failed`, `settlement.reconciled`.

## 14. Admin et supervision
Dashboards : liquidité réseau agent, agents sous seuil, écarts de caisse, backlog dossiers/SLA, remboursements manuels, disputes par statut, exposition chargebacks, réserves par commerçant, settlements en retard/échec, marge et coûts partenaires.

Actions de masse sensibles interdites sans simulation, périmètre, justification, approbation et audit.

## 15. Sécurité et données
MFA pour rôles financiers sensibles ; aucune clé fournisseur dans les dossiers ; preuves chiffrées et accès restreint ; minimisation PII ; journal immuable de chaque consultation sensible, décision, export et modification.

## 16. Faible réseau
L’app Agent peut afficher une projection locale limitée de cash/float et enregistrer des intentions hors ligne uniquement pour flux autorisés. Au retour réseau, la source centrale prévaut. Les clôtures, corrections et settlements nécessitent synchronisation serveur.

## 17. Tests
- dépôts/retraits simultanés et prévention double dépense ;
- cash suffisant/insuffisant et float suffisant/insuffisant ;
- clôture avec écart ;
- maker-checker et séparation des rôles ;
- override de limite expiré ;
- remboursements multiples/partiels ;
- chargeback gagné/perdu ;
- réserve partielle/libération ;
- settlement avec refund/chargeback en cours ;
- échec bancaire + retry idempotent ;
- rapprochement settlement ;
- permissions multi-pays ;
- charge/performance sur calcul batch ;
- reprise après panne pendant settlement.

## 18. Observabilité
Métriques : cash/float par agent, taux d’agents sous seuil, écarts clôture, âge backlog, SLA dépassés, remboursements manuels, taux chargeback, exposition réserve, valeur settlement en attente, taux d’échec payout, marge par transaction/commerçant.

Alertes : liquidité critique, écarts caisse répétés, pic refunds, chargebacks anormaux, réserve insuffisante, settlement bloqué, approbations sensibles inhabituelles.

## 19. Critères d’acceptation
- cash et float agents sont suivis séparément et auditables ;
- aucun ajustement financier ne contourne le Ledger ;
- back-office dispose de dossiers, propriétaires et SLA ;
- maker-checker protège les actions sensibles ;
- Pricing Engine fournit frais/commissions et marge ;
- limites avancées et overrides sont versionnés ;
- disputes/chargebacks disposent d’un cycle complet ;
- réserves sont comptabilisées et libérables selon politique ;
- settlements sont explicables, idempotents et rapprochables ;
- tous les flux critiques passent les tests de panne et permissions.

## 20. Ordre de développement
1. liquidité agent + till ; 2. cases/back-office ; 3. approvals maker-checker ; 4. raccordement Limits/Pricing ; 5. disputes/refunds ; 6. réserves ; 7. settlements ; 8. reconciliation ; 9. dashboards/alertes ; 10. hardening sécurité, performance et reprise.

Références existantes à conserver : documentation Agent, Commerce, Support, Finance, `docs/03-plateforme-transverse/98-litiges-chargebacks-reclamations-mansa.md`, `docs/risk/transaction-limits-controls.md`, `docs/pricing-fees-commissions.md` et les documents de rapprochement. Ce fichier définit leur orchestration opérationnelle commune.