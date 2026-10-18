# Cohérence téléchargement / archivage privé Wallet

## Correction

Un téléchargement pouvait lire « pas encore archivé », puis produire le PDF v1
alors qu'un archivage venait de finaliser sa version v2. Le choix du PDF transitoire
est désormais fait sous le même verrou de ligne que la finalisation d'archivage.
Une relecture `READ COMMITTED` après acquisition du verrou vérifie le propriétaire,
le statut, le snapshot et la présence de la version privée.

Si l'archive a gagné le verrou, aucun PDF v1 ni audit de téléchargement v1 n'est
produit. Le service reprend le parcours des octets archivés : validation des
métadonnées, lecture vérifiée, dernier contrôle de cycle de vie et audit.
Si le téléchargement transitoire a gagné, son choix et son audit précèdent la
finalisation de l'archive. Une révocation déjà validée bloque le téléchargement.
Il ne s'agit pas d'annuler des octets déjà livrés avant une révocation ultérieure.

Le CSV conserve sa vue `REPEATABLE READ`. Aucun appel au stockage objet n'est
effectué dans une transaction PostgreSQL. Le rendu transitoire garde la limite
synchrone et le délai transactionnel existants ; la sérialisation par document
peut faire attendre des téléchargements concurrents de cette même copie.

## Reprise d'archivage

Lorsqu'une version privée existe, un nouvel appel d'archivage relit et vérifie
directement ses octets. Il ne régénère pas le PDF, ne refait pas de PUT et n'ajoute
pas d'audit d'archivage en double. Une indisponibilité ou corruption du stockage
reste une erreur, jamais un succès déduit des seules métadonnées en base.

## Vérifications

- 29 tests ciblés documentaires/stockage réussis, dont huit nouveaux tests sur les
  verrous, la révocation, la substitution de version, les reprises et les erreurs.
- Historique PostgreSQL jetable appliqué deux fois, diff Prisma global et parcours
  HTTP/Ledger validés. Un test suspend explicitement la première lecture d'un
  téléchargement HTTP, finalise un archivage HTTP, puis reprend le téléchargement :
  hash des octets v2 et unique audit v2 vérifiés. Aucun délai arbitraire pour
  ordonner cette course.
- 16 contrôles du dépôt/sécurité réussis ; build NestJS, TypeScript pilote et ESLint
  ciblé validés. La suite Client n'est pas relancée : aucun fichier Client changé.

Pas de modification d'écran, de modèle PDF, de schéma, de permission ou de
configuration active. Aucune migration sur base utilisateur, activation de
fournisseur, simulation mobile ou émission officielle. Les limites de rétention,
signature, qualification fournisseur et réconciliation d'orphelins du lot précédent
restent ouvertes.
