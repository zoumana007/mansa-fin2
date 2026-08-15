# MANSA — Master Launch Readiness Checklist

## 1. Objectif

Ce document est la checklist consolidée de décision avant tout lancement public, pilote externe significatif, nouvelle région, nouveau pays ou activation d'un produit financier majeur.

Aucun domaine ne doit être marqué `READY` sans preuve vérifiable. Une dérogation `WAIVED` doit rester exceptionnelle, limitée dans le temps, justifiée, approuvée par les responsables compétents et accompagnée de mesures compensatoires.

## 2. Statuts autorisés

- `NOT_STARTED` : travail non commencé.
- `IN_PROGRESS` : travail engagé mais preuve incomplète.
- `BLOCKED` : dépendance ou risque empêchant le lancement.
- `READY` : critère satisfait avec preuve.
- `WAIVED` : dérogation formelle documentée lorsqu'elle est autorisée.

## 3. Champs obligatoires de suivi

Chaque ligne doit contenir :

- domaine ;
- exigence ;
- statut ;
- propriétaire ;
- approbateur ;
- preuve attendue ;
- lien/référence vers la preuve ;
- dépendances ;
- date de dernière revue ;
- date limite ;
- commentaire ;
- justification si `WAIVED` ;
- date d'expiration de la dérogation ;
- action suivante.

## 4. Règles Go/No-Go

Le lancement est `NO-GO` si l'un des cas suivants reste non résolu :

- activité réglementaire non clarifiée ;
- partenaire financier critique non contracté ou non certifié pour production ;
- flux de fonds ou safeguarding non validé ;
- réconciliation financière critique non testée ;
- incident sécurité P0/P1 ouvert ;
- vulnérabilité critique non remédiée sans dérogation approuvée ;
- procédure fraude critique non opérationnelle ;
- support incapable de traiter les urgences ;
- plan de crise non testé ;
- tests terrain critiques échoués ;
- budget/runway insuffisant ;
- documents clients obligatoires non approuvés ;
- absence d'un responsable pour un domaine critique ;
- KRI majeur au-dessus du seuil sans plan accepté.

## 5. Matrice consolidée

| # | Domaine | Exigence | Statut | Preuve attendue | Propriétaire | Approbateur |
|---:|---|---|---|---|---|---|
| 1 | Réglementaire | Rôle juridique MANSA défini par produit/pays | NOT_STARTED | Note juridique datée | Legal/Compliance | Direction |
| 2 | Réglementaire | Licences/agréments/mandats requis identifiés | NOT_STARTED | Matrice réglementaire | Legal/Compliance | Direction |
| 3 | Partenaires | Banque/EME requis contracté | NOT_STARTED | Contrat signé + certification prod | Partnerships | Direction |
| 4 | Partenaires | Mobile Money requis contracté | NOT_STARTED | Contrat/SLA | Partnerships | Direction |
| 5 | Partenaires | Carte/acquiring validé si activé | NOT_STARTED | Contrat + certification | Partnerships | Finance |
| 6 | Partenaires | KYC/KYB opérationnel | NOT_STARTED | Contrat + tests | Compliance | Direction |
| 7 | Partenaires | SMS/email/push validés | NOT_STARTED | Contrat/configuration approuvée | Ops | Security |
| 8 | Safeguarding | Localisation juridique des fonds définie | NOT_STARTED | Schéma flux de fonds | Finance | Legal |
| 9 | Safeguarding | Ségrégation/cantonnement validé si applicable | NOT_STARTED | Documentation partenaire/juridique | Finance | Legal |
| 10 | Settlement | Processus de règlement validé | NOT_STARTED | Procédure + test | Finance/Ops | Finance |
| 11 | Réconciliation | Ledger ↔ partenaire testé | NOT_STARTED | Rapport de réconciliation | Finance | Direction |
| 12 | Réconciliation | Breaks matériels résolus | NOT_STARTED | Journal des écarts | Finance | Direction |
| 13 | Comptabilité | Mapping ledger → comptabilité légale validé | NOT_STARTED | Mapping approuvé | Finance | Audit/Direction |
| 14 | Fiscalité | Traitement fiscal validé | NOT_STARTED | Note fiscale | Finance/Legal | Direction |
| 15 | Gouvernance | Délégations et maker-checker approuvés | NOT_STARTED | Matrice pouvoirs | Direction | Direction |
| 16 | Gouvernance | Comités risque/conformité définis | NOT_STARTED | Charte comité | Compliance | Direction |
| 17 | AML/CFT | Procédures AML/CFT validées | NOT_STARTED | Politique approuvée | Compliance | Direction |
| 18 | KYC/KYB | Niveaux, plafonds et exceptions validés | NOT_STARTED | Politique KYC/KYB | Compliance | Risk |
| 19 | Sanctions/PEP | Processus de screening/revue validé | NOT_STARTED | Procédure + test | Compliance | Direction |
| 20 | Protection données | Base légale, consentements, rétention validés | NOT_STARTED | Registre/politiques | Privacy/Legal | Direction |
| 21 | Sécurité | Pentest réalisé | NOT_STARTED | Rapport pentest | Security | Direction |
| 22 | Sécurité | Findings critiques corrigés/retestés | NOT_STARTED | Rapport de retest | Security | Direction |
| 23 | Sécurité | Gestion des accès privilégiés validée | NOT_STARTED | Revue accès | Security | Direction |
| 24 | Sécurité | Secrets/clés/certificats gouvernés | NOT_STARTED | Procédure rotation | Security | Direction |
| 25 | Continuité | Sauvegarde/restauration testée | NOT_STARTED | Rapport test DR | Security/Ops | Direction |
| 26 | Continuité | BCP testé | NOT_STARTED | Compte rendu exercice | Ops | Direction |
| 27 | Incident | Chaîne de décision crise testée | NOT_STARTED | Rapport exercice | Ops/Security | Direction |
| 28 | Incident | Communication de crise prête | NOT_STARTED | Playbook validé | Comms/Support | Direction |
| 29 | Support | Canaux et horaires support définis | NOT_STARTED | Plan support | Support | Ops |
| 30 | Support | Fraude/carte/téléphone perdu testés | NOT_STARTED | Scripts + exercices | Support/Risk | Ops |
| 31 | Support | Escalades P0/P1 testées | NOT_STARTED | Rapport exercice | Support | Direction |
| 32 | Agents | Contrats/process onboarding validés | NOT_STARTED | Procédure + modèles | Ops | Legal |
| 33 | Agents | Cash/float et plafonds validés | NOT_STARTED | Politique liquidité agents | Finance/Ops | Risk |
| 34 | Agents | Formation et inspections prêtes | NOT_STARTED | Registre formation | Ops | Compliance |
| 35 | TPE | Inventaire/maintenance/remplacement prêt | NOT_STARTED | Registre matériel | Ops | Finance |
| 36 | Cartes | Fabrication/distribution/activation validées | NOT_STARTED | Procédure partenaire | Ops | Partnerships |
| 37 | UX | Design system final approuvé | NOT_STARTED | Design system | Product/Brand | Direction |
| 38 | Contenus | FR/Bambara relus humainement | NOT_STARTED | Validation linguistique | Product/Support | Compliance |
| 39 | Contenus | CGU/politiques/communications validées | NOT_STARTED | Versions signées | Legal | Direction |
| 40 | Accessibilité | Parcours critiques évalués | NOT_STARTED | Rapport accessibilité | Product | Direction |
| 41 | Pilote | Population et zone pilote définies | NOT_STARTED | Plan pilote | Product/Ops | Direction |
| 42 | Pilote | Limites/plafonds pilote validés | NOT_STARTED | Matrice limites | Risk | Direction |
| 43 | Pilote | Rollback/kill-switch opérationnel côté gouvernance | NOT_STARTED | Procédure et responsabilité | Ops/Security | Direction |
| 44 | Marketing | Budget acquisition approuvé | NOT_STARTED | Budget | Marketing/Finance | Direction |
| 45 | Marketing | Consentement et claims validés | NOT_STARTED | Validation Legal/Compliance | Marketing | Compliance |
| 46 | Formation | Support formé | NOT_STARTED | Registre formation | Support | Ops |
| 47 | Formation | Agents/commerçants formés | NOT_STARTED | Registre formation | Ops | Compliance |
| 48 | Formation | Playbooks internes distribués | NOT_STARTED | Liste diffusion | Ops | Direction |
| 49 | Tests terrain | Réseau faible testé | NOT_STARTED | Rapport terrain | Product/Ops | Direction |
| 50 | Tests terrain | Coupures Internet/électricité testées | NOT_STARTED | Rapport terrain | Ops | Direction |
| 51 | Tests terrain | Android modestes testés | NOT_STARTED | Matrice appareils | Product | Direction |
| 52 | Tests terrain | Manque de float simulé | NOT_STARTED | Rapport exercice | Ops/Finance | Risk |
| 53 | Tests terrain | Heures de pointe simulées | NOT_STARTED | Rapport charge/ops | Ops | Direction |
| 54 | Fraude | Scénarios fraude majeurs testés | NOT_STARTED | Rapport exercice | Risk | Direction |
| 55 | Audits | Audit architecture financière réalisé | NOT_STARTED | Rapport externe/interne | Finance | Direction |
| 56 | Audits | Audit conformité réalisé | NOT_STARTED | Rapport | Compliance | Direction |
| 57 | Audits | Audit protection des données réalisé | NOT_STARTED | Rapport | Privacy/Legal | Direction |
| 58 | KPIs/KRIs | Dictionnaire métriques validé | NOT_STARTED | Dictionnaire | Data/BI | Direction |
| 59 | KPIs/KRIs | Seuils Go/No-Go définis | NOT_STARTED | Tableau seuils | Risk/Ops | Direction |
| 60 | KPIs/KRIs | Dashboard pilote disponible | NOT_STARTED | Dashboard + contrôle qualité | Data/BI | Direction |
| 61 | Pays | Fiche pays complétée | NOT_STARTED | Fiche signée | Country Lead/Ops | Direction |
| 62 | Pays | Matrice produit × pays approuvée | NOT_STARTED | Matrice | Legal/Product | Direction |
| 63 | Pays | Support/langues/ops locales prêtes | NOT_STARTED | Plan pays | Ops | Direction |
| 64 | Finance | Budget 12 mois approuvé | NOT_STARTED | Budget signé | Finance | Direction |
| 65 | Finance | Forecast 24/36 mois disponible | NOT_STARTED | Forecast | Finance | Direction |
| 66 | Finance | Scénarios Base/Conservateur/Stress réalisés | NOT_STARTED | Modèle financier | Finance | Direction |
| 67 | Finance | Unit economics validés | NOT_STARTED | Modèle unitaire | Finance/Product | Direction |
| 68 | Finance | Runway suffisant | NOT_STARTED | Calcul runway | Finance | Direction |
| 69 | Finance | Réserve de sécurité définie | NOT_STARTED | Politique réserve | Finance | Direction |
| 70 | Assurance | Besoins cyber/professionnel/fraude/matériel revus | NOT_STARTED | Matrice couverture | Finance/Legal | Direction |
| 71 | Staffing | Rôles critiques couverts | NOT_STARTED | Organigramme + staffing | HR/Direction | Direction |
| 72 | Staffing | Séparation des responsabilités vérifiée | NOT_STARTED | Matrice SoD | Compliance | Direction |
| 73 | Commercial | Commerçants pilotes signés/validés si requis | NOT_STARTED | Liste validée | Sales/Ops | Direction |
| 74 | Commercial | Agents pilotes prêts si requis | NOT_STARTED | Liste validée | Ops | Direction |
| 75 | Final | Comité Go/No-Go tenu | NOT_STARTED | Procès-verbal | Direction | Direction |
| 76 | Final | Tous les blocages critiques fermés | NOT_STARTED | Registre risques | PMO/Direction | Direction |
| 77 | Final | Dérogations encore ouvertes revues | NOT_STARTED | Registre WAIVED | Compliance | Direction |
| 78 | Final | Décision de lancement signée | NOT_STARTED | Décision formelle | Direction | Direction |

## 6. Processus de dérogation `WAIVED`

Une dérogation doit inclure :

- critère concerné ;
- raison ;
- risque résiduel ;
- mesure compensatoire ;
- propriétaire ;
- approbateur ;
- date d'effet ;
- date d'expiration ;
- événement déclenchant une réévaluation ;
- plan de fermeture.

Les domaines réglementaires, safeguarding, écarts financiers matériels, fraude critique, sécurité P0/P1 et obligations légales peuvent être non dérogeables selon juridiction et politique interne.

## 7. Revue finale Go/No-Go

Le comité final doit recevoir au minimum :

- état des 78 critères ;
- liste des `BLOCKED` ;
- liste des `WAIVED` ;
- KPIs/KRIs pilote ;
- principaux incidents ;
- état réconciliation ;
- état fraude ;
- état sécurité ;
- état support ;
- état partenaires ;
- budget/runway ;
- risques résiduels ;
- recommandation finale.

Décisions possibles :

- `GO` ;
- `GO_WITH_LIMITS` avec limites formelles ;
- `DELAY` ;
- `NO_GO`.

## 8. Critères `READY` globaux

MANSA ne doit être déclaré prêt au lancement que lorsque :

- les preuves critiques existent ;
- les responsabilités sont attribuées ;
- aucun blocage critique n'est ouvert ;
- les partenaires nécessaires sont contractuellement et opérationnellement prêts ;
- les flux financiers ont été testés ;
- le pilote fournit des signaux acceptables ;
- les procédures terrain ont été testées ;
- le budget et la continuité sont soutenables ;
- le comité Go/No-Go a pris une décision formelle.

## 9. Checklist de gouvernance finale

- [ ] Tous les critères possèdent un propriétaire
- [ ] Toutes les preuves critiques sont référencées
- [ ] Les `BLOCKED` sont fermés ou lancement arrêté
- [ ] Les `WAIVED` sont approuvés et datés
- [ ] Les KPIs/KRIs sont sous contrôle
- [ ] La réconciliation est saine
- [ ] Aucun incident P0/P1 ouvert
- [ ] Les partenaires critiques sont prêts
- [ ] Le support est prêt
- [ ] Le plan de crise a été testé
- [ ] Le budget/runway est jugé suffisant
- [ ] La décision Go/No-Go est signée

## 10. Références internes

Cette checklist consolide les documents `00` à `13` du dossier `docs/launch-readiness/`. Les documents spécialisés restent la source de détail. Cette checklist sert de couche finale de décision et de traçabilité.