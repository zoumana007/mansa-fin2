# Reprise explicite d'une demande de relevé

> Suite : l'[arbitrage terminal](wallet-statement-abandonment-v1.md) ajoute le contrat
> serveur et le flux d'abandon explicite. La limite décrite ici concerne ce lot antérieur.

## Portée

Le flux Client expose maintenant `reconcile()` sans demander au consommateur de
reconstruire la période. Cette opération explicite reprend uniquement l'intention
durable existante par la route de création idempotente déjà disponible. Elle ne
crée ni clé, ni nouvelle résolution de fuseau, ni archivage automatique.
Un stockage vide retourne `null` sans appel réseau. Une confirmation déjà stockée
est retournée sans nouvel appel ; cela ne vérifie pas la disponibilité du PDF.

La confirmation reçue doit être écrite avant que l'opération réussisse. Une erreur
réseau, un conflit ou un échec d'écriture ne supprime pas la demande. Les anciennes
demandes UTC et les intentions calendaires utilisent le même mécanisme. Aucun
token n'est ajouté au stockage durable.

La lecture de restauration utilise désormais le verrou partagé pendant toute
l'attente du stockage, comme la création, la reprise, l'archivage et l'acquittement.
Ce verrou reste local aux consommateurs partageant son instance ; ce n'est pas
un verrou multi-processus. L'idempotence serveur reste indispensable.

## Ce qui n'est pas résolu

Un HTTP 409 générique ne prouve pas qu'aucune requête concurrente ou antérieure
n'a créé de document. Ce lot ne permet donc pas de l'effacer ni de réallouer une
clé automatiquement. L'abandon définitif nécessitera un contrat serveur durable
arbitrant abandon et création concurrents, pas un simple constat d'absence.
Le conflit reste conservé pour l'assistance tant que ce contrat n'existe pas.

Aucun écran, bouton, sélecteur, schéma, migration, fournisseur ou modèle PDF
n'est modifié. La méthode de reprise est disponible dans le flux mais n'est pas
encore un nouveau contrôle visible. Aucun simulateur n'est lancé.

## Vérification

Tests de reprise après redémarrage, conservation de la clé et du contexte
calendaire, absence de réseau sans demande, confirmation déjà reçue, corruption,
conflit, écriture locale en échec et verrou de restauration. La suite complète
Client, TypeScript, ESLint et les contrôles racine sont exécutés pour ce lot.
