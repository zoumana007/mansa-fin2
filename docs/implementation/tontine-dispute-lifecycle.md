# Cycle de revue des litiges Tontine

Le workflow existant conserve ses actions et permissions. `FINALIZE`, avec motif obligatoire, est accepté après `RESOLVED` ou `APPEAL_ALLOWED`, conformément au choix appel/clôture du cahier des charges. Aucune clôture automatique ni délai légal arbitraire n’est ajouté.

Le service valide les actions et les motifs (3 à 1000 caractères après normalisation), relit l’état réel puis revendique exclusivement cet état. L’audit conserve l’état précédent exact, et non une liste d’états possibles. Le motif interne n’est pas recopié dans la notification privée au déclarant.

Décision, audit et notification persistante utilisent la même transaction sérialisable. Seuls les conflits Prisma P2034 sont repris, trois tentatives maximum. Un état obsolète, un refus métier ou un échec de notification/audit ne déclenche pas de réessai aveugle. Aucun mouvement Ledger, remboursement ou modification historique n’est exécuté par cette revue.

Les tests couvrent la matrice complète actions/états, les entrées invalides, les conflits et les échecs atomiques avec des doubles transactionnels. Ils ne constituent pas une validation de concurrence sur PostgreSQL réel ni de livraison push par un fournisseur.
