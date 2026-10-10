# Tontine — invitation et acceptation du candidat remplaçant

Le candidat non encore membre peut retrouver ses remplacements approuvés et lire les règles avant de consentir. L’accès est limité par identité authentifiée, décision approuvée, groupe actif/en pause et sortie encore en attente du membre désigné.

Le contrat expose les règles courantes et l’acceptation personnelle, sans liste de membres, votes, historique financier ni données personnelles du membre sortant. L’écran dédié utilise les composants Tontine existants, un accord explicite et une confirmation persistante après acceptation. Des conditions ayant changé entre consultation et confirmation nécessitent une actualisation. Aucun transfert financier n’est effectué par ce parcours.

## Limites restantes

La proposition par le créateur, le vote, les contrôles des parts/engagements et la confirmation d'exécution avec MFA serveur sont désormais raccordés dans `tontine-client-replacement-management-v1.md`. Le détail personnel complet des parts et échéances repris par le candidat avant consentement reste à approfondir. Les mécanismes serveur existants restent inchangés. Le règlement des obligations ne peut pas être remplacé par un bouton simulant une réussite.

Le dépôt sécurisé de justificatifs d’incident reste également à traiter. Aucun fournisseur, secret, migration ou architecture de déploiement n’est ajouté.

Les tests de service vérifient le filtrage du candidat, la disparition d’une invitation dont la sortie est annulée, la projection des règles et l’absence d’exposition de l’historique du groupe. Les contrats mobiles vérifient les routes, l’encodage des références et l’authentification. Les exports ne remplacent pas une validation interactive sur appareil avec API et base réelles.
