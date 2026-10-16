# Tontine — unités indivisibles de distribution

> Décision remplacée : la [dernière consigne de parts exactes](tontine-exact-entitlements-decision.md)
> interdit toute nouvelle réattribution des fractions. Ce document décrit la
> version historique, conservée uniquement pour l’intégrité et la lecture des preuves.

Décision utilisateur validée le 16 octobre 2026 : attribuer les unités monétaires
restantes aux plus grands restes, avec départage selon l’ordre figé des bénéficiaires.
Cette note d’implémentation ne remplace pas la documentation fonctionnelle officielle.

## Règle et périmètre

- Frais et taxes restent calculés une fois par le moteur de distribution existant.
- Pour chaque bénéficiaire : `base = floor(net × allocationBps / 10000)`.
- Les unités restantes vont aux restes décroissants ; en cas d’égalité, le premier
  bénéficiaire dans la liste persistée est prioritaire. Aucun tri des montants ne
  réordonne cette liste. Le service conserve son ordre déterministe existant par
  identifiant de membre au moment de la préparation.
- Tous les calculs utilisent des entiers `bigint`, jamais des nombres flottants.
- Le total des crédits est exactement le net ; aucun centime/franc n’est créé,
  perdu ou ajouté aux frais. En XOF, une unité est un franc.
- Un net insuffisant pour un crédit positif à chaque bénéficiaire reste bloqué :
  la part d’une personne n’est jamais détournée vers une autre.
- La règle couvre les nouvelles distributions normales et réduites. Elle ne
  change pas les cotisations, le calendrier accepté, les pourcentages ni les votes.

Exemple : net **9 560**, parts **33,33 / 33,33 / 33,34 %**, dans cet ordre :
**3 187 / 3 186 / 3 187**. Les deux premiers restes sont égaux ; la première
position reçoit l’unité restante.

## Preuves et compatibilité

Les nouvelles préparations utilisent la version interne **2**. La version **1**
continue d’exiger une proportion exacte, sans arrondi. Les préparations réduites
historiques sont revalidées avec leur version originale, sans mise à niveau ni
modification de leurs empreintes. Les anciens reçus restent lisibles.

Les nouveaux reçus contiennent `LARGEST_REMAINDER_V1`, les pourcentages ordonnés
et l’index du bénéficiaire. Ils permettent de recalculer le crédit exact sans
exposer les identifiants ou wallets des autres bénéficiaires. Ces données sont
couvertes par l’empreinte du reçu et comparées à la préparation payée. Le PDF
conserve sa présentation existante ; aucun écran n’est redessiné.

La migration additive `20261227000000` étend le garde PostgreSQL des préparations
réduites aux preuves version 2, avec la même formule et le même départage. Elle
préserve les contrôles de consentement, d’indépendance, d’immuabilité et les règles
version 1. Aucune migration historique et aucune donnée financière ne sont réécrites.

## Vérifications

- Tests unitaires : conservation, plus grands restes, égalités, très grands montants,
  entrées invalides, crédits nuls refusés, preuves et reçus falsifiés refusés.
- Préparation réduite : nouveau calcul accepté, répartition incorrecte refusée même
  avec une empreinte recalculée ; version exacte historique non assouplie.
- PostgreSQL isolé : historique complet des migrations, parité du garde SQL,
  parcours HTTP à trois bénéficiaires avec montant indivisible, contrôles KYC,
  exécution concurrente/idempotente, Ledger, reçus privés JSON/PDF et clôture.

## Déploiement ultérieur

Appliquer la migration avant d’exécuter le nouveau code ; arrêter/drainer les
anciennes instances avant de créer des préparations version 2, qu’elles ne savent
pas lire. Ne pas rétrograder le code après création de preuves version 2. Aucun
déploiement ni changement de base utilisateur/production n’est effectué par ce lot.
