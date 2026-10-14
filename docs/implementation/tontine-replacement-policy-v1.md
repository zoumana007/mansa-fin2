# Remplacement Tontine — règle d’exécution V1

Règle validée par le propriétaire du projet le 8 octobre 2026. Ce document décrit l’implémentation ; il ne remplace pas le cahier des charges officiel.

## Transfert automatique autorisé

La décision collective doit approuver la politique `FUTURE_UNSTARTED_V1`. Le candidat doit avoir accepté les règles courantes, disposer d’un compte actif et d’un KYC valide dans le pays de la tontine. La sortie doit rester en attente et la répartition des parts doit correspondre à celle de la proposition.

Seules les cotisations futures dont le tour n’est pas ouvert, sans tentative de paiement ni écriture financière, peuvent être attribuées au candidat. Les obligations passées ou du tour déjà ouvert doivent être confirmées avec une preuve Ledger vérifiée.

Les parts partagées conservent les pourcentages des co-titulaires. Seuls les tours bénéficiaires futurs intégralement non commencés sont modifiables. Les montants, dates et montants bruts des tours ne changent pas. Les cotisations déjà exécutées restent au membre sortant.

La décision, les statuts des membres, la sortie, les cotisations futures, les bénéficiaires futurs, les parts, l’audit et les notifications sont modifiés dans une seule transaction Serializable. Les réessais d’exécution retournent la date initiale sans produire de nouvelles modifications.

## Revue manuelle

La réception préalable d’un tour, un remboursement ou une opération financière sensible, une succession du créateur, une position future déjà commencée ou une ancienne décision sans cette politique déclenchent une revue. Le dossier utilise le workflow de litiges existant, avec une référence à la décision et un audit. Aucun transfert ni abandon de dette n’est exécuté lors de son ouverture.

La résolution du dossier ne contourne pas les contrôles d’exécution. Un traitement financier manuel et les éventuelles nouvelles approbations restent nécessaires selon le cas ; cette version n’exécute aucun remboursement ni aucune distribution.

## Accès et validation

L’exécution est réservée au créateur, après approbation collective, sur une route authentifiée avec MFA. Le client ne fournit ni montant, ni preuve de règlement, ni nouveau bénéficiaire à cette route.

Les tests unitaires simulent les pertes de claims, les échecs d’audit et de notifications,
le rollback, les réessais, les parts partagées et les dossiers de revue. La concurrence
réelle et les contraintes PostgreSQL sont maintenant exercées dans le
[scénario HTTP de remplacement](tontine-replacement-http-qualification-v1.md), avec
transfert futur partagé et deux cas routés en revue manuelle. Cela ne qualifie pas
la résolution de successions/litiges ni l'activation en production.
