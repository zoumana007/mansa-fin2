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

## 16. Readiness du MANSA Experience / Help / Action Engine

Le moteur transversal défini dans `docs/90-advanced-controls-canonique-mansa.md` fait partie du go/no-go produit. Il ne suffit pas que les articles soient rédigés : les contenus contextuels, Hero médias, tutoriels, reason mappings, actions allowlistées, deep links, Jini, support et incidents doivent être cohérents avec les capabilities réellement ouvertes au pays et au segment concernés.

Avant ouverture d’un produit au public, vérifier au minimum :
- tous les points `?`, `Aide`, `Un problème ?` et statuts cliquables mènent vers un contenu publié ou un fallback sûr ;
- aucune `ActionBinding` ne référence une action supprimée, une route invalide ou une capability OFF ;
- chaque action sensible est réévaluée côté serveur par l’Eligibility/Capability Engine et utilise le step-up requis ;
- les reason codes principaux du produit ont un message client compréhensible, localisé et non révélateur de logique antifraude ;
- les parcours carte, transaction et MANSA Pay préremplissent uniquement le contexte autorisé et permettent l’escalade vers Jini/humain sans ressaisie inutile ;
- les Hero/vidéos/animations ont fallback statique, alt text, sous-titres si nécessaire et mode reduced-motion ;
- les contenus critiques sont validés dans chaque langue annoncée, avec fallback défini et absence de chaîne brute/non traduite ;
- les chemins téléphone perdu, carte perdue/volée, compte compromis et fraude restent utilisables lorsque CMS, recherche, média ou Jini sont indisponibles ;
- une ancienne version d’app, un cache stale ou un appareil reconnecté ne peut pas exécuter une action devenue interdite ;
- la publication/rollback/staged rollout des contenus a été testé sans impact sur le transaction/control plane ;
- les analytics du Help/Action Engine sont minimisés, sans PAN/PIN/CVV/OTP/secrets ni payload fournisseur brut ;
- la supervision détecte broken bindings, zero-result search, unknown reason codes, actions présentées mais refusées anormalement et indisponibilité des parcours d’urgence.

## 17. Scénarios terrain obligatoires avant lancement

Le pilote doit exécuter sur appareils réels et réseaux dégradés au moins : paiement refusé avec explication exacte ; carte gelée puis aide proposant `Dégeler` ; action devenue inéligible entre affichage et clic ; contestation préremplie depuis transaction ; ATM débité sans cash si le produit est ouvert ; remboursement en attente ; incident partenaire ciblé ; recherche avec faute et langage simple ; bascule FR/Bambara ; lecteur d’écran/réduction animations ; Jini indisponible avec handoff humain ; CMS indisponible avec Emergency Action Center toujours disponible ; offline guide puis réévaluation serveur à la reconnexion.

Chaque scénario conserve preuve d’exécution, environnement, version d’app/config/contenu, pays, résultat attendu/réel, défauts ouverts et décision de readiness. Un produit n’est pas déclaré READY si un CTA critique peut promettre une action que le backend/provider ne peut pas réellement exécuter, si un message masque un état `PENDING/FAILED`, ou si une urgence dépend d’un composant éditorial non essentiel.

## 18. Checklist Experience/Help/Action complémentaire
- [ ] Universal Action Registry et handlers critiques testés
- [ ] Context/Eligibility/Reason Engine validés sur les produits ouverts
- [ ] Content dependencies et broken-link/binding validation actives
- [ ] Hero média, fallback et accessibilité validés
- [ ] FR/Bambara et locales réellement annoncées relues
- [ ] Jini → humain conserve le contexte autorisé et les étapes déjà essayées
- [ ] Déduplication SupportCase et incidents massifs testés
- [ ] Emergency Action Center fonctionne sans CMS/Jini
- [ ] Ancienne app, cache stale et reconnexion offline testés
- [ ] Staged rollout, kill switch et rollback testés
- [ ] Observabilité/alertes Help-to-Action actives
- [ ] Aucun secret/donnée carte sensible dans contenus, deep links ou analytics
