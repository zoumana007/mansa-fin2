# Ledger : persistance exacte, version 2 sous verrou d'activation

Évolution ultérieure : les [distributions standard Tontine v3](tontine-exact-standard-payout-v3.md)
disposent désormais d'un parcours exact qualifié sous verrou, avec preuve Ledger
et reçu/PDF. Les limites du présent bilan décrivent son état initial ; les
distributions réduites fractionnaires et l'activation partagée restent exclues.

Complément : le [raccordement des contrôles financiers](ledger-exact-balance-consumers-v1.md)
adapte désormais les lectures de fonds de Payment, Transfer, Savings, Agent et
Tontine. Les limites d'activation ci-dessous restent applicables aux preuves,
documents et parcours non encore adaptés de bout en bout.

## Portée

Ce lot implémente le stockage et la lecture centrale des fractions. Il ne met
pas encore en service les distributions Tontine fractionnaires. Leurs contrôles
de refus restent actifs ; aucun parcours utilisateur, tarif ou pourcentage
contractuel n'est changé. Architecture NestJS/Prisma/PostgreSQL conservée.

La migration ajoute :

- `LedgerEntry.fractionalAtoms`, entier de 0 à 9 999, par dix-millième de l'unité
  minimale existante ;
- `LedgerTransaction.precisionVersion`, 1 pour l'ancien contrat, 2 pour le nouveau ;
- `LedgerJournal.fractionalPostingEnabled`, **false par défaut partout**.

`amount` reste un `BIGINT` dans son unité historique : il n'est ni multiplié,
ni réinterprété. Une écriture de 50,5 contient `amount = 50` et
`fractionalAtoms = 5000`. Une écriture de 0,5 contient 0 et 5000 ; zéro intégral
est interdit. Aucun solde annexe, aucun compte de perte d'arrondi et aucune
réaffectation de droit à un autre bénéficiaire ne sont créés.

L'échelle représente exactement les contrats actuels en points de base. Une
fraction non représentable est refusée ; elle n'est jamais approximée. Une règle
nouvelle de tiers égaux n'est pas activée par cette capacité technique.

## Garde-fous

Le service interne et PostgreSQL contrôlent le journal avant tout posting de
version 2. Aucune API d'activation n'est ajoutée. Le DTO HTTP existant reste
entier : la validation interdit `precisionVersion` et `fractionalAtoms` injectés
par une requête. Les permissions et le MFA existants restent inchangés.

La base vérifie indépendamment le contexte des comptes, la devise et l'égalité
exacte des débits/crédits. Le calcul SQL utilise `NUMERIC` avant multiplication
pour ne pas déborder le `BIGINT`. Une version 1 ne peut contenir de fraction.
Les contraintes de positivité et de bornes s'appliquent à chaque écriture.

Les écritures comptabilisées et leurs transactions restent immuables, nouveaux
champs inclus. Un posting comptabilisé ne peut plus recevoir d'écriture ajoutée.
Une contrainte différée empêche aussi de publier une écriture orpheline dont le
parent n'est pas comptabilisé. Les changements métier et l'audit restent dans
la transaction ; un échec annule l'ensemble.

Les empreintes des anciennes requêtes ne sont pas recalculées. Pour les nouvelles,
version et fractions font partie de l'empreinte : changer la répartition sous une
même clé est refusé. Un rejeu réussi ne dépend pas du maintien de l'activation du
journal. Les conflits de sérialisation PostgreSQL à la validation du commit sont
retournés comme conflits réessayables, sans répétition aveugle du débit.

## Soldes et historique

Ledger expose `exactBalance`, `exactDebits`, `exactCredits` et `exactAmount`.
Wallet expose `exactAccountingBalance`, et son historique `exactAmount`,
`exactAccountingBalanceBefore` et `exactAccountingBalanceAfter`. Le contrat exact
est le rationnel canonique `version: 1, unit: MINOR_UNIT, numerator, denominator`.

La somme est effectuée **avant** décomposition : deux crédits de 0,5 donnent 1.
Les anciens champs entiers restent des projections de compatibilité, pas la
valeur comptable exacte. Leur plancher ne détruit pas le reliquat et n'autorise
pas un retrait fractionnaire. Pour les valeurs négatives, le plancher ne doit pas
masquer une dette de 0,5 en affichant zéro. Aucun nouveau mécanisme de hold ou
nouvelle autorisation de dépense n'est simulé par ces projections.

Les totaux débit/crédit proviennent d'une même requête groupée. L'historique lit
son total et sa page dans une transaction `RepeatableRead` et impose un ordre
déterministe, pour ne pas mélanger deux états comptables pendant un posting.

## Qualification et activation restante

La qualification PostgreSQL utilise un cluster créé et supprimé par le test.
Elle déploie deux fois tout l'historique de migrations, vérifie sa concordance
globale avec Prisma, et exerce le vrai service Ledger et les parcours HTTP
Tontine existants. Le test de précision couvre notamment deux bénéficiaires à
50,5, cumul, débit intégral, sous-unité seule, grands montants, rollback, rejeu,
concurrence, contrôle d'accès aux soldes, garde-fous SQL et immutabilité.

**Avant toute activation en environnement partagé**, il reste à adapter et
qualifier les lectures de dépense de Payment, Transfer, Savings, Agent et
Tontine, les preuves de paiements, snapshots/versionnements, remboursements,
reçus/PDF/exports et l'affichage mobile/Control. Les agrégations de reçus ou
d'instructions de remboursement ne sont pas automatiquement des lectures Ledger :
elles doivent être analysées selon leur propre contrat, pas remplacées en masse.

L'activation exigera aussi l'absence d'anciennes instances ignorant les fractions,
une migration contrôlée avant le code consommant ces colonnes et une vérification
de reprise complète. Aucun journal existant n'est activé, aucune migration de
la base utilisateur ou de production n'est exécutée, aucun aperçu n'est lancé.

## Résultats de vérification du lot

- 894 tests API réussis, un test optionnel ignoré.
- 83 tests Control et 307 tests Client réussis.
- 16 tests racine de structure, sécurité des dépendances et garde-fous de base réussis.
- Qualification PostgreSQL complète réussie : migrations rejouées, concordance
  Prisma, vraie persistance version 2 et scénarios HTTP Tontine historiques.
- Génération/validation Prisma, TypeScript pilote, build NestJS, ESLint et
  vérification du diff et du formatage réussis.

Les journaux activés par le test n'existent que dans son cluster jetable, supprimé
à la fin. Ces résultats ne sont ni une mise en production ni une qualification
de distributions fractionnaires Tontine ou de leur rendu mobile.
