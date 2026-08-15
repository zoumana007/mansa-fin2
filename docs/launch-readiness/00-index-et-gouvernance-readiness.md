# MANSA — Launch Readiness : index, gouvernance et règles de preuve

## Statut
Document opérationnel de préparation au lancement. Il ne constitue ni un avis juridique, ni une preuve d’agrément, ni une confirmation de contrat partenaire. Toute exigence réglementaire doit être validée pour la juridiction concernée par les responsables MANSA et les conseils compétents.

## 1. Objectif
Cette section `docs/launch-readiness/` transforme les cahiers des charges produit et techniques en conditions vérifiables de lancement réel. Un produit peut être techniquement prêt sans être autorisé, contracté, financé, opéré ou supporté. Aucun pays, canal ou produit ne doit être déclaré `READY` sur la seule base du code ou d’une maquette.

## 2. Périmètre de readiness
Le dispositif couvre : réglementation et licences, partenaires et contrats, safeguarding/trésorerie, comptabilité/fiscalité, gouvernance, conformité opérationnelle, assurances, staffing, réseau agents, cartes/TPE/logistique, support, marque/UX/contenus, pilote et go-live, acquisition/marketing, formation, tests terrain, crise, audits externes, KPIs/KRIs, readiness par pays et plan financier 12/24/36 mois.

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
- `Legal/Regulatory` : qualification réglementaire et autorisations ;
- `Compliance/MLRO` : AML/CFT, sanctions, PEP, obligations de déclaration ;
- `Risk` : risques opérationnels, fraude, contrepartie, liquidité ;
- `Finance/Treasury` : safeguarding, settlement, liquidité, clôtures ;
- `Security` : cyber, accès, incidents, pentest ;
- `Operations` : agents, cartes/TPE, procédures terrain ;
- `Support` : service client, escalades, réclamations ;
- `Product/Engineering` : conformité fonctionnelle et contrôles techniques ;
- `Partner Management` : due diligence et SLA partenaires ;
- `Country Lead` : readiness locale et preuves pays.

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
9. décision go/no-go formalisée.

Un seul blocage légal, safeguarding, sécurité critique, capacité de rapprochement ou impossibilité de rembourser/servir le client impose `NO-GO`.

## 7. Dérogations
Une dérogation doit préciser : exigence, raison, risque résiduel, mesure compensatoire, périmètre, date d’expiration et approbateurs. Les dérogations permanentes sont interdites. Elles sont revues avant chaque extension de pays, produit ou volume.

## 8. Cadence de revue
- pilote : revue hebdomadaire des blockers et risques critiques ;
- pré-lancement : comité go/no-go dédié ;
- après lancement : revue mensuelle minimum, plus fréquente en cas d’incident ;
- changement majeur : nouvelle revue avant activation d’un pays, partenaire ou produit réglementé.

## 9. Structure documentaire cible
La série doit contenir au minimum :
`01-reglementation-et-readiness-pays.md`, `02-partenaires-contrats-et-sla.md`, `03-safeguarding-tresorerie-settlement.md`, `04-comptabilite-fiscalite-audit.md`, `05-gouvernance-conformite-et-assurances.md`, `06-organisation-staffing-et-separation-des-taches.md`, `07-reseau-agents-operations-terrain.md`, `08-cartes-tpe-logistique.md`, `09-support-client-et-reclamations.md`, `10-marque-ux-contenus-et-accessibilite.md`, `11-pilote-go-live-et-rollout.md`, `12-acquisition-marketing-et-consentements.md`, `13-formation-documentation-et-certification.md`, `14-tests-terrain-resilience-et-crise.md`, `15-audits-externes-et-remediations.md`, `16-kpis-kris-et-seuils.md`, `17-roadmap-readiness-par-pays.md`, `18-plan-financier-12-24-36-mois.md`, `19-matrice-couverture-readiness.md`, `20-master-launch-checklist.md`.

## 10. Critères d’acceptation
- la structure `launch-readiness` est séparée des specs produit ;
- aucune disponibilité partenaire, licence ou autorisation n’est affirmée sans preuve ;
- chaque exigence peut être rattachée à un owner, un statut et une preuve ;
- le go/no-go peut être décidé sans dépendre d’informations orales ;
- les mêmes règles s’appliquent dans chaque dépôt MANSA.

## 11. Checklist opérationnelle
- [ ] Nommer les responsables de chaque domaine de readiness.
- [ ] Créer le registre des preuves hors dépôt public.
- [ ] Définir les approbateurs go/no-go.
- [ ] Ouvrir la matrice des blockers.
- [ ] Définir la fréquence de revue.
- [ ] Interdire `READY` sans preuve.
- [ ] Documenter toute dérogation et son expiration.
- [ ] Réévaluer avant chaque nouveau pays, partenaire ou produit.