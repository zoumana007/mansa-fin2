# MANSA — KPIs, KRIs et pilotage du lancement

## 1. Objectif

Définir le cadre de pilotage non-code permettant de savoir si MANSA peut être lancé, maintenu, ralenti ou arrêté de manière contrôlée. Les indicateurs ne doivent jamais servir à masquer un risque réglementaire, financier, opérationnel ou de sécurité. Un KPI commercial positif ne compense pas un KRI critique non résolu.

## 2. Principes de gouvernance

- Toute métrique utilisée pour une décision Go/No-Go possède une définition, une source, un propriétaire, une fréquence, un seuil et une procédure d'escalade.
- Les seuils de lancement sont validés avant le pilote et versionnés.
- Les seuils doivent pouvoir être différents par pays, produit, canal, partenaire et cohorte.
- Les données réglementaires et financières critiques doivent être rapprochées avec les sources de référence avant utilisation en comité.
- Une métrique sans source fiable ou sans propriétaire est considérée comme `NOT_READY`.
- Une dérogation à un seuil critique exige une décision formelle, une justification, une durée limitée et des mesures compensatoires.

## 3. KPIs d'adoption et d'usage

À suivre au minimum :

- comptes créés ;
- comptes KYC validés ;
- utilisateurs actifs quotidiens, hebdomadaires et mensuels ;
- première transaction réussie après onboarding ;
- taux d'activation à J+1, J+7 et J+30 ;
- nombre de commerçants et agents actifs ;
- nombre de transactions par utilisateur actif ;
- volume et valeur des paiements, transferts, dépôts, retraits et règlements ;
- taux d'utilisation des fonctionnalités principales ;
- rétention et réactivation ;
- churn par segment lorsque pertinent.

Les définitions doivent empêcher les doubles comptes et préciser le traitement des utilisateurs suspendus, tests internes, comptes frauduleux, opérations annulées et transactions reversées.

## 4. KPIs transactionnels et de disponibilité

Suivre par pays, canal et partenaire :

- taux de succès transactionnel ;
- taux d'échec fonctionnel ;
- taux d'échec technique ;
- taux de timeout ;
- taux de reversal ;
- taux de remboursements ;
- doublons évités par idempotence ;
- délai médian et percentiles de confirmation ;
- disponibilité des parcours critiques ;
- durée moyenne d'indisponibilité ;
- incidents par sévérité ;
- temps de détection et temps de rétablissement ;
- backlog de transactions en attente.

Une chute brutale du taux de succès, un volume anormal de `pending` ou une dérive du taux de reversal doit déclencher une investigation, voire un blocage temporaire du canal concerné.

## 5. KRIs fraude, sécurité et conformité

Suivre au minimum :

- pertes fraude brutes et nettes ;
- fraude en pourcentage du volume ;
- comptes bloqués pour suspicion ;
- tentatives multi-comptes ou appareils à risque ;
- chargebacks et litiges ;
- dossiers KYC/KYB en anomalie ;
- alertes AML/CFT ouvertes et anciennes ;
- sanctions/PEP nécessitant revue ;
- comptes ou transactions soumis à restrictions ;
- violations de plafonds détectées ;
- incidents de sécurité P0/P1 ;
- comptes compromis ;
- incidents de confidentialité ;
- constats d'audit non corrigés ;
- dérogations de sécurité encore ouvertes.

Les seuils réglementaires exacts sont à valider par juridiction et conseil compétent. Le document ne suppose aucune obligation locale déterminée à l'avance.

## 6. KPIs financiers et unit economics

Suivre :

- revenus bruts par produit ;
- coûts partenaires ;
- commissions agents/commerçants ;
- coûts KYC/KYB ;
- coûts cartes/TPE ;
- coûts SMS/email/push lorsque facturés ;
- coûts support ;
- marge brute et marge nette transactionnelle ;
- coût moyen par transaction ;
- coût d'acquisition client ;
- revenu moyen par utilisateur actif ;
- délai de récupération du coût d'acquisition ;
- contribution margin par segment ;
- cash burn ;
- runway ;
- écart budget/réel.

Le revenu ne doit jamais être compté sur une transaction annulée ou reversée selon une règle contraire au traitement comptable validé.

## 7. KRIs trésorerie, safeguarding et réconciliation

À surveiller quotidiennement ou plus fréquemment selon criticité :

- écart entre ledger MANSA et fonds protégés/partenaires ;
- rapprochements non résolus ;
- montant total des breaks de rapprochement ;
- ancienneté des écarts ;
- liquidité disponible ;
- besoins de settlement ;
- concentration par banque/EME/opérateur ;
- incidents de règlement ;
- agents sous seuil de float ;
- agents sous seuil de cash ;
- exposition nette par partenaire ;
- montants en réserve ou en attente.

Un écart financier matériel non expliqué constitue un KRI critique et peut bloquer un lancement ou une extension.

## 8. Support et expérience client

Suivre :

- tickets ouverts et backlog ;
- temps de première réponse ;
- temps de résolution ;
- tickets fraude/sécurité ;
- réclamations réglementaires ;
- remboursements manuels ;
- escalades niveau 2/3 ;
- satisfaction post-support si mesurée ;
- motifs récurrents ;
- taux d'abandon des parcours ;
- incidents liés à une traduction ou un contenu ambigu.

## 9. Réseau agents et commerçants

Suivre :

- agents actifs ;
- agents temporairement suspendus ;
- visites/inspections réalisées ;
- écarts de caisse ;
- incidents de fraude agent ;
- besoins de réapprovisionnement ;
- disponibilité des TPE ;
- taux de panne matériel ;
- délais de remplacement ;
- commerçants actifs ;
- settlements commerçants en retard ;
- réserves et litiges commerçants.

## 10. Tableau de décision Go/No-Go

Chaque pays ou phase de lancement doit disposer d'un tableau synthétique avec :

| Domaine | Indicateur | Seuil | Valeur actuelle | Statut | Propriétaire | Action |
|---|---|---:|---:|---|---|---|
| Transactions | Taux de succès | À valider | Mesuré | READY/BLOCKED | Ops | Action documentée |
| Fraude | Perte fraude / volume | À valider | Mesuré | READY/BLOCKED | Risk | Action documentée |
| Réconciliation | Breaks matériels non résolus | 0 sauf dérogation formelle | Mesuré | READY/BLOCKED | Finance | Action documentée |
| Sécurité | P0/P1 ouverts | 0 | Mesuré | READY/BLOCKED | Security | Action documentée |
| Support | Backlog critique | À valider | Mesuré | READY/BLOCKED | Support | Action documentée |

## 11. Cadence de revue

- temps réel ou quasi temps réel : disponibilité, fraude critique, sécurité, files transactionnelles ;
- quotidienne : réconciliation, liquidité, fraude opérationnelle, support critique ;
- hebdomadaire : performance pilote, qualité, agents/commerçants, adoption ;
- mensuelle : unit economics, budget, risques structurels, partenaires ;
- avant toute extension : revue Go/No-Go formelle.

## 12. RACI minimal

- `Executive / Direction` : décision finale Go/No-Go.
- `Finance` : réconciliation, liquidité, marge, runway.
- `Risk & Compliance` : fraude, AML/CFT, KYC/KYB, restrictions.
- `Security` : cyber, accès, incidents, remédiations.
- `Ops` : disponibilité opérationnelle, partenaires, agents.
- `Support` : qualité client et réclamations.
- `Product` : adoption, parcours et activation.
- `Data/BI` : qualité des métriques et définitions.

## 13. Preuves attendues

- dictionnaire de métriques approuvé ;
- tableau de bord pilote ;
- seuils et dates d'effet ;
- historique des alertes ;
- comptes rendus de comité ;
- décisions Go/No-Go ;
- preuve des sources de données ;
- liste des dérogations ;
- plans d'action et responsables.

## 14. Critères READY

Le domaine est `READY` lorsque :

- les métriques critiques ont une définition stable ;
- les sources sont identifiées et contrôlées ;
- les seuils ont été approuvés ;
- les responsables sont nommés ;
- les alertes et escalades ont été testées ;
- les indicateurs ont été observés durant le pilote ;
- aucun KRI bloquant n'est ouvert sans dérogation valide ;
- les décisions sont traçables.

## 15. Checklist opérationnelle

- [ ] Dictionnaire KPI/KRI approuvé
- [ ] Propriétaires nommés
- [ ] Seuils validés par pays/produit
- [ ] Sources et qualité des données vérifiées
- [ ] Alertes critiques testées
- [ ] Dashboard Go/No-Go disponible
- [ ] Réconciliation financière intégrée au pilotage
- [ ] Fraude et sécurité intégrées au pilotage
- [ ] Support et agents intégrés au pilotage
- [ ] Dérogations documentées
- [ ] Comité de revue planifié
- [ ] Décision finale archivée
