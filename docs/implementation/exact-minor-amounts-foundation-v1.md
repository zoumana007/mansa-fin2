# Socle de calcul monétaire exact — version 1

Ce document décrit les étapes de calcul et d'adaptation initiales. La persistance
centrale sous verrou d'activation est désormais décrite dans
[Ledger fractionnaire v2](ledger-fractional-persistence-v2.md). Les mentions
« pas encore implémenté » ci-dessous décrivent ces étapes antérieures, pas le
nouveau stockage ; les paiements Tontine fractionnaires restent toutefois bloqués.

## Statut et périmètre

Ce socle prépare la conservation exacte des droits individuels validée par
l’utilisateur. Il ne change ni les unités de la base, ni les soldes, ni les
écritures historiques. Aucun champ de solde annexe n’est créé.

Le contrat de calcul est rationnel et canonique :

```json
{"version":1,"unit":"MINOR_UNIT","numerator":"101","denominator":"2"}
```

Il représente 50,5 **unités minimales** de la devise portée par le contexte parent.
En XOF dans le modèle courant, cet exemple représente 50,5 XOF ; ce n’est pas
automatiquement 50,5 EUR lorsqu’une autre devise utilise une autre unité minimale.

Numérateur et dénominateur sont des chaînes d’entiers réduits par leur PGCD.
Zéro est toujours `0/1`, le dénominateur est positif ; les écritures alternatives,
flottants, exposants et encodages non canoniques sont refusés. Une limite technique
de 78 chiffres borne la représentation et les calculs ; la dépasser produit une
erreur, jamais une troncature. Les plafonds monétaires des produits existants ne
sont pas modifiés.

## Calculs et invariants

- Addition, soustraction et somme exactes en `bigint`.
- Décomposition en unités entières et fraction conservée, sans autorisation de retrait.
- Conversion vers l’ancien Ledger uniquement lorsque le dénominateur vaut 1.
- Contrôle mathématique débits = crédits exacts, avec montants positifs et même devise.
- Somme des droits Tontine exactement égale au net contractuel.

Pour 101 répartis à 50/50 : deux droits `101/2`, aucun bénéficiaire à 51 et aucun
à 50. Pour 9 560 à 33,33/33,33/33,34 %, les droits restent les fractions exactes
de ces pourcentages, pas une nouvelle répartition 33⅓/33⅓/33⅓.

La capacité arithmétique à représenter `1/3` n’active pas une nouvelle règle de
parts égales : les pourcentages en points de base définis dans les contrats sont
inchangés. Le pricing, les frais et taxes existants sont réutilisés, sans créer
une règle tarifaire supplémentaire.

## Intégration réelle

Le calculateur de distribution existant réutilise ce calcul exact. Son contrat
de posting demeure entier : il refuse les fractions plutôt que les arrondir.
Le mode historique d’arrondi n’est toujours sélectionné par aucun nouveau writer.

Lecture privée :

`GET /v1/tontines/:reference/rounds/:number/payout-entitlements`

- Authentification et MFA ; portée du créateur du groupe.
- Même éligibilité de groupe/tour, preuves de cotisations, bénéficiaires, wallets,
  KYC et pricing que la préparation existante.
- Refus des tours payés, en cours de paiement, contrepassés ou annulés : cette lecture
  ne remplace pas leur historique.
- Réponse `private, no-store`, sans comptes Ledger, wallets ou user IDs des bénéficiaires.
- Audit de consultation ; aucune préparation, écriture, notification de paiement ou reçu.
- `moneyMoved: false`, `persistedCredit: false`, `executionAvailable: false`.
- `requiresPrecisionLedger` indique si les droits dépassent la précision persistante actuelle.

Ce calcul porte sur le brut contractuel et n’est ni une preuve de fonds disponibles,
ni un devis exécutable, ni un solde utilisateur. L’API ne transforme pas une fraction
calculée en avoir effectivement crédité.

## Validation et travail restant

Tests de conservation sur centaines de montants, grandes valeurs, droits individuels,
cumul des fractions, encodages, capacité, déséquilibres et devises distinctes.
Le scénario HTTP/PostgreSQL vérifie le contrôle d’accès, la réponse exacte privée,
l’audit et l’absence de nouveau paiement ; la préparation indivisible reste refusée.

Le crédit persistant des fractions n’est **pas encore implémenté**. Il exige encore
le contrat d’écritures versionnées, la migration comptable, l’adaptation des lectures
de soldes/holds/retraits et leur qualification transversale. Aucun écran n’est changé
et aucun aperçu, déploiement ou migration de la base utilisateur n’est lancé.

Validation du lot : 885 tests API réussis et un ignoré, 83 tests Control réussis,
build NestJS, TypeScript/ESLint et scénario HTTP/PostgreSQL avec historique complet
des migrations. Ces résultats ne constituent pas une qualification du crédit
fractionnaire persistant ni une validation interactive sur appareil.

## Adaptateur de précision comptable — préparation, non activée

`exact-ledger-precision.ts` prépare une représentation séparant l'entier dans
l'unité minimale existante et un entier de 0 à 9 999 pour sa fraction. Cette
échelle technique représente exactement les droits des contrats en points de
base actuels, sans transformer les anciennes unités en nouvelles unités.

L'adaptateur refuse un montant négatif, une partie entière hors capacité du
`BIGINT` PostgreSQL ou une fraction non représentable (par exemple `1/3`). Il ne
l'arrondit pas. Les sommes utilisent exclusivement `bigint` et peuvent dépasser
la capacité d'une écriture individuelle. La conversion en `number` porte seulement
sur la fraction bornée à 9 999, jamais sur le montant financier complet.

Le réducteur de soldes cumule les fractions avant toute décomposition : deux
crédits de 0,5 donnent 1 ; un crédit de 50,5 suivi d'un débit de 50 conserve 0,5.
Il contrôle les directions et la devise. Son appelant devra encore garantir la
portée du compte, le statut comptabilisé et le contexte d'environnement.

**Ce code n'est pas branché aux écritures ni aux soldes utilisateurs.** Il ne
constitue pas une migration de stockage achevée et n'autorise aucun retrait.
Les contrôles existants continuent de refuser les paiements indivisibles.

L'inspection a identifié des agrégations entières dans Ledger, Wallet, Transfer,
Merchant, Payment, Savings, Agent et plusieurs services Tontine (distribution,
remboursement et replanification). Le déclencheur SQL de comptabilisation contrôle
également les sommes entières. Ces consommateurs devront évoluer ensemble avant
d'activer une écriture fractionnaire ; modifier seulement la distribution serait
insuffisant et risquerait des soldes incohérents. Les anciens mouvements doivent
rester immuables. Aucun schéma, déclencheur ou historique n'est modifié dans cette
préparation.

Vérifications de cette préparation : 890 tests API réussis, un ignoré ; les six
tests ciblés de l'adaptateur réussissent également après ajout du contrôle de
conservation par bénéficiaire sur 200 montants. Build NestJS, vérification
TypeScript pilote, ESLint et formatage réussis. Aucun test de persistance
fractionnaire n'est revendiqué : celle-ci reste à implémenter.
