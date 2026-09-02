# Bloc 5 — Design Language & UX Patterns Mansa

## 1. Objectif

Ce document définit les règles d'expérience utilisateur et d'organisation des interfaces de l'ensemble de l'écosystème Mansa.

Le principe canonique est :

> **Shared Design DNA ≠ Shared Visual Identity**

Toutes les surfaces Mansa partagent les mêmes fondations, tokens, règles d'accessibilité, comportements critiques, conventions financières et exigences de sécurité. En revanche, chaque produit possède une identité visuelle et une densité d'interface adaptées à son usage.

Produits canoniques concernés :

- **MANSA** (`mansa.client`) ;
- **MANSA Pro** (`mansa.pro`) ;
- **MANSA Pay** (`mansa.pay`) ;
- **Mansa Hub** (`mansa.hub`) ;
- **MANSA Services** (`mansa.services`) ;
- **Mansa Control** (`mansa.control`) ;
- **Site public MANSA** (`mansa.public-web`).

Les anciens labels comme Application Commerçant, Application Agent, Application TPE, Admin Lite, Portail Administrateur, Portail État, Portail Entreprises, Console Finance ou Console Fraude décrivent des surfaces ou workspaces historiques. Ils ne doivent plus être interprétés comme des produits autonomes lorsque la cartographie canonique les rattache à MANSA Pro, MANSA Pay, MANSA Services ou Mansa Control.

---

## 2. Principes UX communs

Toute interface Mansa doit respecter :

- compréhension immédiate ;
- navigation prévisible ;
- sécurité visible ;
- rapidité ;
- retour immédiat ;
- réduction des étapes inutiles ;
- cohérence sémantique ;
- accessibilité ;
- confiance ;
- lisibilité des montants, frais, statuts et références ;
- fonctionnement sur réseaux faibles et appareils modestes ;
- thème clair et sombre ;
- prise en charge de `reduced motion` ;
- dégradation progressive lorsque les effets visuels ne sont pas supportés.

Une personne découvrant une surface Mansa doit comprendre rapidement où elle se trouve, ce qu'elle peut faire et ce qui se passera ensuite.

---

## 3. Architecture globale d'un écran

Ordre de référence :

1. contexte / navigation ;
2. titre ;
3. résumé ou état principal ;
4. action primaire ;
5. contenu métier ;
6. actions secondaires ;
7. informations complémentaires ;
8. aide, audit ou statut lorsque pertinent.

Cette structure peut être adaptée aux surfaces temps réel comme MANSA Pay, KDS, POS ou War Room, mais la hiérarchie de l'information doit rester explicite.

---

## 4. Identités UX par produit

### 4.1 MANSA — consumer

MANSA est personnel, premium, simple et fluide.

Caractéristiques :

- navigation mobile-first ;
- forte lisibilité du solde, des cartes, paiements et objectifs ;
- imagerie et motion plus émotionnels ;
- Liquid Glass, transparence et profondeur plus marqués lorsque le matériel le permet ;
- mini-espaces internes distincts pour Jeunes/Ados, Crypto, Invest, épargne, mobilité, services publics, etc. ;
- aucune transformation de Crypto, Invest ou Jeunes en applications autonomes par défaut.

Le style ne doit jamais masquer une donnée financière ou une action critique.

### 4.2 MANSA Pro — business operating system

MANSA Pro privilégie productivité, densité maîtrisée et adaptation au rôle.

Espaces canoniques :

- Indépendant ;
- Commerce / POS ;
- Business ;
- Agent.

Le patron, le manager, le caissier, le vendeur, le serveur, le comptable, le responsable stock ou l'agent ne doivent pas voir le même cockpit.

Les menus non autorisés sont absents, pas simplement désactivés.

Le patron peut disposer d'un Business Cockpit avec CA, trésorerie, marges, achats, fournisseurs, paie, dépenses, budgets, analytics, stock global, settlements, employés, cartes pro, approbations, multi-site et alertes.

Un employé ne voit que les données correspondant à son rôle, son site, son équipe, son sous-compte, son appareil, son horaire et ses permissions RBAC/ABAC.

Liquid Glass : modéré. Les tableaux, montants, alertes, inventaires et écrans de caisse prioritaires restent très lisibles.

### 4.3 MANSA Pay — payment-first

MANSA Pay doit être ultra-rapide et transactionnel.

Priorités :

- montant très visible ;
- keypad / scan / NFC / QR immédiatement accessibles ;
- peu d'étapes ;
- états carte, autorisation, refus, remboursement et offline explicites ;
- grands targets tactiles ;
- feedback visuel, haptique et sonore lorsque pertinent ;
- Liquid Glass sélectif uniquement hors zones critiques.

MANSA Pay est une surface d'acceptation et de paiement. Il ne doit pas reproduire l'OS Business de MANSA Pro.

### 4.4 Mansa Hub — discovery

Mansa Hub privilégie découverte, proximité, recherche, produits, lieux, promotions, réservations et marketplace.

Caractéristiques :

- grande imagerie ;
- cartes commerces / services / produits ;
- recherche et filtres visibles ;
- géolocalisation et proximité ;
- contenu éditorial ou promotionnel ;
- motion et Liquid Glass plus expressifs que sur les surfaces institutionnelles.

### 4.5 MANSA Services — institutionnel externe

MANSA Services est sérieux, structuré et orienté dossiers/workflows.

Il couvre les espaces externes États/institutions, banques/partenaires financiers, écoles/universités, entreprises partenaires/employeurs, développeurs/API et partenaires.

Priorités :

- dossiers ;
- documents ;
- statuts ;
- soumissions ;
- signatures ;
- validations ;
- contrats ;
- échanges autorisés ;
- audit et traçabilité.

L'espace Entreprises de MANSA Services ne remplace pas MANSA Pro Business : la gestion interne de paie, cartes employés, budgets, dépenses, fournisseurs, trésorerie et opérations appartient à MANSA Pro.

Liquid Glass : léger.

### 4.6 Mansa Control — cockpit interne

Mansa Control est l'unique cockpit interne d'administration et de gouvernance de l'écosystème.

Il doit privilégier densité, efficacité, comparaison, monitoring et action rapide plutôt que les effets visuels.

Workspaces possibles selon permissions :

- Finance ;
- Fraud / Risk ;
- Security / Privacy ;
- KYC / KYB / Compliance ;
- Support ;
- Data / BI ;
- Devices / Fleet ;
- Partners ;
- Product / Capabilities ;
- Pricing / Commissions ;
- Countries / Jurisdictions ;
- Notifications / Communications ;
- Campaigns / QR ;
- Commerce / Business Operations ;
- Incidents / War Room ;
- AI / Jini Governance ;
- Releases / Readiness ;
- Public Services review.

Control administre les politiques et capacités globales ; MANSA Pro exécute l'expérience opérationnelle de l'entreprise cliente.

Le Store Operations Center d'une entreprise reste dans MANSA Pro Business pour ses propres sites. Control supervise la plateforme MANSA selon les scopes internes autorisés.

Liquid Glass : léger et jamais utilisé au détriment des tables, logs, alertes, diff, finance ou fraude.

### 4.7 Site public MANSA

Le site public est éditorial, marketing et institutionnel.

Il doit raconter la marque et ses produits sans reproduire les interfaces applicatives internes.

---

## 5. Liquid Glass et profondeur

Le langage visuel peut utiliser transparence, blur, profondeur, surfaces flottantes et effets de verre, mais avec dosage par produit :

- MANSA : fort ;
- MANSA Pro : modéré ;
- MANSA Pay : sélectif ;
- Mansa Hub : expressif ;
- MANSA Services : léger ;
- Mansa Control : léger ;
- Site public : libre mais performant.

Règles absolues :

- ne jamais réduire le contraste utile ;
- ne jamais rendre un montant, PIN, frais, statut ou confirmation ambigu ;
- prévoir une version sans blur/transparence ;
- respecter `reduced motion` ;
- réduire automatiquement les effets sur appareils faibles, batterie faible ou mode économie de données lorsque pertinent.

---

## 6. Navigation MANSA

Navigation de référence mobile :

- Accueil ;
- Paiements ;
- Cartes ;
- Hub / Services selon configuration ;
- Profil.

Le nombre d'onglets principaux doit rester limité. Les modules comme Jeunes, Crypto, Invest, épargne, mobilité ou services publics sont accessibles comme espaces internes configurables et non comme nouvelles applications.

---

## 7. Navigation MANSA Pro

La navigation est générée selon capacités, rôle et contexte.

Exemples de surfaces :

- Accueil / Cockpit ;
- Caisse / Ventes ;
- Commandes ;
- Catalogue ;
- Stock / Inventaire ;
- Employés ;
- Dépenses / Cartes ;
- Fournisseurs ;
- Trésorerie ;
- Rapports ;
- Alertes / Incidents ;
- Paramètres.

Un caissier peut ne voir que Caisse, commandes, historique autorisé et aide. Un patron peut voir l'ensemble du Business Cockpit.

---

## 8. Navigation MANSA Pay

Parcours de référence :

Montant
→ moyen de paiement
→ lecture / scan / tap
→ autorisation
→ résultat
→ reçu

Les fonctions remboursement, historique, clôture, assistance et paramètres sont accessibles sans perturber le paiement principal.

---

## 9. Navigation Mansa Control

Sur desktop :

- navigation latérale persistante ;
- recherche globale ;
- sélecteur de pays / produit / environnement / organisation selon rôle ;
- centre d'alertes ;
- vues de détail ;
- timeline d'audit ;
- diff ;
- maker-checker ;
- War Room ;
- outils de configuration et simulation.

Les environnements Démo, Recette et Production doivent être visuellement distinguables.

---

## 10. Dashboards par rôle

### 10.1 Client

Solde / position
→ cartes
→ actions rapides
→ historique
→ objectifs / services
→ recommandations ou promotions
→ support / Jini

### 10.2 Patron / propriétaire

CA
→ trésorerie
→ alertes critiques
→ ventes / marges
→ stock / pertes
→ employés / dépenses
→ approbations
→ incidents
→ multi-site
→ rapports

### 10.3 Employé

Uniquement ses fonctions autorisées. Les données sensibles comme prix d'achat, coût, marge, profit, limites supérieures ou informations financières globales ne sont pas exposées sans permission.

### 10.4 MANSA Pay / terminal

Montant
→ moyen
→ lecture
→ validation
→ reçu

### 10.5 Control

KPIs de plateforme
→ alertes
→ incidents
→ files de travail
→ contrôles
→ audit
→ configuration
→ rapports

---

## 11. Recherche et filtres

Toute surface métier complexe doit proposer recherche et filtres adaptés.

Filtres possibles :

- date ;
- montant ;
- statut ;
- pays ;
- devise ;
- commerce ;
- catégorie ;
- utilisateur ;
- site ;
- appareil ;
- carte ;
- compte ;
- incident ;
- niveau de risque.

---

## 12. Historique et audit

Un historique opérationnel affiche lorsque pertinent :

- acteur ;
- date / heure ;
- action ;
- montant ;
- statut ;
- référence ;
- site ;
- appareil ;
- approbateur ;
- motif ;
- lien vers incident ou transaction.

Les journaux d'audit sensibles sont append-only. Une correction produit un nouvel événement ; elle ne réécrit pas silencieusement l'historique.

---

## 13. Alertes et incidents Business

MANSA Pro doit fournir une UX cohérente pour le Business Alert & Action Layer :

événement
→ anomalie
→ gravité
→ destinataire
→ alerte
→ action
→ escalade
→ incident éventuel
→ preuve
→ résolution

Les alertes peuvent concerner ventes, caisse, écarts, remises, remboursements, stock, pertes, RFID/EAS, paiements, TPE, KDS, matériel, dépenses, cartes employés, budgets, fournisseurs, trésorerie, KYB, réseau ou offline.

Les résumés intelligents doivent éviter de spammer un patron multi-sites.

---

## 14. Manager Override et approbations

Une opération sensible peut afficher :

- action demandée ;
- employé demandeur ;
- montant / objet ;
- motif ;
- niveau d'autorisation requis ;
- méthodes d'approbation autorisées ;
- délai ;
- résultat.

Méthodes possibles selon policy : badge/carte employé NFC/RFID, QR professionnel, PIN, MANSA Pro, passkey, biométrie, appareil approuvé, double approbation.

Le badge identifie la personne ; les droits sont toujours calculés par les moteurs de permissions et de policy.

---

## 15. POS, KDS et workflow displays

Les surfaces opérationnelles doivent être adaptées au contexte physique.

POS : grands targets, navigation rapide, scanner, raccourcis, manager override, offline visible.

KDS restaurant : temps écoulé, station, priorité, son, couleur, état, routage cuisine/bar/dessert/packaging.

Le même socle peut alimenter un `Order & Workflow Display Engine` avec UX spécifique : Retail Picking, Garage Workshop, Hotel Service, pharmacie, salon, clinique, click&collect, boulangerie, sans dupliquer le même écran générique.

---

## 16. Inventaire et loss prevention

Le mode inventaire employé doit être optimisé smartphone/tablette/handheld :

scan barcode / QR / RFID
→ identification article
→ emplacement
→ stock local
→ réserve / entrepôt / autres sites selon droit
→ action autorisée

Les alertes RFID/EAS de sortie sans vente doivent afficher uniquement les données disponibles et autorisées : produit, variante, photo, heure, porte, magasin, événement lié.

---

## 17. Bornes commerciales

Les bornes self-service commerciales sont des surfaces MANSA Pro Commerce/POS + MANSA Pay, pas un produit Mansa Borne.

UX attendue :

- white-label ;
- grands targets ;
- multilingue ;
- accessibilité ;
- menu / catalogue ;
- modifiers ;
- upsell ;
- promotions ;
- fidélité ;
- dine-in / takeaway lorsque pertinent ;
- paiement ;
- reçu ;
- état offline ;
- assistance.

Les kiosques de services publics suivent une UX différente et restent séparés des bornes commerciales.

---

## 18. Reçus, campagnes et QR

Le reçu doit distinguer :

1. zone réglementaire / transactionnelle non altérable par le marketing ;
2. zone de branding et campagne configurable.

La zone campagne peut contenir logo, message, QR, fidélité, promotion, survey, réseaux sociaux, garantie, conditions de retour ou coupon prochain achat selon règles.

Le Mansa QR Engine doit prévoir contrastes, quiet zone, error correction, test de scan, logo central lorsque compatible, tokenisation/signature/expiration/one-time-use selon usage.

---

## 19. Paiements et opérations financières

Toujours afficher lorsque pertinent :

- montant ;
- devise ;
- frais ;
- total ;
- contrepartie ;
- statut ;
- référence ;
- date / heure.

Parcours de référence :

Choisir
→ vérifier
→ confirmer selon policy
→ traiter
→ résultat
→ reçu

Une animation de succès n'est affichée qu'après confirmation réelle.

---

## 20. KYC, Scan et Smart Form

Les formulaires peuvent utiliser :

- Mansa Scan ;
- Saved References / User Assets ;
- Identification Methods Engine ;
- Smart Form / Autofill.

Le système préremplit uniquement les données vérifiées et autorisées, puis demande ce qui est manquant, expiré ou nécessite une reconfirmation.

---

## 21. Véhicule, mobilité et services publics

Les surfaces liées au véhicule ou aux services publics doivent utiliser les données officielles et les permissions correspondantes.

Le dossier « Mon véhicule » peut regrouper plaque, carte grise, VIN, marque/modèle, assurance, contrôle technique, vignette/taxe, parking et péage selon disponibilité légale.

Les obligations et échéances utilisent une timeline claire avec date, autorité, montant éventuel, statut et action.

---

## 22. Jini

Jini peut expliquer, résumer, recommander et assister.

Toute action critique proposée par Jini reste soumise aux permissions, policy, approbations et audit. L'interface doit distinguer clairement suggestion IA et action effectivement exécutée.

---

## 23. États obligatoires

Tous les composants métier importants prévoient :

- vide ;
- chargement ;
- erreur ;
- succès ;
- hors ligne ;
- synchronisation ;
- mise à jour ;
- désactivé ;
- permission insuffisante ;
- approbation requise ;
- traitement en attente.

---

## 24. Réseau faible et offline

Prévoir :

- chargement progressif ;
- poids réduit ;
- cache ;
- reprise ;
- brouillon local ;
- synchronisation ;
- dernière mise à jour ;
- actions indisponibles clairement indiquées ;
- réduction des animations et médias lourds.

Une action financière offline ne doit jamais simuler une confirmation définitive si le backend ou le partenaire ne l'a pas confirmée.

---

## 25. Accessibilité

Obligatoire sur tous les produits :

- navigation clavier ;
- lecteur d'écran ;
- contrastes ;
- focus visible ;
- taille dynamique ;
- `reduced motion` ;
- zones tactiles suffisantes ;
- alternatives aux couleurs et sons ;
- RTL lorsque nécessaire ;
- textes longs et localisation.

---

## 26. Performance

Objectifs UX :

- affichage perceptuellement rapide ;
- interactions courantes quasi immédiates ;
- virtualisation pour listes lourdes ;
- images optimisées ;
- animations GPU-friendly ;
- 60 Hz cible et 120 Hz lorsque supporté sans coût excessif ;
- fallback pour appareils anciens ou terminaux limités.

---

## 27. Cohérence inter-produits

La cohérence porte sur :

- vocabulaire ;
- états ;
- montants ;
- sécurité ;
- erreurs ;
- permissions ;
- audit ;
- accessibilité ;
- tokens fondamentaux.

Elle ne signifie pas que toutes les applications doivent avoir exactement la même apparence.

MANSA, MANSA Pro, MANSA Pay, Hub, Services et Control doivent être immédiatement reconnaissables comme appartenant au même écosystème tout en restant visuellement adaptés à leur mission.

---

## 28. Gouvernance depuis Mansa Control

Les paramètres configurables du Design System et des surfaces doivent être administrables depuis Mansa Control selon permission :

- tokens ;
- thèmes ;
- variantes produit ;
- pays / région ;
- accessibilité ;
- branding partenaire ;
- feature flags ;
- rollouts ;
- versions ;
- dépréciations ;
- campagnes / QR ;
- règles organisationnelles lorsqu'elles sont configurables.

Éviter le hardcode lorsque la variation est un paramètre métier ou de gouvernance.

---

## 29. Validation UX

Une interface est validée si :

- son produit et son rôle sont immédiatement compréhensibles ;
- l'action principale est évidente ;
- les menus non autorisés n'apparaissent pas ;
- les montants et statuts critiques sont lisibles ;
- les erreurs expliquent quoi faire ;
- les états réseau/offline sont clairs ;
- l'accessibilité est testée ;
- la performance est acceptable sur le matériel cible ;
- l'identité du produit respecte le Design DNA Mansa sans copier visuellement les autres produits ;
- aucune ancienne taxonomie produit n'est réintroduite dans la navigation ou le branding.

---

## 30. Règle finale

Chaque écran Mansa doit permettre à l'utilisateur de comprendre :

- où il se trouve ;
- dans quel produit / espace / organisation il agit ;
- ce qu'il peut faire ;
- ce qu'il n'est pas autorisé à voir ou faire ;
- ce qui va se passer ;
- comment revenir ou récupérer ;
- si une action nécessite une approbation ;
- si une action a réellement été confirmée.

La cohérence de l'écosystème vient d'un **langage commun**, pas de l'obligation de rendre toutes les surfaces identiques.
