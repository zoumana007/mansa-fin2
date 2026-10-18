# Archivage privé versionné des PDF Wallet

> Suite : [cohérence des téléchargements concurrents et reprise sans réécriture](wallet-private-pdf-download-consistency-v1.md).
> Le [transport Client et sa reprise persistante](wallet-statement-client-archive-v1.md)
> sont également disponibles, sans ajout de déclencheur visuel.

## Contrat livré

`POST /v1/financial-documents/me/wallet-statements/:reference/archive` exige le
propriétaire, une session MFA et les deux permissions `statement.generate.self`
et `statement.export.self`. Aucun droit n'est attribué par ce lot.

Le snapshot persistant est vérifié avant rendu du modèle `wallet-private-pdf-v2`.
La clé déterministe est `wallet-statements/<document UUID>/wallet-private-pdf-v2/<SHA-256>.pdf`.
L'écriture conditionnelle privée demande AES256, puis relit et vérifie les octets.
Une transaction courte verrouille ensuite le document, revérifie propriétaire et
cycle de vie, puis crée la version 1 et son audit ensemble. Deux appels simultanés
ou un nouvel essai retrouvent la même version ; aucun remplacement silencieux.
La date de génération est celle du snapshot, permettant un rendu reproductible.

Une fois la version présente, la route PDF existante sert exclusivement les
octets archivés vérifiés : type, taille, chiffrement déclaré et SHA-256. Si le
stockage est absent ou altéré, elle échoue sans régénérer silencieusement un PDF.
Sans version privée, le téléchargement v1 existant reste compatible. Le CSV reste
un export du snapshot, pas une seconde version documentaire.

La migration additive protège la version privée contre modification/suppression
et empêche cette seule version de permettre un statut `ISSUED` ou `AVAILABLE`.
Le document reste `GENERATING`, `officiallyIssued: false`. `artifactArchived`
indique la présence de la version privée persistante, pas une signature légale ni
une preuve de disponibilité permanente du fournisseur. Les confirmations Client
acceptent et conservent ce booléen, sans accepter une émission officielle.

## Configuration et activation

Les quatre variables suivantes sont facultatives ensemble, obligatoires si l'une
est renseignée : `FINANCIAL_DOCUMENT_STORAGE_ENDPOINT`,
`FINANCIAL_DOCUMENT_STORAGE_BUCKET`, `FINANCIAL_DOCUMENT_STORAGE_ACCESS_KEY`,
`FINANCIAL_DOCUMENT_STORAGE_SECRET_KEY`. HTTPS obligatoire hors loopback ; pas
d'identifiants, query ou fragment dans l'URL. Aucun repli sur KYC/Tontine.
Fournir les valeurs par le gestionnaire de secrets de l'environnement, jamais
dans Git. Aucun secret ni paramètre actif ajouté par ce lot.

L'API refuse l'archivage avant la migration. Celle-ci est testée uniquement dans
PostgreSQL jetable, pas appliquée à une base utilisateur. L'appel d'archivage est
explicite ; aucun bouton, tâche automatique ou nouveau parcours visuel ajouté.

## Échecs et limites conservées

Pas de transaction PostgreSQL ouverte pendant les échanges S3. Un échec de base
après stockage laisse éventuellement un objet orphelin sans version ni succès
annoncé. Le nouvel essai réutilise la clé et les octets vérifiés. Ne pas supprimer
automatiquement cet objet : une opération concurrente peut l'utiliser. Une
réconciliation/purge gouvernée des vrais orphelins reste à définir avec la
rétention, le legal hold et la supervision. Ce lot ne promet pas un commit atomique
entre S3 et PostgreSQL.

Le serveur S3-compatible local des tests est une fixture de transport, pas une
qualification IAM/chiffrement d'un fournisseur réel. Validation native, signature,
identité émettrice, émission réglementaire, conservation et administration Control
restent séparées. Aucun déploiement, simulateur ou fournisseur réel lancé.

## Vérifications exécutées

- Suite API complète : 929 réussites, un test optionnel ignoré ; le test de
  métadonnées ajouté ensuite passe aussi (cinq tests ciblés d'archivage réussis).
- Suite Client complète finale : 358 réussites.
- PostgreSQL jetable : historique appliqué deux fois, absence de diff Prisma
  global, vrais scénarios HTTP et Ledger réussis. Concurrence, accès refusés,
  fichier altéré, immutabilité SQL, refus de l'émission officielle et reprise
  après stockage réussi/base échouée sont exercés.
- Build NestJS, TypeScript API pilote et Client, ESLint ciblé, 16 contrôles
  racine/sécurité et contrôle du diff réussis.

Deux premières exécutions intégrées ont permis de corriger l'interception trop
large du nouveau garde SQL, puis un nom de table erroné dans la fixture d'échec
d'audit. La dernière exécution intégrée réussit avec ces corrections.
