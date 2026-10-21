# Relevé privé épuré v5

## Décision et périmètre

La proposition épurée validée pour le relevé est intégrée au générateur existant.
Le document reste une copie privée non signée, sans valeur d'attestation officielle.
Ce lot ne modifie aucun autre écran, reçu ou fonctionnalité Tontine.

La partie principale présente la période, le compte masqué, la devise, le solde de clôture,
le solde initial, les entrées/sorties et les opérations. Les libellés « Entrée sur le compte »
et « Sortie du compte » décrivent seulement le sens comptable : aucun commerçant,
bénéficiaire ou statut métier n'est inventé à partir d'une écriture Ledger.

Les UUID d'écriture, les horodatages de valeur et de comptabilisation complets,
la référence du document, l'empreinte de capture et la version du modèle sont conservés
dans une annexe du même PDF. Le tableau principal ne les répète plus.
La pagination couvre le document entier et renvoie vers le début de l'annexe.

## Exactitude

- La période affichée conserve ses bornes ; la borne de fin reste exclue, comme indiqué
  dans la note de lecture et les bornes exactes de l'annexe.
- Les écritures restent en UTC, indiqué une seule fois par page principale.
- Secondes et millisecondes restent visibles lorsqu'elles existent ; les horodatages
  ISO complets sont conservés en annexe. Aucun calcul de fuseau historique n'est rejoué.
- Montants et soldes utilisent les atomes exacts et `statementDecimal` comme les versions
  précédentes : aucun arrondi, aucune conversion monétaire en `Number`, aucun impact Ledger.
- La hauteur du résumé et des lignes s'adapte aux valeurs longues.
- Le CSV n'est pas modifié et reste v1/v2 selon la période demandée.

## Versionnement et archivage

Les nouvelles captures portent `pdfPresentation: wallet-private-refined-pdf-v5`.
Le champ fait partie de l'empreinte de la capture immuable. Les anciennes captures
conservent leurs générateurs v1/v2/v3/v4, dont le code n'est pas remplacé.
Le modèle v4 refuse les captures v5 et réciproquement.
Le logo reste l'asset Mansa approuvé et versionné précédemment ; aucune dépendance ajoutée.

Téléchargement et archivage v5 emploient le même rendu déterministe. L'archive est liée
au modèle v5 et à la raison `PRIVATE_WALLET_PDF_ARCHIVE_V4`. Un rejeu vérifie les octets
archivés sans régénérer ni écraser le fichier. Les contrôles de propriétaire, MFA,
permissions et d'identité du Client sont inchangés.

## Migration et déploiement

Migration additive `20270106000000_version_wallet_refined_pdf` : elle étend les protections
SQL aux archives v5 sans réécrire les captures ou fichiers existants. Une archive privée
ne peut toujours pas devenir, à elle seule, une émission officielle.
Les nouvelles demandes exigent la présence de la protection SQL v5 ; les lectures
et rejeux des documents antérieurs restent disponibles avant cette migration.

Drainer les anciens lecteurs API avant d'autoriser les captures v5, puis déployer
migration, backend et Client compatibles. Ne pas revenir à un ancien lecteur après
création de captures v5. Aucun déploiement ni modification de la base utilisateur dans ce lot.

## Vérifications

Tests dédiés : absence de références longues dans la partie principale, conservation
de chaque écriture et horodatage en annexe, pagination, déterminisme, valeurs de 78 chiffres,
millisecondes, CSV inchangé, refus de substitution v4/v5 et identité d'archive.
Les tests HTTP sur PostgreSQL isolé couvrent aussi le téléchargement avant/après archivage,
le rejeu après changement du fuseau du compte, l'immutabilité et le refus d'émission officielle.
Les aperçus de contrôle contiennent uniquement des données synthétiques.
