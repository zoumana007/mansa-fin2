# 13 — Architecture App Client, Mansa+ et expérience globale

## Objectif
Cette spécification consolide les décisions UX et produit récentes pour l’application client MANSA. Elle complète les modules métier existants sans les remplacer.

## Navigation principale — 5 espaces
La barre inférieure comporte cinq espaces. Sur l’accueil, chaque espace affiche icône + libellé. Lorsque l’utilisateur fait défiler l’écran vers le bas, les libellés disparaissent progressivement et seules les icônes restent visibles afin de libérer de l’espace, avec animation fluide et respect de l’accessibilité/réduction des animations.

1. **Accueil** — icône MANSA « M » dédiée, dont le visuel peut être changé depuis l’Admin sans nouvelle version de l’application.
2. **Virements** — envoyer, recevoir, bénéficiaires, transferts locaux/internationaux, Mobile Money et suivi « Où est mon argent ? ».
3. **Finances** — patrimoine consolidé, budgets, épargne/objectifs, investissements, crypto autorisée, banques connectées, factures et abonnements selon disponibilité.
4. **Mansa+** — fidélité, points, récompenses, boosts, marques, Miles, avantages, voyages, assurances, événements, billets, expériences, services partenaires et éditions spéciales. Le nom commercial reste configurable dans l’Admin pour permettre un futur rebranding.
5. **Services** — hub des services du quotidien selon les capacités activées.

**Crédit & Projets** est un sous-espace durable de **Finances** : simulation, demandes, offres partenaires, échéanciers, remboursements et projets restent des modules métier distincts, sans onglet primaire séparé.

L’Admin peut activer/désactiver un espace par pays, segment ou environnement lorsque la réglementation ou les partenaires ne permettent pas le service.

## En-tête global
L’en-tête est cohérent sur les cinq espaces :
- avatar/profil à gauche ;
- recherche universelle ;
- bouton contextuel dont la fonction change selon l’espace ;
- bouton Carte permanent à droite.

### Profil
Un toucher sur l’avatar ouvre le profil complet : informations personnelles, coordonnées bancaires, KYC, documents/relevés, sécurité, appareils/sessions, boîte de réception, aide, paramètres, préférences, abonnement et avantages.

L’utilisateur peut ajouter une photo. S’il n’a pas de photo, afficher **ses propres initiales** calculées depuis son nom/prénom, jamais une initiale générique MANSA. Prévoir avatar par défaut respectueux de la confidentialité si le nom n’est pas disponible.

### Bouton contextuel
Le bouton adjacent à Carte change selon le contexte : statistiques/analytics sur Accueil, outils d’investissement dans Finances, calendrier ou autre action pertinente dans Virements, etc. Sa destination, son icône et sa disponibilité sont configurables par module et par pays.

## Carte — accès global permanent
Le bouton Carte reste au même emplacement dans tous les espaces. Il ouvre **Portefeuille** avec les cartes existantes et l’ajout de nouvelles cartes.

### Portefeuille
Afficher les cartes physiques et virtuelles autorisées, carte éphémère, statut, quatre derniers chiffres, réseau, actions de gestion, et éventuellement DAB à proximité lorsque la donnée est disponible.

### Ajouter une carte
L’écran « Choisissez une carte » est piloté par configuration et peut proposer des onglets :
- Personnelle ;
- Pro ;
- Enfants/ados si juridiquement et contractuellement disponible ;
- Crypto uniquement si le partenaire, le pays et la réglementation le permettent.

Types possibles selon l’onglet : physique, virtuelle, éphémère/usage unique. Ne jamais promettre cashback, dépense crypto ou autre avantage sans produit/partenaire réellement actif.

L’Admin contrôle : catégories, ordre, textes, illustrations, couleurs, disponibilité pays/segment, frais, commissions, limites, conditions, réseaux, partenaires émetteurs, campagnes et feature flags.

## Accueil
L’accueil reste personnalisable et peut contenir :
- solde et comptes/portefeuilles ;
- actions rapides personnalisables ;
- centre « À faire » ;
- activité récente avec « Tout afficher » ;
- cartes sous l’activité ;
- patrimoine total ;
- widgets épinglés ;
- Smart Banners.

La section Cartes sous l’activité montre un carrousel compact des cartes importantes et renvoie vers le Portefeuille global.

## Smart Banners / carrés éditoriaux
Les cartes éditoriales rectangulaires visibles dans les différents espaces constituent un composant global réutilisable. Elles servent aux campagnes, nouveautés, pédagogie, offres partenaires, alertes non critiques et événements.

Elles sont entièrement pilotées depuis Admin : titre, sous-titre, image/vidéo légère, CTA, deep-link, pays, langue, segment, espace/écran, priorité, dates début/fin, fréquence, dismissible ou non, A/B test, tracking et règles d’éligibilité.

Les alertes réglementaires, KYC ou sécurité importantes ne doivent pas être masquées comme une publicité et disposent d’un composant distinct.

## MansaPoints
MansaPoints regroupe : solde de points, historique, gagner, utiliser, avantages, boosts, niveaux/statuts éventuels, marques, commerces locaux, catégories, offres proches, cartes cadeaux lorsque disponibles, Miles, séjours, eSIM et autres récompenses partenaires.

### Fiche marque avant redirection
Chaque marque dispose d’une fiche éditoriale avant l’action : logo, nom, courte présentation/bio, offre/récompense, disponibilité (en ligne/en magasin), conditions, durée éventuelle, étapes à suivre, délai d’achat, moyen de paiement éligible, exclusions et CTA.

Les offres peuvent fonctionner via API partenaire, tracking d’affiliation/deep-link, code promotionnel, cashback/points financés par le partenaire ou validation transactionnelle. Le mécanisme réel doit être explicite et auditable.

### Économie des partenariats
Le moteur doit supporter plusieurs modèles configurables : commission d’affiliation/CPA/CPS, commission sur vente, budget marketing de la marque, points/cashback cofinancés, frais de mise en avant, abonnement partenaire, partage de revenus et campagnes sponsorisées clairement identifiées lorsque nécessaire. Aucun taux n’est codé en dur.

Prévoir portail/onboarding partenaire : KYB, contrat, catalogue/offres, assets, règles de tracking, budget, facturation, reporting, réconciliation et suspension.

## Mansa+
Mansa+ est le hub des services et expériences au-delà des opérations financières courantes.

### Voyages
- compagnies aériennes et partenaires de réservation ;
- vols lorsque intégration disponible, sinon redirection partenaire clairement indiquée ;
- hôtels et séjours ;
- Miles/points ;
- eSIM ;
- assurance voyage ;
- avantages aéroport (lounges, fast-track, bagages, etc.) uniquement lorsqu’un partenaire les fournit ;
- offres locales et diaspora.

### Assurance
Assurance est un univers complet accessible depuis Mansa+ et peut aussi être exposé contextuellement ailleurs. Catégories configurables : auto/moto, habitation, santé, voyage, téléphone/appareils, achats, professionnelle/commerce, scolaire, micro-assurance, agricole/récolte/bétail et futures offres partenaires.

Parcours selon capacités du partenaire : découvrir/comparer, devis, souscription, paiement de prime, police/attestation, renouvellement, avenant, déclaration de sinistre, dépôt de photos/documents, suivi, décision et indemnisation. Les assureurs/courtiers restent abstraits derrière des connecteurs partenaires. Frais et commissions sont versionnés et configurables.

### Événements et billetterie
Mansa+ intègre concerts, événements sportifs, festivals, spectacles, conférences et autres expériences. L’organisateur configure date, lieu, capacité, catégories, prix et règles. Le billet numérique contient QR unique/signé, référence et informations événement. Le contrôle doit gérer validité, catégorie, anti-replay et billet déjà utilisé, y compris stratégie hors-ligne sécurisée lorsque nécessaire.

### Éditions limitées et grands événements
Le moteur de cartes/designs et campagnes doit permettre des éditions limitées sans recoder l’application : CAN 2027 / grands événements sportifs si les droits et partenariats sont obtenus, événements AES, festivals, fêtes nationales, artistes/équipes/organisations sous licence, campagnes culturelles ou touristiques.

Les droits de marque, logos, compétitions, équipes et visuels doivent être vérifiés contractuellement avant publication. Une édition limitée peut avoir période de commande, stock, prix, segment, pays, design, packaging, avantages, badge collection et règles de fin de campagne configurables.

## Inbox intelligente et actions requises
Une Inbox MANSA centralise paiements reçus, remboursements, points, documents, KYC, factures, abonnements, crédit, assurance, sécurité, partenaires et support. Chaque message peut contenir une action directe autorisée.

Le centre « À faire » remonte les actions réellement requises : document, carte à activer, paiement échoué, information réglementaire, etc.

## Recherche universelle
Recherche transversale sur transactions, bénéficiaires, factures, marques/offres, services, support et contenus autorisés. Les résultats respectent les permissions, le pays et la confidentialité. Recherche vocale via Jini possible si activée.

## Expérience financière
Conserver : patrimoine consolidé, timeline financière et événements futurs, reçus enrichis, suivi des transferts, mode diaspora, carnet familial, dépenses cash, objectifs intelligents, mode voyage, centre sécurité, mode confidentialité, faible connexion et accessibilité.

## Jini contextuel
Jini intervient dans les écrans pertinents pour expliquer une transaction, une offre, des dépenses ou guider une opération. Jini ne contourne jamais les contrôles d’autorisation, confirmations ou exigences réglementaires.

## Administration dynamique
Principe central : les contenus commerciaux et une grande partie de l’expérience doivent évoluer sans nouvelle publication mobile. Admin gère notamment navigation autorisée, Smart Banners, contenus, partenaires, marques, assureurs, compagnies de voyage, organisateurs, événements, cartes/designs, campagnes, pays, segments, langues, dates, points, récompenses, frais/commissions, feature flags et ordre d’affichage.

Toutes les modifications sensibles sont auditées, versionnées, soumises à RBAC/ABAC et, pour les paramètres financiers/réglementaires critiques, à validation à quatre yeux si configurée.

## Règles d’intégration
- Ne pas copier l’identité visuelle ou les actifs propriétaires d’une autre fintech ; utiliser les captures uniquement comme référence fonctionnelle/UX.
- Chaque promesse visible doit correspondre à une capacité réellement active dans le pays concerné.
- Les modules existants (Assurance, Crédit, Investissements, Crypto, Pass/Control, Factures, Abonnements, Open Banking, API, etc.) restent sources métier ; ce document définit surtout leur exposition dans l’app client.
- Toute intégration externe passe par une abstraction partenaire afin de changer de fournisseur sans réécrire l’expérience client.
