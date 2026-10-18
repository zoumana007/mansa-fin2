# Écriture objet privée immuable — transport serveur

## Livré

`PrivateDocumentStorage.writeImmutableObject` complète le transport S3-compatible
existant, sans nouveau moteur de stockage ni dépendance. Il écrit un PDF ou CSV
depuis des octets serveur, puis réutilise la relecture vérifiée existante avant de
retourner type, taille et SHA-256.

- HTTPS obligatoire hors loopback ; endpoint sans credentials, query ou fragment.
- Clé bornée, relative, sans traversée ni segments vides ; extension/type cohérents.
- Limite technique de 32 Mio ; aucun contenu vide.
- Copie du Buffer avant tout await, afin qu'une mutation de l'appelant ne change
  pas les octets après calcul de l'empreinte.
- PUT signé avec taille, checksum SHA-256, `ServerSideEncryption=AES256` et
  `IfNoneMatch=*` : aucune écriture d'écrasement n'est utilisée.
- Après conflit conditionnel ou PUT incertain, succès seulement si une relecture
  retrouve exactement les octets, le type, la taille, le checksum et l'indication
  de chiffrement attendus. Un autre contenu sous la même clé est refusé.
- Erreurs fournisseur remplacées par une erreur générique, sans bucket ou clé.

Les délais existants de PUT et de relecture sont distincts, pas un SLA global.
L'indication de chiffrement retournée par le fournisseur est vérifiée ; un test
HTTP local ne prouve pas le chiffrement physique d'un fournisseur réel.

## Vérification

Le SDK AWS communique avec un serveur HTTP local éphémère et un stockage en mémoire.
Les tests vérifient les en-têtes de requête, la relecture réelle via le SDK, la
concurrence, le conflit de contenu, le PUT incertain, l'accès refusé, la corruption,
le type/chiffrement incorrect, les entrées invalides et la préservation du CSV
malgré une mutation du Buffer appelant. Ce n'est pas une qualification MinIO/S3
en exploitation, ni une certification de conservation légale.

Suite API complète : 922 tests réussis, un test optionnel ignoré. Build NestJS,
TypeScript pilote, ESLint ciblé et contrôles racine sécurité/structure réussis.
Les tests Client n'ont pas été relancés : aucun fichier Client n'est modifié.

## Limites et suite

Le transport est prêt, **l'archivage des relevés n'est pas encore raccordé**.
Aucun endpoint, statut documentaire, version Prisma, permission ou bucket actif
n'est créé par ce lot. Les chemins KYC/Tontine antérieurs restent inchangés.

Le PDF v1 indique « non archivée ». La suite doit donc préparer un nouveau modèle
privé cohérent, sans modifier silencieusement les octets v1, puis intégrer
l'écriture vérifiée à une version documentaire et à son audit. La concurrence
base/objet et les artefacts orphelins doivent être traités avant de déclarer un
archivage de bout en bout. Aucun effacement d'objet incertain n'est ajouté ici.

La signature officielle, l'identité émettrice, la rétention et le legal hold restent
des exigences séparées. Aucun secret réel, configuration active, migration de
base utilisateur, aperçu ou déploiement production n'est ajouté.
