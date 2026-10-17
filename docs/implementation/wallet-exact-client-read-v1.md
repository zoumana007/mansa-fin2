# Wallet — lecture comptable exacte dans le Client

## Périmètre

Raccordement des contrats exacts Ledger déjà exposés par Wallet aux vues Client
existantes : accueil, finance, activité, détail et solde historique au défilement.
Aucune disposition, couleur, navigation ou animation n'est modifiée. Le masque
de confidentialité du solde est conservé.

`exactAccountingBalance`, `exactAmount` et les soldes exacts avant/après sont
des rationnels canoniques versionnés, en unités mineures. Le Client vérifie
version, unité, encodage, dénominateur représentable au dix-millième, réduction
canonique et cohérence avec la projection entière. Un montant négatif de -0,5
conserve sa valeur ; sa projection entière historique reste -1, pas zéro.

Le formateur travaille en BigInt puis en chaînes, sans Intl(BigInt) et sans
convertir le montant en Number. Seul le reste borné de 0 à 9 999 est converti
pour appeler le formateur mobile existant. Les anciens contrats sans champs
exacts gardent leur rendu. Une fraction signalée sans montant exact est refusée,
pas cachée par un repli silencieux.

L'historique vérifie le mouvement exact entre avant/après lorsque ces preuves
sont présentes, et le tri compare les fractions plutôt que leurs seuls planchers.
La recherche privée par notes/tags expose désormais aussi `exactAmount` : la
colonne fractionnaire était déjà sélectionnée mais sa projection exacte manquait.
Les autorisations, le curseur et les notes personnelles ne changent pas.

## Disponible n'est pas comptable

Le solde disponible et les devis de transfert/retrait restent dans leur contrat
entier actuel. Afficher un avoir fractionnaire ne crée pas une autorisation de
dépense ou de retrait fractionnaire. Aucune réserve, aucun solde parallèle et
aucune valeur de disponibilité ne sont inventés côté Client.

## Vérifications

Les tests Client couvrent grands montants, 0,5, négatifs, zéro canonique,
dénominateurs invalides, fausses projections, soldes historiques incohérents,
tri fractionnaire et disponibilité inchangée. La suite Client compte 313 tests.
Le test backend de recherche vérifie le montant exact et le filtrage propriétaire.

La qualification PostgreSQL jetable exerce les vrais soldes et historiques
fractionnaires, la recherche d'une note sur un versement de 50,5 et le refus
de lecture par un autre utilisateur. L'historique de migrations est déployé
deux fois et rapproché globalement de Prisma, avec les parcours HTTP existants.
Résultats du lot : 313 tests Client, deux tests backend ciblés et 16 contrôles
racine réussis ; qualification PostgreSQL/HTTP complète, build NestJS,
TypeScript Client, ESLint ciblé et vérification du diff réussis.
Pas de validation native ou de capture d'écran revendiquée.

## Limites opérationnelles et exports

Aucun aperçu, activation de journal partagé, migration utilisateur ou déploiement
production n'est effectué. Les vues générales Control et les autres consommateurs
de montants devront encore être vérifiés avant activation partagée.

Les téléchargements existants de reçus Tontine exacts et de factures d'abonnement
ne sont pas remplacés. Ce lot ne crée pas un moteur de relevé Wallet ou un export
CSV : aucun export générique de ce type n'est raccordé dans les chemins Client
examinés. Il reste un travail distinct de génération, bornage, conservation et
qualification documentaire ; on ne présente pas un historique paginé local comme
un relevé financier complet.
