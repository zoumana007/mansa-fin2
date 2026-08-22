# MANSA — Tests terrain, gestion de crise et audits externes

## 1. Objectif
Valider avant ouverture publique que MANSA fonctionne dans les conditions réelles d’exploitation et que l’organisation sait détecter, contenir, communiquer, reprendre et apprendre après un incident majeur. Les audits externes décrits ici sont des exigences de readiness ; ils ne sont pas réputés réalisés tant qu’une preuve indépendante n’existe pas.

## 2. Tests terrain obligatoires
Les scénarios sont exécutés avec des utilisateurs pilotes, agents et commerçants autorisés dans un environnement contrôlé : réseau 2G/3G instable, coupure Internet, reprise après hors-ligne, coupure électrique, batterie faible, Android d’entrée de gamme, TPE redémarré, agent sans float, commerçant en heure de pointe, paiement timeout, doublon, reversal, remboursement, partenaire indisponible, KYC incomplet, fraude suspectée, client peu à l’aise avec le numérique et support multilingue.

Chaque test documente préconditions, données utilisées, résultat attendu, résultat observé, impact client/financier, logs/preuves, incident créé, responsable, correction et re-test. Aucun échec financier ne doit être masqué : le ledger, la réconciliation et l’état client doivent rester cohérents.

## 3. Exercices de crise
Au minimum : panne partenaire critique, panne plateforme, fraude massive, compromission de comptes, fuite de données, perte/vol de matériel, indisponibilité d’un site ou d’une équipe, rupture de liquidité agents, erreur tarifaire à grande échelle, réconciliation non équilibrée et communication publique nécessaire.

Pour chaque scénario : commandant d’incident, équipe de crise, seuil de déclenchement, canaux hors bande, arbre de décision, gel/suspension possible, protection des fonds, obligations d’escalade à valider par juridiction, messages clients/partenaires, critères de reprise et post-mortem.

## 4. Communication de crise
Les modèles de messages doivent être pré-validés, factuels et éviter toute affirmation non confirmée. Définir qui peut parler au nom de MANSA, qui valide les communications réglementaires, partenaires et publiques, ainsi que le canal de secours si les outils habituels sont indisponibles.

## 5. Audits externes avant lancement
Selon le périmètre réellement activé et les obligations applicables :
- pentest applications/API et revues de configuration ;
- architecture sécurité et IAM ;
- protection des données et privacy ;
- architecture financière, ledger, idempotence, réconciliation et settlement ;
- conformité AML/CFT/KYC/KYB et sanctions/PEP ;
- continuité/DR et sauvegardes ;
- TPE/cartes et exigences du partenaire/acquéreur lorsque concernés ;
- gouvernance, séparation des responsabilités et contrôles critiques.

Les cabinets et standards sont sélectionnés selon juridiction, contrats et niveau de risque. Aucun audit n’est marqué PASSED sans rapport final signé ou artefact indépendant équivalent.

## 6. Gestion des constats
Chaque constat possède : identifiant, source, sévérité, actif/processus concerné, risque, propriétaire, date cible, plan de remédiation, preuve de correction, re-test, acceptation résiduelle éventuelle et approbateur. Les constats critiques ouverts bloquent le lancement sauf décision formelle permise par la politique de risque ; une exigence réglementaire non satisfaite ne peut pas être contournée par waiver interne.

## 7. RACI
Accountable : direction / comité risque. Responsible : Security, Risk et Operations selon le scénario. Consulted : Compliance, Legal, Finance, Product, Support, Partner Management, Data Protection. Informed : fonctions et partenaires impactés selon besoin-to-know.

## 8. Preuves attendues
- plan de tests terrain et rapports d’exécution ;
- registre incidents et problèmes ;
- procès-verbaux des exercices de crise ;
- annuaire d’escalade et contacts de secours ;
- modèles de communication ;
- rapports d’audit externes ;
- registre des constats/remédiations ;
- preuve de re-test ;
- décision de risque résiduel ;
- post-mortems et actions de suivi.

## 9. Critères READY
READY si les scénarios critiques ont été exécutés, les résultats financiers/réconciliation sont cohérents, les exercices de crise ont démontré la capacité de commandement et de reprise, aucun constat critique bloquant ne reste ouvert et les preuves sont archivées.

## 10. Checklist
- [ ] réseau faible/hors-ligne testé
- [ ] coupure partenaire testée
- [ ] panne électrique/appareil testée
- [ ] float agent et heure de pointe testés
- [ ] doublon/timeout/reversal/remboursement testés
- [ ] exercice fraude massive réalisé
- [ ] exercice fuite de données réalisé
- [ ] exercice panne majeure réalisé
- [ ] communication de crise validée
- [ ] audits externes requis terminés
- [ ] constats critiques remédiés et re-testés
- [ ] post-mortems et actions archivés
