# Tontine Client — demandes et assistance

## Périmètre livré

Depuis les règles de la tontine, une page dédiée propose :

- sortie volontaire en tontine active/en pause, motif, confirmation explicite, historique et retrait de sa propre demande encore en attente ;
- évaluation des obligations au dépôt : avant/après bénéfice, cotisations confirmées, montant exact non réglé et échéances futures, sans la présenter comme un solde actuel ;
- ouverture des neuf catégories documentées de litige, référence facultative, suivi des statuts ;
- consultation des preuves de son litige et dépôt d'un document financier appartenant au compte, lorsque le serveur accepte des preuves ;
- signalement d'un décès ou d'une incapacité concernant un membre, suivi des incidents autorisés et consultation de leurs preuves.

Les contrats mobiles suivent les réponses serveur : `requestedAt` pour les sorties, `openedAt` pour les litiges. Les créations et annulations ne sont plus typées comme des objets d'historique complets.

## Garanties

Les ressources indépendantes sont synchronisées en parallèle. Toute mutation est confirmée par une relecture persistante, sans nouvelle tentative automatique. Un résultat incertain bloque les mutations jusqu'à l'actualisation. Les écrans protègent les mises à jour après démontage et les doubles soumissions ; les formulaires ont des libellés accessibles.

Aucun parcours ne résout un litige, ne valide un décès, ne rembourse, ne verse à un héritier, ne modifie le Ledger ou ne supprime une obligation. Les restrictions d'accès définitives restent contrôlées par le serveur.

## Restant dans le grand ensemble sorties/incidents/remplacements

Ce livrable ne termine pas l'ensemble du module Tontine :

- le détail personnel complet des parts/échéances futurs repris par le candidat ; les propositions, votes, contrôles, confirmations d'exécution et accès candidat aux règles sont maintenant décrits dans les livrables `tontine-client-replacement-management-v1.md` et `tontine-client-replacement-candidate-v1.md` ;
- dépôt de preuves d'incident via stockage sécurisé avec contrôle de propriété et de validité des références ; l'endpoint actuel prend une référence documentaire sans vérifier l'existence d'un document sécurisé. Aucune saisie de référence arbitraire n'est ajoutée au Client ;
- résolution interne, succession, contrôles réglementaires et règlement financier réel selon les politiques applicables ;
- validation interactive sur simulateur/appareil et tests avec un vrai serveur et une base de données.

Les tests unitaires et exports Expo ne constituent pas une validation visuelle sur appareil ni une preuve d'intégration avec un fournisseur réel.
