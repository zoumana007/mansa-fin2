# MANSA — Roadmap commerciale et readiness par pays

## 1. Objectif

Définir le processus obligatoire avant l'activation d'un pays, d'une devise, d'un produit financier ou d'un canal MANSA. L'ouverture commerciale d'un pays ne doit jamais être déclenchée uniquement parce que l'application sait afficher la langue ou la devise locale.

## 2. Principe de base

Un pays n'est `READY` que si les dimensions suivantes sont validées ensemble :

- juridique et réglementaire ;
- structure contractuelle ;
- partenaire(s) financier(s) et opérateur(s) réellement contractés ;
- safeguarding et settlement ;
- fiscalité/comptabilité ;
- KYC/KYB et conformité ;
- protection des données ;
- fraude et sécurité ;
- monnaie et tarification ;
- langues et contenus ;
- support ;
- opérations terrain ;
- réseau agents/commerçants si applicable ;
- cartes/TPE si applicable ;
- marketing et acquisition ;
- capacité de gestion d'incident ;
- budget et runway ;
- tests terrain ;
- décision formelle Go/No-Go.

Aucun document de ce dossier ne constitue un avis juridique. Les exigences exactes doivent être validées pour chaque juridiction par les responsables compétents et, lorsque nécessaire, un conseil externe.

## 3. Fiche pays obligatoire

Chaque pays doit avoir une fiche versionnée comprenant au minimum :

- nom du pays ;
- code pays ;
- devise(s) prévue(s) ;
- langues de service ;
- entité MANSA responsable ;
- partenaires ciblés ;
- produits envisagés ;
- produits explicitement non lancés ;
- canaux disponibles ;
- population pilote ciblée ;
- ville/région pilote ;
- calendrier indicatif ;
- statut global ;
- principaux blocages ;
- propriétaire de la readiness ;
- date de dernière revue.

Statuts autorisés : `NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `READY`, `WAIVED` uniquement pour les critères explicitement dérogeables.

## 4. Matrice produit × pays

Pour chaque produit, documenter :

| Produit | Statut juridique | Partenaire requis | Flux de fonds validé | Tarification validée | Ops validées | Statut |
|---|---|---|---|---|---|---|
| Wallet | À valider | Oui/Non selon modèle | Oui/Non | Oui/Non | Oui/Non | Statut |
| Carte | À valider | Émetteur/acquéreur | Oui/Non | Oui/Non | Oui/Non | Statut |
| Mobile Money | À valider | Opérateur/agrégateur | Oui/Non | Oui/Non | Oui/Non | Statut |
| Crédit | À valider | Prêteur autorisé | Oui/Non | Oui/Non | Oui/Non | Statut |
| Assurance | À valider | Assureur/intermédiaire | Oui/Non | Oui/Non | Oui/Non | Statut |
| Investissement | À valider | Intermédiaire autorisé | Oui/Non | Oui/Non | Oui/Non | Statut |
| Crypto | À valider | Dépend juridiction | Oui/Non | Oui/Non | Oui/Non | Statut |

Un pays peut être `READY` pour un sous-ensemble de produits seulement. Les autres restent désactivés par défaut.

## 5. Validation juridique et réglementaire

Avant activation :

- identifier l'activité réellement exercée par MANSA ;
- identifier l'entité juridiquement responsable ;
- déterminer si MANSA agit comme fournisseur technologique, agent, distributeur, apporteur, établissement réglementé ou autre rôle ;
- déterminer les licences/agréments/mandats/notifications éventuellement requis ;
- valider les règles KYC/KYB applicables ;
- valider les règles AML/CFT, sanctions, PEP et reporting applicables ;
- valider les exigences de protection des données et transferts transfrontaliers ;
- valider les obligations de réclamation, conservation, transparence tarifaire et information client ;
- valider les règles applicables aux mineurs, successions et comptes gelés si les produits concernés existent.

Toute conclusion doit avoir une preuve datée et un propriétaire.

## 6. Partenaires et dépendances externes

Pour chaque dépendance :

- contrat signé ou statut explicitement non signé ;
- environnement de test disponible ;
- critères d'accès à la production ;
- SLA/SLO contractuels ;
- responsabilités de support ;
- responsabilités financières ;
- processus de règlement ;
- processus de réconciliation ;
- procédures d'incident ;
- procédure de sortie ;
- dépendances réglementaires ;
- solution de secours lorsque réaliste.

Aucun partenaire ne doit être présenté comme disponible en production sans contrat réel et validation opérationnelle.

## 7. Devise, change et prix

Avant lancement :

- confirmer la devise de règlement ;
- confirmer la devise de tenue de compte ;
- confirmer les règles de conversion si plusieurs devises sont utilisées ;
- valider les sources de taux ;
- valider les spreads/frais et taxes ;
- valider les règles d'arrondi ;
- tester les montants minimum/maximum ;
- valider les plafonds par profil KYC ;
- valider les règles de remboursement/reversal dans chaque devise.

## 8. Langues et contenus

- français, bambara ou autres langues doivent être activés selon le pays et les besoins réels ;
- tout contenu financier, sécurité, fraude, support et consentement doit être relu humainement ;
- les traductions sensibles ne doivent pas reposer uniquement sur une génération automatique ;
- les textes réglementaires doivent être approuvés avant publication ;
- les contenus offline/faible réseau doivent rester compréhensibles.

## 9. Support et opérations

Avant ouverture :

- horaires support définis ;
- langues supportées confirmées ;
- escalades fraude/sécurité testées ;
- procédure téléphone/SIM perdu testée ;
- procédure carte perdue testée ;
- remboursement et litiges documentés ;
- procédures agents/commerçants formées ;
- procédures d'incident partenaire testées ;
- responsables d'astreinte connus.

## 10. Réseau agents et commerçants

Si applicable :

- contrats ou conditions validés ;
- identité des points vérifiée ;
- formation terminée ;
- règles cash/float définies ;
- plafond d'exposition défini ;
- processus de suspension/fermeture documenté ;
- sécurité physique évaluée ;
- inspections programmées ;
- signalétique et communication vérifiées.

## 11. Marketing et acquisition

Le plan commercial doit préciser :

- cible pilote ;
- proposition de valeur ;
- budget d'acquisition ;
- canaux autorisés ;
- règles de consentement ;
- règles promotion/parrainage ;
- communication des frais ;
- interdiction des promesses non contractuelles ;
- processus de retrait rapide d'une campagne trompeuse ou obsolète ;
- mesure CAC, activation et rétention.

## 12. Étapes de rollout

### Phase 0 — Préparation

Aucun client externe. Validation documentation, partenaires, procédures et tests.

### Phase 1 — Pilote interne/fermé

Population très limitée, plafonds conservateurs, supervision renforcée.

### Phase 2 — Pilote terrain

Utilisateurs externes limités, zones et produits contrôlés, monitoring quotidien.

### Phase 3 — Lancement contrôlé

Augmentation graduelle des volumes et cohortes selon KPIs/KRIs.

### Phase 4 — Scale

Extension uniquement après stabilité prouvée et nouvelle décision Go/No-Go.

## 13. Critères de blocage

Exemples de `BLOCKED` :

- responsabilité réglementaire non clarifiée ;
- partenaire critique non contracté ;
- flux de fonds non validé ;
- safeguarding non défini ;
- écarts de réconciliation matériels ;
- incident sécurité critique non remédié ;
- support incapable de gérer les urgences ;
- tests terrain critiques échoués ;
- budget insuffisant pour le pilote ;
- fraude non maîtrisée ;
- documents clients non approuvés.

## 14. RACI minimal

- Direction : décision Go/No-Go.
- Legal/Compliance : cadre réglementaire et conformité.
- Finance : flux de fonds, safeguarding, fiscalité, unit economics.
- Partnerships : contrats et dépendances externes.
- Ops : exécution terrain.
- Risk : fraude et limites.
- Security : cybersécurité et incidents.
- Support : capacité client.
- Product : périmètre fonctionnel et rollout.
- Marketing : acquisition et communications.

## 15. Preuves attendues

- fiche pays signée ;
- matrice produit × pays ;
- avis/validation juridique ;
- contrats partenaires ;
- schéma de flux de fonds ;
- plan de réconciliation ;
- grille tarifaire ;
- politique de plafonds ;
- contenus validés ;
- plan support ;
- rapport de tests terrain ;
- tableau KPI/KRI ;
- budget du pilote ;
- compte rendu Go/No-Go.

## 16. Critères READY

Un pays est `READY` uniquement lorsque :

- tous les domaines critiques ont une preuve ;
- aucun blocage réglementaire, financier, sécurité ou opérationnel n'est ouvert ;
- les partenaires requis sont réellement disponibles ;
- les procédures terrain ont été testées ;
- les limites de lancement sont configurées dans la gouvernance ;
- le budget et le support sont disponibles ;
- la décision Go/No-Go a été formellement approuvée.

## 17. Checklist opérationnelle

- [ ] Fiche pays créée
- [ ] Matrice produit × pays complétée
- [ ] Cadre réglementaire validé
- [ ] Partenaires critiques validés
- [ ] Flux de fonds validés
- [ ] Safeguarding validé
- [ ] Réconciliation testée
- [ ] Devise et tarification validées
- [ ] Fiscalité validée
- [ ] KYC/KYB et conformité validés
- [ ] Langues et contenus relus
- [ ] Support prêt
- [ ] Agents/commerçants prêts si applicable
- [ ] Tests terrain réussis
- [ ] KPIs/KRIs sous seuil
- [ ] Budget pilote disponible
- [ ] Plan de crise testé
- [ ] Go/No-Go signé
