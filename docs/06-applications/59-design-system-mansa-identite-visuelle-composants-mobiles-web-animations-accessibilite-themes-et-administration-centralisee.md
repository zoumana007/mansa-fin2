# 59 — Design System MANSA : identité, produits, surfaces, composants, motion, accessibilité, thèmes et gouvernance

## 1. Objet et statut canonique

Ce document définit l’architecture officielle du **Design System MANSA**. Il remplace l’interprétation historique dans laquelle chaque ancienne « application », « console » ou « portail » pouvait être considéré comme un produit autonome.

Le principe canonique est désormais :

> **Shared Design DNA != Shared Visual Identity.**

L’écosystème partage les mêmes fondations de marque, tokens, règles d’accessibilité, primitives d’interaction, conventions financières et exigences de sécurité, mais chaque produit et chaque rôle peut avoir une identité d’usage distincte.

Les produits top-level reconnus sont :

- **MANSA** (`mansa.client`) — particuliers ;
- **MANSA Pro** (`mansa.pro`) — professionnels, avec espaces Indépendant, Commerce/POS, Business et Agent ;
- **MANSA Pay** (`mansa.pay`) — acceptation et surfaces de paiement ;
- **Mansa Hub** (`mansa.hub`) — découverte, annuaire, marketplace, proximité, réservations et promotions ;
- **MANSA Services** (`mansa.services`) — workflows externes institutionnels et partenaires ;
- **Mansa Control** (`mansa.control`) — cockpit interne unique d’administration, supervision et gouvernance ;
- **site public MANSA** (`mansa.public-web`).

Les anciens noms `Application Commerce`, `Application Agent`, `Application TPE`, `Admin Lite`, `Portail Admin Web`, `Portail Entreprises`, `Mansa Business`, `Mansa TPE`, `Mansa Campus`, `Mansa Developer`, `Mansa Partner` ou consoles spécialisées sont des surfaces, espaces, rôles ou héritages fonctionnels à rattacher aux produits canoniques ; ils ne doivent pas devenir des apps top-level par défaut.

---

## 2. Périmètre

Le Design System couvre :

```text
Fondations
Tokens
Brand families
Themes
Typography
Spacing
Grid
Icons
Illustrations
Motion
Accessibility
Components
Patterns
Layouts
Templates
Mobile
Web
POS / SmartPOS
Kiosk
KDS / workflow displays
ATM / DAB
Customer displays
Emails
Documents
Receipts
QR
Localization
Testing
Governance
```

Il s’applique également aux terminaux, impressions, documents numériques, reçus, e-mails, notifications et interfaces embarquées MANSA.

---

# 3. Principes fondamentaux

## 3.1 Cohérence sans uniformité forcée

Toutes les interfaces doivent partager :

- une grammaire de marque commune ;
- une typographie et des échelles cohérentes ;
- les mêmes conventions de statut, risque et sécurité ;
- des primitives d’interaction communes ;
- les mêmes règles d’accessibilité ;
- les mêmes règles de représentation des montants, frais, devises, références et statuts ;
- une gouvernance centralisée.

Elles ne doivent pas partager artificiellement la même densité, le même niveau de transparence, le même layout ou le même vocabulaire lorsque les métiers sont différents.

## 3.2 Aucun élément principal codé en dur

Les valeurs principales doivent provenir de tokens ou de configurations administrables : couleurs, tailles, rayons, ombres, espacements, animations, typographies, contrastes, thèmes, variantes pays, paramètres de marque, densités et capacités activées.

Lorsqu’une règle métier ou visuelle est configurable, elle doit pouvoir être gouvernée depuis **Mansa Control** selon permissions plutôt que copiée en dur dans chaque app.

## 3.3 Sécurité et compréhension avant esthétique

Une interface financière ou opérationnelle ne doit jamais masquer ou minimiser : montant, frais, devise, bénéficiaire, commerçant, action, statut, référence, risque, conséquence ou caractère irréversible.

Les surfaces PIN, OTP, confirmation de paiement, approbation manager, table financière, rapprochement, fraude, incident ou audit doivent privilégier la lisibilité à tout effet décoratif.

## 3.4 Simplicité progressive

Le système doit rester utilisable par des nouveaux utilisateurs et sur réseau faible : textes directs, actions explicites, parcours guidés, erreurs compréhensibles, grands contrôles lorsque nécessaire, aide contextuelle, mode simplifié et dégradation visuelle contrôlée.

## 3.5 Accessibilité obligatoire

Le Design System doit couvrir lecteurs d’écran, navigation clavier, focus visible, contraste, daltonisme, zoom, reflow, texte agrandi, zones tactiles suffisantes, reduced motion, sous-titres/alternatives lorsque pertinent, langues LTR/RTL et appareils limités.

---

# 4. Identités visuelles par produit

## 4.1 MANSA — particuliers

MANSA doit être premium, personnel, fluide et rassurant. La profondeur, les transparences et le **Liquid Glass** peuvent y être plus marqués, notamment dans les surfaces non critiques.

Espaces internes possibles sans créer d’apps séparées : Jeunes/Ados/famille, Crypto, Invest, épargne/coffres/objectifs, cartes, paiements, transferts, crédit, assurance, fidélité/cashback, mobilité, véhicule, services publics, obligations/échéances, support et Jini.

Crypto, Invest et Jeunes peuvent disposer d’ambiances internes distinctes tout en restant dans MANSA.

## 4.2 MANSA Pro

MANSA Pro doit être plus dense, productif et sobre. Son interface dépend du métier, du rôle et des permissions.

Les espaces canoniques sont :

- **Indépendant** ;
- **Commerce/POS** ;
- **Business** ;
- **Agent**.

Un patron, un manager, un caissier, un vendeur, un serveur, un comptable, un stock manager ou un agent ne doivent pas voir le même cockpit.

Les menus non autorisés doivent être **absents**, pas simplement désactivés.

Le Liquid Glass est modéré et ne doit jamais réduire la lisibilité des tableaux, stocks, montants, alertes, approvals, marges, coûts ou indicateurs.

## 4.3 MANSA Pay

MANSA Pay est payment-first : interaction rapide, grands montants, pavé numérique, NFC, QR, carte, tap-to-pay, SmartPOS, SoftPOS et terminal dédié.

La hiérarchie visuelle doit rendre immédiatement visibles : montant, moyen de paiement, état de lecture, progression, succès/échec, reçu et recours éventuel.

Le Liquid Glass est sélectif ; les écrans de paiement critique restent stables, contrastés et directs.

## 4.4 Mansa Hub

Mansa Hub privilégie découverte, recherche, lieux, produits, services, proximité, réservations, offres et promotions. Il peut utiliser davantage d’imagerie et de mise en scène éditoriale, tout en conservant des CTA et informations commerciales clairs.

## 4.5 MANSA Services

MANSA Services doit avoir une identité plus institutionnelle : dossiers, statuts, formulaires, pièces, signatures, validations, organisations, workflows et échanges officiels.

Il ne doit pas reproduire le Business OS interne de MANSA Pro.

## 4.6 Mansa Control

Mansa Control est un cockpit interne dense : monitoring, alertes, audit, configuration, fraude, sécurité, finance, compliance, support, données, devices, partenaires, pays, pricing, incidents, War Room et gouvernance IA.

L’efficacité, la comparaison, la traçabilité et les actions sûres priment sur les effets visuels. Liquid Glass léger uniquement.

## 4.7 Site public

Le site public peut être plus narratif et marketing, sans reprendre mécaniquement les layouts opérationnels des applications.

---

# 5. Logo et architecture de marque

Le système doit prévoir logo principal, horizontal, vertical, symbole seul, clair, sombre, monochrome, petite taille, icône d’application, favicon, imprimé et terminal.

Les variantes produit autorisées sont prioritairement :

- MANSA ;
- MANSA Pro ;
- MANSA Pay ;
- Mansa Hub ;
- MANSA Services ;
- Mansa Control ;
- MANSA public/web lorsque nécessaire.

Les termes Business, Commerce, Agent, Crypto, Invest, Jeunes, Campus, Developer, Partner, Finance, Fraud ou Support sont d’abord des espaces/capabilities/workspaces et ne doivent pas devenir automatiquement des logos de produits indépendants.

Toute nouvelle extension de marque doit être validée centralement.

---

# 6. Tokens, couleurs et thèmes

Le Design System doit fournir au minimum :

```text
color.brand.*
color.surface.*
color.text.*
color.border.*
color.status.*
color.risk.*
spacing.*
radius.*
shadow.*
typography.*
motion.*
density.*
```

Les couleurs sémantiques couvrent succès, information, avertissement, erreur, attente, indisponible, bloqué, actif et niveaux de risque. La couleur seule ne doit jamais être l’unique moyen d’indiquer un état.

Les thèmes doivent inclure clair, sombre, préférence système et variantes d’accessibilité. Un thème imposé peut exister pour certains terminaux ou environnements réglementés.

La Production doit être visuellement distinguable de Démo/Recette sans dégrader la marque.

---

# 7. Typographie et données financières

La hiérarchie doit inclure Display, Heading, Body, Label, Caption, Financial Amount et Code.

Les montants doivent être lisibles, alignables en tableau, associés à leur devise, compatibles avec formats locaux et lecteurs d’écran.

Exemples :

```text
25 000 FCFA
1 250,50 EUR
125,00 USD
```

Le système gère séparateurs, symbole/code devise, position, décimales, dates, heures, téléphones et formats locaux.

---

# 8. Responsive et densité

Les interfaces doivent fonctionner sur petits/grands téléphones, tablettes, laptops, desktop, grands écrans, terminaux tactiles, SmartPOS/TPE, kiosques, KDS, customer display et DAB, en portrait ou paysage selon matériel.

La densité est contextuelle :

- MANSA : respiration et parcours guidés ;
- MANSA Pro mobile : densité moyenne ;
- MANSA Pro desktop/HQ : densité élevée maîtrisée ;
- MANSA Pay : très peu d’éléments simultanés ;
- Hub : visuel et découverte ;
- Services : formulaires et dossiers ;
- Control : forte densité, tableaux, filtres et monitoring.

---

# 9. Composants fondamentaux

Le catalogue doit inclure notamment : Button, IconButton, Link, TextField, TextArea, Select, Checkbox, Radio, Switch, Slider, DatePicker, TimePicker, SearchField, Badge, Chip, Tooltip, Divider, Avatar, Progress, Spinner, Skeleton, Alert, Toast, Modal, Drawer, BottomSheet, Tabs, Accordion, Pagination, Table, DataGrid, Timeline, Stepper, EmptyState et StatusIndicator.

Chaque composant couvre états normal, hover/focus lorsque applicable, active, loading, disabled, success, warning et error.

Les actions financières et opérationnelles sensibles doivent être explicitement différenciées : payer, envoyer, retirer, rembourser, bloquer, supprimer, confirmer, valider un règlement, approuver un override, clôturer une caisse ou résoudre un incident.

---

# 10. Formulaires, Scan et Autofill

Les formulaires longs utilisent étapes, progression, sauvegarde, brouillon, validation progressive, résumé final, reprise et aide contextuelle.

Le Design System doit supporter **Mansa Scan** et le **Smart Form / Autofill Engine** :

- scan de CNI/passeport, permis, carte grise, carte étudiant, assurance, facture, transport et documents fiscaux ;
- préremplissage uniquement depuis données autorisées et suffisamment fiables ;
- demande uniquement des informations manquantes, expirées ou nécessitant reconfirmation ;
- affichage explicite de la source et possibilité de corriger lorsqu’autorisé.

Les données sensibles ne doivent jamais être injectées dans un champ non prévu à cet effet.

---

# 11. Navigation par produit et rôle

## 11.1 Mobile grand public

Barre inférieure, en-tête, retour, profil, actions rapides, navigation contextuelle et raccourcis.

## 11.2 Web professionnel

Sidebar/topbar, breadcrumbs, recherche globale, notifications, sélecteur d’organisation/site, filtres et raccourcis.

## 11.3 MANSA Pro role-aware

La navigation doit être calculée à partir des permissions RBAC+ABAC et du scope : rôle, action, donnée, montant, site, équipe, sous-compte, appareil, horaire, risque, pays et contexte.

Un employé ne doit jamais obtenir le Business Cockpit du patron par simple appartenance à l’organisation.

## 11.4 MANSA Pay / TPE / SmartPOS

Gros contrôles, montant dominant, parcours courts, paiement, remboursement selon droit, historique, clôture, réseau/offline, assistance.

## 11.5 DAB

Langue immédiate, contraste fort, confidentialité, minuterie, récupération carte/billets, peu d’options par écran.

---

# 12. Business Cockpit et permissions UX

MANSA Pro Business doit disposer de patterns pour : CA, trésorerie, comptes/sous-comptes, marges, coûts/achats, fournisseurs, paie, dépenses, profit, budgets, analytics, stock global, settlements, employés, cartes pro, approbations, multi-site, multi-entité et reporting.

Selon les droits :

- le prix de vente peut être visible ;
- prix d’achat, coût, marge, profit et limite de remise peuvent rester cachés ;
- un employé peut ne voir que son sous-compte, son budget, sa carte, son disponible, ses limites et ses dépenses.

Le passage Indépendant -> équipe -> multi-site -> Business doit être progressif sans changement d’application.

---

# 13. Alertes, anomalies, approvals et incidents

Le Design System doit fournir les primitives du **Business Alert & Action Layer** :

```text
événement
-> anomalie / règle
-> sévérité
-> routage
-> alerte
-> action
-> escalade
-> incident éventuel
-> preuve
-> résolution
```

Les alertes couvrent ventes, caisse, écarts, remises, annulations, remboursements, ouvertures tiroir, fraude interne, stock, pertes, inventaire, RFID/EAS, paiements, terminaux, KDS, matériel, commandes, dépenses, cartes employés, budgets, fournisseurs, trésorerie, KYB/documents, réseau et offline.

Le patron multi-site doit disposer de résumés intelligents anti-spam et d’un drill-down vers les événements.

Les niveaux de gravité, rôles et escalades doivent être configurables.

## 13.1 Manager Override

Le pattern d’override doit rendre visibles :

- opération bloquée ;
- raison ;
- permission requise ;
- montant/seuil concerné ;
- demandeur ;
- approbateur ;
- méthode d’authentification ;
- résultat ;
- justification éventuelle.

Méthodes possibles selon policy : badge/carte employé NFC/RFID, QR professionnel, PIN, validation MANSA Pro, passkey, biométrie, appareil approuvé et maker-checker.

Le badge identifie la personne mais n’accorde jamais les droits à lui seul.

## 13.2 Business Incident Management

Patterns requis pour états équivalents à :

```text
DETECTED
OPEN
ACKNOWLEDGED
INVESTIGATING
ACTION_REQUIRED
RESOLVED
CLOSED
```

Un incident doit afficher les preuves corrélées, acteurs, caisse/site/appareil, transactions, approvals, timeline et résolution.

L’objectif est de réduire fortement fraude et erreurs et d’assurer la traçabilité, jamais de promettre zéro fraude absolue.

---

# 14. Audit et transparence

Les timelines d’audit doivent afficher acteur, rôle, action, ressource, site/appareil, ancienne/nouvelle valeur, date/heure, motif, approbateur, corrélation, incident et résultat selon permissions.

Pour les actions sensibles, l’historique est append-only : une correction produit un nouvel événement ; elle ne réécrit pas silencieusement l’ancien.

---

# 15. Commerce, inventaire et Loss Prevention

Le Design System doit couvrir Product, Variant, SKU, Barcode/QR, PhysicalItem, stock, mouvements, inventaires et emplacement.

Pour le retail RFID/EAS :

```text
PhysicalItem
-> ProductVariant
-> RFID/EPC tag
-> InventoryLocation
-> Sale
-> ExitEvent
```

Une alerte d’article détecté à une sortie sans vente correspondante peut afficher, lorsque disponibles : photo, référence, variante, taille/couleur, prix, porte, heure et établissement.

Les intégrations portiques/lecteurs doivent rester hardware-agnostic.

## 15.1 Mode inventaire employé / handheld

Sur smartphone, tablette ou terminal industriel compatible, l’UX doit permettre :

- scan barcode/QR/RFID ;
- photo et référence ;
- variante ;
- prix de vente selon droit ;
- stock rayon ;
- réserve ;
- entrepôt ;
- autres magasins ;
- commandes entrantes ;
- emplacement.

Les données coût/marge restent masquées lorsque le rôle ne les autorise pas.

---

# 16. POS, hardware et Store Operations Center

Le Design System doit être hardware-agnostic et couvrir tablette, PC, all-in-one, SmartPOS, multi-screen, customer display, scanner, imprimante, tiroir-caisse, balance, TPE, KDS et kiosk.

## 16.1 Device Setup Wizard

Patterns requis pour détection, association, test et dépannage guidés des imprimantes, scanners, tiroirs, balances, customer displays, KDS, terminaux MANSA Pay et autres périphériques.

Des **Peripheral Profiles** doivent pouvoir être appliqués par magasin/site.

## 16.2 Store Operations Center

Dans **MANSA Pro Business**, les propriétaires/HQ autorisés peuvent superviser leurs propres magasins, caisses, KDS, kiosques, imprimantes, états offline, files, incidents et versions.

Ce cockpit client ne doit pas être confondu avec **Mansa Control**, qui supervise la plateforme MANSA elle-même selon ses scopes internes.

---

# 17. KDS et Order & Workflow Display Engine

Le Restaurant Kitchen Display doit gérer sons, urgence, temps écoulé, stations cuisine/bar/dessert/packaging, routage multi-stations et statuts payée/acceptée/préparation/prête/remise, avec annulation/refund/partiel selon règles métier.

Le même socle peut servir de **Order & Workflow Display Engine** pour :

- Retail Picking / Order Display ;
- Garage Workshop Display ;
- Hotel Service Display ;
- pharmacie ;
- salon ;
- clinique ;
- click & collect ;
- boulangerie.

Chaque vertical doit avoir une UX métier propre ; ne pas copier exactement un écran de cuisine dans un garage ou un hôtel.

---

# 18. Kiosques

Les bornes commerciales sont des surfaces **MANSA Pro Commerce/POS + MANSA Pay**, pas un produit `Mansa Borne`.

Le Kiosk Experience Builder doit couvrir branding/white-label, menus, modifiers, upsell, promotions, fidélité, dine-in/takeaway, langues, accessibilité, offline, fleet et overrides HQ/franchise.

Les kiosques de services publics sont une catégorie différente. Le cash public doit rester limité aux cas réellement autorisés/documentés ; les GAB/DAB/agents restent les canaux de cash principaux, avec exceptions métier comme certains péages.

---

# 19. Reçus, factures, campagnes et QR

Le Design System conserve le moteur canonique Receipt/Invoicing pour les champs transactionnels et légaux.

Le **Receipt & Campaign Designer** peut personnaliser uniquement les zones non réglementaires : logo, branding, message, QR, fidélité, promo, jeu, survey, réseaux sociaux, site, conditions de retour, garantie ou coupon.

Les champs légaux et transactionnels ne doivent jamais être altérés par un template marketing.

## 19.1 Mansa QR Engine

Le QR transversal peut produire :

- QR officiel MANSA ;
- QR marchand brandé avec logo central lorsque scannabilité garantie ;
- paiement ;
- menu ;
- facture ;
- reçu ;
- fidélité ;
- promotion ;
- réservation ;
- commande ;
- ticket ;
- profil ;
- produit ;
- auth/access.

Le composant doit respecter quiet zone, contraste, error correction, test de scan et politiques de tokenisation/signature/expiration/usage unique selon cas.

Les campagnes peuvent être coordonnées entre reçu, customer display, kiosk, QR, Hub et autres surfaces autorisées.

---

# 20. Notifications visuelles et états

Le système doit fournir toast, snackbar, bannière, alerte inline, modale, badge, message de page et état global.

Un toast ne doit jamais porter seul une décision critique.

Les statuts financiers doivent être cohérents : créée, en attente, autorisée, terminée, échouée, annulée, remboursée, expirée, en révision, contestée et partiellement terminée lorsque pertinent.

Pendant un traitement financier : empêcher doublons, afficher progression, conserver référence, permettre reprise, ne pas annoncer le succès avant confirmation et gérer les délais partenaires.

---

# 21. Graphiques et données

Le système doit couvrir courbe, barres, aire, histogramme, jauge, comparaison, répartition, carte, heatmap et funnel.

Les graphiques financiers doivent afficher valeurs exactes et devise, éviter les effets trompeurs, offrir légende/export/vue tableau et gérer valeurs négatives/données manquantes.

---

# 22. Motion, haptique et sons

Tokens :

```text
motion.duration.instant
motion.duration.fast
motion.duration.normal
motion.duration.slow
motion.easing.standard
motion.easing.enter
motion.easing.exit
```

Animations : courtes, compréhensibles, jamais utilisées pour faire croire à un succès non confirmé.

Reduced motion doit réduire transitions, profondeur et mouvements rapides tout en conservant les feedbacks nécessaires.

Le retour haptique et les sons peuvent accompagner confirmation, erreur, scan, paiement, notification ou KDS, mais restent désactivables et toujours doublés d’un feedback visuel.

Cible de fluidité : 60 Hz minimum lorsque possible et 120 Hz sur matériel compatible, sans sacrifier batterie, mémoire ou réseau.

---

# 23. Réseau faible et offline

Patterns requis : statut hors ligne, opération en attente, brouillon local, synchronisation, conflit, retry, dernière mise à jour, images optimisées, cache et suppression des animations lourdes.

L’interface doit dégrader l’esthétique avant de dégrader la compréhension ou la sécurité.

---

# 24. Composants spécialisés par produit

## MANSA

Cartes, comptes, transactions, bénéficiaires, épargne, Invest, Crypto, Jeunes/famille, obligations/échéances, véhicule, services publics, fidélité et Jini.

## MANSA Pro

Employés, paie, carte pro, sous-compte, budget, centre de coûts, fournisseur, note de frais, approbation, stock, caisse, vente, remise, marge selon droit, multi-site, incident Business et Store Operations Center.

## MANSA Pay

Montant, moyen, NFC/QR/carte, lecteur, keypad, autorisation, refus, retry, reçu et terminal state.

## Hub

Lieu, produit, carte géographique, proximité, promotion, réservation, disponibilité et profil marchand.

## Services

Dossier, document, organisation, soumission, signature, validation, SLA, demande de complément et publication.

## Control

DataGrid dense, filtre avancé, sélecteur pays/organisation/produit, éditeur permissions, audit timeline, diff, maker-checker, risk score, incident timeline, graph relations, evidence, policy simulator, effective-policy viewer, rollout, feature flags, environment compare, provider health, device fleet, Financial Control Tower et War Room.

---

# 25. MANSA Services vs MANSA Pro Business

Les composants internes d’entreprise — employé, paie, carte professionnelle, budget, fournisseur, dépense, trésorerie, approbation, centre de coûts — appartiennent à **MANSA Pro Business**.

MANSA Services Entreprises est réservé aux workflows externes avec MANSA/institutions : onboarding partenaire, contrat, programme employeur, soumission, échange autorisé, statut et intégration.

Le Design System doit empêcher le retour visuel de l’ancien « Portail Entreprises » comme OS interne parallèle.

---

# 26. Services publics, véhicule et obligations

MANSA peut présenter des services publics lorsque MANSA agit comme canal/orchestrateur autorisé avec source officielle et base contractuelle/légale appropriée.

Patterns transverses :

- **Mon véhicule** : plaque, carte grise, VIN, marque/modèle, propriétaire lorsque légal, assurance, contrôle technique, vignette/taxe, parking/toll ;
- **Mes obligations & échéances** : vignette, assurance, contrôle technique, scolarité, municipal et autres obligations autorisées ;
- workflows `Services -> backend -> Control review -> approve/reject/request changes -> publication/effect`.

Le **Mansa Access & Mobility Engine** reste un moteur/module backend administré depuis Control, pas un produit autonome.

---

# 27. Jini

Jini est transversal. Ses composants peuvent expliquer, rechercher, résumer ou guider, mais aucune action critique ne doit être exécutée hors permissions, policies, approvals et audit.

Pour les actions sensibles, l’UX doit rendre visible la frontière entre recommandation IA et décision/validation humaine.

---

# 28. Personnalisation partenaire et white-label

Peuvent être configurés selon contrat : logo, nom, couleur secondaire, bannière, document, reçu, page de paiement ou kiosk.

La personnalisation ne doit ni masquer les mentions requises, ni rendre ambigu l’opérateur réel, ni affaiblir contraste, sécurité ou scannabilité.

---

# 29. Administration du Design System dans Mansa Control

Mansa Control est l’unique cockpit interne pour gouverner :

- tokens ;
- thèmes ;
- logos ;
- illustrations ;
- composants/variantes ;
- pays ;
- langues ;
- marques partenaires ;
- motion ;
- accessibilité ;
- templates ;
- feature flags ;
- versions ;
- publications ;
- dépréciations ;
- rollouts.

La gouvernance doit s’aligner sur les moteurs canoniques Control : Product Registry, Capability, Entitlement, Subscription/Bundle, Pricing/Commission, Limits/Quotas, Country/Jurisdiction, Provider Capability Matrix, RBAC/ABAC, Purpose-Based Access lorsque pertinent, Campaign Governance, Organization Overrides, Rollout/Scheduling, Audit/Maker-Checker et Usage/Analytics.

L’ordre de configuration effective suit :

```text
GLOBAL
-> COUNTRY
-> REGION
-> PRODUCT
-> SURFACE
-> PROVIDER
-> PLAN
-> SEGMENT
-> ORGANIZATION
-> USER
```

Les règles réglementaires et plus restrictives restent prioritaires.

---

# 30. Workspaces Control concernés

Le Design System doit prévoir des layouts adaptés aux workspaces : Finance, Fraud/Risk, Security/Privacy, KYC/KYB/Compliance, Support, Data/BI, Devices/Fleet, Partners, Product/Capabilities, Pricing/Commissions, Countries/Jurisdictions, Notifications/Communications, Campaigns/QR, Commerce/Business Operations, Incidents/War Room, AI/Jini Governance, Releases/Readiness et Public Services/Services review.

Patterns spécifiques : configuration simulator, effective-policy viewer, impact preview, bulk config, approval matrix, scheduled changes, audit diff, rollback prospectif, kill switch, rollout progressif, env compare, drift detection, release center, readiness checklist, dependency/provider alerts et operational calendar.

Fraud Simulation Lab/shadow mode, AI Action Firewall/Human Approval Gateway, anomaly-to-action, provider health, device fleet et financial control tower doivent réutiliser ces primitives.

---

# 31. Rôles Design System

Exemples :

```text
DESIGN_SYSTEM_OWNER
DESIGN_LEAD
PRODUCT_DESIGNER
UX_WRITER
ACCESSIBILITY_SPECIALIST
BRAND_MANAGER
FRONTEND_ENGINEER
MOBILE_ENGINEER
DESIGN_SYSTEM_REVIEWER
DESIGN_SYSTEM_AUDITOR
VIEWER
```

Permissions possibles :

```text
design_system.token.read
design_system.token.manage
design_system.component.read
design_system.component.manage
design_system.theme.manage
design_system.brand.manage
design_system.translation.manage
design_system.accessibility.review
design_system.release.create
design_system.release.approve
design_system.audit.read
```

---

# 32. Versionnement et dépréciation

Version sémantique `MAJOR.MINOR.PATCH`.

États : EXPERIMENTAL, BETA, STABLE, DEPRECATED, RETIRED.

Toute dépréciation doit fournir raison, remplacement, date, délai, guide, surfaces concernées et suivi d’adoption.

Les anciens labels produit doivent être considérés comme legacy lorsqu’ils entrent en conflit avec la cartographie canonique ; leurs fonctionnalités sont conservées et reclassées, pas supprimées.

---

# 33. Documentation et catalogue interactif

Chaque composant documente objectif, anatomie, variantes, états, comportement, accessibilité, contenu, mobile/web/terminal, exemples, erreurs à éviter et compatibilité.

Le catalogue interactif doit permettre prévisualisation, props, thème, produit/surface, langue, taille écran, erreurs, loading, dark/light, reduced motion et tests d’accessibilité.

---

# 34. Gouvernance

Flux recommandé :

```text
proposition
-> analyse
-> maquette
-> revue produit
-> revue technique
-> revue sécurité/risque si nécessaire
-> revue accessibilité
-> test
-> validation
-> publication/rollout
-> suivi
```

Toute nouvelle capability doit préciser produit propriétaire, surfaces, rôles/scopes, pays, entitlement, configuration Control, audit, accessibilité et stratégie de dépréciation.

---

# 35. Tests

Le Design System doit couvrir :

- tests unitaires ;
- tests composants ;
- tests visuels/regression ;
- clair/sombre ;
- produits et densités ;
- responsive ;
- clavier ;
- lecteurs d’écran ;
- contraste ;
- zoom/reflow ;
- reduced motion ;
- français, bambara, anglais, arabe et RTL ;
- montants/devises/dates ;
- réseau faible/offline ;
- performance/mémoire ;
- appareils anciens et terminaux limités ;
- rôles et navigation permission-aware ;
- surfaces MANSA Pro patron/manager/employé ;
- MANSA Pay ;
- kiosques/KDS/customer display ;
- Control haute densité.

Les tests utilisateurs doivent couvrir clients, indépendants, commerçants, patrons, managers, caissiers, vendeurs, serveurs, agents, étudiants, employés, administrateurs, utilisateurs âgés, personnes en situation de handicap et utilisateurs sur réseau faible.

---

# 36. Analytics UX et confidentialité

Événements possibles : rendu composant, erreur, abandon formulaire, validation échouée, mode accessibilité, dark mode, changement langue, offline, retry et aide ouverte.

Ne jamais transmettre PIN, OTP, CVV, PAN complet, mot de passe, champ sensible complet, document brut, biométrie, secret API, clé privée ou donnée financière inutile.

---

# 37. Modèles principaux

- DesignToken
- DesignTokenGroup
- BrandTheme
- ProductTheme
- ThemeVariant
- TypographyStyle
- ColorPalette
- SpacingScale
- RadiusScale
- ShadowStyle
- IconAsset
- IllustrationAsset
- MotionToken
- DesignComponent
- ComponentVariant
- ComponentState
- DesignPattern
- DesignTemplate
- AccessibilityRule
- LocalizationRule
- BrandCustomization
- ProductSurfaceProfile
- DensityProfile
- DesignSystemRelease
- ComponentDeprecation
- DesignSystemApproval
- DesignSystemAudit

---

# 38. Règles métier

1. Les produits partagent des fondations, pas une identité visuelle clonée.
2. La taxonomie canonique MANSA / Pro / Pay / Hub / Services / Control / public web est prioritaire.
3. Business est un espace de MANSA Pro, jamais une app autonome par défaut.
4. Commerce/POS et Agent sont des espaces/surfaces MANSA Pro.
5. MANSA Pay porte l’acceptation et les surfaces de paiement, pas l’OS Business.
6. Crypto, Invest et Jeunes restent des espaces internes MANSA par défaut.
7. Les composants et valeurs principales proviennent de tokens/configurations.
8. Les actions critiques privilégient compréhension et sécurité.
9. Les menus non autorisés sont absents.
10. RBAC+ABAC pilotent vues, données et actions.
11. Le prix de vente et le coût/marge peuvent avoir des droits différents.
12. Dark/light et reduced motion sont supportés.
13. Le Liquid Glass est dosé par produit et contexte.
14. Les interfaces restent utilisables sur réseau faible et matériel limité.
15. Les reçus protègent les zones légales ; le marketing n’altère pas les données transactionnelles.
16. Les QR respectent scannabilité et politiques de sécurité.
17. Les alertes critiques ne reposent pas sur la couleur seule.
18. Les manager overrides montrent clairement demandeur, approbateur et justification.
19. L’audit sensible est append-only.
20. RFID/EAS et hardware retail restent multi-vendeurs.
21. Les bornes commerciales sont des surfaces Pro + Pay, pas une app séparée.
22. Le Store Operations Center client reste dans Pro ; la supervision plateforme reste dans Control.
23. Les composants internes entreprise restent dans Pro Business ; Services Entreprises porte les workflows externes.
24. Jini ne contourne jamais permissions, policies, approvals ou audit.
25. Toute capability configurable doit être gouvernable depuis Control selon droits.

---

# 39. Critères d’acceptation

Le Design System est considéré aligné lorsque :

- la taxonomie produit canonique est utilisée partout ;
- aucun ancien nom legacy n’impose un produit autonome ;
- chaque produit possède une identité UX propre dans une même famille de marque ;
- Liquid Glass, densité et motion sont dosés par contexte ;
- clair/sombre, accessibilité, RTL et réseau faible sont couverts ;
- les montants, frais, devises, risques et statuts sont lisibles ;
- MANSA Pro est role-aware et permission-aware ;
- les vues patron et employé sont réellement séparées ;
- Business Cockpit, alertes, approvals, incidents, audit, RFID/inventaire et Store Operations Center disposent de patterns ;
- MANSA Pay possède ses patterns de paiement dédiés ;
- KDS, workflow displays, kiosques et hardware possèdent des règles adaptées ;
- reçus/campagnes/QR sont encadrés sans compromettre les données légales ;
- MANSA Services reste institutionnel/externe ;
- Mansa Control reste l’unique cockpit interne et gouverne les capacités configurables ;
- versionnement, tests, dépréciation, analytics et audit du Design System sont définis.

---

## 40. Documents canoniques liés

À lire conjointement avec :

- `docs/00-fondations/design-language-ux-patterns.md` ;
- `docs/06-applications/92-cartographie-produit-canonique-mansa-2026.md` ;
- `docs/06-applications/93-registre-supersession-cartographies-et-surfaces-legacy-mansa.md` ;
- `docs/06-applications/94-mansa-control-operating-model-entitlements-pricing-canonique.md` ;
- `docs/06-applications/102-mansa-pro-business-alerts-approvals-incidents-retail-controls-canonique.md`.

En cas de conflit de nommage avec un document historique, la cartographie canonique et le registre de supersession priment, sans supprimer les capacités métier utiles.