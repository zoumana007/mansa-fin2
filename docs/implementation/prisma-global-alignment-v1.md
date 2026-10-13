# Alignement global Prisma / historique SQL

Le test isolé reconstruit désormais toutes les migrations, compare la base déployée au schéma puis rejoue l'historique dans une seconde base shadow privée. Les deux comparaisons exigent un diff vide avec `--exit-code` ; aucune différence n'est filtrée ou ignorée.

## Corrections

- Noms SQL longs/tronqués : `map` explicites dans Prisma, sans renommer les objets existants.
- Defaults UUID et timestamps : Prisma décrit les defaults `gen_random_uuid()` / `now()` déjà en base ; `@updatedAt` reste actif côté application.
- Defaults du contexte des signalements : description des defaults historiques existants, sans modifier les valeurs des lignes ou les contrôles de contexte applicatifs.
- Fidélité : six clés étrangères déjà présentes sont représentées par des relations Prisma ; l'index campagne des versions de règles est conservé.
- Migration additive `20261224000000_align_prisma_schema_metadata` : enum P2pLimitDecision et index status/date des partages de dépenses, absents de l'historique malgré leur déclaration dans le schéma.
- Exception de nommage : PostgreSQL accepte le même nom tronqué pour un index et une FK d'enveloppe de messagerie, Prisma non. Seul cet index est renommé, avec conservation de sa définition ; la FK n'est ni supprimée ni recréée.

Aucune migration historique n'est réécrite, aucun module/écran/document officiel n'est supprimé ou modifié et aucune protection SQL n'est retirée. Les nouvelles relations ne créent pas de nouveau parcours métier.

## Validation

`test:tontine:postgres` active la reconstruction globale, les deux diffs, le rejeu sans duplication, la réapplication idempotente de la migration additive, le comptage des six FK fidélité, les tests SQL financiers ciblés et l'intégration Prisma/Ledger réelle. Les clusters privés sans listener TCP sont fermés et supprimés après validation. Le client Prisma doit être régénéré avant le test intégré.

Les protections de la base shadow utilisateur restent inchangées. Le test utilise explicitement ses propres URL de sockets privées ; il ne passe pas ces overrides au garde-fou conçu pour les connexions utilisateur. Il exerce directement le même diff `--from-migrations` que `prisma:migrations:check` dans sa base jetable.

## Déploiement futur

La migration n'est **pas appliquée** à une base utilisateur, de staging ou de production par ce lot. L'index supplémentaire peut prendre un verrou lors de sa création : prévoir une fenêtre de migration, vérifier volumétrie/locks et drainer les anciennes instances suivant le protocole de déploiement. Le renommage peut nécessiter d'actualiser des outils externes qui utiliseraient l'ancien nom d'index. Ne pas lancer la migration directement depuis Mansa Client.

Un diff Prisma vide ne certifie pas à lui seul les triggers, les règles métier, les droits, les performances, les migrations sur des données historiques ou un parcours HTTP/mobile complet. Les tests SQL ciblés et la qualification E2E restent complémentaires. Aucun paiement réel, déploiement ou aperçu n'est lancé.
