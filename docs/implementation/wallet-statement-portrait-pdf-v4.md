# Relevé privé portrait v4

## Périmètre

Intégration de la direction du relevé validée visuellement : portrait A4, logo Mansa existant,
typographie sobre, solde de clôture mis en avant, montants alignés et dates françaises.
Ce lot ne modifie aucun écran supplémentaire, reçu de transaction ou parcours Tontine.
Le document reste privé, non signé et non officiel. Aucun titulaire, commerçant ou statut
non présent dans la capture comptable n'est inventé.

## Version et reproductibilité

- Les nouvelles captures portent `pdfPresentation: wallet-private-portrait-pdf-v4`.
- Le CSV reste v1 ou v2 selon le calendrier demandé ; son contenu financier est inchangé.
- Le hash de la capture comprend la présentation choisie.
- Les captures historiques sans ce champ utilisent toujours leurs générateurs v1/v2/v3.
- Les anciens générateurs refusent explicitement les captures v4.
- Le téléchargement et l'archivage v4 emploient le même générateur et les mêmes octets.
- La version archivée lie le modèle, la raison `PRIVATE_WALLET_PDF_ARCHIVE_V3`,
  la clé de stockage, l'empreinte et la date de capture. Le rejeu lit l'objet archivé,
  sans le remplacer ni le régénérer.
- Le logo est un asset versionné, copié depuis la marque Client approuvée. Il ne dépend
  d'aucun téléchargement distant. Nest et le runner de tests pilot copient cet asset.

## Dates et précision

Les libellés français sont déterministes, sans dépendance au fuseau local du serveur.
La période civile figée est affichée pour les demandes calendaires, avec borne finale
explicitement exclue. Les dates de valeur et de comptabilisation restent en UTC,
identifiées comme telles ; secondes et millisecondes sont conservées lorsqu'elles existent.
Les bornes UTC exactes demeurent dans le bloc de traçabilité secondaire.

Les montants utilisent `statementDecimal` et la précision comptable existante, avec
groupement français. Aucun passage par `Number`, aucun arrondi, aucune modification Ledger.
Les longues valeurs passent à la ligne ; le résumé ajuste sa hauteur. Les pages suivantes
ont un en-tête compact et répètent les colonnes et la pagination.

## Déploiement

Migration additive : `20270105000000_version_wallet_portrait_pdf`.
Elle ne réécrit aucune capture ni aucun fichier existant. Elle étend les protections
des versions privées et interdit qu'un archivage privé soit présenté comme une émission officielle.
La création d'une nouvelle capture exige la présence de la nouvelle protection SQL.
La lecture et le rejeu d'une ancienne capture ne sont pas bloqués par ce contrôle.

Drainer les anciens lecteurs API avant d'autoriser les captures v4 : un ancien binaire
ne connaît pas ce nouveau champ et pourrait sélectionner un ancien rendu. Appliquer la
migration puis déployer le code et son asset ensemble. Ne pas revenir à un lecteur
incompatible après émission de captures v4. Aucun déploiement ni migration de la base
utilisateur n'est effectué dans ce lot.

## Vérification

Tests dédiés : reproductibilité, pagination, archive, versions historiques, CSV inchangé,
formats humains, valeurs de 78 chiffres, rejets des empreintes et références invalides.
Le parcours HTTP PostgreSQL isolé vérifie téléchargement, archivage, rejeu, permissions,
immutabilité et refus d'émission officielle ; le Client accepte le modèle v4 sous les
mêmes contrôles d'identité. Les PDF QA utilisent uniquement des données synthétiques.
