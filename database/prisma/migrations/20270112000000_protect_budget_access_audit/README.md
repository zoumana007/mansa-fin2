# Protection de l’audit Budget

Migration additive : aucun budget ni événement historique n’est modifié ou recréé.
Les nouveaux événements Budget utilisent `access_audit`, déjà employé par les
autres modules, avec `target_type = client_budget`.

Le trigger refuse UPDATE/DELETE de ces événements et la reclassification d’un
ancien événement vers ce type. Il ne modifie pas les règles des autres types.
Il ne constitue pas un stockage WORM face à un administrateur PostgreSQL privilégié.

Appliquer cette migration avant de démarrer l’API correspondante. Les nouvelles
créations/changements d’état vérifient la présence d’un trigger activé avant toute
écriture ; sans cette protection, ils sont refusés. Les lectures/replays restent
disponibles. Ne pas retirer la protection tant que cette API fonctionne.

Les anciennes instances API n’émettent pas cet audit atomique : les retirer du
trafic lors du déploiement pour ne pas laisser une voie d’écriture non auditée.
Aucun déploiement production n’est réalisé avec ce lot. Ne pas modifier les
anciennes migrations ni fabriquer des événements de création pour l’historique.
