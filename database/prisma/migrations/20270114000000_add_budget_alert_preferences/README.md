# Préférences d’alertes Budget

Migration additive : seuils entiers de 1 à 100 %, alerte de dépassement et révision
optimiste. Les budgets existants conservent les seuils 50/75/90/100 et dépassement.
Une liste vide et `alert_on_exceeded=false` désactivent toutes ces alertes.

Les écritures API sont verrouillées, contrôlées par propriétaire et servicing,
et auditées dans la même transaction via la protection de la migration 20270112.
Aucun montant, mouvement financier ou événement historique n’est fabriqué.

Déploiement futur : appliquer les migrations avant l’API et retirer les anciens
writers/émetteurs d’alertes du trafic ; ils ignorent ces préférences. La révision 0
conserve la clé de déduplication historique. Une nouvelle révision peut produire
une nouvelle alerte lors du prochain recalcul autorisé, pas lors de son édition.
Les canaux continuent de dépendre des préférences Notifications existantes.
Aucune migration d’une base utilisateur ou de production n’a été effectuée ici.
