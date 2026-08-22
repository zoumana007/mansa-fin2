# MANSA — Assurances, organisation humaine et staffing

## 1. Objectif
Définir les couvertures d’assurance à évaluer et l’organisation humaine minimale nécessaire pour exploiter MANSA de manière sûre, durable et contrôlée. Ce document ne suppose qu’aucune police précise soit obligatoire partout : les exigences sont à confirmer selon pays, activité et contrat partenaire.

## 2. Matrice d’assurances à étudier
Évaluer au minimum : cyber ; responsabilité civile/professionnelle ; fraude/criminalité interne ; détournement ; erreurs et omissions ; équipements/TPE ; transport/stock ; bureaux ; employeur/accidents du travail ; dirigeants ; interruption d’activité ; risques liés aux agents ; espèces si pertinent.

Pour chaque risque : exposition, scénario de perte, fréquence, montant maximum plausible, exclusions, franchise, plafond, territoire, assureur/courtier, conditions de notification et dépendances contractuelles.

## 3. Processus assurance
Avant souscription, Risk et Finance établissent la cartographie des risques et Legal vérifie les exclusions critiques. Après souscription : conserver attestations, conditions, contacts sinistre, échéances, procédures de déclaration et preuves de paiement. Chaque incident potentiellement couvert est déclaré selon les délais contractuels sans attendre la résolution complète.

## 4. Organisation cible
Fonctions minimales à prévoir selon volume : Direction ; Finance/Treasury ; Accounting/Control ; Compliance ; Risk/Fraud ; Security ; Operations ; Customer Support ; Agent Operations ; Merchant Operations ; Partner Management ; Product ; Engineering ; Legal ; HR/People ; Sales/Business Development ; Data/BI.

Chaque fonction critique doit avoir un owner, un suppléant, une fiche de poste, une séparation des tâches et une capacité d’escalade.

## 5. Staffing par phase
### Pré-pilote
Petite équipe senior avec responsabilités explicites, aucune fonction critique sans owner.

### Pilote
Renforcer support, Operations, fraude/risque, Finance Control, agent/merchant operations et astreinte incident.

### Scale
Ajouter équipes spécialisées, managers intermédiaires, QA opérationnelle, formation, internal control/audit, workforce management et support multi-langue.

Les volumes cibles de staffing sont déterminés par charge réelle, SLA, risque et horaires, pas uniquement par budget.

## 6. Séparation des responsabilités
Éviter les cumuls incompatibles : développeur production + approbateur financier ; vendeur partenaire + approbateur due diligence ; agent support + déblocage sensible sans contrôle ; opérateur treasury + approbateur ; analyste fraude + suppression d’alertes ; administrateur IAM + approbateur de ses propres accès.

## 7. Recrutement et vérifications
Pour postes sensibles : identité, références, historique professionnel et vérifications légalement permises. Les contrôles doivent être proportionnés, documentés et conformes au droit local. Ne jamais collecter plus de données personnelles que nécessaire.

## 8. Onboarding et offboarding
Onboarding : contrat, politiques, confidentialité, conflits, formation, accès least-privilege, matériel, responsables, période d’essai, acknowledgment sécurité/conformité.

Offboarding : révocation immédiate des accès, récupération matériel, rotation secrets concernés, transfert de responsabilités, suppression des délégations, revue des activités sensibles récentes et rappel confidentialité.

## 9. Astreintes et continuité humaine
Définir une rota pour incidents critiques : Security, Engineering, Operations, Finance/Treasury, Compliance/Risk, Partner Management, Support. Chaque rôle possède primaire + secondaire, canal d’urgence et autorité décisionnelle.

Tester au moins un scénario où le responsable principal est indisponible.

## 10. Performance et qualité
Mesurer : charge tickets/agent ; temps réponse ; qualité support ; backlog conformité ; alertes fraude ; écarts rapprochement ; erreurs opérationnelles ; incidents ; turnover ; formation en retard ; couverture d’astreinte. Aucun KPI commercial ne doit encourager le contournement de KYC, contrôles ou sécurité.

## 11. Preuves attendues
- organigramme cible ;
- fiches de poste critiques ;
- staffing plan 12/24/36 mois ;
- matrice séparation des tâches ;
- rota astreinte ;
- procédure onboarding/offboarding ;
- registre formations ;
- matrice assurances ;
- attestations/polices lorsqu’elles existent ;
- procédure de sinistre ;
- plan de succession des rôles clés.

## 12. Risques
Sous-effectif ; dépendance à une personne ; fraude interne ; accès non révoqué ; burnout ; SLA non tenus ; défaut de couverture assurance ; exclusions non comprises ; pression commerciale ; turnover ; absence de suppléants.

## 13. RACI
HR/People `R` staffing/onboarding ; Direction `A` organisation ; Risk `R` cartographie assurances ; Finance `R` budget/couvertures ; Legal `C` contrats/exclusions ; Security `R` accès/offboarding ; managers fonctions `R` capacité opérationnelle ; Board/Direction `A` risques non assurés matériels.

## 14. Critères READY
Tous les rôles critiques ont owner + suppléant ; séparation des tâches validée ; staffing pilote financé ; astreinte testée ; onboarding/offboarding prêt ; formations critiques réalisées ; risques assurables évalués ; aucune exclusion contractuelle majeure ignorée.

## 15. Checklist opérationnelle
- [ ] Finaliser organigramme pilote.
- [ ] Nommer owner et backup de chaque fonction critique.
- [ ] Vérifier conflits de responsabilités.
- [ ] Financer staffing minimum du pilote.
- [ ] Tester rota d’astreinte.
- [ ] Tester offboarding d’un compte privilégié.
- [ ] Évaluer toutes les assurances pertinentes.
- [ ] Documenter exclusions et franchises.
- [ ] Former les équipes.
- [ ] Obtenir l’approbation People/Risk/Direction.