# MANSA — Contrôles transversaux d’entreprise avant lancement

## 1. Objectif

Ce document complète la readiness MANSA avec les contrôles non-code qui traversent plusieurs domaines et qui ne doivent pas rester implicites : risques tiers, achats, propriété intellectuelle, données transfrontalières, gouvernance IA, sécurité physique, intégrité RH et mécanismes d’alerte interne.

Il ne constitue ni un avis juridique, ni une confirmation de conformité. Chaque exigence doit être adaptée au pays, au produit, au statut juridique réel de MANSA et aux contrats effectivement signés.

## 2. Périmètre

Le périmètre couvre :

- gouvernance des prestataires et sous-traitants critiques ;
- risque de concentration et plans de sortie ;
- achats et engagements financiers ;
- propriété intellectuelle, marques, noms de domaine et licences logicielles ;
- localisation, transfert et accès transfrontaliers aux données ;
- gouvernance des modèles IA et automatisations décisionnelles ;
- sécurité physique des bureaux, équipements, cartes, TPE et supports sensibles ;
- screening et intégrité des employés occupant des fonctions sensibles lorsque juridiquement autorisé ;
- lanceurs d’alerte, conflits d’intérêts, cadeaux et avantages ;
- gestion documentaire et conservation des preuves de readiness.

## 3. Gouvernance des tiers et sous-traitants

Chaque tiers critique doit disposer d’une fiche de risque comprenant : service rendu, données accessibles, flux financiers concernés, dépendances techniques, juridictions, sous-traitants, SLA, incidents connus, droit d’audit lorsque négocié, continuité, réversibilité, durée contractuelle et propriétaire interne.

Les tiers critiques incluent notamment banque/EME, Mobile Money, KYC/KYB, cartes/acquiring, cloud, communication, sécurité, support externalisé, assurance, crédit, investissement, téléphonie et tout prestataire ayant accès à des données ou opérations sensibles.

Une concentration excessive chez un seul fournisseur doit être explicitement acceptée ou accompagnée d’un plan de réduction, de continuité ou de sortie.

### Preuves attendues

- registre des tiers critiques ;
- classification de criticité ;
- due diligence initiale et périodique ;
- cartographie des sous-traitants ;
- plan de sortie/réversibilité ;
- test de continuité pour les tiers essentiels ;
- approbation du risque résiduel.

## 4. Achats et engagements financiers

MANSA doit définir des seuils d’engagement et d’approbation séparant demandeur, approbateur et payeur lorsque pertinent. Les dépenses critiques doivent être traçables et reliées à un budget approuvé.

Les achats sensibles incluent : cartes, TPE, lecteurs, équipements réseau, prestations de sécurité, services cloud, KYC, marketing majeur, consultants réglementaires et contrats ayant un impact sur les fonds clients ou la production.

### Contrôles minimaux

- seuils de validation ;
- comparaison fournisseur lorsque pertinent ;
- vérification conflit d’intérêts ;
- bon de commande/contrat ;
- réception vérifiée ;
- rapprochement facture/commande/réception ;
- séparation demandeur/approbateur/paiement ;
- inventaire pour les actifs physiques.

## 5. Propriété intellectuelle, marque et licences

Avant lancement, MANSA doit confirmer qu’elle dispose des droits nécessaires sur :

- nom commercial et marques utilisées ;
- noms de domaine ;
- logos, illustrations, vidéos, musiques et contenus ;
- code développé par salariés, freelances ou prestataires ;
- polices, bibliothèques, SDK et composants tiers ;
- jeux de données et contenus utilisés par l’IA.

Aucune licence ou cession ne doit être considérée acquise sans document vérifiable.

### Preuves attendues

- registre IP ;
- contrats de cession/licence ;
- inventaire open source et obligations associées ;
- vérification des noms de domaine et marques ;
- procédure de retrait d’un contenu litigieux.

## 6. Données transfrontalières et localisation

Pour chaque pays, MANSA doit documenter où sont hébergées les données, quels prestataires y accèdent, depuis quelles juridictions, quelles catégories de données sont concernées et quelles bases juridiques/garanties sont requises.

Le statut `READY` exige que les restrictions de localisation, transfert international, sous-traitance et accès distant aient été analysées pour la juridiction concernée.

### Artefacts

- cartographie des flux de données ;
- registre des pays d’hébergement et d’accès ;
- clauses contractuelles applicables ;
- analyse juridique pays ;
- mécanisme de suspension d’un transfert non conforme ;
- règles de conservation et suppression.

## 7. Gouvernance IA et automatisations

Toute IA utilisée pour fraude, risque, support, recommandations, transcription, traduction, Jini ou décisions pouvant affecter un client doit être inventoriée et classée par niveau de risque.

Pour les usages à impact élevé, MANSA doit prévoir :

- propriétaire métier ;
- finalité documentée ;
- données utilisées ;
- validation avant production ;
- métriques qualité et dérive ;
- tests de biais/erreur pertinents ;
- possibilité d’escalade humaine ;
- journalisation des décisions importantes ;
- procédure de désactivation ;
- revue périodique ;
- information client lorsque requise.

Une IA ne doit jamais être présentée comme remplaçant une décision légalement réservée à un humain ou à une entité réglementée sans validation juridique explicite.

## 8. Sécurité physique et actifs sensibles

Les bureaux, stocks de cartes, TPE, lecteurs, documents papier, supports de sauvegarde et équipements d’administration doivent disposer de contrôles proportionnés au risque.

Contrôles possibles selon contexte : accès restreint, registre visiteurs, zones sensibles, inventaire, scellés, coffre ou armoire sécurisée, double contrôle pour stocks critiques, procédure perte/vol, destruction sécurisée et remontée d’incident.

Les exigences exactes doivent être adaptées aux locaux et aux partenaires réels.

## 9. Intégrité RH et fonctions sensibles

Pour les fonctions Finance, Compliance, Risk, Security, support privilégié, opérations de caisse et administration, MANSA doit prévoir des contrôles d’intégrité adaptés au droit local : références, conflits d’intérêts, confidentialité, formation, accès minimum nécessaire et revue lors des changements de poste.

Aucun screening ne doit être réalisé en dehors de ce qui est légalement autorisé et proportionné.

Le départ d’un employé sensible doit déclencher : révocation des accès, restitution du matériel, rotation des secrets partagés si nécessaire, transfert des dossiers et conservation des preuves d’offboarding.

## 10. Lanceurs d’alerte, conflits d’intérêts, cadeaux et avantages

MANSA doit disposer d’un canal permettant aux employés et, si pertinent, partenaires de signaler de bonne foi fraude interne, corruption, harcèlement, conflit d’intérêts, falsification ou contournement de contrôle.

Le processus doit définir confidentialité, non-représailles selon droit applicable, triage, enquête, indépendance de traitement, conservation des preuves et escalade au niveau approprié.

Une politique doit aussi encadrer cadeaux, invitations, avantages, commissions cachées et relations personnelles pouvant influencer la sélection d’un partenaire, agent ou fournisseur.

## 11. Gestion documentaire et preuve de readiness

Les preuves de readiness ne doivent pas être éparpillées dans des messageries personnelles. MANSA doit utiliser un registre sécurisé avec : identifiant, type de preuve, propriétaire, approbateur, date, version, juridiction, produit, durée de validité, classification, lien sécurisé et prochaine revue.

Les secrets, documents d’identité et contrats confidentiels ne sont pas stockés dans ce dépôt public ; le dépôt ne contient que les exigences et références non sensibles.

## 12. RACI de référence

| Domaine | Responsable | Approbateur | Consultés |
|---|---|---|---|
| Tiers critiques | Partner Management/Risk | Direction | Legal, Security, Finance, Ops |
| Achats | Finance/Ops | Direction selon seuil | Legal, Security, métier |
| IP et marque | Legal/Brand | Direction | Product, Marketing |
| Données transfrontalières | Privacy/Legal | Direction | Security, Engineering, Country Lead |
| IA | Product/Risk | Direction | Legal, Compliance, Security, Data |
| Sécurité physique | Ops/Security | Direction | Finance, HR |
| Intégrité RH | HR/Compliance | Direction | Legal, Security |
| Lanceurs d’alerte | Compliance | Direction/Board selon gravité | Legal, HR, Audit |
| Registre de preuves | PMO/Compliance | Direction | Tous owners readiness |

## 13. Risques principaux

- dépendance à un tiers sans plan de sortie ;
- sous-traitant inconnu accédant à des données sensibles ;
- dépense ou contrat non autorisé ;
- litige de marque ou de propriété du code ;
- transfert de données non validé ;
- décision IA non explicable ou incontrôlée ;
- vol de matériel ou stock sensible ;
- fraude interne ;
- conflit d’intérêts non déclaré ;
- impossibilité de prouver une décision de readiness.

## 14. Critères `READY`

Le domaine peut être marqué `READY` uniquement si :

- les tiers critiques sont inventoriés et classés ;
- les dépendances sans réversibilité sont connues et acceptées ;
- les règles d’achat et de délégation sont actives ;
- les droits IP essentiels sont vérifiés ;
- les flux de données transfrontaliers sont cartographiés et validés ;
- les usages IA à risque sont inventoriés et gouvernés ;
- les actifs physiques sensibles disposent de contrôles adaptés ;
- les fonctions sensibles ont un onboarding/offboarding formalisé ;
- le mécanisme d’alerte interne est opérationnel ;
- les preuves de readiness disposent d’un registre sécurisé.

## 15. Checklist opérationnelle

- [ ] Inventorier tous les tiers critiques et leurs sous-traitants.
- [ ] Évaluer concentration, continuité et réversibilité.
- [ ] Approuver les seuils d’achat et délégations.
- [ ] Vérifier les droits sur marque, domaines, code et contenus.
- [ ] Tenir un inventaire des licences logicielles et données.
- [ ] Cartographier hébergement et accès transfrontaliers.
- [ ] Faire valider les transferts par juridiction.
- [ ] Inventorier et classifier les usages IA.
- [ ] Définir revue humaine et kill-switch pour usages IA sensibles.
- [ ] Protéger physiquement stocks et équipements sensibles.
- [ ] Formaliser onboarding/offboarding des fonctions sensibles.
- [ ] Déployer canal d’alerte et procédure d’enquête.
- [ ] Déclarer et gérer conflits d’intérêts/cadeaux.
- [ ] Centraliser les preuves de readiness hors dépôt public.
- [ ] Revoir ces contrôles avant chaque nouveau pays ou partenaire critique.
