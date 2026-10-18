# Appel explicite d'archivage privé côté Client

> Suite : le [bouton validé et son raccordement dans Mes documents](wallet-statement-archive-ui-v1.md)
> sont maintenant intégrés. Le périmètre décrit ci-dessous est celui du lot de
> transport précédent.

## Portée

Le transport Client et le flux persistant savent maintenant appeler l'archivage
serveur d'un relevé **déjà confirmé**. Ce lot n'ajoute aucun bouton ni écran :
le déclencheur visuel reste à intégrer lors de la validation de cet écran. Il
n'active ni fournisseur, ni archivage automatique, ni émission officielle.

`archiveWalletStatement` utilise la route d'archivage existante, l'authentification
de la session, une destination contrôlée et le délai documentaire de 30 secondes
(réponse et corps JSON). Aucun snapshot, montant ou nouveau requestKey n'est
envoyé. Une expiration est une confirmation incertaine, pas une annulation serveur.

Le retour doit correspondre à la référence et, lorsqu'il est déjà connu, à
l'identifiant du document. Version, modèle v2, empreinte de fichier, taille bornée,
statut privé et absence d'émission officielle sont validés. L'empreinte de fichier
ne remplace jamais celle du snapshot. Les champs supplémentaires sont écartés.

## Reprise persistante

Le flux expose `archive(reference)` explicitement. Il refuse une demande non
confirmée, un mauvais compte/API, une référence différente ou un enregistrement
corrompu. Le verrou partagé protège création, archivage et acquittement jusqu'à
la fin de l'enregistrement local.

Après succès, seule une projection des métadonnées sûres est sauvegardée. Une
coupure réseau ou une erreur d'écriture locale conserve la confirmation précédente
et permet de réessayer le même document, sans nouvelle capture ni nouvelle clé.
La restauration et la création ne déclenchent jamais d'archivage en arrière-plan.
Un nouvel appel explicite sur une confirmation déjà archivée revérifie le serveur,
sans considérer un booléen local comme une preuve de disponibilité du stockage.

Les anciennes confirmations sans documentId restent compatibles : l'identifiant
validé est acquis lors de l'appel explicite. Aucun token ou contenu financier brut
n'est enregistré par cette opération.

## Limites

Le parcours visuel et les essais natifs de bout en bout ne sont pas validés par
ce lot. Le transport est testé avec des réponses HTTP synthétiques ; l'archivage
serveur a sa qualification PostgreSQL/HTTP dans les lots précédents, pas une
nouvelle campagne API ici. Le partage natif, la rétention et les obligations
d'émission officielle gardent leurs périmètres séparés.

## Vérifications exécutées le 19 octobre 2026

- Suite Client complète : 371 tests réussis, dont 13 nouveaux tests d'archivage.
- TypeScript Client et ESLint ciblé : réussis.
- 16 contrôles du dépôt et de sécurité : réussis ; diff vérifié.

Les tests couvrent les réponses incohérentes, les erreurs HTTP sans fuite interne,
le délai réseau/corps JSON, les anciens identifiants, la confirmation persistante,
la reprise après coupure ou panne locale, le verrou partagé et la projection des
seules métadonnées autorisées. Aucun build natif ni essai simulateur effectué.
