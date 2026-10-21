# Relevés : intention calendaire durable côté Client

> Suite : le [sélecteur visuel validé](wallet-statement-calendar-selection-ui-v1.md)
> raccorde maintenant les six périodes. La portée sans écran ci-dessous décrit le lot initial.

## Périmètre

Complément du [contrat serveur](wallet-statement-account-calendar-v1.md).
Ce lot raccorde le transport et le stockage durable, sans modifier les écrans.
Le sélecteur visible reste UTC ; aucun nouveau parcours calendaire visuel n'est
présenté comme terminé. Aucun simulateur, fournisseur ou déploiement n'est lancé.

## Contrat et reprise

- La résolution authentifiée envoie uniquement le type et les dates civiles au
  serveur, sans créer de document ni de clé d'idempotence.
- Le Client conserve les bornes UTC renvoyées, le fuseau, la révision et les dates
  civiles. Il vérifie leur structure et la cohérence du calendrier grégorien,
  mais ne recalcule pas les décalages horaires du compte sur le téléphone.
- La création transmet uniquement `expectedVersion` et `period` dans `calendar`,
  conformément au DTO serveur. La preuve de la réponse doit correspondre à
  l'intention conservée.
- Après coupure ou redémarrage, la même intention et la même clé sont reprises.
  Une nouvelle révision ou un autre fuseau ne peuvent pas remplacer implicitement
  l'intention, même lorsque les bornes UTC sont identiques.
- Les anciennes demandes UTC restent compatibles. Une preuve corrompue reste
  conservée et bloque la reprise plutôt que d'être supprimée ou rétrogradée.
- L'archivage conserve l'intention calendaire originale.

## Limites explicites

Les erreurs HTTP 409 conservent prudemment la demande. Le parcours de récupération
explicite après un rejet définitivement établi reste à définir : aucune suppression
automatique ni nouvelle clé ne contourne ce cas. Les semaines restent ISO, lundi,
selon le contrat V1. Aucun écran Control ni sélecteur localisé n'est ajouté.
La persistance native sur téléphone n'a pas été qualifiée par ce lot.

## Vérifications exécutées

- Suite Client : 388 tests réussis, dont 12 nouveaux tests calendaires.
- Journée de 23 heures, six types de période, validation des preuves, délai réseau,
  destinations sûres, reprise durable, échec d'écriture locale, conflit et archivage.
- TypeScript Client et ESLint ciblé réussis.
- 16 contrôles racine/sécurité réussis ; diff sans erreur d'espacement.
- Pas de nouvelle dépendance. Pas de modification serveur, PDF ou schéma Prisma.

Les dépendances installées pour ces vérifications sont retirées après livraison ;
les fichiers locaux préexistants de l'utilisateur sont conservés.
