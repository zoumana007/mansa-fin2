# Liens de transactions des budgets Projet

Migration additive, sans reprise ni modification des budgets/transactions existants.
Un lien associe explicitement une transaction à un budget. Il ne contient pas de
montant modifiable : la consommation lit les débits exacts autorisés du Ledger.

La clé unique budget/transaction empêche les doublons ; les clés étrangères
protègent les identités. UPDATE du lien est refusé : une correction passe par
détachement/rattachement audité. Le service sérialise ces opérations sur la ligne
Budget, refuse les budgets archivés et écrit l’audit immuable dans la même
transaction. Les appels répétés vers le même état ne réémettent pas d’audit.

Appliquer après `20270112000000_protect_budget_access_audit` et avant la nouvelle API.
Aucun montant déclaré de projet n’est converti automatiquement en dépense.
L’affectation porte sur la totalité des débits du compte source pour la transaction
et reste propre au budget : ce n’est pas une répartition monétaire partielle entre
projets. Les budgets indicatifs peuvent avoir des périmètres qui se recouvrent.

Les versions API antérieures ignorent PROJECT dans la consommation et ne connaissent
pas les routes de classification : les retirer du trafic au déploiement pour éviter
des réponses incohérentes. Les protections d’audit précédentes restent nécessaires.
Aucune base utilisateur ou production n’est migrée par la livraison de ce code.
