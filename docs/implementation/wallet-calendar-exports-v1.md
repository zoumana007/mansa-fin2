# Exports versionnés : période du compte

Lot validé par l'utilisateur : afficher la période locale dans les nouveaux
PDF/CSV sans modifier les documents historiques. Socle NestJS, PostgreSQL et
pdf-lib conservé ; pas de fournisseur, permission ou parcours financier ajouté.

## Version figée à la capture

Une nouvelle capture **calendaire** utilise `templateVersion: wallet-csv-v2` dans
son snapshot immuable. Le contrat comptable `WALLET_LEDGER_STATEMENT_V1`, version 1,
ses montants et ses écritures ne changent pas. Une capture explicite UTC sans
contexte garde `wallet-csv-v1`. La reprise lit le snapshot existant avant de choisir
un modèle : un ancien relevé, même calendaire, n'est jamais converti silencieusement.

| Snapshot | CSV | PDF avant archivage | Archive privée |
| --- | --- | --- | --- |
| Historique / UTC `wallet-csv-v1` | v1 inchangé | `wallet-pdf-v1` inchangé | `wallet-private-pdf-v2` inchangé |
| Nouvelle capture `wallet-csv-v2` | v2 | `wallet-private-calendar-pdf-v3` | même modèle v3 et mêmes octets |

Le numéro de version d'archive en base reste 1 pour chaque document ; il ne doit
pas être confondu avec le numéro de modèle. Le hash du fichier reste distinct du
hash du snapshot. Aucune réémission officielle : copie privée non signée uniquement.

## Présentation

Le PDF v3 ajoute les dates civiles de début inclus/fin exclue, le fuseau et sa
révision figés dans `calendarPeriod`. Les bornes UTC restent visibles, de même que
la date de capture et les dates UTC des mouvements. Le CSV v2 conserve les 13
colonnes historiques puis ajoute `account_time_zone`, `account_time_zone_version`,
`period_start_local_date`, `period_end_local_date`. `schema_version` vaut 2.

Aucun décalage horaire historique n'est recalculé pour afficher ces informations :
elles viennent du snapshot validé. Modifier la politique Control ou les règles
locales de fuseaux ne réinterprète pas les anciens exports. Aucun montant n'est
converti en flottant ni arrondi pour ce lot.

## Archivage et compatibilité

Le modèle v3 utilise un motif privé distinct `PRIVATE_WALLET_PDF_ARCHIVE_V2` et une
clé de stockage incluant son modèle et son empreinte. La vérification de version
lie modèle, motif, snapshot, date, taille et clé. Le téléchargement archivé et le
rejeu vérifient les octets stockés, sans nouveau rendu ni nouvelle écriture externe.
Les gardes SQL maintiennent l'immuabilité et le refus d'émission officielle pour
les deux modèles. Un nouveau snapshot v2 ne peut être archivé avec le modèle v2.

Le Client accepte strictement les deux modèles privés connus avec les mêmes
contrôles d'identité. Dans Mes documents, le libellé de vérification reconnaît
aussi v3 ; aucun nouvel écran, bouton ou disposition n'est introduit.

## Migration et déploiement futurs, non effectués

Migration additive `20270104000000_version_wallet_calendar_exports`, appliquée
uniquement sur PostgreSQL jetable. Aucun snapshot ou ancien objet de stockage
n'est réécrit. Les nouvelles créations calendaires refusent de démarrer tant que
la garde du nouveau modèle n'est pas disponible.

Coordonner migration et déploiement API/Client. Drainer les anciennes instances
API avant d'autoriser les captures v2 : ces anciens binaires ne savent pas lire
le nouveau modèle de snapshot. Ne pas remettre un lecteur ancien en production
après création de v2 ; conserver un lecteur compatible en cas de rollback.
La politique de rétention, les fournisseurs réels et l'émission réglementaire ne
sont ni activés ni remplacés par ce lot.

## Résultats de vérification

- API : 948 tests réussis, un test optionnel ignoré ; Client : 412 réussis.
- PostgreSQL jetable : historique appliqué deux fois, diff Prisma global sans
  divergence, parcours HTTP/Ledger et nouveau flux calendrier/archivage réussis.
- Passage Paris → New York : PDF/CSV de la capture Paris inchangés ; archivage
  et rejeu v3 stables ; substitution v2, mutation d'archive et émission refusées.
- Comparaison des renderers historiques directement avec le code Git précédent :
  PDF v1 et v2 identiques octet par octet ; CSV v1 identique. SHA-256 du PDF v1 :
  `3527d872a2472911082a9b0088172e7dcfae383c0575657b92e352cdd14eb270` ; du PDF v2 :
  `001d82bc9b88c02c6301c48d1d0d115ad8abfb308ed540d52904094d382e5976`.
- Deux PDF synthétiques rendus et inspectés : trois pages de mouvements et un cas
  de montants extrêmes. En-têtes, pagination, retours à la ligne et marges contrôlés.
- Build NestJS, TypeScript API/Client, validation Prisma, ESLint ciblé, 16 contrôles
  racine/sécurité et revue du diff réussis.

Les exemples synthétiques, rendus de contrôle, dépendances et compilations sont
nettoyés après livraison. Aucun simulateur lancé, fichier utilisateur supprimé,
déploiement ou migration de la base utilisateur effectué.
