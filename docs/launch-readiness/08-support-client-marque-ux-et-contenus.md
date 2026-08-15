# MANSA — Launch Readiness 08 — Support client, marque, UX et contenus

## 1. Objectif
Définir les conditions non-code permettant d'ouvrir MANSA au public avec un support exploitable, une identité cohérente et des communications financières compréhensibles. Ce document ne vaut ni validation juridique ni engagement de disponibilité d'un canal ou partenaire.

## 2. Périmètre
Support client et partenaires, réclamations, urgences fraude/carte/téléphone perdu, escalades, qualité, langues, base de connaissances, identité de marque, design system, accessibilité, contenus FR/Bambara et autres langues activées par pays, CGU/politiques et communications sensibles.

## 3. Principes de readiness
- Aucun canal n'est annoncé comme disponible avant staffing, procédure, horaires et tests réels.
- Les urgences financières et de sécurité disposent d'un chemin prioritaire distinct du support général.
- Une langue n'est déclarée supportée qu'après relecture humaine compétente des parcours critiques.
- Les textes juridiques, tarifaires et réglementaires sont validés pour la juridiction avant publication.
- Le support ne demande jamais PIN, mot de passe, OTP complet, CVV ou secret d'authentification.
- Les agents accèdent au minimum de données nécessaire ; les actions sensibles sont auditées.

## 4. Catalogue de support
À définir par pays et segment : application/inbox, email, téléphone, agence/point habilité, portail commerçant/entreprise et autres canaux contractuellement disponibles. Pour chaque canal conserver : propriétaire, horaires, langues, cible, SLA interne, fournisseur éventuel, coût, procédure de panne et statut READY/BLOCKED.

### Priorités minimales
- P0 critique : compte compromis, fraude active, perte/vol téléphone ou carte avec risque immédiat, incident massif.
- P1 haute : fonds débités sans résultat final, retrait litigieux, compte injustement bloqué, impossibilité d'accéder à des fonds.
- P2 normale : KYC, transfert, carte, facture, commerçant, agent, configuration.
- P3 information : questions générales et demandes non urgentes.

Les délais cibles ne sont pas inventés ici : ils doivent être approuvés selon capacité opérationnelle, obligations applicables et contrats partenaires.

## 5. Parcours d'urgence
### Fraude ou compte compromis
1. Identifier le demandeur par une procédure sûre sans collecter ses secrets.
2. Appliquer les restrictions autorisées et nécessaires via les fonctions back-office prévues.
3. Créer un dossier horodaté et conserver les preuves.
4. Escalader Risk/Security/Compliance selon le scénario.
5. Informer le client des prochaines étapes sans révéler les règles anti-fraude exploitables.
6. Suivre jusqu'à résolution, recours ou transmission réglementaire si applicable.

### Carte ou téléphone perdu
Prévoir suspension rapide, récupération d'accès contrôlée, remplacement éventuel, révocation des sessions/appareils et surveillance renforcée. Les responsabilités exactes dépendent de l'émetteur/partenaire et de la juridiction.

### Réclamation financière
Chaque réclamation reçoit un identifiant, une catégorie, un propriétaire, une échéance applicable, les preuves, décisions, communications et voies d'escalade. Aucun dossier ne peut être clôturé uniquement parce que le client ne relance plus si une obligation de traitement subsiste.

## 6. Qualité et formation support
Avant lancement : scripts et arbres de décision approuvés ; formation fraude/social engineering ; exercices d'appels difficiles ; contrôle qualité d'échantillons ; calibration hebdomadaire pendant pilote ; procédure d'escalade ; interdiction d'improviser une règle juridique ou financière ; mécanisme de correction rapide de la base de connaissances.

Mesures minimales : volumes par motif, temps de première prise en charge, temps de résolution, réouvertures, escalades, satisfaction lorsque mesurable, erreurs support, fraude liée au support, backlog par ancienneté.

## 7. Marque et design system
Une source de vérité approuvée doit couvrir logo, usages interdits, typographie, iconographie, composants, ton rédactionnel, formats de montants/devises/dates, états succès/attente/échec, accessibilité, écrans réseau faible et documents/reçus. Les supports physiques agents/TPE/cartes ne doivent pas suggérer une affiliation publique ou bancaire non contractée.

## 8. Contenus et langues
FR et Bambara peuvent être prioritaires au Mali, mais la publication finale exige une relecture humaine qualifiée. Pour chaque langue : propriétaire, glossaire financier, version, date de revue, parcours couverts et preuve d'approbation.

Les contenus critiques incluent : frais avant confirmation, taux/change, limites, statut d'une transaction, remboursement/reversal, consentements, sécurité, KYC, restrictions, réclamations, confidentialité, marketing, décès/succession et indisponibilité partenaire.

Une traduction automatique peut aider à préparer un brouillon mais ne constitue pas une validation humaine des textes critiques.

## 9. Accessibilité et compréhension
Tester lisibilité, contraste, taille de texte, navigation clavier pour le web, lecteurs d'écran lorsque pertinent, messages sans dépendance exclusive à une couleur, français simple, explication des termes financiers et confirmation explicite des montants/frais. Tester aussi avec des utilisateurs peu habitués aux services numériques.

## 10. CGU, politiques et cohérence documentaire
Maintenir un registre versionné des CGU, politique de confidentialité, cookies si applicables, politique réclamations, tarifs, conditions cartes/paiements, consentements marketing et autres notices requises. Chaque version conserve juridiction, date d'effet, approbateurs et preuve de publication. Toute contradiction entre interface, marketing, contrat et tarification bloque le lancement du parcours concerné.

## 11. RACI indicatif
- Support Lead : A/R opérations support et qualité.
- Operations : R procédures et staffing.
- Risk/Security/Compliance : A/R escalades de leur domaine.
- Legal/Privacy : A validation des textes juridiques et données.
- Product/Design/Brand : A/R UX, design system et contenus produit.
- Country Lead : A cohérence locale.
- Partner Manager : R escalades dépendant d'un partenaire.

## 12. Preuves attendues
Catalogue des canaux et horaires ; matrice SLA/escalade ; playbooks urgence ; roster/astreinte ; résultats de formation ; base de connaissances versionnée ; échantillons QA ; glossaires/langues approuvés ; design system ; inventaire des textes juridiques ; tests accessibilité/compréhension ; journal des divergences corrigées.

## 13. Risques et contrôles
Social engineering → vérification et moindre privilège. Mauvais conseil → scripts, QA, escalade. Traduction ambiguë → glossaire/relecture humaine. Promesse marketing non vraie → revue Legal/Compliance/Partner. Support saturé → pilote limité et seuils go/no-go. Données sensibles exposées → masquage, RBAC/ABAC, audit et rétention minimale.

## 14. Critères READY
Le domaine n'est READY que si : canaux réellement opérables ; urgences testées ; staffing suffisant pour le pilote ; agents formés ; escalades joignables ; textes critiques approuvés ; langues annoncées relues ; design system utilisé ; accessibilité/compréhension testées ; CGU/politiques/tarifs cohérents ; métriques et QA disponibles ; aucun blocage critique ouvert.

## 15. Checklist opérationnelle
- [ ] Canaux, horaires et langues approuvés
- [ ] Matrice P0-P3 et escalades testées
- [ ] Fraude/carte/téléphone perdu exercés
- [ ] Agents formés sécurité et confidentialité
- [ ] Base de connaissances versionnée
- [ ] QA support opérationnelle
- [ ] Design system final approuvé
- [ ] FR/Bambara critiques relus humainement si activés
- [ ] Accessibilité et compréhension testées
- [ ] CGU/politiques/tarifs cohérents et juridiquement validés
- [ ] Communications partenaires exactes
- [ ] Preuves attachées au registre Launch Readiness
