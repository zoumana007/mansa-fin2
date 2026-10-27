# Révision des réglages Budget

Migration additive avant la nouvelle API : révision optimiste du nom et de la
limite. Les données historiques, le hash de création et les affectations sont
conservés. La révision commence à zéro pour les budgets existants.

Une modification effective est verrouillée et auditée avec rollback intégral.
Elle incrémente aussi la révision d’alertes : un émetteur ayant calculé l’ancienne
limite ou l’ancien nom ne peut pas émettre après cette modification. Les alertes
historiques ne sont pas supprimées. Aucun mouvement d’argent n’est créé.

Lors d’un futur déploiement, appliquer la migration avant l’API et drainer les
anciennes instances, notamment les anciens émetteurs ignorant cette coordination.
Aucune migration d’une base utilisateur/production n’a eu lieu pendant les tests.
