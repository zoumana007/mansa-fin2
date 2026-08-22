# MANSA — Launch Readiness : index, gouvernance et règles de preuve

## Statut
Document opérationnel de préparation au lancement. Il ne constitue ni un avis juridique, ni une preuve d’agrément, ni une confirmation de contrat partenaire. Toute exigence réglementaire doit être validée pour la juridiction concernée par les responsables MANSA et les conseils compétents.

## 1. Objectif
Cette section `docs/launch-readiness/` transforme les cahiers des charges produit et techniques en conditions vérifiables de lancement réel. Un produit peut être techniquement prêt sans être autorisé, contracté, financé, opéré ou supporté. Aucun pays, canal ou produit ne doit être déclaré `READY` sur la seule base du code ou d’une maquette.

## 2. Périmètre de readiness
Le dispositif couvre : réglementation et licences, partenaires et contrats, safeguarding/trésorerie, comptabilité/fiscalité, gouvernance, conformité opérationnelle, assurances, staffing, réseau agents, cartes/TPE/logistique, support, marque/UX/contenus, pilote et go-live, acquisition/marketing, formation, tests terrain, crise, audits externes, KPIs/KRIs, readiness par pays, plan financier 12/24/36 mois, ainsi que les contrôles transversaux d’entreprise : tiers critiques, achats, propriété intellectuelle, données transfrontalières, gouvernance IA, sécurité physique, intégrité RH, éthique et registre de preuves.

## 3. Statuts normalisés
Chaque exigence porte un statut unique :
- `NOT_STARTED` : aucun travail probant commencé ;
- `IN_PROGRESS` : travail engagé mais preuve incomplète ;
- `BLOCKED` : dépendance externe ou décision empêche l’avancement ;
- `READY` : critères remplis et preuves vérifiées ;
- `WAIVED` : dérogation explicite, limitée, motivée, datée et approuvée ; une dérogation ne peut jamais contourner une obligation légale ou contractuelle.

## 4. Règle de preuve
`READY` exige un artefact vérifiable. Exemples : avis juridique daté, contrat signé, procès-verbal de comité, rapport de pentest avec remédiations, attestation d’assurance, preuve de formation, rapprochement signé, rapport de test terrain, budget approuvé, runbook exercé, SLA contractualisé. Une phrase dans un cahier des charges n’est pas une preuve de readiness.

Chaque preuve doit inclure : propriétaire, date, juridiction, périmètre produit, version, période de validité, emplacement sécurisé, approbateur et prochaine date de revue. Les secrets, clés, documents d’identité et données sensibles ne sont jamais stockés dans ce dépôt public.

## 5. Gouvernance et RACI
Rôles de référence, à adapter à l’organisation réelle :
- `Board/Direction` : responsabilité finale et décision go/no-go ;
- `Legal/Regulatory` : qualification réglementaire, autorisations, IP et transferts juridiques ;
- `Compliance/MLRO` : AML/CFT, sanctions, PEP, obligations de déclaration, éthique et alertes internes ;
- `Risk` : risques opérationnels, fraude, contrepartie, liquidité, tiers et IA à risque ;
- `Finance/Treasury` : safeguarding, settlement, liquidité, clôtures, achats et budgets ;
- `Security` : cyber, accès, incidents, pentest et sécurité physique ;
- `Operations` : agents, cartes/TPE, procédures terrain et actifs physiques ;
- `Support` : service client, escalades, réclamations ;
- `Product/Engineering` : conformité fonctionnelle, contrôles techniques et inventaire IA ;
- `Partner Management` : due diligence, concentration, SLA et plans de sortie partenaires ;
- `Country Lead` : readiness locale et preuves pays ;
- `PMO/Compliance` : registre de preuves et coordination de la checklist maître.

Une même personne peut cumuler des rôles au démarrage seulement si le conflit de responsabilités est documenté et si les opérations sensibles conservent une séparation maker-checker adaptée au risque.

## 6. Hiérarchie de décision go/no-go
Un lancement public exige au minimum :
1. produit techniquement déployable et contrôlé ;
2. qualification réglementaire validée pour le pays ;
3. contrats critiques signés et activables ;
4. safeguarding/settlement et réconciliation testés ;
5. conformité, sécurité, support et procédures d’incident opérationnels ;
6. modèle économique et liquidité compatibles avec le volume pilote ;
7. tests terrain réussis ;
8. risques critiques sans remédiation fermée ou explicitement acceptée ;
9. tiers critiques, transferts de données et usages IA sensibles gouvernés ;
10. décision go/no-go formalisée.

Un seul blocage légal, safeguarding, sécurité critique, capacité de rapprochement, transfert de données non autorisé, tiers financier non maîtrisé ou impossibilité de rembourser/servir le client impose `NO-GO`.

## 7. Dérogations
Une dérogation doit préciser : exigence, raison, risque résiduel, mesure compensatoire, périmètre, date d’expiration et approbateurs. Les dérogations permanentes sont interdites. Elles sont revues avant chaque extension de pays, produit ou volume.

## 8. Cadence de revue
- pilote : revue hebdomadaire des blockers et risques critiques ;
- pré-lancement : comité go/no-go dédié ;
- après lancement : revue mensuelle minimum, plus fréquente en cas d’incident ;
- changement majeur : nouvelle revue avant activation d’un pays, partenaire ou produit réglementé.

## 9. Structure documentaire actuelle

La série `docs/launch-readiness/` est organisée ainsi :

- `00-index-et-gouvernance-readiness.md` — règles communes de preuve, statuts et gouvernance ;
- `01-reglementation-et-readiness-pays.md` — qualification réglementaire et matrice pays ;
- `02-partenaires-contrats-et-sla.md` — partenaires, contrats, SLA, failover et sortie ;
- `03-safeguarding-tresorerie-settlement.md` — fonds clients, liquidité, settlement et rapprochement ;
- `04-comptabilite-fiscalite-et-audit-financier.md` — comptabilité légale, fiscalité, clôture et audit financier ;
- `05-gouvernance-conformite-et-controles.md` — gouvernance, AML/CFT, KYC/KYB, sanctions/PEP et contrôles ;
- `06-assurances-organisation-et-staffing.md` — assurances, staffing, séparation des responsabilités et astreintes ;
- `07-reseau-agents-cartes-et-tpe.md` — agents, cash/float, cartes, TPE, inventaire et maintenance ;
- `08-support-client-marque-ux-et-contenus.md` — support, réclamations, marque, UX, accessibilité et contenus ;
- `09-pilote-lancement-marketing-et-formation.md` — pilote, rollout, marketing, acquisition et formation ;
- `10-tests-terrain-crise-et-audits-externes.md` — résilience terrain, gestion de crise et audits externes ;
- `11-kpis-kris-et-pilotage-lancement.md` — KPIs/KRIs, seuils, alertes et pilotage Go/No-Go ;
- `12-roadmap-commerciale-et-readiness-par-pays.md` — activation pays, produits, partenaires, langues et opérations locales ;
- `13-plan-financier-12-24-36-mois.md` — budget, unit economics, scénarios, cash flow et runway ;
- `14-master-launch-readiness-checklist.md` — matrice consolidée, preuves, propriétaires, dérogations et décision finale ;
- `15-controles-transversaux-entreprise.md` — tiers critiques, achats, IP, transferts de données, IA, sécurité physique, intégrité RH, éthique et registre de preuves.

La checklist `14` fait office de matrice finale de couverture et intègre les contrôles complémentaires du document `15`.

## 10. Critères d’acceptation
- la structure `launch-readiness` est séparée des specs produit ;
- aucune disponibilité partenaire, licence ou autorisation n’est affirmée sans preuve ;
- chaque exigence peut être rattachée à un owner, un statut et une preuve ;
- le go/no-go peut être décidé sans dépendre d’informations orales ;
- les mêmes règles s’appliquent dans chaque dépôt MANSA ;
- la checklist maître référence les domaines critiques et leurs preuves ;
- les contrôles transversaux d’entreprise sont explicitement couverts ;
- les deux dépôts conservent des contenus identiques pour cette section.

## 11. Checklist opérationnelle
- [ ] Nommer les responsables de chaque domaine de readiness.
- [ ] Créer le registre des preuves hors dépôt public.
- [ ] Définir les approbateurs go/no-go.
- [ ] Ouvrir la matrice des blockers.
- [ ] Définir la fréquence de revue.
- [ ] Interdire `READY` sans preuve.
- [ ] Documenter toute dérogation et son expiration.
- [ ] Réévaluer avant chaque nouveau pays, partenaire ou produit.
- [ ] Maintenir la checklist maître à jour.
- [ ] Revoir les tiers critiques, transferts de données et usages IA sensibles.
- [ ] Vérifier la synchronisation des deux dépôts avant toute revue finale.