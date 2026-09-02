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

Niveaux recommandés : `INFO`, `WATCH`, `IMPORTANT`, `CRITICAL`.

Le routage peut dépendre du site, du rôle, du montant, du risque, de la répétition et du délai sans traitement.

Exemple configurable :

`cashVariance > 10_000 -> STORE_MANAGER`

`cashVariance > 50_000 -> STORE_DIRECTOR`

`cashVariance > 200_000 -> OWNER/FINANCE`

La même logique s’applique aux remboursements, ajustements de stock, remises, dépenses, fournisseurs et autres opérations sensibles.

### 4.3 Anti-spam et synthèse

Un patron multi-sites ne doit pas recevoir des centaines de notifications redondantes. Le système doit supporter déduplication, regroupement, cooldown, digest et résumé intelligent avec lien vers les preuves.

Jini peut expliquer les tendances et corrélations autorisées, mais ne devient jamais source de vérité financière et n’exécute aucune action sensible hors policy/approval/audit.

## 5. Manager Override et approbations POS/Business

Certaines opérations restent bloquées jusqu’à validation par un acteur disposant du scope requis : remboursement au-dessus d’un seuil, remise supérieure à la limite du caissier, changement manuel de prix, retour sans reçu, ouverture manuelle du tiroir, annulation d’une vente payée, ajustement stock négatif important, transfert exceptionnel, sortie de stock hors workflow, grosse dépense, paiement fournisseur, dépassement de budget, modification de compte de règlement ou clôture forcée.

Le workflow réutilise l’Approval Engine existant :

`REQUESTED -> PENDING -> APPROVED / DECLINED / EXPIRED / CANCELLED`.

### 5.1 Méthodes d’identification/step-up

Selon policy et matériel disponible : badge/carte employé NFC, badge RFID compatible, QR professionnel temporaire, PIN, approbation depuis MANSA Pro, passkey, biométrie sur appareil autorisé, appareil de confiance, maker-checker/double approbation.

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

Aucune conclusion automatique de « vol » ne doit être générée uniquement à partir d’un signal.

## 8. Retail Inventory & Loss Prevention

Commerce est étendu avec une capacité item-level retail sans créer de nouveau produit.

Chaîne conceptuelle :

`PhysicalItem -> ProductVariant -> RFID/EPC Tag -> InventoryLocation -> Sale -> ExitEvent`.

La solution doit supporter, selon matériel et contrat : EAS classique, RFID item-level, lecteurs fixes, portiques de sortie, lecteurs handheld, association tag/SKU/variant, inventaire rapide, transition d’état à la vente, événement de sortie sans vente correspondante et rapprochement vente/stock/sortie.

### 8.1 Alerte sortie article

Lorsque la technologie permet une identification item-level, l’alerte peut afficher : photo, référence, nom, variante, taille/couleur, prix de vente, magasin, porte, heure et statut de vente.

Le wording reste neutre : « article détecté à la sortie sans vente correspondante » et non « vol confirmé ».

### 8.2 Hardware abstraction

Les lecteurs/portiques RFID/EAS sont intégrés via la Device Abstraction Layer et le Fleet Management existants. Aucune marque n’est imposée comme dépendance architecturale.

## 9. Mode inventaire employé / handheld

MANSA Pro doit proposer un mode opérationnel adapté aux smartphones, tablettes et terminaux professionnels rugged.

Fonctions selon permissions : scan code-barres, scan QR, lecture RFID si matériel disponible, recherche SKU/nom/référence, stock rayon, réserve, entrepôt, autres magasins autorisés, commandes entrantes, emplacement, inventaire physique, réception/transfert.

Les données sensibles comme coût d’achat, marge ou profit restent masquées si le rôle ne les autorise pas.

## 10. POS, KDS et workflow display

Le POS reste matériel-agnostique : tablette, PC, all-in-one tactile, SmartPOS, multi-écrans, customer display, scanner, imprimante, tiroir, balance, MANSA Pay, KDS et kiosk.

### 10.1 Device Setup Wizard

Une expérience guidée doit pouvoir détecter/configurer imprimante, scanner, tiroir, balance, customer display, KDS, MANSA Pay et autres périphériques. La configuration est versionnée, auditable et réutilisable via profils de périphériques par site.

### 10.2 Store Operations Center

Dans MANSA Pro Business, les propriétaires/HQ autorisés peuvent superviser leurs propres magasins, caisses, KDS, kiosques, imprimantes, offline state, files, incidents, versions et métriques métier autorisées.

Ce cockpit client ne doit pas être confondu avec MANSA Control, qui supervise la plateforme MANSA et administre les politiques globales.

### 10.3 KDS restaurant

Le KDS doit supporter son de nouvelle commande, numéro, items/modifiers, temps écoulé, couleur/urgence, stations cuisine/bar/dessert/packaging et états cohérents avec l’orchestration de commande.

Chaîne recommandée : `PAID -> ACCEPTED -> IN_PREPARATION -> READY -> HANDED_OVER`, avec états complémentaires lorsque nécessaires.

### 10.4 Order & Workflow Display Engine

Le même socle technique peut servir à plusieurs secteurs sans imposer la même UX : Restaurant -> Kitchen Display ; Retail -> Picking/Order Display ; Garage -> Workshop Display ; Hôtel -> Service Display ; pharmacie, salon, clinique, boulangerie, click & collect -> vues métier dédiées.

## 11. Bornes self-service commerciales

Les bornes commerciales sont une surface `MANSA Pro Commerce/POS + MANSA Pay`, full white-label et hardware-agnostique.

Le Kiosk Experience Builder peut gérer logo, couleurs, accueil, catégories, produits, images/vidéos, menus, modifiers, tailles, sauces, upsell, recommandations, stock, promotions, fidélité, sur place/à emporter, langues, accessibilité, ticket/numéro, kitchen routing, horaires, paiements et mode dégradé.

Les chaînes supportent une hiérarchie HQ -> pays/région -> site -> borne avec paramètres obligatoires et overrides locaux autorisés.

Les kiosques publics de services restent distincts ; ils suivent leurs propres règles de paiement/cash déjà documentées.

## 12. Receipt & Campaign Designer

### 12.1 Source de vérité et frontière

La source de vérité reste `docs/modules/invoicing/facturation-recus-et-devis.md` (`MANSA Invoicing, Business Documents, Receipt & After-Sales Engine`). Les surfaces MANSA Pro et MANSA Pay réutilisent ce moteur ; elles ne possèdent jamais un moteur de reçus concurrent. Le contrat `76a-integration-recus-facturation-communications-mansa-pay-tpe.md` reste la référence d’intégration de la surface Pay/TPE.

Le `Receipt & Campaign Designer` est uniquement une couche de présentation/campagne au-dessus du document autoritatif. Il ne peut jamais modifier un montant, statut, moyen de paiement, identifiant transactionnel, taxe, numérotation, mention légale, preuve d’émission ou autre champ protégé.

### 12.2 Zones personnalisables

Selon pays, secteur, plan, organisation, site et policy, les zones non réglementaires peuvent inclure :

- logo, couleurs et branding ;
- message de remerciement ;
- QR ;
- fidélité/MansaPoints ;
- promotion ou coupon prochain achat ;
- jeu ou enquête ;
- réseaux sociaux/site web ;
- horaires/contact ;
- conditions de retour ou garantie, lorsque juridiquement approprié ;
- recommandation ou campagne contextuelle ;
- contenu localisé par langue/site.

Le rendu final doit clairement séparer **zone transactionnelle protégée** et **zone marketing/personnalisable**.

### 12.3 Campagnes dynamiques unifiées

Une campagne peut être ciblée par date, heure, site, pays, segment, montant, catégorie achetée, canal, consentement et règles locales. Le même objet de campagne peut être projeté, selon capability, sur :

`reçu -> customer display -> kiosk -> QR -> Mansa Hub -> autre surface autorisée`.

Les variations par site/franchise sont soumises aux contraintes HQ et aux overrides permis. Un changement de campagne ne modifie jamais un reçu déjà émis ; il ne change que la zone dynamique future ou la destination d’un QR lorsque cette destination est conçue comme dynamique et auditée.

### 12.4 Tracking et confidentialité

Les métriques peuvent couvrir affichage, scan, clic, conversion ou utilisation de coupon uniquement dans les limites de consentement, finalité, minimisation et rétention applicables. Aucune donnée de carte interdite ni donnée personnelle inutile ne doit être encodée dans un QR, log marketing ou événement analytics.

## 13. Mansa QR Engine transversal

### 13.1 Principe canonique

Le `Mansa QR Engine` est un moteur transversal partagé et non une application. Il est consommé par MANSA, MANSA Pro, MANSA Pay, Mansa Hub, MANSA Services et Mansa Control selon leurs responsabilités.

Usages possibles : paiements, menus, factures, reçus, fidélité, promotions, réservations, commandes, tickets, profils marchands, produits, accès/authentification et campagnes publicitaires.

### 13.2 Typologie

Le moteur doit distinguer au minimum :

- `STATIC_PUBLIC` : information publique non sensible ;
- `DYNAMIC_PUBLIC` : destination contrôlée pouvant évoluer ;
- `SIGNED_REFERENCE` : référence vérifiable ;
- `EXPIRING_TOKEN` : jeton expirant ;
- `ONE_TIME_TOKEN` : usage unique ;
- `PAYMENT_QR` : QR de paiement gouverné par MANSA Pay/Payment Orchestration ;
- `RECEIPT_QR` : accès au reçu gouverné par Invoicing/Receipt Engine ;
- `AUTH_ACCESS_QR` : accès/authentification avec step-up et anti-rejeu selon risque.

Un QR n’est jamais considéré sûr uniquement parce qu’il porte le logo MANSA.

### 13.3 Branding et qualité de scan

Les QR brandés peuvent intégrer un logo au centre uniquement si contraste, quiet zone, error correction, dimension minimale, ratio du logo, rendu imprimé/écran et tests de scan multi-device restent satisfaisants.

Le Designer doit fournir un `scan test` avant publication et refuser une configuration trop dégradée. Les versions destinées à ticket thermique, écran de borne, affiche et mobile peuvent utiliser des profils de rendu distincts.

### 13.4 Sécurité

Les QR sensibles transportent un identifiant/token opaque, signé ou vérifiable. Selon le cas : expiration, audience, scope, usage unique, nonce, révocation, anti-rejeu, rate limit, device binding ou step-up auth peuvent s’appliquer.

Aucune donnée sensible inutile n’est encodée en clair. Un QR de reçu ou paiement ne doit jamais exposer PAN complet, PIN, CVV/CVC, secrets provider ou credentials.

### 13.5 Cycle de vie

États recommandés : `DRAFT -> TESTED -> PUBLISHED -> PAUSED -> REVOKED -> EXPIRED` selon type. Une publication sensible est auditée et peut exiger maker-checker.

## 14. Gouvernance depuis MANSA Control

MANSA Control administre les politiques globales sans remplacer l’expérience patron dans MANSA Pro.

Control doit pouvoir configurer selon scope :

- catégories d’alertes et limites autorisées ;
- niveaux de gravité et modèles d’escalade ;
- policies d’approval/override et méthodes d’authentification permises ;
- seuils maximum/minimum ;
- capabilities RFID/EAS par pays/provider/device ;
- templates de kiosques et contraintes globales ;
- capabilities périphériques ;
- champs Receipt Designer autorisés/interdits par pays ;
- templates et versions de reçus/campagnes ;
- typologies QR autorisées par produit/surface ;
- contraintes de branding/scan/security des QR ;
- campagnes, consentements et limites de tracking ;
- rollout, version, environnement ;
- règles d’audit et maker-checker.

La configuration effective suit le canon :

`GLOBAL -> COUNTRY -> REGION -> PRODUCT -> SURFACE -> PROVIDER -> PLAN -> SEGMENT -> ORGANIZATION -> USER`.

Les hard gates Legal/Compliance/Security/Risk/Provider restent prioritaires.

Le Store Operations Center appartient au client dans MANSA Pro Business. MANSA Control voit la politique, la santé technique, les incidents plateforme et la gouvernance globale selon scope ; il ne remplace pas le cockpit patron.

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
13. Receipt & Campaign Designer ne peut altérer aucun champ légal, fiscal, financier ou transactionnel protégé.
14. La source de vérité des reçus/factures reste le moteur Invoicing canonique ; Pro et Pay ne créent aucun moteur concurrent.
15. Une campagne unifiée peut être projetée sur plusieurs surfaces sans muter les preuves transactionnelles passées.
16. Les QR sensibles utilisent tokenisation/signature/expiration/anti-rejeu selon le risque et ne contiennent pas de données sensibles inutiles.
17. Un QR brandé échoue à la publication s’il ne passe pas les contraintes de qualité de scan.
18. Store Operations Center reste dans Pro ; MANSA Control garde la supervision interne MANSA.
19. Tous les changements de policy restent audités, versionnés et soumis aux hard gates.
20. Les capacités Receipt/Campaign/QR sont administrables depuis Control par pays, produit, surface, organisation et rollout sans hardcode applicatif.