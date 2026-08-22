# MANSA — Matrice finale de couverture Launch Readiness

## 1. Objectif

Ce document trace la couverture documentaire finale des exigences non-code nécessaires à la préparation d'un lancement MANSA. Il ne constitue ni une validation réglementaire, ni une licence, ni une preuve qu'un partenaire est contracté. La readiness réelle reste pilotée par les preuves et statuts de `14-master-launch-readiness-checklist.md`.

## 2. Règle de lecture

- `COUVERT` : exigences, responsabilités, contrôles et preuves attendues sont documentés.
- `À EXÉCUTER` : la documentation existe mais l'action réelle doit être réalisée et prouvée avant lancement.
- `À VALIDER PAR PAYS` : dépend de la juridiction, du conseil compétent ou du partenaire réglementé.

Aucun `COUVERT` documentaire ne doit être interprété comme `READY` opérationnel.

## 3. Matrice des 22 domaines obligatoires

| # | Domaine | Document principal | Couverture documentaire | Condition de readiness réelle |
|---:|---|---|---|---|
| 1 | Cadre réglementaire par pays | `01-reglementation-et-readiness-pays.md` | COUVERT | À VALIDER PAR PAYS |
| 2 | Partenaires, contrats, SLA, sortie/failover | `02-partenaires-contrats-et-sla.md` | COUVERT | À EXÉCUTER |
| 3 | Safeguarding, trésorerie, settlement, liquidité | `03-safeguarding-tresorerie-settlement.md` | COUVERT | À VALIDER PAR PAYS + À EXÉCUTER |
| 4 | Comptabilité, fiscalité, clôtures, audit financier | `04-comptabilite-fiscalite-et-audit-financier.md` | COUVERT | À VALIDER PAR PAYS + À EXÉCUTER |
| 5 | Gouvernance et délégations | `05-gouvernance-conformite-et-controles.md` | COUVERT | À EXÉCUTER |
| 6 | Conformité opérationnelle AML/CFT, KYC/KYB, sanctions/PEP | `05-gouvernance-conformite-et-controles.md` | COUVERT | À VALIDER PAR PAYS + À EXÉCUTER |
| 7 | Assurances entreprise | `06-assurances-organisation-et-staffing.md` | COUVERT | À EXÉCUTER |
| 8 | Organisation humaine et staffing | `06-assurances-organisation-et-staffing.md` | COUVERT | À EXÉCUTER |
| 9 | Réseau agents physique | `07-reseau-agents-cartes-et-tpe.md` | COUVERT | À VALIDER PAR PAYS + À EXÉCUTER |
| 10 | Cartes, matériel et TPE | `07-reseau-agents-cartes-et-tpe.md` | COUVERT | À EXÉCUTER avec partenaires réels |
| 11 | Support client réel | `08-support-client-marque-ux-et-contenus.md` | COUVERT | À EXÉCUTER |
| 12 | Marque, UX, contenus, accessibilité | `08-support-client-marque-ux-et-contenus.md` | COUVERT | À EXÉCUTER |
| 13 | Pilote et lancement progressif | `09-pilote-lancement-marketing-et-formation.md` | COUVERT | À EXÉCUTER |
| 14 | Acquisition et marketing | `09-pilote-lancement-marketing-et-formation.md` | COUVERT | À VALIDER PAR PAYS + À EXÉCUTER |
| 15 | Formation et documentation opérationnelle | `09-pilote-lancement-marketing-et-formation.md` | COUVERT | À EXÉCUTER |
| 16 | Tests terrain | `10-tests-terrain-crise-et-audits-externes.md` | COUVERT | À EXÉCUTER |
| 17 | Gestion de crise | `10-tests-terrain-crise-et-audits-externes.md` | COUVERT | À EXÉCUTER |
| 18 | Audits externes avant lancement | `10-tests-terrain-crise-et-audits-externes.md` | COUVERT | À EXÉCUTER |
| 19 | KPIs/KRIs et seuils d'alerte | `11-kpis-kris-et-pilotage-lancement.md` | COUVERT | À EXÉCUTER |
| 20 | Roadmap commerciale/readiness par pays | `12-roadmap-commerciale-et-readiness-par-pays.md` | COUVERT | À VALIDER PAR PAYS + À EXÉCUTER |
| 21 | Plan financier 12/24/36 mois et unit economics | `13-plan-financier-12-24-36-mois.md` | COUVERT | À EXÉCUTER avec hypothèses réelles |
| 22 | Master Launch Readiness Checklist | `14-master-launch-readiness-checklist.md` | COUVERT | À EXÉCUTER avec preuves |

## 4. Contrôles transversaux additionnels

`15-controles-transversaux-entreprise.md` complète la couverture avec : tiers critiques et sous-traitants ; concentration et réversibilité ; achats et délégations ; propriété intellectuelle et licences ; données transfrontalières ; gouvernance IA ; sécurité physique ; intégrité RH ; lanceurs d'alerte, conflits d'intérêts et cadeaux ; gouvernance des preuves de readiness.

Ces sujets sont repris dans les contrôles 79 à 88 de la Master Launch Readiness Checklist.

## 5. Couverture globale

La couverture documentaire du périmètre demandé est `22/22 COUVERT`, complétée par les contrôles transversaux du document 15. Cela signifie que les catégories de préparation au lancement sont spécifiées ; cela ne signifie pas que MANSA est autorisé ou prêt à lancer.

La readiness opérationnelle doit rester `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `READY` ou `WAIVED` critère par critère dans le document 14. Un statut `READY` exige une preuve vérifiable.

## 6. Gate final avant lancement

Avant toute décision `GO`, vérifier au minimum : validation juridique par produit/pays ; partenaires critiques contractés et certifiés ; flux de fonds et safeguarding validés ; réconciliation testée ; contrôles fraude/conformité opérationnels ; pentest et findings critiques fermés ; BCP/DR et crise testés ; support et équipes formés ; pilote concluant ; KPIs/KRIs sous seuil ; budget/runway suffisants ; preuves centralisées ; comité Go/No-Go formel.

Si l'un de ces éléments critiques manque, le lancement doit rester `BLOCKED`, `DELAY` ou `NO_GO` selon la gouvernance applicable.

## 7. Contrôle de synchronisation des dépôts

Ce document doit rester strictement identique dans `zoumana007/mansa-fin` et `zoumana007/mansa-fin2`. Toute évolution future du dossier `docs/launch-readiness/` doit être répliquée et vérifiée par comparaison des blob SHA correspondants.
