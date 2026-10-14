# Cycle de revue des litiges Tontine

Le workflow existant conserve ses actions et permissions. `FINALIZE`, avec motif obligatoire, est accepté après `RESOLVED` ou `APPEAL_ALLOWED`, conformément au choix appel/clôture du cahier des charges. Aucune clôture automatique ni délai légal arbitraire n’est ajouté.

Le service valide les actions et les motifs (3 à 1000 caractères après normalisation), relit l’état réel puis revendique exclusivement cet état. L’audit conserve l’état précédent exact, et non une liste d’états possibles. Le motif interne n’est pas recopié dans la notification privée au déclarant.

Décision, audit et notification persistante utilisent la même transaction sérialisable. Seuls les conflits Prisma P2034 sont repris, trois tentatives maximum. Un état obsolète, un refus métier ou un échec de notification/audit ne déclenche pas de réessai aveugle. Aucun mouvement Ledger, remboursement ou modification historique n’est exécuté par cette revue.

Les tests couvrent la matrice complète actions/états, les entrées invalides, les conflits et les échecs atomiques avec des doubles transactionnels. Ils ne constituent pas une validation de concurrence sur PostgreSQL réel ni de livraison push par un fournisseur.

La [qualification HTTP complémentaire](tontine-disputes-http-qualification-v1.md) exerce désormais les deux chemins de clôture et deux résolutions concurrentes sur PostgreSQL temporaire. Elle vérifie l'unicité audit/notification et l'invariance du Ledger ; la livraison fournisseur reste distincte.

## Raccordement Mansa Control

La section « Litiges Tontine » est montée uniquement après MFA avec la permission `tontine.admin.resolve_dispute`. Le formulaire consulte un dossier par ses deux références ; détail et métadonnées des preuves sont chargés en parallèle depuis les routes protégées. Le détail expose le motif, le statut et la référence d’opération, sans identifiant utilisateur ni clé de stockage.

L’opérateur choisit une action disponible puis confirme explicitement. Résolution et clôture imposent un motif. Après mutation, le statut est relu sur le serveur ; une erreur ou réponse incertaine retire les actions jusqu’au rechargement. Un changement de session interdit une restitution tardive. Aucune donnée de dossier n’est sauvegardée dans le stockage du navigateur.

La file globale recherche par nom ou référence de tontine et référence de litige. L’environnement est obligatoire ; pays et statut sont filtrables. Les pages contiennent au plus 50 dossiers, triés par date puis identifiant ; les curseurs sont revalidés dans le même environnement et pays. Le motif et l’identité des membres ne figurent pas dans la liste. L’opérateur sélectionne une ligne puis consulte le dossier sans saisir les références.

Le téléchargement privé des reçus de distribution Tontine rattachés est raccordé : MFA, permission de traitement des litiges, vérification des trois références, propriété du document lors du dépôt, empreinte, allocation et paiement Ledger confirmé via le service de reçus existant. Le PDF réutilise le même modèle, sans modification de présentation. Un audit attribué à l’opérateur doit réussir avant la remise des octets ; aucune URL de stockage n’est exposée. Les autres types de documents financiers nécessitent leur propre adaptateur et ne sont pas transformés artificiellement en reçus Tontine.

Ce raccordement n’exécute aucune compensation comptable. La vérification navigateur/base réelle reste distincte des tests unitaires et du build.
