# Tontine — affichage exact Client et Control

## Portée

Raccordement des distributions standard et réduites v3 à leurs vues existantes.
Aucune nouvelle disposition, navigation, couleur ou animation n'est introduite.
Les droits contractuels et le verrou d'activation Ledger ne changent pas.

- Client : reçu et confirmation de versement affichent `amount` et
  `fractionalAtoms`, sans transformer le montant en Number.
- Le formateur mobile reste indépendant du support Intl/BigInt d'Hermes ; il
  conserve les décimales ISO usuelles et ajoute seulement les décimales exactes
  nécessaires. Les devises à trois ou quatre décimales sont représentées.
- Les réponses de reçu sont rapprochées de la tontine et du tour demandés.
  Les droits exacts sont contrôlés avant affichage ; fractions absentes,
  modifiées, hors bornes ou sans contrat exact sont refusées.
- Control accepte le contrat `EXACT_FRACTIONAL_V1`, vérifie chaque part et
  restitue son montant exact dans le tableau existant. L'empreinte financière
  conserve la fraction ; les contrôles d'intention incertaine restent inchangés.
- L'historique API standard identifie explicitement le contrat exact. L'historique
  réduit transmet désormais aussi les fractions, auparavant omises dans sa
  projection. La lecture Client refuse un historique exact incomplet.

Les anciens dossiers entiers et les preuves historiques arrondies restent
lisibles. Les frais, taxes, brut et net ne deviennent pas arbitrairement
fractionnaires.

## Documents et limites

Le téléchargement PDF existant conserve son rendu exact côté serveur ; aucun
export CSV ou relevé nouveau n'est inventé dans ce lot. Les exports généraux,
le solde global et les autres consommateurs mobiles/Control devront encore être
rapprochés du contrat comptable exact avant activation partagée. L'affichage
Tontine ne constitue pas une qualification de tous ces consommateurs.

Aucun aperçu, simulateur, migration utilisateur ou déploiement production n'est
lancé. La revue React conserve hooks, structure accessible et clés existants,
sans nouvelle dépendance ni chargement supplémentaire dans les composants.

## Vérifications

- 310 tests Client et 84 tests Control réussis ; cas XOF/EUR/KWD, grands nombres,
  droits de 0,5, fractions falsifiées et rendu HTML Control vérifiés.
- 41 tests backend ciblés et 16 contrôles racine réussis.
- Build Next.js et TypeScript Client/Control réussis ; ESLint des fichiers modifiés.
- Le scénario PostgreSQL/HTTP complet vérifie les deux fractions de l'historique
  réduit, en plus des preuves de paiement et des PDF privés déjà couverts.

Ces résultats ne sont pas une validation visuelle native ni une relance de toute
la suite API ; le parcours d'intégration et les tests backend ciblés sont utilisés
pour les deux projections API modifiées.
