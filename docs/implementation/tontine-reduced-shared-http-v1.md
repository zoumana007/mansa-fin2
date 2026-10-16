# Tontine — distribution réduite partagée et arrondi : qualification HTTP

> Révision de politique : le scénario courant conserve désormais une répartition
> exacte 75/25 (10 920 / 3 640). Les montants arrondis décrits ci-dessous étaient
> ceux de la qualification historique, pas une autorisation actuelle de paiement.
> Voir la [décision de parts exactes](tontine-exact-entitlements-decision.md).

## Périmètre

Le scénario `reduced_shared` complète le parcours existant de remboursement partiel
et de distribution réduite. Il utilise les routes NestJS, la base PostgreSQL isolée,
le vrai moteur Ledger et les PDF existants, sans nouveau calcul métier ni écran.

L’état initial est une fixture synthétique déjà cotisée, avec une part active
partagée entre deux membres à 33,33 % / 66,67 %. Ce scénario n’est pas présenté
comme un test complet de création et d’acceptation du calendrier.

## Cycle vérifié

1. Préparation de la distribution initiale de 20 000, conservée comme preuve historique.
2. Instruction de remboursement de 5 000 de principal, revues indépendantes,
   consentement unanime, exécution réelle et rejeu idempotent.
3. Proposition puis vote de la réduction : brut disponible de 15 000.
4. Nouvelle préparation persistante version 2 et nouvelles revues conformité/fraude.
5. Frais de 400, taxe de 40, net de 14 560 : crédits exacts **4 853 / 9 707**
   selon la règle des plus grands restes validée par l’utilisateur.
6. Suspension KYC du second bénéficiaire après les revues : refus d’exécution,
   aucune distribution ni écriture Ledger ; préparation et tour inchangés.
7. Rétablissement du KYC puis deux exécutions concurrentes et un rejeu : un seul
   règlement et une seule transaction de distribution, collection soldée.
8. Soldes personnels vérifiés en tenant compte du remboursement déjà reçu ; deux
   reçus et deux notifications, et non un reçu collectif exposant un autre wallet.
9. Chaque bénéficiaire consulte son propre reçu et télécharge un vrai PDF ; un
   tiers est refusé. La consultation répétée conserve la référence du document.
10. La distribution initiale, le brut historique du tour et l’allocation partagée
    restent conservés ; l’ancien chemin de paiement ne peut pas payer de nouveau.

## Vérifications et limites

Commande : `RUN_PRISMA_HISTORY_POSTGRES_TEST=1 node --test tests/prisma-history-postgres.test.mjs`.
Elle rejoue aussi les migrations, vérifie leur cohérence globale avec Prisma et
exécute les autres parcours HTTP du harness, dont distribution normale et report.

TypeScript pilote, ESLint, formatage et diff contrôlés. Le code métier ne change
pas dans ce lot : les vérifications n’ont pas justifié de correction de production.
Aucune migration supplémentaire, base utilisateur, activation de worker, connexion
fournisseur, interface ou production n’est modifiée.
