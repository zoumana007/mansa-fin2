# Modèle PDF privé v2, compatible avec un archivage ultérieur

`renderArchiveReadyWalletStatementPdf` produit le modèle distinct
`wallet-private-pdf-v2`. Il conserve la mise en page financière existante et les
calculs exacts du snapshot, mais son texte ne prétend ni à une émission officielle
ni à un archivage déjà réussi. Il reste une copie comptable privée non signée.

Le modèle `wallet-pdf-v1` demeure celui des routes actuelles. Son résultat est
figé par une empreinte de référence calculée **avant** cette modification :
`3527d872a2472911082a9b0088172e7dcfae383c0575657b92e352cdd14eb270`
pour la fixture de 40 mouvements et la référence de test documentée. Le test
réussit après mutualisation du renderer : les octets v1 n'ont pas changé.

Le renderer v2 ne persiste pas de fichier, ne crée aucune version Prisma, ne relit
pas le Ledger et ne positionne aucun statut documentaire. Son futur appelant doit
écrire puis vérifier les octets dans le stockage privé avant d'annoncer un artefact
archivé. Aucun paramètre Client ne permet de se déclarer officiellement émis.

## Vérifications réalisées

- 9 tests documentaires ciblés réussis : v1 figé, v2 reproductible et distinct,
  métadonnées privées, pagination, grandes valeurs exactes et sources invalides.
- TypeScript pilote, ESLint ciblé, build NestJS et contrôles sécurité/structure.
- Trois PDF synthétiques temporaires rendus avec Poppler : 40 mouvements sur trois
  pages, aucun mouvement, solde extrême à 78 chiffres.
- Les cinq pages ont été inspectées : en-têtes/pieds de page, séparation des lignes,
  pagination et retours des montants restent lisibles sans chevauchement constaté.
- Une configuration Fontconfig temporaire vers les polices système a résolu les
  chemins de cache invalides du runtime Poppler ; aucun paramètre système modifié.

Ces contrôles techniques ne constituent pas une validation visuelle utilisateur,
une attestation réglementaire ni une qualification de stockage fournisseur. Les
PDF synthétiques ne sont pas des relevés réels et ne sont pas livrés comme tels.

## Suite

Raccorder v2 à l'écriture objet immuable et à la version/audit en base, traiter la
concurrence et les objets non référencés, puis servir les octets archivés vérifiés.
La copie v1 reste disponible jusqu'à ce raccordement. Aucun écran, secret,
configuration active, migration de base utilisateur ou déploiement n'est ajouté.
