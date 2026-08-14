# MANSA Core Platform — Matrice de traçabilité prioritaire

## Objet
Cette matrice relie les lacunes transversales prioritaires 1 à 15 et 29 à 30 aux documents canoniques à utiliser pour le développement. Elle évite de recréer des spécifications déjà présentes et indique les nouveaux documents de synthèse ajoutés pour l’orchestration centrale.

| Point | Exigence | Statut documentaire | Référence canonique / complément |
|---|---|---|---|
| 1 | Ledger financier en partie double | Couvert et consolidé | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md` + `docs/02-architecture-financiere/10-architecture-du-ledger-financier-de-mansa.md` |
| 2 | Rapprochement financier automatique | Couvert et consolidé | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md` + `docs/03-plateforme-transverse/111-rapprochement-reglement-tresorerie-mansa.md` |
| 3 | Moteur risque/fraude | Couvert | `docs/modules/conformite-risque/18-conformite-fraude-risques-avances.md` + `docs/03-plateforme-transverse/104-fraude-risque-transactionnel-mansa.md` |
| 4 | Statuts transactionnels complets | Couvert et centralisé | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md` |
| 5 | Erreurs et reprises automatiques | Couvert et centralisé | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md` + `docs/04-exploitation/18-gestion-des-erreurs-incidents-et-resilience-de-mansa.md` |
| 6 | Idempotence des paiements | Couvert et centralisé | `docs/core-platform/01-transaction-engine-ledger-reconciliation.md` |
| 7 | Liquidité agents | Couvert et consolidé | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md` + `docs/03-plateforme-transverse/103-reseau-agents-commissions-cash-mansa.md` + documentation application Agent |
| 8 | Back-office opérationnel avancé | Couvert et consolidé | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md` + portail admin/support/fraude existants |
| 9 | Double validation opérations sensibles | Couvert et centralisé | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md` + module Pricing 20 pour changements tarifaires |
| 10 | Moteur frais et commissions | Couvert par module central | `docs/modules/pricing-commission/20-pricing-commission-engine-central.md` |
| 11 | Rentabilité par transaction | Couvert par module central | `docs/modules/pricing-commission/20-pricing-commission-engine-central.md` + `docs/core-platform/02-agent-liquidity-backoffice-settlement.md` |
| 12 | Plafonds avancés | Couvert | `docs/risk/transaction-limits-controls.md` + `docs/core-platform/02-agent-liquidity-backoffice-settlement.md` |
| 13 | Litiges et chargebacks | Couvert et consolidé | `docs/03-plateforme-transverse/98-litiges-chargebacks-reclamations-mansa.md` + `docs/core-platform/02-agent-liquidity-backoffice-settlement.md` |
| 14 | Réserves commerçants | Couvert et centralisé | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md` |
| 15 | Règlements commerçants | Couvert et centralisé | `docs/core-platform/02-agent-liquidity-backoffice-settlement.md` + console Finance/Commerce existante |
| 29 | Disaster Recovery | Déjà fortement couvert | `docs/05-socle-technique/29-sauvegarde-restauration-haute-disponibilite-et-plan-de-reprise-de-mansa.md` + `docs/operations/backup-disaster-recovery.md` + `docs/06-applications/65-continuite-activite-haute-disponibilite-reprise-apres-sinistre-mansa-pca-pra-sauvegardes-replication-bascule-resilience-crise-restauration-et-administration-centralisee.md` |
| 30 | Business Continuity Plan | Déjà fortement couvert | `docs/05-operations/backup-disaster-recovery-business-continuity-mansa.md` + `docs/operations/business-continuity-disaster-recovery-mansa.md` + document 65 cité ci-dessus |

## Règles pour Codex
1. Ne pas créer un second ledger ou un second moteur de pricing dans un module produit.
2. Le Transaction Engine est l’orchestrateur canonique des opérations monétaires.
3. Le Ledger est la source de vérité financière ; toute correction est compensatoire.
4. Le Pricing Engine module 20 est la source de vérité des frais, commissions, taxes et snapshots tarifaires.
5. Les modules produit consomment ces moteurs centraux via API/service contracts.
6. Le risque et les limites sont évalués avant engagement irréversible selon le flux.
7. Les actions manuelles sensibles utilisent maker-checker.
8. Les réserves, settlements, chargebacks, cash et float agents passent par le Ledger.
9. Le rapprochement compare le Ledger aux partenaires externes et ouvre un dossier pour les écarts.
10. PRA/PCA/BCP existants doivent être réutilisés et testés, pas réécrits sous un autre nom.

## Priorité d’implémentation recommandée
P0 : Transaction state machine + idempotence + Ledger double entrée + Pricing Engine 20.

P1 : Risk/Limits integration + retries/recovery + Reconciliation + liquidité agents.

P2 : Back-office cases + maker-checker + disputes/chargebacks + réserves + settlements.

P3 : simulations tarifaires avancées, profitabilité finale, optimisation de liquidité et automatisation des cas.

## Validation documentaire
Les nouveaux documents centraux doivent rester identiques dans `mansa-fin` et `mansa-fin2`. Toute évolution ultérieure doit être synchronisée dans les deux dépôts ou explicitement documentée comme divergence temporaire. La suite de l’audit doit parcourir les 52 lacunes originales afin de détecter les points encore seulement implicites ou dispersés.