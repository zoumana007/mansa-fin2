# MANSA — Cadre réglementaire et readiness par pays

## 1. Objectif
Empêcher l’activation d’un produit ou d’un flux financier dans une juridiction tant que son statut juridique, ses responsabilités et ses dépendances réglementées ne sont pas démontrés. Ce document est une grille de travail à faire valider localement ; il ne préjuge d’aucun agrément détenu par MANSA.

## 2. Unité de décision
La readiness réglementaire est évaluée par quadruplet `pays × produit × canal × rôle juridique`. Exemples de produits : wallet/paiement, carte, transfert, cash-in/out agent, crédit, assurance, investissement, crypto, change, collecte publique, services État. Exemples de rôles : fournisseur logiciel, distributeur, agent, apporteur, opérateur technique, établissement réglementé, sous-traitant.

## 3. Registre des activités
Chaque activité doit être classée :
- `ALLOWED` : autorisée dans le rôle prévu sous conditions documentées ;
- `CONDITIONAL` : autorisée uniquement après contrat, notification, enregistrement, agrément partenaire ou autre condition ;
- `PROHIBITED` : non activable dans la configuration étudiée ;
- `UNKNOWN` : analyse incomplète, donc blocante.

Champs minimum : pays, autorité(s) concernée(s), activité, rôle MANSA, entité porteuse, partenaire réglementé, base juridique/référence, conditions, restrictions clientèle/volume, exigences fonds clients, reporting, KYC/KYB, AML/CFT, sanctions, protection consommateur, données personnelles, fiscalité, publicité, outsourcing, date d’analyse, conseil/owner et prochaine revue.

## 4. Matrice d’activation produit
Avant activation, vérifier :
1. qualification de l’activité ;
2. entité juridique responsable ;
3. licence/agrément/enregistrement requis ou exemption documentée ;
4. partenaire réglementé requis et contrat signé ;
5. règles de détention des fonds et settlement ;
6. KYC/KYB et limites ;
7. AML/CFT, sanctions/PEP et déclaration d’opérations ;
8. transparence tarifaire, reçus, réclamations, remboursements ;
9. conservation et localisation éventuelle des données ;
10. obligations de reporting/audit ;
11. restrictions marketing, crédit, investissement ou crypto ;
12. plan de sortie et traitement des clients en cas d’arrêt.

Toute ligne non résolue critique = `BLOCKED`.

## 5. Responsabilités MANSA vs partenaire
Pour chaque flux, produire un `Responsibility Schedule` distinguant clairement : onboarding, KYC décisionnel, émission de monnaie/compte, conservation des fonds, exécution paiement, screening, monitoring, reporting réglementaire, gestion fraude, chargeback, réclamations, remboursement, données, support, continuité, incident et clôture. L’interface utilisateur ne doit jamais laisser croire que MANSA est l’émetteur ou le dépositaire si juridiquement le rôle appartient au partenaire.

## 6. Changement réglementaire
Tenir un registre des changements avec source, date d’entrée en vigueur, produits affectés, owner, analyse d’impact, actions, deadline et décision. Une revue est obligatoire avant chaque nouvelle juridiction et après tout changement majeur de modèle commercial ou partenaire.

## 7. Protection client
Valider localement : information précontractuelle, tarifs, consentements, droit de réclamation, délais de réponse, remboursement, preuve de transaction, traitement des mineurs, décès/succession, comptes dormants, gel/restriction, marketing, langue et accessibilité. Les règles de succession restent juridictionnelles et ne doivent jamais être remplacées par un simple “bénéficiaire” applicatif.

## 8. Données et outsourcing
Cartographier les données, sous-traitants, transferts transfrontaliers, durées de conservation, droits des personnes, incidents, chiffrement, accès administrateur et localisation des traitements si exigée. Tout prestataire critique doit être intégré au registre d’outsourcing et à la stratégie de sortie.

## 9. Preuves attendues
- analyse juridique datée par pays/produit ;
- matrice des activités et responsabilités ;
- copie/identifiant interne sécurisé des autorisations ou exemptions applicables ;
- contrats partenaires requis ;
- politiques AML/KYC/consommateur/données adaptées ;
- procédure de reporting ;
- procès-verbal de validation du Country Launch Committee.

Aucune preuve sensible n’est stockée dans ce dépôt public ; seul son identifiant de registre peut être référencé.

## 10. RACI
- Legal/Regulatory : `R` analyse et maintien ;
- Compliance : `R` contrôles AML/CFT et obligations continues ;
- Country Lead : `A` dossier pays complet ;
- Product/Engineering : `C` traduction en contrôles/feature flags ;
- Finance/Treasury : `C` fonds/settlement ;
- Direction : `A` go/no-go final.

## 11. Risques majeurs
Activité réglementée sans droit, mauvaise représentation du rôle MANSA, fonds clients mal protégés, KYC insuffisant, transfert de données illicite, marketing non conforme, dépendance à un partenaire non contracté, lancement avant autorisation, changement réglementaire non détecté.

## 12. Critères READY
Un pays/produit n’est `READY` que si : qualification achevée ; rôle juridique explicite ; autorisations/partenaires requis vérifiés ; contrôles opérationnels en place ; documents client cohérents ; obligations de reporting attribuées ; blockers critiques fermés ; preuve de validation datée.

## 13. Checklist opérationnelle
- [ ] Ouvrir une fiche par pays × produit.
- [ ] Classer chaque activité `ALLOWED/CONDITIONAL/PROHIBITED/UNKNOWN`.
- [ ] Nommer l’entité et le rôle juridique réels.
- [ ] Vérifier autorisations/exemptions/notifications nécessaires.
- [ ] Affecter chaque obligation MANSA ou partenaire.
- [ ] Vérifier safeguarding, KYC, AML/CFT, données et protection client.
- [ ] Aligner CGU, tarifs et communications.
- [ ] Configurer les feature flags de blocage géographique/produit.
- [ ] Archiver les preuves hors dépôt public.
- [ ] Faire signer le go/no-go réglementaire.