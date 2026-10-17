# Soldes exacts : raccordement des contrôles financiers

## Périmètre

Ce lot prolonge la [persistance versionnée du Ledger](ledger-fractional-persistence-v2.md).
Le stockage était exact, mais plusieurs décisions de dépense ne sommaient encore
que `amount`. Deux crédits de 0,5 pouvaient donc être conservés en comptabilité
sans être utilisables comme une unité entière dans ces parcours.

Ce défaut de lecture est corrigé. Aucune nouvelle règle tarifaire, autorisation
de retrait fractionnaire, migration ou activation de journal n'est ajoutée.
L'architecture NestJS/Prisma/PostgreSQL existante est conservée.

## Calcul commun

`ledger-balance.ts` fournit le contrat de somme `ledgerBalanceSum` :
`amount` **et** `fractionalAtoms`. Une requête groupée par direction lit les
écritures comptabilisées du compte, avec les mêmes filtres d'accès qu'avant.

Le calcul soustrait tous les débits exacts de tous les crédits exacts, en `bigint`,
avant de comparer le résultat au débit total demandé dans son unité existante.
Il inclut donc les frais et taxes déjà calculés par les parcours. Les groupes
contradictoires, les directions dupliquées et les agrégats invalides sont refusés.

- 0,5 + 0,5 permet de payer 1.
- Un solde de 0,5 ne permet pas de payer 1 ; il reste sur le compte.
- Le cumul ne distribue jamais le reliquat à un autre bénéficiaire.
- La projection entière de compatibilité est calculée après le solde net.
- Les valeurs négatives ne sont pas ramenées silencieusement à zéro.

Le calcul reste distinct des autorisations : KYC, statuts, propriété des wallets,
limites, consentements, approbations et protection des fonds restent appliqués
par leurs services. Il ne simule pas les holds ou les connecteurs manquants.

## Consommateurs raccordés

- Payment : paiement interne et paiement QR.
- Transfer : devis de transfert et possibilité de continuer ; ajout du solde
  comptable exact du seul émetteur, sans exposer les comptes du destinataire.
- Savings : financement, retrait et projection entière du solde du coffre.
- Agent : positions float, dépôt, autorisation et exécution du retrait cash.
- Tontine : paiement des cotisations, contrôle du financement de distribution,
  protection des engagements de remboursement et replanification.

Les positions Agent conservent leur sens comptable existant. La projection
exacte est ajoutée séparément ; aucune inversion de politique float n'est faite.

L'inventaire couvre 16 requêtes d'agrégation dans neuf services. Un test analyse
leur arbre syntaxique TypeScript et échoue si une de ces requêtes oublie la
fraction. Les sommes de reçus commerçants ou d'instructions de remboursement
ne sont pas des soldes Ledger et ne sont pas modifiées en masse.

## Confirmation et concurrence

Les frontières métier vérifient maintenant un résultat Ledger avec identifiant
et statut `POSTED`, au lieu de considérer seulement l'absence de `null`.
Les fixtures concernées représentent explicitement un résultat comptabilisé.

La reconnaissance des erreurs de sérialisation est partagée entre Ledger,
Payment et le mécanisme de reprise bornée existant. Elle accepte `P2034`, ou le
conflit de transaction PostgreSQL identifié par `TransactionWriteConflict` et
`40001`. Les autres erreurs ne déclenchent pas ces reprises. Le paiement public
reste en conflit réessayable, sans répétition aveugle d'un débit.

## Qualification

Le scénario PostgreSQL isolé utilise le vrai `PaymentService` et le vrai Ledger :
deux crédits de 0,5, paiement de 1, rejeu, refus d'un paiement avec seulement 0,5,
préservation du reliquat puis deux paiements concurrents pour une seule unité.
Il vérifie les soldes exacts et le nombre de paiements effectivement terminés.

Les tests unitaires couvrent les retenues entre fractions, les devis de transfert,
les grands montants, les groupes invalides, la confirmation `POSTED`, les reprises
bornées et la présence des deux composantes dans toutes les sommes inventoriées.
Les parcours Tontine historiques continuent d'être exercés via HTTP/PostgreSQL.

## Reste avant activation des distributions Tontine fractionnaires

Les snapshots de distribution, preuves de paiement, répartitions réduites,
reçus/PDF/exports et interfaces doivent encore porter la précision exacte de bout
en bout. Les nouvelles préparations indivisibles restent refusées ; ce lot ne
déclare pas leur exécution disponible. L'adaptation des contrôles de fonds ne
vaut pas activation générale des journaux ni qualification complète de production.

Aucune base utilisateur ou de production n'a été migrée, aucun fournisseur réel
n'a été appelé et aucun aperçu n'a été lancé.

## Résultats de vérification

- 901 tests API réussis, un test optionnel ignoré.
- 16 tests racine réussis (structure, dépendances, sécurité des bases de test et
  intégrité de l'historique financier).
- Qualification complète PostgreSQL réussie : migrations et concordance Prisma,
  Ledger exact, paiement métier sur cumul de fractions, rejeu et concurrence,
  ainsi que les parcours HTTP Tontine historiques.
- TypeScript pilote, build NestJS, ESLint des fichiers concernés, formatage ciblé
  des nouveaux fichiers et des fichiers déjà formatés, et contrôle du diff.
  Les anciens services et fixtures Tontine denses restent vérifiés sans
  reformater tout leur contenu historique.

Ces vérifications ne remplacent pas les tests de rendu des fractions dans les
applications, la qualification des connecteurs ou l'activation contrôlée future.
