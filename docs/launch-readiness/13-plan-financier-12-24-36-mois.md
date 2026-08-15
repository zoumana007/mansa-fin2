# MANSA — Plan financier entreprise 12 / 24 / 36 mois

## 1. Objectif

Définir le cadre financier de lancement et de montée en charge de MANSA afin de vérifier que l'entreprise peut financer ses opérations, absorber les incidents et développer ses produits sans dépendre d'hypothèses commerciales irréalistes.

Ce document n'est pas un budget définitif. Les montants réels doivent être construits à partir de contrats, devis, salaires, coûts partenaires et hypothèses validées.

## 2. Principes

- distinguer coûts fixes, variables, ponctuels et réglementaires ;
- distinguer dépenses de lancement, exploitation et expansion ;
- séparer revenus bruts, coûts de partenaires, commissions, taxes et marge nette ;
- ne jamais intégrer comme revenu un produit non autorisé ou un partenaire non contracté ;
- modéliser au minimum un scénario Base, Conservateur et Stress ;
- maintenir une réserve de sécurité adaptée à la criticité des opérations ;
- suivre mensuellement budget, réel et forecast révisé.

## 3. Horizon 0–12 mois : préparation et pilote

Inclure au minimum :

### Personnel

- direction ;
- engineering/IT si comptabilisé dans le budget global ;
- Finance ;
- Compliance/AML ;
- Risk/Fraud ;
- Security ;
- Operations ;
- Support ;
- Partnerships ;
- Sales/Marketing ;
- agents terrain et formation si employés/prestataires.

### Infrastructure et services

- cloud ;
- observabilité ;
- stockage ;
- sauvegardes ;
- e-mail transactionnel ;
- SMS ;
- KYC/KYB ;
- outils support ;
- outils sécurité ;
- licences logicielles ;
- domaines et certificats ;
- audits externes.

### Paiements et partenaires

- frais banque/EME ;
- frais Mobile Money ;
- coûts cartes ;
- coûts acquiring ;
- coûts règlement/settlement ;
- minimums contractuels ;
- dépôts de garantie ou réserves si applicables ;
- coûts d'intégration partenaires.

### Terrain

- TPE ;
- smartphones/tablettes agents ;
- matériel d'agence ;
- cartes physiques ;
- stock et logistique ;
- signalétique ;
- déplacements ;
- formation ;
- sécurité physique.

### Légal et conformité

- conseil juridique ;
- formalités d'entreprise ;
- audits ;
- assurance ;
- conformité données ;
- éventuels frais de licence/agrément/mandat à confirmer par juridiction.

### Marketing

- production créative ;
- terrain ;
- social media ;
- campagnes ;
- parrainage/promotion si autorisé ;
- activation commerçants ;
- événementiel pilote.

## 4. Horizon 12–24 mois : stabilisation et croissance

Prévoir :

- croissance du support ;
- croissance compliance/risk ;
- deuxième ligne de contrôle ;
- hausse des coûts cloud et volumes partenaires ;
- augmentation du stock cartes/TPE ;
- expansion géographique contrôlée ;
- nouveaux partenaires ;
- renforcement sécurité et continuité ;
- audits récurrents ;
- capital de fonctionnement supplémentaire ;
- financement du réseau agents ;
- coûts de localisation par pays ;
- réserves de trésorerie adaptées au volume.

## 5. Horizon 24–36 mois : scale

Modéliser :

- plusieurs marchés/pays si validés ;
- redondance fournisseurs ;
- équipes locales ;
- conformité multi-juridictions ;
- expansion agents/commerçants ;
- acquisition plus importante ;
- contrats enterprise/État si réellement signés ;
- investissements infrastructure ;
- coûts de gouvernance et audit renforcés ;
- besoins de fonds propres ou dette si nécessaires.

## 6. Modèle de revenus

Chaque source de revenus doit être isolée :

- frais transactionnels ;
- commissions commerçants ;
- commissions agents ;
- revenus cartes ;
- abonnements premium ;
- abonnements entreprise ;
- frais API ;
- commissions partenaires ;
- revenus Jini/Jini Voice ;
- services État/administrations si contractés ;
- autres revenus permis par la réglementation.

Pour chaque revenu : volume, prix unitaire, taux d'adoption, coût variable, taux d'échec, reversals/remboursements et délai d'encaissement doivent être modélisés.

## 7. Unit economics

Calculer au minimum :

- revenu moyen par transaction ;
- coût partenaire par transaction ;
- commission agent/commerçant ;
- coût fraude attendu ;
- coût KYC amorti ;
- coût support ;
- coût infrastructure ;
- marge de contribution ;
- CAC ;
- LTV si estimation suffisamment fiable ;
- délai de récupération CAC ;
- revenu moyen par utilisateur actif ;
- coût moyen d'un utilisateur actif.

Une fonctionnalité à croissance rapide mais à marge négative doit être explicitement signalée.

## 8. Cash flow et runway

Le forecast doit intégrer :

- encaissements ;
- décaissements ;
- délais de règlement partenaires ;
- fournisseurs payés d'avance ;
- salaires ;
- taxes ;
- marketing ;
- remboursements ;
- provisions fraude ;
- dépenses exceptionnelles ;
- réserve incidents ;
- besoins de cash terrain.

Mesurer :

- burn mensuel brut ;
- burn mensuel net ;
- cash disponible ;
- runway en mois ;
- runway stressé ;
- point de financement à déclencher.

## 9. Scénarios obligatoires

### Base

Adoption et coûts conformes au plan raisonnable approuvé.

### Conservateur

- croissance plus lente ;
- CAC plus élevé ;
- volumes plus faibles ;
- coûts partenaires légèrement supérieurs ;
- marge réduite.

### Stress

Inclure au moins :

- retard partenaire ;
- hausse fraude ;
- incident cyber ;
- forte baisse du taux de succès ;
- retard de lancement ;
- surcoût KYC ;
- hausse SMS/support ;
- indisponibilité d'un partenaire critique ;
- nécessité de remplacer des TPE/cartes ;
- exigence réglementaire additionnelle ;
- croissance sans marge suffisante.

## 10. Réserve de sécurité

Définir une politique documentée couvrant :

- frais fixes incompressibles ;
- incidents critiques ;
- remboursements ;
- fraude ;
- changement de fournisseur ;
- reprise après sinistre ;
- retards de règlement ;
- obligations opérationnelles de continuité.

Le niveau exact est à approuver par Finance/Direction selon le modèle économique et les obligations applicables.

## 11. Budget par centre de coût

Centres recommandés :

- Product/Engineering ;
- Cloud/Infrastructure ;
- Security ;
- Finance ;
- Compliance ;
- Risk/Fraud ;
- Operations ;
- Support ;
- Partnerships ;
- Sales/Marketing ;
- Agents/Field Ops ;
- Cards/TPE ;
- Legal ;
- Insurance ;
- Audit ;
- Corporate/Administration.

## 12. Contrôle budget vs réel

Chaque mois :

- clôturer les dépenses ;
- comparer budget/réel ;
- expliquer les écarts matériels ;
- mettre à jour le forecast ;
- mettre à jour runway ;
- identifier les postes non maîtrisés ;
- revoir les scénarios ;
- décider si le rythme d'expansion reste soutenable.

## 13. Gates financiers de lancement

Le lancement peut être bloqué si :

- runway insuffisant ;
- coût partenaire non connu ;
- modèle de marge non validé ;
- besoin de réserve non financé ;
- obligation de safeguarding non financée ;
- budget support insuffisant ;
- coûts de conformité non budgétés ;
- coûts TPE/cartes/logistique non couverts ;
- scénario Stress entraîne une rupture immédiate de continuité.

## 14. RACI minimal

- Direction : approbation finale et financement.
- Finance : budget, forecast, runway, contrôle.
- Product/Ops : hypothèses de volume et capacité.
- Partnerships : coûts contractuels.
- Risk/Compliance : coûts de contrôle et provisions.
- Security : coûts cyber/continuité.
- Marketing : CAC et budget acquisition.
- Support : coût de service.

## 15. Preuves attendues

- budget 12/24/36 mois ;
- hypothèses versionnées ;
- scénarios Base/Conservateur/Stress ;
- coûts partenaires sourcés ;
- plan de trésorerie ;
- calcul runway ;
- modèle unit economics ;
- budget pilote ;
- historique budget/réel ;
- décision de financement ;
- seuils d'alerte financiers.

## 16. Critères READY

Le domaine est `READY` lorsque :

- les hypothèses critiques sont documentées ;
- les principaux coûts sont sourcés ;
- les scénarios ont été calculés ;
- le runway pilote est jugé suffisant ;
- les dépenses de conformité et sécurité sont incluses ;
- les besoins terrain sont financés ;
- les unités économiques sont comprises ;
- une réserve de sécurité est définie ;
- le comité Go/No-Go dispose du budget et du forecast à jour.

## 17. Checklist opérationnelle

- [ ] Budget 12 mois approuvé
- [ ] Forecast 24 mois établi
- [ ] Forecast 36 mois établi
- [ ] Coûts partenaires sourcés
- [ ] Coûts KYC/KYB intégrés
- [ ] Coûts cartes/TPE intégrés
- [ ] Coûts cloud et support intégrés
- [ ] Coûts conformité et sécurité intégrés
- [ ] CAC et marketing budgétés
- [ ] Unit economics calculés
- [ ] Scénario conservateur calculé
- [ ] Scénario stress calculé
- [ ] Runway calculé
- [ ] Réserve de sécurité définie
- [ ] Seuil de financement défini
- [ ] Budget pilote financé
