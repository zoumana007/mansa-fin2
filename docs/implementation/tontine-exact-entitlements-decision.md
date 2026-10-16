# Tontine — parts exactes, sans réattribution des fractions

## Décision utilisateur

La dernière consigne remplace l’autorisation précédente des plus grands restes :
chaque bénéficiaire doit conserver exactement sa part, y compris une fraction
qui ne serait pas retirable immédiatement. Une fraction ne doit être donnée ni
à un autre bénéficiaire, ni à Mansa, ni ajoutée aux frais.

Exemple demandé : 101 XOF à 50/50 représente 50,5 XOF par personne, pas 51/50.

## Ce que cette correction implémente réellement

- Nouvelles préparations normales/réduites : calcul exact sans plus grands restes.
- Pourcentage indivisible avec le Ledger actuel : refus avant toute nouvelle
  distribution. Les fonds restent sur le compte de collecte existant ; ils ne
  sont pas présentés comme crédités dans les comptes individuels.
- Dossiers arrondis non payés : approbation et nouveau paiement bloqués.
  Le refus d’une revue reste possible ; aucune preuve persistante n’est réécrite.
- Anciennes preuves version 2 déjà payées : lecture, reçu, vérification Ledger
  et rejeu d’un paiement confirmé conservés. Les anciennes migrations ne sont
  pas supprimées et aucun historique n’est recalculé rétroactivement.
- Répartitions exactement représentables : traitement habituel conservé.

**Cette correction n’implémente pas encore le crédit des fractions sur les wallets.**
Un refus de distribution n’est pas présenté comme une résolution définitive du besoin.

## Constat architectural

Références relues : `docs/finance/01-wallets-ledger-et-soldes.md` (section 2),
`docs/02-architecture-financiere/10-architecture-du-ledger-financier-de-mansa.md`
et le modèle `LedgerEntry` dans `database/prisma/schema.prisma`.

Le Ledger courant compte des unités monétaires minimales entières `BIGINT`.
Les soldes, contraintes SQL, montants d’opérations, réservations, API et reçus
utilisent cette convention. Ajouter un champ « reste » dans la Tontine ne
créerait pas un avoir comptable central et violerait la source de vérité Ledger.
Modifier seulement le format d’affichage serait également incorrect.

## Proposition transversale — non implémentée, à valider avant migration du socle

Pour les pourcentages actuellement exprimés en points de base, une précision
interne de 1/10 000 d’unité minimale permettrait de conserver les parts exactes.
Par exemple, 50,5 XOF = 505 000 unités internes à cette échelle.

Il faut une version de précision explicite : anciennes écritures dans leur
échelle historique, nouvelles écritures dans l’échelle approuvée. La capacité
de stockage doit préserver les plafonds existants : multiplier les montants par
10 000 dans le même `BIGINT` les réduirait et n’est pas une migration acceptable.
Le choix du stockage entier étendu et de l’échelle doit être fixé pour le Ledger
central, pas pour la seule Tontine.

Travaux inséparables avant activation :

1. Contrat de montant et échelle versionnés ; bornes, hash et idempotence compatibles.
2. Stockage, partie double, transactions concurrentes et reconstruction des soldes.
3. Toutes les lectures de soldes et agrégations, holds, captures, libérations et clôtures.
4. Crédits Tontine exacts, reçus, relevés et projection Client/Control dans la même unité.
5. Séparation explicite entre avoir exact et montant exécutable sur un rail externe :
   un retrait ne doit ni effacer la fraction conservée ni la réattribuer.
6. Tests de migration, contre-écritures, reports de fractions cumulées, plafonds,
   concurrence et conservation intégrale de chaque droit individuel.

Cette échelle couvre les pourcentages contractuels en points de base ; elle ne
doit pas être présentée comme une représentation exacte de toute division
rationnelle possible (par exemple un tiers). Un partage par parts rationnelles
est un contrat distinct à spécifier, sans introduire un nouvel arrondi caché.

Aucune mutation de la base utilisateur, migration de précision, écriture
compensatrice ni activation production n’est réalisée par cette correction.

## Avancement suivant — calcul exact, sans crédit fictif

Le [socle de calcul rationnel](exact-minor-amounts-foundation-v1.md) et une lecture
privée des droits sont maintenant implémentés. Ils préservent les fractions dans
les résultats du calcul, mais ne les créditent pas encore dans les comptes.
Le stockage comptable, les agrégations et les rails restent le chantier suivant ;
aucune nouvelle règle de partage en tiers n’est déduite du seul outil arithmétique.
