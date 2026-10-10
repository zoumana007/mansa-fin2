# Tontine — invitation et acceptation du candidat remplaçant

Le candidat non encore membre peut retrouver ses remplacements approuvés et lire les règles avant de consentir. L’accès est limité par identité authentifiée, décision approuvée, groupe actif/en pause et sortie encore en attente du membre désigné.

Le contrat expose les règles courantes et l’acceptation personnelle, sans liste de membres, votes, historique financier ni données personnelles du membre sortant. L’écran dédié utilise les composants Tontine existants, un accord explicite et une confirmation persistante après acceptation. Des conditions ayant changé entre consultation et confirmation nécessitent une actualisation. Aucun transfert financier n’est effectué par ce parcours.

## Limites restantes

La proposition par le créateur, le vote, les contrôles des parts/engagements et la confirmation d'exécution avec MFA serveur sont désormais raccordés dans `tontine-client-replacement-management-v1.md`. Le détail personnel des parts et échéances avant consentement a été livré ultérieurement dans l’aperçu des engagements. Le règlement des obligations ne peut pas être remplacé par un bouton simulant une réussite.

Le dépôt et le téléchargement sécurisés de justificatifs d’incident ont été livrés ultérieurement et sont décrits dans `tontine-incident-documents.md`. L’aperçu personnel des engagements et son consentement sont décrits dans `tontine-client-candidate-participation-preview-v1.md`. La validation réelle sur appareil/base/stockage et les règlements complexes restent distincts.

Les tests de service vérifient le filtrage du candidat, la disparition d’une invitation dont la sortie est annulée, la projection des règles et l’absence d’exposition de l’historique du groupe. Les contrats mobiles vérifient les routes, l’encodage des références et l’authentification. Les exports ne remplacent pas une validation interactive sur appareil avec API et base réelles.
