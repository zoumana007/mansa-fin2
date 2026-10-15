# Tontine — expiration bornée des invitations et décisions

## Écart et périmètre

Les deux processors d'expiration chargeaient toute la liste dans une transaction
unique. Une erreur d'audit pouvait annuler le traitement de tous les dossiers,
et le temps/mémoire de cette transaction augmentait avec le volume.

Le lecteur paginé déjà utilisé pour les cotisations est extrait sans changer son
algorithme, puis partagé par les trois processors : tri par identifiant, curseur
strictement supérieur, lots de 500 et arrêt si le curseur ne progresse plus.

## Exécution

Chaque invitation ou décision possède maintenant sa transaction sérialisable et
son audit atomique. Le retry borné existant ne reprend que les conflits de
sérialisation. Une erreur métier/audit est journalisée pour le dossier concerné ;
les autres dossiers et pages continuent. Le dossier annulé par rollback reste
éligible à une exécution ultérieure, sans conserver de demi-transition.

La mise à jour recontrôle statut, date d'expiration et référence publique. Une
invitation réémise avec le même identifiant technique mais une nouvelle référence
ne peut donc pas être expirée par une sélection ancienne. Une invitation acceptée,
prolongée ou déjà traitée et une décision déjà finalisée ne sont pas expirées.

Seule une adhésion encore INVITED peut devenir REMOVED après expiration de son
invitation. Une adhésion acceptée/active n'est pas rétroactivement retirée. Le
statut du groupe, ses règles, ses dates, ses votes et ses écritures financières ne
sont pas modifiés par ces processors. Aucun remboursement ou abandon de dette
n'est inféré de l'expiration.

Contrairement aux rappels de cotisation, l'expiration des invitations/votes n'est
pas limitée aux seuls groupes ACTIVE : elle conserve la règle d'expiration déjà
existante, notamment pour les invitations avant démarrage. Aucun nouveau choix
produit, écran, schéma, migration ou document officiel n'est ajouté/modifié.

## Qualification

Les tests ciblés couvrent 1 001 dossiers par processor, pagination stable, rejeu
sans audit supplémentaire, erreur d'audit isolée avec rollback de l'adhésion,
reprise au passage suivant, sélection devenue périmée et retries bornés. Les tests
de cotisation continuent de qualifier le lecteur partagé, y compris le cas d'une
page pleine et les erreurs n'empêchant pas les pages suivantes.

Le harness PostgreSQL/HTTP appelle les véritables processors sur des fixtures
d'expiration : invitations en retard, encore valables, acceptées et adhésion déjà
ACTIVE ; décisions VOTING expirées/futures et décision REJECTED. Deux appels
concurrents puis un rejeu produisent un seul audit attendu et ne modifient ni
votes, ni calendrier, ni groupe, ni Ledger. Ces fixtures ne revendiquent pas une
création produit réelle, une mesure de charge ou un cron déployé en production.

Vérifications finales : 864 tests API réussis, 1 ignoré ; TypeScript, ESLint,
build NestJS et qualification PostgreSQL/HTTP avec toutes les migrations et
Prisma/Ledger réel. Un premier contrôle a dépassé le délai de compilation ; sa
relance isolée a réussi sans augmenter les délais du test.
