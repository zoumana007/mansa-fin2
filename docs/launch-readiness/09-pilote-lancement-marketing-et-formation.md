# MANSA — Pilote, lancement progressif, acquisition et formation

## 1. Objectif
Définir les conditions non techniques nécessaires pour passer d’un produit prêt en interne à un service réellement lancé, contrôlé et mesurable. Ce document couvre le pilote, le go/no-go, le déploiement progressif, l’acquisition, la communication et la formation. Il ne vaut ni autorisation réglementaire ni engagement partenaire.

## 2. Principes de lancement
- Aucun pays, produit, canal ou segment ne passe en production publique sans dossier de readiness approuvé.
- Le lancement est progressif : employés/amis internes autorisés si conforme, pilote fermé, cohorte limitée, extension géographique, montée en charge.
- Chaque phase possède des plafonds de volume, limites utilisateurs, produits autorisés, partenaires activés et mécanisme de rollback.
- Un kill-switch métier et opérationnel doit permettre de suspendre un produit, partenaire, pays, agent ou canal sans supprimer les données ni l’historique financier.
- Les critères de passage sont fondés sur des preuves et non sur une date commerciale.

## 3. Phases proposées
### Phase 0 — préparation interne
Préconditions : contrats indispensables signés, responsabilités claires, support formé, procédures fraude et incident disponibles, réconciliation testée, checklist réglementaire validée, politique de communication approuvée.

### Phase 1 — pilote fermé
Population limitée et identifiée. Produits à faible risque uniquement. Limites transactionnelles conservatrices. Support renforcé. Revue quotidienne des incidents, rapprochements, fraude, liquidité agents et retours utilisateurs.

### Phase 2 — pilote terrain
Déploiement dans une zone définie avec commerçants/agents sélectionnés. Suivi des usages réels en réseau faible, cash/float, support, fraude, échecs partenaires, conformité et compréhension des parcours.

### Phase 3 — lancement contrôlé
Ouverture à une population plus large avec plafonds de croissance et seuils d’arrêt. Toute expansion géographique ou fonctionnelle nécessite une mini-revue readiness.

### Phase 4 — scale
Montée en charge uniquement si les KPIs/KRIs, la trésorerie, les partenaires, la conformité, le support et la résilience restent sous les seuils approuvés.

## 4. Go/No-Go
Le comité de lancement examine au minimum :
- juridique/réglementaire par pays et produit ;
- partenaires critiques et SLA ;
- fonds clients, settlement et réconciliation ;
- sécurité, fraude, conformité, sanctions/PEP ;
- support, incident, crise et communication ;
- staffing, astreintes et séparation des rôles ;
- liquidité agents/commerçants ;
- cartes/TPE/logistique si activés ;
- qualité des contenus et traductions ;
- résultats des tests terrain et audits ;
- KPIs/KRIs et plan financier.

Décisions possibles : GO, GO LIMITÉ, NO-GO, WAIVER exceptionnel. Un waiver doit être documenté, limité dans le temps, approuvé par les fonctions concernées et ne peut couvrir une interdiction réglementaire.

## 5. Rollback et arrêt d’urgence
Définir avant lancement : propriétaire du kill-switch, niveaux d’autorité, ordre de suspension, messages clients, traitement des transactions en cours, conservation de l’historique, réconciliation post-arrêt, reprise contrôlée et post-mortem.

## 6. Acquisition et marketing
### 6.1 Cibles
Clients particuliers, commerçants, agents, entreprises, administrations et partenaires sont traités comme segments distincts avec parcours, messages, budgets et obligations propres.

### 6.2 Canaux
Terrain, commerçants pilotes, agents, ambassadeurs, parrainage si autorisé, réseaux sociaux, partenariats institutionnels, contenu éducatif et campagnes digitales. Aucun canal n’est activé si son usage est incompatible avec les règles locales de prospection, consentement ou protection des données.

### 6.3 Contrôles marketing
- consentement traçable lorsque requis ;
- opt-out simple ;
- séparation marketing vs notifications essentielles ;
- aucune promesse de rendement, protection, licence ou disponibilité partenaire non démontrée ;
- revue Compliance/Legal des campagnes sensibles ;
- règles anti-abus pour parrainage et incentives ;
- budget, CAC, conversion, rétention et ROI suivis par cohorte.

## 7. Formation et documentation
Créer des parcours de formation séparés pour :
- clients : sécurité, PIN, fraude, contestation, limites, frais, réseau faible ;
- commerçants : encaissement, remboursement, fraude, règlement, TPE, support ;
- agents : KYC, cash/float, sécurité, fraude, limites, escalade, clôture ;
- entreprises/administrations : rôles, approbations, reporting, support ;
- employés MANSA : confidentialité, AML/CFT, sécurité, incident, fraude, conflits d’intérêts ;
- support : scripts, escalades, urgences, protection des données.

Toute formation critique doit comporter une preuve de complétion et, si pertinent, une évaluation/certification interne avec date d’expiration ou recyclage.

## 8. Artefacts attendus
- Launch Plan versionné ;
- matrice pays/phase/produit/canal ;
- registre des cohortes pilotes ;
- liste des commerçants/agents pilotes et statut de formation ;
- procès-verbal Go/No-Go ;
- plan rollback/kill-switch ;
- calendrier de communication ;
- budget acquisition ;
- playbooks de formation ;
- preuves de complétion ;
- dashboard pilote et journal des décisions.

## 9. RACI indicatif
- Accountable : direction générale / sponsor lancement.
- Responsible : Operations + Product/Program Management.
- Consulted : Legal, Compliance, Risk, Security, Finance, Support, Partner Management, Marketing.
- Informed : équipes commerciales, agents, partenaires concernés et parties autorisées.

## 10. Critères READY
READY uniquement si : prérequis réglementaires/partenaires satisfaits, support opérationnel, formation critique terminée, rollback testé, seuils KPIs/KRIs définis, budget approuvé, responsabilités nommées, preuves centralisées et Go/No-Go signé.

## 11. Checklist opérationnelle
- [ ] périmètre pilote documenté
- [ ] population et limites approuvées
- [ ] partenaires nécessaires contractuellement prêts
- [ ] support et astreinte prêts
- [ ] agents/commerçants pilotes formés
- [ ] contenus FR/Bambara relus humainement
- [ ] politique marketing/consentement validée
- [ ] rollback et kill-switch testés
- [ ] KPIs/KRIs et seuils d’arrêt définis
- [ ] réunion Go/No-Go tenue et preuve archivée
