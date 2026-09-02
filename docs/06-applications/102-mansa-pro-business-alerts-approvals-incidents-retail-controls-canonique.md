# 102 — MANSA Pro Business Controls, alertes, approbations, incidents et protection retail

> **STATUT : CANONIQUE — COMPLÉMENT DES DOCUMENTS 92, 94 ET 95**
>
> Ce document ne crée aucun nouveau produit ni aucun second moteur transversal. Il consolide l’expérience MANSA Pro autour des moteurs existants de Notifications, Audit, RBAC/ABAC, Approval, Risk/Fraud, Commerce/POS, Device Management, Invoicing et MANSA Control.

## 1. Positionnement produit

MANSA Pro (`mansa.pro`) reste le produit professionnel unique. Il expose des espaces adaptatifs selon activité, taille, pays, rôle et entitlements :

- Indépendant ;
- Commerce / POS ;
- Business ;
- Agent.

`MANSA Pro -> Business` n’est pas une application séparée. Il s’agit du cockpit avancé pour organisations structurées, multi-sites, multi-équipes, multi-entités et besoins de trésorerie/approbation/reporting avancés.

MANSA Pay reste le produit d’acceptation/paiement. MANSA Control reste le cockpit interne de MANSA. MANSA Services reste le portail externe institutionnel/partenaire. Aucune capacité décrite ici ne doit recréer un produit autonome `Mansa Business`, `Mansa Inventory`, `Mansa Security`, `Mansa Kitchen` ou `Mansa Borne`.

## 2. Séparation stricte propriétaire / employés

L’appartenance à une organisation ne donne jamais automatiquement accès au cockpit propriétaire.

Le propriétaire/patron peut, selon permissions et offre, accéder à : chiffre d’affaires, trésorerie, comptes et sous-comptes, marges, coûts/achats lorsque pertinent, fournisseurs, paie, dépenses, profits, budgets, analytics, stock global, settlements, équipes, cartes professionnelles, approbations, multi-site, multi-entité, connectivité bancaire et reporting.

Les employés voient uniquement les fonctions nécessaires à leur travail. Exemples :

- caissier : caisse, ventes, retours autorisés, stock utile au poste ;
- vendeur : produits, prix de vente, commandes, disponibilité ;
- serveur : tables, commandes, paiements liés au service ;
- stock manager : inventaires, mouvements, réception, transfert selon scope ;
- comptable : factures, dépenses, comptes autorisés, rapprochements selon scope ;
- manager : équipe/site confié et actions autorisées ;
- agent : espace Agent uniquement si `agent.access` est actif.

Les menus et écrans interdits ne doivent pas apparaître. Une simple désactivation visuelle ne suffit pas : l’API applique le même deny serveur.

Le prix de vente peut être visible sans exposer prix d’achat, coût de revient, marge, profit ou limites de remise. Un employé peut posséder un sous-compte, budget ou carte et voir uniquement son disponible, ses dépenses, ses limites et ses opérations.

## 3. Modèle d’autorisation

Les permissions combinent RBAC + ABAC et peuvent dépendre simultanément de :

`role + action + dataType + amount + organization + legalEntity + site + team + subAccount + device + time + country + risk + context`.

Le principe est deny-by-default et least privilege. L’héritage de rôle ne doit jamais être interprété comme héritage automatique de la vue propriétaire.

## 4. Business Alert & Action Layer

MANSA Pro ajoute une couche métier au-dessus du Notification Engine existant :

`EVENT -> DETECTION/ANOMALY -> SEVERITY -> ROUTING -> ALERT -> ACTION -> ESCALATION -> INCIDENT -> EVIDENCE -> RESOLUTION`.

Cette couche ne remplace pas les Notifications ; elle décide quand un événement opérationnel doit devenir une alerte actionnable pour l’entreprise.

### 4.1 Familles d’alertes

Le moteur doit pouvoir couvrir au minimum :

- ventes anormales, chute brutale, activité hors horaires ;
- caisse non clôturée, écart de caisse, ouverture tiroir sans vente ;
- annulations, retours, remboursements ou remises inhabituels ;
- changement manuel de prix ou suppression sensible ;
- fraude interne ou tentative d’accès interdit ;
- stock faible, rupture, stock négatif interdit, forte démarque ;
- inventaire en retard, écart d’inventaire, pertes, casse, expiration ;
- sortie d’article sans vente correspondante lorsque RFID/EAS le permet ;
- paiements refusés anormalement, settlement retardé, rapprochement en écart ;
- TPE, caisse, imprimante, scanner, kiosk, KDS ou périphérique hors ligne ;
- commande payée non traitée, file KDS saturée, préparation en retard ;
- dépense employé inhabituelle, carte professionnelle hors policy ;
- budget presque consommé ou dépassé ;
- facture fournisseur critique, échéance, trésorerie prévisionnelle tendue ;
- document KYB/contrat/autorisation proche expiration ;
- offline trop long, appareil non conforme ou version obsolète.

### 4.2 Gravité et routage

Niveaux recommandés :

- `INFO` ;
- `WATCH` ;
- `IMPORTANT` ;
- `CRITICAL`.

Le routage peut dépendre du site, du rôle, du montant, du risque, de la répétition et du délai sans traitement.

Exemple configurable :

`cashVariance > 10_000 -> STORE_MANAGER`

`cashVariance > 50_000 -> STORE_DIRECTOR`

`cashVariance > 200_000 -> OWNER/FINANCE`

La même logique s’applique aux remboursements, ajustements de stock, remises, dépenses, fournisseurs et autres opérations sensibles.

### 4.3 Anti-spam et synthèse

Un patron multi-sites ne doit pas recevoir des centaines de notifications redondantes. Le système doit supporter déduplication, regroupement, cooldown, digest et résumé intelligent avec lien vers les preuves.

Une synthèse peut dire : « 7 événements importants : 2 écarts caisse, 1 rupture critique, 3 terminaux hors ligne, 1 anomalie de remboursement ».

Jini peut expliquer les tendances et corrélations autorisées, mais ne devient jamais source de vérité financière et n’exécute aucune action sensible hors policy/approval/audit.

## 5. Manager Override et approbations POS/Business

Certaines opérations restent bloquées jusqu’à validation par un acteur disposant du scope requis.

Exemples :

- remboursement au-dessus d’un seuil ;
- remise supérieure à la limite du caissier ;
- changement manuel de prix ;
- retour sans reçu ;
- ouverture manuelle du tiroir ;
- annulation d’une vente payée ;
- ajustement stock négatif important ;
- transfert exceptionnel ;
- sortie de stock hors workflow ;
- grosse dépense ;
- paiement fournisseur ;
- dépassement de budget ;
- modification de compte de règlement ;
- clôture forcée.

Le workflow réutilise l’Approval Engine existant :

`REQUESTED -> PENDING -> APPROVED / DECLINED / EXPIRED / CANCELLED`.

### 5.1 Méthodes d’identification/step-up

Selon policy et matériel disponible :

- badge/carte employé NFC ;
- badge RFID compatible ;
- QR professionnel temporaire ;
- PIN ;
- approbation depuis MANSA Pro ;
- passkey ;
- biométrie sur appareil autorisé ;
- appareil de confiance ;
- maker-checker / double approbation pour cas critiques.

Le badge identifie l’acteur ; il ne contient pas à lui seul ses pouvoirs. MANSA vérifie en temps réel rôle, permission, scope, statut, site, montant et risk context.

### 5.2 Traçabilité

Chaque override conserve au minimum : demandeur, approbateur, rôle, méthode d’authentification, action, ressource, montant si pertinent, site, appareil/caisse, horodatage, motif, résultat, corrélation, policyVersion et auditRef.

## 6. Audit métier immuable

Les opérations sensibles doivent produire des événements d’audit append-only. Un événement confirmé ne doit pas être réécrit ou supprimé silencieusement.

Une correction produit un nouvel événement référant à l’ancien avec auteur, motif, date, approbation et diff si pertinent.

Le journal métier doit permettre de reconstruire une séquence : ouverture caisse -> vente -> remise -> override -> ouverture tiroir -> remboursement -> écart -> clôture.

## 7. Business Incident Management

Une alerte devient incident lorsqu’elle exige suivi jusqu’à résolution.

États recommandés :

`DETECTED -> OPEN -> ACKNOWLEDGED -> INVESTIGATING -> ACTION_REQUIRED -> RESOLVED -> CLOSED`

avec états d’exception `REJECTED`, `FALSE_POSITIVE`, `ESCALATED` ou équivalents si le canon global les requiert.

Un incident agrège automatiquement les preuves et corrélations disponibles : ventes, paiements, caisse, stock, appareil, employés, approbations, alertes, documents, commentaires autorisés et actions correctives.

Aucune conclusion automatique de « vol » ne doit être générée uniquement à partir d’un signal. Le système signale une anomalie et permet à un acteur autorisé de vérifier.

## 8. Retail Inventory & Loss Prevention

Commerce est étendu avec une capacité item-level retail sans créer de nouveau produit.

Chaîne conceptuelle :

`PhysicalItem -> ProductVariant -> RFID/EPC Tag -> InventoryLocation -> Sale -> ExitEvent`.

La solution doit supporter, selon matériel et contrat :

- EAS classique ;
- RFID item-level ;
- lecteurs fixes ;
- portiques de sortie ;
- lecteurs handheld ;
- association tag/SKU/variant ;
- inventaire rapide ;
- désactivation/transition d’état à la vente lorsque l’intégration le permet ;
- événement de sortie sans vente correspondante ;
- rapprochement vente/stock/sortie.

### 8.1 Alerte sortie article

Lorsque la technologie permet une identification item-level, l’alerte peut afficher : photo, référence, nom, variante, taille/couleur, prix de vente, magasin, porte, heure et statut de vente.

Le wording reste neutre : « article détecté à la sortie sans vente correspondante » et non « vol confirmé ».

### 8.2 Hardware abstraction

Les lecteurs/portiques RFID/EAS sont intégrés via la Device Abstraction Layer et le Fleet Management existants. Aucune marque n’est imposée comme dépendance architecturale.

## 9. Mode inventaire employé / handheld

MANSA Pro doit proposer un mode opérationnel adapté aux smartphones, tablettes et terminaux professionnels rugged.

Fonctions selon permissions :

- scan code-barres ;
- scan QR ;
- lecture RFID si matériel disponible ;
- recherche par SKU/nom/référence ;
- stock rayon ;
- stock réserve ;
- stock entrepôt ;
- stock autres magasins autorisés ;
- commandes entrantes ;
- emplacement ;
- inventaire physique ;
- réception/transfert selon rôle.

Les données sensibles comme coût d’achat, marge ou profit restent masquées si le rôle ne les autorise pas.

## 10. POS, KDS et workflow display

Le POS reste matériel-agnostique : tablette, PC, all-in-one tactile, SmartPOS, multi-écrans, customer display, scanner, imprimante, tiroir, balance, MANSA Pay, KDS et kiosk.

### 10.1 Device Setup Wizard

Une expérience guidée doit pouvoir détecter/configurer, selon capacités : imprimante, scanner, tiroir, balance, customer display, KDS, MANSA Pay et autres périphériques. La configuration est versionnée, auditable et réutilisable via profils de périphériques par site.

### 10.2 Store Operations Center

Dans MANSA Pro Business, les propriétaires/HQ autorisés peuvent superviser leurs propres magasins, caisses, KDS, kiosques, imprimantes, offline state, files, incidents, versions et métriques métier autorisées.

Ce cockpit client ne doit pas être confondu avec MANSA Control, qui supervise la plateforme MANSA et administre les politiques globales.

### 10.3 KDS restaurant

Le KDS doit supporter son de nouvelle commande, numéro, items/modifiers, temps écoulé, couleur/urgence, stations cuisine/bar/dessert/packaging et états cohérents avec l’orchestration de commande.

Chaîne recommandée :

`PAID -> ACCEPTED -> IN_PREPARATION -> READY -> HANDED_OVER`

plus `CANCELLED`, `REFUNDED`, `PARTIALLY_READY` ou états équivalents si nécessaires.

### 10.4 Order & Workflow Display Engine

Le même socle technique peut servir à plusieurs secteurs sans imposer la même UX :

- Restaurant -> Kitchen Display ;
- Retail -> Picking/Order Display ;
- Garage -> Workshop Display ;
- Hôtel -> Service Display ;
- pharmacie, salon, clinique, boulangerie, click & collect -> vues métier dédiées.

## 11. Bornes self-service commerciales

Les bornes commerciales sont une surface `MANSA Pro Commerce/POS + MANSA Pay`, full white-label et hardware-agnostique.

Le Kiosk Experience Builder peut gérer logo, couleurs, accueil, catégories, produits, images/vidéos, menus, modifiers, tailles, sauces, upsell, recommandations, stock, promotions, fidélité, sur place/à emporter, langues, accessibilité, ticket/numéro, kitchen routing, horaires, paiements et mode dégradé.

Les chaînes supportent une hiérarchie HQ -> pays/région -> site -> borne avec paramètres obligatoires et overrides locaux autorisés.

Les kiosques publics de services restent distincts ; ils suivent leurs propres règles de paiement/cash déjà documentées.

## 12. Receipt & Campaign Designer

Le Receipt/Invoicing Engine canonique reste source de vérité des reçus, factures, avoirs et preuves de paiement.

MANSA Pro ajoute une couche de design/campagne limitée aux zones non réglementaires :

- logo/branding ;
- message ;
- QR ;
- fidélité ;
- promotion ;
- jeu ;
- enquête ;
- réseaux sociaux ;
- site web ;
- conditions de retour ;
- garantie ;
- coupon prochain achat.

Les champs légaux/transactionnels ne sont jamais modifiables par la couche marketing.

Les campagnes peuvent varier par date, heure, site, montant, segment et canal selon consentement, permissions et règles locales.

## 13. Mansa QR Engine transversal

Le moteur QR est partagé par l’écosystème et ne devient pas une app.

Usages possibles : paiements, menus, factures, reçus, fidélité, promotions, réservations, commandes, tickets, profils marchands, produits, accès/authentification et campagnes publicitaires.

Les QR brandés peuvent intégrer un logo au centre si contraste, quiet zone, error correction, taille du logo et tests de scan restent conformes.

Les QR sensibles transportent un identifiant/token opaque, signé ou vérifiable ; expiration, usage unique et révocation sont appliqués selon le cas. Aucune donnée sensible inutile n’est encodée en clair.

## 14. Gouvernance depuis MANSA Control

MANSA Control administre les politiques globales sans remplacer l’expérience patron dans MANSA Pro.

Control doit pouvoir configurer selon scope :

- catégories d’alertes et limites autorisées ;
- niveaux de gravité ;
- canaux ;
- modèles d’escalade ;
- policies d’approval/override ;
- méthodes d’authentification permises ;
- seuils maximum/minimum ;
- capabilities RFID/EAS par pays/provider/device ;
- templates de kiosques et contraintes globales ;
- capabilities périphériques ;
- campagnes/QR ;
- rollout, version, environnement ;
- règles d’audit et maker-checker.

La configuration effective suit le canon :

`GLOBAL -> COUNTRY -> REGION -> PRODUCT -> SURFACE -> PROVIDER -> PLAN -> SEGMENT -> ORGANIZATION -> USER`.

Les hard gates Legal/Compliance/Security/Risk/Provider restent prioritaires.

## 15. Design et UX

Shared Design DNA ne signifie pas interface clonée.

MANSA Pro adopte une identité professionnelle, dense et lisible. Le POS privilégie vitesse, grands targets tactiles, hiérarchie claire et couleurs sémantiques. Le cockpit patron privilégie synthèse, alertes, tendances et actions. Les écrans employés sont plus simples et limités au rôle.

Liquid Glass peut être utilisé avec retenue ; montants, confirmations, PIN, tables, incidents et données critiques gardent un contraste élevé.

Dark/Light, accessibilité, reduced motion, responsive mobile/tablet/web/POS et dégradation sur appareils/réseaux faibles sont obligatoires.

## 16. Critères d’acceptation

1. Aucun employé n’obtient le cockpit propriétaire par simple appartenance à l’organisation.
2. Une opération au-dessus du seuil est bloquée jusqu’à approbation valide.
3. Un badge seul ne contourne jamais RBAC/ABAC/policy.
4. Toute approbation sensible produit une preuve d’audit.
5. Les alertes sont routées vers le bon rôle et peuvent escalader.
6. Les digests réduisent le spam sans masquer les incidents critiques.
7. Un incident permet de reconstruire les événements corrélés.
8. Un signal RFID/EAS ne devient jamais automatiquement une accusation de vol.
9. Le stock item-level peut être rapproché d’une vente et d’un ExitEvent si la technologie le permet.
10. Le mode handheld masque les coûts/marges non autorisés.
11. KDS et Workflow Display réutilisent un socle commun mais ont une UX sectorielle.
12. Les kiosques commerciaux restent une surface Pro+Pay, pas un produit autonome.
13. Receipt & Campaign Designer ne peut pas altérer les champs légaux.
14. Les QR sensibles utilisent tokenisation/signature/expiration selon le cas.
15. Store Operations Center reste dans Pro ; MANSA Control garde la supervision interne MANSA.
16. Tous les changements de policy restent audités, versionnés et soumis aux hard gates.
