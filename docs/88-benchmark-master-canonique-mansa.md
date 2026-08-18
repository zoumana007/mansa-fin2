# 88 — Benchmark Master canonique MANSA

## 1. Statut, objet et règle de priorité

Ce document est l’extension canonique de référence pour toutes les vagues de benchmark produit validées pour MANSA à partir de Qonto, Revolut/Revolut Business, N26, Monzo, Nubank, Wise/Wise Business, PayPal, Cash App, Mercado Pago, GCash, M-PESA, Wave, Orange Money/Max it, Moniepoint, OPay, Chipper Cash, Stripe, Adyen, Square, Shopify POS, SumUp, Paystack, Flutterwave et autres références analysées.

Il ne remplace pas les fondations, architectures, matrices, documents d’applications, sécurité, finance, ledger, partenaires ou gouvernance déjà présents. Il les complète et prévaut uniquement sur les points explicitement validés ici lorsqu’une ambiguïté existe.

Toute capacité décrite dans ce document est une exigence produit/documentaire, pas une déclaration de disponibilité commerciale ni d’implémentation en production.

### Règle réglementaire absolue

MANSA ne doit jamais présenter comme disponible une capacité bancaire, assurance, crédit, investissement, émission de carte, IBAN/coordonnée bancaire dédiée, Tap to Pay, prélèvement, dépôt de capital, eSIM, USSD, cash-out, épargne rémunérée, financement ou autre capacité réglementée si au moins une condition n’est pas satisfaite :

- partenaire habilité et contracté ;
- pays et réglementation compatibles ;
- certification ou schéma requis disponible ;
- configuration/feature flag/capability flag activé ;
- conformité, sécurité et opérations validées ;
- UX et conditions tarifaires publiées ;
- observabilité, réconciliation, support et rollback opérationnels.

Par défaut, toute fonction dépendante d’un tiers est `PARTNER_OR_REGULATION_DEPENDENT` tant qu’elle n’est pas explicitement ouverte pour un pays/segment.

---

## 2. Taxonomie obligatoire de couverture

Toute matrice de capacité MANSA doit utiliser les statuts suivants :

- `PRESENT_EXPLICIT` : exigence explicitement documentée avec UX, règles, dépendances et critères d’acceptation suffisants ;
- `PARTIAL` : une partie de l’exigence existe, mais le parcours, les règles ou l’intégration restent incomplets ;
- `ABSENT` : aucune couverture explicite suffisante ;
- `BACKEND_ONLY` : brique backend ou modèle existe sans expérience utilisateur/exploitation complète ;
- `UX_INSUFFICIENT` : fonctionnalité théorique présente mais surface, états, erreurs, contrôles ou compréhension utilisateur insuffisants ;
- `PARTNER_OR_REGULATION_DEPENDENT` : capacité autorisée seulement lorsqu’un partenaire, contrat, certification, rail, pays ou cadre légal la permet.

Une capacité n’est jamais considérée comme couverte parce qu’une brique voisine existe. Exemple : un wallet générique ne couvre pas automatiquement Money Spaces, un moteur de paiement ne couvre pas Universal Pay Sheet, une carte virtuelle ne couvre pas une carte jetable avec lifecycle automatique.

Après intégration de ce document, les exigences ci-dessous sont `PRESENT_EXPLICIT` au niveau documentaire canonique, mais leur état d’implémentation réelle doit être évalué séparément dans les matrices de delivery/production readiness.

---

# 3. Exclusion explicite et irrévocable — Mode Rue / Safe Contexts

Le bloc suivant est REFUSÉ et ne doit pas être réintroduit sous un autre nom :

- Nubank-style `Mode Rue` ;
- Safe Places / Safe Contexts ;
- Trusted Wi-Fi / Trusted Networks utilisés pour modifier automatiquement limites ou permissions ;
- profils de sécurité basés sur lieu, localisation, GPS, proximité ou réseau ;
- limites automatiques hors zone dite sûre ;
- score ou checklist de posture sécurité visible à l’utilisateur ;
- surveillance géographique intrusive destinée à modifier automatiquement le comportement financier.

### Protections universelles conservées

Restent obligatoires et indépendantes de la localisation :

- gestion appareils et sessions ;
- passkeys, MFA et facteurs adaptatifs autorisés ;
- récupération de compte ;
- parcours téléphone/SIM perdu ;
- gel/dégel cartes ;
- anti-arnaque et avertissements contextuels ;
- bénéficiaires de confiance ;
- recipient verification lorsque le rail le permet ;
- alertes utilisateur ;
- limites choisies/configurées par utilisateur ou par politique non fondée sur la localisation ;
- contrôles contextuels par appareil, canal, horaire, ancienneté du bénéficiaire, montant, risque transactionnel, statut KYC, type d’opération ;
- protection fraude/AML côté plateforme.

---

# 4. Première vague — MANSA Pro / Qonto-like, sans copie de marque

## 4.1 Création d’entreprise de bout en bout

MANSA Pro doit pouvoir orchestrer la création d’entreprise via partenaires et administrations habilités :

1. choix de forme juridique autorisée ;
2. collecte informations fondateurs/bénéficiaires effectifs ;
3. génération/collecte documents ;
4. vérification identité/KYB ;
5. dépôt de capital via acteur habilité lorsqu’applicable ;
6. transmission au partenaire/administration ;
7. suivi d’étapes et pièces manquantes ;
8. réception d’identifiants/documents officiels ;
9. ouverture/activation des capacités financières permises ;
10. audit complet et consentements.

Chaque étape doit avoir statuts, délais estimés non garantis, erreurs, reprises, responsabilités et preuve de traitement.

## 4.2 Sous-comptes professionnels et coordonnées dédiées

Supporter des sous-comptes/espaces d’entreprise avec coordonnées bancaires ou identifiants dédiés uniquement lorsque le partenaire le permet. Les fonds doivent rester juridiquement et comptablement traçables. Les règles d’ownership, permissions, visibilité, clôture, migration et réconciliation sont obligatoires.

## 4.3 Prélèvements et mandats

Prévoir :

- création/gestion de mandats ;
- consentement ;
- états pending/active/suspended/revoked/expired ;
- retry contrôlé ;
- notifications ;
- disputes/chargebacks si rail compatible ;
- rapprochement ;
- capability flag par pays/partenaire.

## 4.4 Corporate Bank Connectivity

Créer une couche générique, non liée à un seul fournisseur :

- EBICS si pertinent ;
- Open Banking / API bancaires ;
- SFTP sécurisé ;
- protocoles locaux ;
- fichiers de paiement/relevé ;
- récupération de soldes et transactions ;
- signature/maker-checker ;
- mapping multi-banques ;
- reprise/idempotence ;
- monitoring SLA.

## 4.5 Notes de frais automatisées

MANSA Pro doit permettre :

- photo de reçu ;
- import email/fichier ;
- OCR lorsque approprié ;
- extraction montant/date/fournisseur/taxe ;
- rapprochement avec transaction ;
- détection doublons ;
- justificatif manquant ;
- règles de politique ;
- validation manager ;
- export comptable ;
- conservation selon politique et réglementation.

## 4.6 Politiques de dépenses employés

Les cartes/employés peuvent recevoir :

- limites par période ;
- catégories/MCC permises ou interdites ;
- paiements online/international/ATM/contactless selon capacité ;
- budget/projet/équipe ;
- justificatif obligatoire ;
- approbation au-delà d’un seuil ;
- horaires professionnels si la politique l’exige, sans géolocalisation intrusive ;
- suspension immédiate ;
- journal d’audit.

## 4.7 Synchronisation RH → finance

Prévoir connecteurs RH ou imports contrôlés pour : arrivée/départ, équipe, rôle, manager, centre de coût, cartes, dépenses, budgets et révocation automatisée des accès financiers selon règles maker-checker.

## 4.8 Mass Payments et payroll orchestration

Supporter lots de paiements : salaires, fournisseurs, remboursements, commissions. Exiger validation, simulation, contrôle doublons, idempotence, statut par ligne, reprise partielle, rapprochement et export. Payroll est orchestration via partenaires habilités et non promesse d’être employeur/payroll provider dans tous les pays.

## 4.9 Advanced Bill Pay

Flux complet : réception facture → extraction → contrôle fournisseur → échéance → approbation → financement source → paiement → preuve → rapprochement → archivage. Détecter doublons, changements sensibles de coordonnées fournisseur et anomalies.

## 4.10 Mini-boutique / online store

Permettre un store simple : catalogue, prix, stock basique, variantes, disponibilité, commande, checkout, paiement, livraison/retrait, remboursement, analytics. Ne pas positionner MANSA comme plateforme e-commerce universelle complète si le périmètre ne le permet pas.

## 4.11 Virtual Terminal

Permettre saisie de paiement à distance uniquement si acquéreur/PCI/partenaire l’autorise. Contrôles fraude renforcés, permissions, limites, journalisation et conformité PCI sont obligatoires.

## 4.12 Invoice → POS/TPE

Une facture/devis doit pouvoir générer une demande de paiement ouvrable sur POS/TPE/QR/deep-link. La référence facture doit survivre au paiement, remboursement et rapprochement.

## 4.13 Checkout de marque configurable

MANSA Pro peut configurer logo, nom, couleurs autorisées, domaine/redirects, moyens de paiement, langues, reçu, mentions légales, ordre des rails et fallback, sans permettre HTML/JS arbitraire non contrôlé.

## 4.14 Fallback de moyens de paiement

Le checkout peut proposer plusieurs rails selon coût, disponibilité, pays, risque et préférence utilisateur. Aucun fallback ne doit changer silencieusement le moyen choisi après consentement.

## 4.15 Merchant balance distinct et settlement lisible

Lorsque pertinent, séparer clairement :

- ventes brutes ;
- refunds ;
- disputes ;
- frais ;
- réserves ;
- montants en attente ;
- disponible ;
- settlement envoyé ;
- settlement reçu ;
- écarts/réconciliation.

## 4.16 Abonnements marchands

Supporter plans, essais, cycles, prorata si permis, pause, résiliation, retry, dunning, factures, webhook et changements tarifaires soumis à consentement/notification conforme.

## 4.17 Organisation multi-devises par équipes

Les entreprises peuvent gérer devises par compte/espace/équipe avec droits, budgets, taux appliqué, frais explicites, provenance FX et exposition consolidée.

## 4.18 Business savings / réserves

Coffres/réserves d’entreprise. Toute rémunération/yield dépend d’un partenaire habilité et ne doit jamais être présentée comme garantie MANSA.

## 4.19 Working capital basé activité

Le scoring peut utiliser données d’activité autorisées pour proposer un financement via prêteur habilité. MANSA ne doit pas promettre approbation. Afficher coût total, échéancier, prêteur, critères, consentement et droit applicable.

---

# 5. Deuxième vague — Client

## 5.1 Compte joint et espaces partagés

Supporter compte joint ou espaces partagés selon droit/partenaire avec ownership légal explicite, titulaires, permissions, retrait d’un membre, décès/incapacité, fermeture, litiges, relevés, plafonds, gel et audit.

## 5.2 Income / Salary Sorter

À réception d’un salaire/revenu identifiable : proposer ou exécuter selon règles consenties une répartition vers dépenses, loyer, factures, Spaces/coffres, épargne partenaire, investissement partenaire et argent disponible. Toujours permettre modification, désactivation et visibilité de la règle.

## 5.3 Cartes liées aux coffres/budgets

Une carte peut être rattachée à un Space/budget. Fallback vers solde principal configurable, désactivé par défaut. Montrer clairement la source de fonds au paiement.

## 5.4 Split Bill

Créer partage depuis transaction ou montant libre : participants, montants égaux/personnalisés, demandes, rappels, paiements partiels, statut, expiration, annulation, deep-link et non-utilisateurs selon rail disponible.

## 5.5 Cagnottes intégrées

Créer une cagnotte depuis transaction, voyage, événement ou groupe. Définir objectif, contributions, visibilité, participants, expiration, remboursement/fermeture, destination de fonds et règles légales.

## 5.6 MANSA Junior / Kids & Teens

Lifecycle complet :

- compte supervisé ;
- parent/co-parent ;
- Approved/Trusted Contacts pour mineur ;
- argent de poche automatique ;
- limites ;
- restrictions âge/MCC/catégories ;
- carte adaptée ;
- notifications tuteur ;
- rewards adaptés ;
- éducation financière ;
- transition Junior → Teen → Adult ;
- récupération/fermeture ;
- conformité mineurs par pays.

## 5.7 Plusieurs wallets/comptes personnels logiques

Supporter plusieurs Spaces/wallets logiques tout en conservant une source de vérité ledger unique, ownership clair et séparation disponible/coffres/épargne/investissements/fonds bloqués.

## 5.8 Recipient Verification / Hakikisha-like

Avant envoi, afficher identité/nom vérifié lorsque rail/partenaire le permet. En cas de mismatch, alerte explicite. Ne jamais inventer un statut vérifié si la donnée n’existe pas.

## 5.9 Bénéficiaire sans MANSA / smartphone

Lorsque légal et rail disponible : code, cash-out agent, voucher, SMS/USSD ou autre mécanisme sécurisé. Exiger expiration, usage unique, identité/contrôle risque proportionné, anti-fraude, annulation et remboursement automatique si non retiré.

## 5.10 Mini Apps / Embedded Services dans MANSA Services

Services embarqués isolés, permissionnés et révocables : scopes, consentement, données minimales, sandbox, CSP/webview sécurisée si utilisée, paiement via moteur MANSA, jamais accès direct au ledger, audit, catalogue et kill-switch.

## 5.11 Factures personnelles

UX normalisée : `À payer`, `En retard`, `Payé`, `Partiellement payé`, `Échec`, `Annulé`, avec échéance, montant, fournisseur, source de financement, auto-pay si autorisé, preuve et rappel.

## 5.12 Patrimoine / net worth

Consolider actifs et passifs MANSA + sources externes consenties. Distinguer valorisation réelle, estimation, données retardées et actifs non liquides. Ne pas présenter une approximation comme solde disponible.

## 5.13 Financial Health Score

Score pédagogique interne distinct de tout bureau de crédit. Montrer facteurs, limites et conseils ; ne pas promettre crédit. Séparation stricte des données/UX avec Credit Bureau Score lorsqu’un bureau habilité existe.

## 5.14 Éducation financière contextuelle Jini

Jini explique transaction, frais, budget, score santé, échéance et concepts. Il peut préparer une action, mais toute action financière est exécutée par moteurs déterministes sécurisés et soumise aux autorisations normales.

## 5.15 Pay-now / Pay-later orchestration

MANSA peut présenter financement partenaire lorsque disponible. Afficher coût total, échéancier, partenaire, APR/taux si requis, conséquences retard et consentement avant engagement.

## 5.16 Rewards stacking

Cumuler plusieurs avantages compatibles (MANSA, marchand, partenaire) avec règles d’éligibilité transparentes, plafonds, expiration et ordre d’application.

## 5.17 Suivi commande/colis

Afficher tracking lorsque marchand/logisticien fournit événements. Ne jamais inventer un statut. Supporter `commande reçue`, `préparation`, `expédiée`, `en livraison`, `livrée`, `exception`, `retour`.

## 5.18 Travel Hub

Centraliser cartes voyage, devises, FX, eSIM si partenaire, assurances si partenaire, pass/transport, budgets, réservations liées, alertes frais, documents utiles et Travel Setup Wizard.

## 5.19 Fonds à finalité restreinte

Coffres/fonds avec règles d’usage lorsque juridiquement et techniquement possibles : éducation, santé, voyage, projet, mineur. Toute restriction doit être explicite et réversible selon contrat.

## 5.20 Faible réseau / USSD / SMS / agent

Prévoir expériences dégradées via partenaires : consultation limitée, initiation, code de retrait, notification, agent. Aucun secret complet par SMS. Signature, TTL, anti-replay, quotas, idempotence et logs requis.

---

# 6. Troisième vague — Commerce / POS / Omnicanal

## 6.1 Omnicanal réel

Identité produit, client, stock, commande, paiement et retour doivent rester cohérents entre boutique, web, POS/TPE, mobile, livraison et entrepôt.

## 6.2 Buy online, pickup/return cross-store

Commander en ligne, retirer en magasin, retourner dans autre magasin si politique le permet. Réserver stock, gérer exceptions, frais, remboursements, taxes et reversement.

## 6.3 Endless aisle

Si article indisponible localement, proposer stock d’un autre magasin/entrepôt et livraison/retrait. Afficher disponibilité réelle et délais.

## 6.4 Send cart

Un vendeur peut préparer panier et envoyer lien/deep-link au client. Le prix et stock doivent être revalidés au paiement.

## 6.5 Draft carts/orders multi-appareils

Sauvegarde serveur avec versioning, ownership, merge/conflit, expiration, reprise et audit des paniers/commandes brouillons.

## 6.6 Inventaire à états

Au minimum : `ON_HAND`, `RESERVED`, `AVAILABLE`, `IN_TRANSIT`, `DAMAGED`, `RETURNED_PENDING`, `QUARANTINED`, `LOST`, `COMMITTED`, avec journal de mouvements.

## 6.7 Rééquilibrage et prévisions stock

Suggestions basées ventes/saisonnalité/lead time, jamais modifications irréversibles sans confirmation selon politique. Transferts inter-sites traçables.

## 6.8 Clienteling et profil client unifié

Historique achats, préférences consenties, fidélité, tickets, retours, notes privées conformes, consentements marketing et segmentation. Minimisation et droits privacy obligatoires.

## 6.9 Checkout validations

Revalidation prix, stock, taxe, remise, promotion, identité vendeur, moyen de paiement, limites et état terminal avant capture.

## 6.10 Smart Grid POS configurable

Grille de raccourcis : produits, catégories, actions, remises, favoris, fonctions rôle-dépendantes, profils par magasin et synchronisation contrôlée.

## 6.11 Split payment

Répartir une commande entre espèces, carte, Mobile Money, wallet, bon, points+argent ou autres rails permis. Chaque tender doit avoir son statut et sa part de remboursement.

## 6.12 Parked / Save Cart

Mettre panier en attente avec identifiant, vendeur, terminal, TTL et reprise multi-device si autorisée.

## 6.13 Custom Sale

Vente libre contrôlée avec libellé, prix, taxe, catégorie, permission, justificatif et règles anti-abus.

## 6.14 Reçu numérique relié au profil

Email/SMS/app/QR selon consentement, sans obliger collecte excessive. Reçu relié à transaction, commande, remboursements et garantie.

## 6.15 Customer Display

Écran client : articles, total, remise, pourboire si applicable, paiement, consentement reçu, fidélité ; aucune donnée interne employé.

## 6.16 Attribution et commissions vendeurs

Attribution vente par vendeur/équipe/canal, commissions fixes/variables/paliers, reversals sur remboursement, période de maturation et audit.

## 6.17 PIN POS individuel / shift

Identité employé distincte, ouverture/fermeture de shift, permissions, override manager, timeout et audit. Ne pas partager un PIN collectif par défaut.

## 6.18 Cash drawer management

Float initial, mouvements, paid-in/paid-out contrôlés, comptage, écarts, fermeture, double contrôle au-delà seuil, réconciliation.

## 6.19 Acomptes / no-show

Réservation et commande peuvent demander acompte. Politique remboursement/no-show explicite avant paiement.

## 6.20 Contrats/fichiers liés client ou réservation

Stockage document sécurisé, permissionné, versionné, avec durée de conservation et audit.

## 6.21 Customer notes avec privacy

Notes limitées à usage légitime, accès restreint, interdiction de données sensibles non nécessaires, modération/audit et droits utilisateur selon loi.

## 6.22 Marketing depuis données Commerce

Segments consentis, campagnes, coupons et audiences ; séparation des finalités, opt-out, fréquence, provenance données et interdiction d’utiliser données financières sensibles sans base légale.

## 6.23 Shipping / fulfillment / local delivery

Pick-pack-ship, transporteur, tracking, preuve, exception, retour, livraison locale, zones, frais, ETA et réconciliation logistique/paiement.

## 6.24 Stock magasin / entrepôt / véhicule

Chaque location possède stock et mouvements. Les véhicules sont des emplacements logistiques, pas des comptes financiers.

## 6.25 Unified commerce/payment orchestration

Un Payment Orchestration Layer choisit/routage/fallback selon capacités, coût, SLA, risque et préférence, tout en préservant consentement et idempotence.

## 6.26 Routing / optimisation

Smart routing configurable et audité, avec kill-switch et règles par pays/rail ; jamais de reroutage opaque modifiant le coût après validation.

## 6.27 Financement commerçant

Via prêteur habilité, fondé sur activité autorisée. Transparence coût, partenaire, échéances, retenues éventuelles et droit applicable.

## 6.28 Issuing / cartes employés Commerce

Cartes d’entreprise selon partenaire, limites, catégories, équipes, justificatifs, freeze et settlement relié aux comptes pro.

## 6.29 Online store simple

Même catalogue/stock/commandes que POS lorsque configuré. Ne pas dupliquer le système de vérité.

## 6.30 Devis → facture → paiement → rapprochement

Un document commercial conserve identifiant stable et transitions d’état jusqu’au paiement/réconciliation/remboursement.

## 6.31 Cash-flow par canal

Rapports par magasin, POS, web, Mobile Money, carte, espèces, livraison, settlement et période ; distinguer ventes, cash réel, créances et fonds en transit.

---

# 7. Quatrième vague — Protection, Super-App, familles et capacités graduées

## 7.1 Account tiers / capability ladder

Capacités selon niveau KYC/KYB, pays, âge, risque et partenaire. Montrer ce qui est disponible, verrouillé, requis pour débloquer et pourquoi.

## 7.2 Embedded Protection / scam / purchase protection

Protection via assureur/partenaire lorsque requise. Définir éligibilité, exclusions, preuve, claim, statut, recours, coût et responsabilité.

## 7.3 Marketplace assurance multi-besoins

Catalogue auto/voyage/santé/appareil/achat/etc. seulement avec assureurs/courtiers habilités. Comparaison transparente, documents, renouvellement, claim et résiliation.

## 7.4 Savings Marketplace multi-banques

Comparer offres de partenaires habilités : taux, durée, liquidité, garantie éventuelle, fiscalité et risque. MANSA n’invente aucun rendement.

## 7.5 Marketplace investissement

Produits d’investissement via partenaires habilités, suitability/appropriateness lorsque requis, documentation risque, frais, exécution, valorisation et reporting.

## 7.6 Lifestyle / Super-App Services

Catalogue extensible de services MANSA Services via mini-apps/connecteurs permissionnés et isolés.

## 7.7 Ship & Deliver

Orchestration expédition/livraison, achat d’étiquette si partenaire, tracking, coût, preuve et réclamation.

## 7.8 Jobs / opportunités optionnelles

Module facultatif, séparé des décisions financières, avec consentement et modération. Aucune discrimination fondée sur données financières sensibles.

## 7.9 Mobilité intégrée à Pass

Transport/pass/ticket uniquement via opérateurs partenaires. QR/NFC/validation, historique, remboursement et mode offline contrôlé selon rail.

## 7.10 Family Accounts

Rôles adulte/tuteur/mineur/co-parent, espaces partagés, autorisations, visibilité, dépenses, allowances, contrôles âge et transition de majorité.

## 7.11 Automatic allowance

Règle périodique avec montant, source, destinataire, pause, insuffisance de fonds, notification et historique.

## 7.12 Round-ups

Arrondi volontaire vers coffre/épargne/investissement partenaire ; règle, plafond, annulation et exclusions.

## 7.13 Statuts / benefit tiers

Niveaux d’avantages basés règles publiées, progression visible, expiration, rétrogradation et non-confusion avec statut bancaire légal.

## 7.14 Séparation des soldes

Toujours distinguer :

- disponible ;
- réservé ;
- coffres/Spaces ;
- épargne partenaire ;
- investissements ;
- fonds bloqués ;
- crédit disponible ;
- pending settlement.

## 7.15 Yield-bearing balance

Uniquement via partenaire habilité et contrat adapté. Le solde MANSA ne doit pas être présenté comme rémunéré par défaut.

## 7.16 Salary portability / domiciliation

Outils pour partager coordonnées de salaire, suivre migration et éventuellement domiciliation via partenaire. Pas de promesse universelle.

## 7.17 Ligne de crédit sans carte

Capacité séparée d’une carte, via prêteur. Drawdown, coût, limite, remboursement, suspension et reporting.

## 7.18 Purchase Protection Case

Créer dossier depuis transaction : motif, éligibilité, pièces, timeline, décisions, remboursement/indemnisation et audit.

## 7.19 Lost Phone / SIM UX

Parcours dédié : signaler appareil/SIM perdu, révoquer sessions, suspendre actions sensibles, restaurer sur nouvel appareil, réenrôler facteurs et vérifier identité sans dépendre de localisation.

## 7.20 Increase Limits self-service

Afficher limites actuelles, motif, exigences, documents, demande, statut, décision et éventuel délai. Aucune promesse automatique.

## 7.21 Unlock Account / Recovery Center

Centre de récupération : appareil, passkey/MFA, PIN, compte verrouillé, téléphone perdu, SIM changée, carte compromise, identité à revalider.

## 7.22 Disponibilité / maintenance contextualisée

Afficher indisponibilité par produit/pays/rail avec ETA seulement si fiable, alternatives sûres et page statut.

## 7.23 Mes avantages

Surface unique pour cashback, points, coupons, assurances, protections, tiers, promos, pass, échéances et conditions.

## 7.24 Personal / Business connection

Un utilisateur peut passer de profil personnel à business avec identité cohérente mais fonds, ledger, permissions, relevés et obligations juridiquement séparés.

---

# 8. Cinquième vague — Money Spaces, paiements universels, Jini action layer

## 8.1 Money Space universel

Objet transverse pour budget, coffre, projet, équipe, famille, réserve ou enveloppe. Chaque Space définit : owner légal, membres, permissions, devise, source ledger, règles d’entrée/sortie, limites, lifecycle, clôture, succession/migration, visibilité et audit.

## 8.2 Card-to-Space Routing

Une carte peut router les paiements vers un Space déterminé selon configuration explicite. Montrer source de fonds et fallback. Fallback désactivé par défaut pour éviter débit inattendu du solde principal.

## 8.3 Direct Debit from Space

Lorsque rail permis, mandat attaché à un Space avec insuffisance de fonds, retry, notification et fallback configurable.

## 8.4 Standing Orders between Spaces

Règles périodiques inter-Spaces avec montant fixe/variable autorisé, date, priorité, insuffisance de fonds, pause et historique.

## 8.5 Trusted Participants / Beneficiaries

Liste de participants/bénéficiaires approuvés avec niveau de confiance, date d’ajout, délai de sécurité éventuel, révocation et vérification identité. Aucun lien avec emplacement géographique.

## 8.6 Secured Credit / Collateralized Limit

Uniquement via partenaire habilité. Collatéral, haircut, valorisation, appels de marge si applicable, liquidation, consentement et risques doivent être explicites.

## 8.7 Credit Building Journey

Parcours pédagogique et actions susceptibles d’améliorer un dossier, sans promesse de score/crédit. Distinguer données internes et bureau de crédit.

## 8.8 Limit Center multi-capacités

Centre unique pour limites carte, transfert, cash, Mobile Money, paiement, bénéficiaire, entreprise, POS. Limites peuvent dépendre de KYC, appareil, canal, horaire, ancienneté bénéficiaire et risque, mais jamais d’une logique Safe Place/Trusted Wi-Fi/localisation intrusive.

## 8.9 Universal Pay Sheet

Composant standard de confirmation paiement/transfert : bénéficiaire/marchand, montant, devise, frais, FX, source de fonds, rail, échéance, récompenses, protections, risque/avertissement, action finale et reçu.

## 8.10 Transfer / Payment Funding Source Engine

Moteur déterministe listant les sources admissibles : solde, Space, carte, banque, Mobile Money, points+argent, crédit partenaire, etc. Les règles d’éligibilité, coût, disponibilité et consentement doivent être explicites.

## 8.11 Quick actions / widgets

Raccourcis `Payer`, `Recevoir`, `Scanner`, `Envoyer` et widgets configurables selon rôle/surface, sans contourner authentification ni règles de risque.

## 8.12 Conversational Financial Action Layer Jini

Jini peut comprendre intention, demander données manquantes, expliquer et préparer un draft d’action. Le LLM ne doit jamais être l’autorité d’exécution financière. L’action finale passe par moteurs déterministes, policy engine, risk, authorization, ledger/payment services et consentement utilisateur explicite.

## 8.13 Asset-backed capabilities

Orchestration de capacités garanties par actifs seulement lorsque légales, valorisées et opérées par partenaire habilité.

---

# 9. Vague post-refus Mode Rue

## 9.1 Rewards Wallet transversal

Unifier points, cashback, coupons, vouchers, miles/avantages partenaires, expiration, pending/available/reversed et historique. Les règles d’usage et conversion doivent être explicites.

## 9.2 Travel Setup Wizard

Avant voyage : destination/dates, cartes, international, devises, budget Space, eSIM partenaire, assurance partenaire, pass, limites, notifications, documents. Aucune activation silencieuse.

## 9.3 Junior renforcé

Règles MCC/catégories, co-parent, trusted contacts, allowance, rewards adaptés âge, alertes tuteurs, lifecycle et restrictions réglementaires.

## 9.4 Privacy Preferences Center

Centre pour consentements marketing, personnalisation, analytics optionnels, partage partenaires, mini-app scopes, exports, demandes privacy, conservation lorsque configurable, notifications et historique de consentement.

## 9.5 Financial Trends Engine

Tendances dépenses/revenus/épargne/cash-flow, anomalies, saisonnalité et prévisions prudentes. Toujours distinguer constat historique, estimation et recommandation.

## 9.6 Financial Health vs Credit Bureau

Interfaces et données explicitement séparées. Health Score = pédagogique MANSA. Bureau de crédit = donnée externe réglementée si disponible.

## 9.7 Préférences de notifications fines

Canal et type : sécurité critique, paiement, marketing, budget, facture, commerce, stock, settlement, voyage, rewards, Jini. Les alertes sécurité indispensables ne peuvent pas être désactivées si loi/sécurité l’exige.

## 9.8 Protection Hub

Vue assurances/protections/garanties/cases/claims, statut, couverture, échéance, documents, contact partenaire et exclusions.

## 9.9 Claim Launcher contextuel

Depuis transaction/commande/carte/voyage : pré-remplir dossier, vérifier éligibilité, choisir type claim, collecter preuve, consentement et transmettre au bon workflow/partenaire.

## 9.10 Avantages de plan visibles par situation

Montrer bénéfices applicables au contexte courant sans masquer limites, exclusions ou conditions.

---

# 10. Sixième vague — Cartes et Checkout

## 10.1 Card Control Center

Par carte :

- online ;
- ATM ;
- contactless ;
- international ;
- magstripe si applicable ;
- limites ;
- freeze/unfreeze ;
- terminate ;
- carte virtuelle/physique ;
- PIN si partenaire ;
- remplacement ;
- transactions ;
- source Space/budget.

Les contrôles dépendent capacités émetteur/réseau et ne doivent pas être simulés si non supportés.

## 10.2 Multi-cartes et noms personnalisables

Plusieurs cartes selon plan/partenaire avec labels utilisateur, owner, employé, Space, statut et limites.

## 10.3 Carte jetable

Lifecycle automatique : création/rotation/expiration selon politique, restrictions d’usage, merchant/canal/montant si supporté, visibilité claire et fallback sûr. Ne pas appeler jetable une simple carte virtuelle statique.

## 10.4 Carte virtuelle immédiate

Création rapide seulement après KYC/partenaire/capability. PAN/CVV gérés selon PCI et affichage sécurisé.

## 10.5 Carte liée budget/coffre

Source Space/budget, fallback configurable et OFF par défaut.

## 10.6 MANSA Checkout / deep-link

Lorsque supporté, permettre paiement depuis app MANSA sans ressaisie carte via deep-link/app link/QR sécurisé, avec Universal Pay Sheet.

## 10.7 Universal Checkout Funding

Sources possibles selon capacité : solde, carte, banque, Mobile Money, Space/coffre, points+argent, crédit partenaire. Revalider coût/disponibilité avant autorisation.

## 10.8 Installments Engine

Avant validation : prix comptant, acompte, nombre d’échéances, dates, coût total, frais/intérêts, partenaire, pénalités si applicables. Consentement explicite.

## 10.9 Promotions / financement merchant ou partner-funded

Tracer financeur de la remise, budget promo, règles, attribution, éligibilité, cap, remboursement et fraude.

## 10.10 Advantages Hub

Surface centrale des bénéfices disponibles/utilisés/expirés, avec provenance et conditions.

## 10.11 Offer Wallet

Lifecycle `ELIGIBLE`, `ACTIVATED`, `USED`, `EXPIRED`, `REVOKED`, conditions et tracking.

## 10.12 Auto-apply Benefits

Application automatique uniquement si l’utilisateur ne perd rien et si règle transparente. Montrer ce qui a été appliqué et permettre comprendre l’économie.

## 10.13 Jini meilleur moyen de paiement

Jini peut suggérer le rail/source le plus pertinent selon frais, FX, rewards, protection et disponibilité. Il ne décide jamais à la place de l’utilisateur quand un choix financier matériel existe.

## 10.14 Card Replacement Continuity

Lors d’un remplacement, préserver autant que possible abonnements/tokenized credentials/benefits selon réseau/émetteur, afficher ce qui nécessite action manuelle.

## 10.15 Refund Routing indépendant du lifecycle carte

Le remboursement doit se router vers destination valide même si carte expirée/remplacée, selon règles acquéreur/émetteur, sans perdre la référence d’origine.

---

# 11. MANSA Control — cockpit global obligatoire

MANSA Control doit piloter les capacités benchmark avec séparation claire configuration/finance/compliance.

## 11.1 Capability Registry

Pour chaque capability :

- `capabilityCode` ;
- pays ;
- segment ;
- produit ;
- partenaire ;
- état ;
- prérequis ;
- réglementation ;
- feature flag ;
- min KYC/KYB ;
- plan ;
- canary/rollout ;
- owner ;
- date activation/désactivation ;
- kill-switch ;
- dépendances techniques ;
- dépendances opérations/support ;
- version de conditions utilisateur.

États suggérés : `DESIGNED`, `PARTNER_PENDING`, `COMPLIANCE_REVIEW`, `TECH_READY`, `OPS_READY`, `PILOT`, `LIVE`, `PAUSED`, `RETIRED`.

## 11.2 Pricing, frais et commissions

Tout frais/commission doit être :

- versionné ;
- daté ;
- scoped par pays/rail/segment/plan ;
- simulable avant publication ;
- maker-checker pour changement sensible ;
- audité ;
- cohérent avec reçus, settlement et ledger ;
- rollbackable prospectivement ;
- jamais réécrit rétroactivement dans l’historique.

## 11.3 Limit Center Admin

Configuration par KYC/KYB, risque, produit, appareil, canal, horaire, bénéficiaire nouveau/existant, partenaire et pays. Aucune règle basée sur Safe Places/Trusted Wi-Fi/localisation intrusive.

## 11.4 Partner Registry

Contrats, SLA, pays, rails, capacités, certifications, secrets, endpoints, webhooks, settlement calendrier, support, escalation, coûts, limites, status et kill-switch.

## 11.5 Content / legal disclosure governance

Textes réglementaires, frais, risques, consentements, langues, versions, publication, preuve d’acceptation et retrait.

---

# 12. Architecture transverse obligatoire

## 12.1 Source de vérité et ledger

Ledger double entrée immuable comme source de vérité financière. Tous les balances dérivés doivent être reconstruisibles. Aucun microservice ne modifie directement un solde hors écritures ledger autorisées.

## 12.2 Payment Orchestration

Couche abstraite pour cartes, banques, Mobile Money, cash/agent, checkout, direct debit, rails locaux et partenaires. Exiger :

- idempotency key ;
- state machine ;
- timeout/retry ;
- compensation ;
- webhook signature ;
- deduplication ;
- circuit breaker ;
- observabilité ;
- reconciliation key ;
- fallback contrôlé ;
- feature/capability flags.

## 12.3 Settlement et rapprochement

Pour chaque rail/partenaire : settlement attendu, reçu, écart, suspense, adjustment contrôlé, file de rapprochement, preuve, report journalier et fermeture comptable.

## 12.4 Modèles transverses minimaux

Entités recommandées :

- `CapabilityDefinition` ;
- `CapabilityActivation` ;
- `PartnerCapability` ;
- `MoneySpace` ;
- `SpaceParticipant` ;
- `SpaceFundingRule` ;
- `CardFundingRoute` ;
- `LimitPolicy` ;
- `LimitOverrideRequest` ;
- `RewardAccount` ;
- `RewardEntry` ;
- `Offer` ;
- `OfferActivation` ;
- `ProtectionPolicyRef` ;
- `ProtectionClaim` ;
- `PaymentIntent` ;
- `FundingSourceOption` ;
- `InstallmentOffer` ;
- `DirectDebitMandate` ;
- `StandingOrder` ;
- `Bill` ;
- `ExpenseClaim` ;
- `ReceiptDocument` ;
- `MerchantSettlement` ;
- `InventoryPosition` ;
- `InventoryMovement` ;
- `Order` ;
- `Fulfillment` ;
- `EmployeeShift` ;
- `CashDrawerSession` ;
- `JuniorRelationship` ;
- `PrivacyPreference` ;
- `ConsentRecord` ;
- `JiniActionDraft` ;
- `AuditEvent`.

Chaque entité financière critique doit porter `id`, `tenantId/organizationId` si applicable, timestamps, version, idempotency/reference keys, actor, source channel et statut.

## 12.5 Événements

Événements suggérés :

- `capability.activated|paused|retired` ;
- `space.created|funded|debited|closed` ;
- `card.route.changed` ;
- `payment.intent.created|authorized|captured|failed|refunded` ;
- `funding.option.selected` ;
- `bill.received|approved|paid|overdue` ;
- `expense.receipt.matched|missing|rejected` ;
- `inventory.reserved|released|moved` ;
- `order.fulfillment.updated` ;
- `settlement.expected|received|mismatched|reconciled` ;
- `reward.earned|available|redeemed|reversed|expired` ;
- `claim.opened|submitted|resolved` ;
- `privacy.preference.changed` ;
- `jini.action.prepared|authorized|rejected|expired`.

Tous les consommateurs critiques doivent être idempotents.

---

# 13. Sécurité, fraude, AML et privacy

## 13.1 Sécurité

Obligatoire : chiffrement transit/repos, secrets manager, device/session management, passkeys/MFA, least privilege, RBAC/ABAC, maker-checker/multi-signature pour actions sensibles, rate limits, anti-automation, secure recovery, token rotation, journaux immuables et séparation environnements.

## 13.2 Fraud / AML

Les nouveaux produits alimentent un moteur de risque transverse : nouveau bénéficiaire, appareil, montant, vélocité, chargebacks, merchant anomalies, mule patterns, cash-in/out, card-not-present, refund abuse, promo abuse, junior anomalies et settlement anomalies. Les règles ne doivent pas dépendre d’une surveillance géographique intrusive refusée.

## 13.3 Privacy

Data minimization, purpose limitation, consentements, retention, export, deletion/restriction lorsque légalement possible, accès interne audité, séparation tenant, privacy by default pour Junior et Commerce customer notes.

---

# 14. Offline et faible réseau

Chaque parcours doit définir :

- ce qui fonctionne offline ;
- ce qui est seulement consultable depuis cache ;
- ce qui est interdit offline ;
- TTL ;
- sync queue ;
- conflits ;
- idempotence ;
- signature ;
- reprise après réseau ;
- UX `pending` vs `confirmed` ;
- protection contre double dépense.

Les transactions financières offline ne sont autorisées que si le rail/partenaire et le modèle de risque le permettent explicitement.

---

# 15. Temps réel

Utiliser temps réel sur surfaces où il apporte une valeur opérationnelle : paiement, settlement, commande, stock, shift, support, alertes sécurité, claim, livraison et availability. Prévoir WebSocket/SSE/pub-sub avec fallback polling, statut de fraîcheur et résilience. Ne jamais afficher comme temps réel une donnée simplement mise en cache sans indication.

---

# 16. Jini — règles d’autorité

Jini :

- peut expliquer ;
- rechercher ;
- catégoriser ;
- suggérer ;
- pré-remplir ;
- préparer un draft ;
- demander confirmation ;
- lancer un workflow déterministe autorisé.

Jini ne peut pas :

- écrire directement dans le ledger ;
- contourner MFA/policy/risk ;
- inventer disponibilité partenaire ;
- approuver crédit/investissement/assurance ;
- modifier silencieusement limites ;
- exécuter paiement matériel sans autorisation normale ;
- devenir source de vérité de solde.

---

# 17. Matrice de couverture canonique — après cette réconciliation

Cette matrice représente la couverture DOCUMENTAIRE de ce lot, pas l’état de code déployé.

| Bloc | Couverture documentaire | État de delivery par défaut | Notes |
|---|---|---|---|
| Pro création entreprise | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | partenaires/administrations requis |
| Dépôt capital | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | acteur habilité |
| Sous-comptes + coordonnées dédiées | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | dépend banque/EMI |
| Direct Debit / mandats | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | rail local |
| Corporate Bank Connectivity | `PRESENT_EXPLICIT` | `PARTIAL` | connecteurs à implémenter par banque |
| Expense/OCR | `PRESENT_EXPLICIT` | `PARTIAL` | OCR peut être partenaire |
| Mass payments/payroll | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | payroll orchestré |
| Bill Pay | `PRESENT_EXPLICIT` | `PARTIAL` | rails/fournisseurs |
| Store/Virtual Terminal | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | acquiring/PCI |
| Merchant settlement | `PRESENT_EXPLICIT` | `PARTIAL` | dépend intégrations |
| Joint/shared accounts | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | ownership légal |
| Income Sorter | `PRESENT_EXPLICIT` | `PARTIAL` | event salaire requis |
| Split Bill/Cagnottes | `PRESENT_EXPLICIT` | `PARTIAL` | UX + backend |
| Junior/family | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | droit mineurs |
| Recipient verification | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | data rail |
| Mini Apps | `PRESENT_EXPLICIT` | `PARTIAL` | sandbox/permissions |
| Financial Health | `PRESENT_EXPLICIT` | `PARTIAL` | modèle pédagogique |
| Credit Bureau Score | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | bureau habilité |
| Travel Hub | `PRESENT_EXPLICIT` | `PARTIAL` | capacités tierces variables |
| USSD/SMS/agent | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | opérateurs/rails |
| Commerce omnicanal | `PRESENT_EXPLICIT` | `PARTIAL` | nécessite modèle unifié |
| Stock states/fulfillment | `PRESENT_EXPLICIT` | `PARTIAL` | à vérifier en code |
| Smart Grid POS | `PRESENT_EXPLICIT` | `UX_INSUFFICIENT` | implémentation UX à auditer |
| Cash drawer/shifts | `PRESENT_EXPLICIT` | `PARTIAL` | opérations terrain |
| Assurance/protection | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | assureur/courtier |
| Savings marketplace | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | banques habilitées |
| Investment marketplace | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | investissement réglementé |
| Mobility Pass | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | opérateurs transport |
| Yield-bearing balance | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | jamais par défaut |
| Money Space | `PRESENT_EXPLICIT` | `PARTIAL` | modèle transverse requis |
| Direct Debit from Space | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | rail DD |
| Secured Credit | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | prêteur/collatéral |
| Limit Center | `PRESENT_EXPLICIT` | `PARTIAL` | exclut localisation intrusive |
| Universal Pay Sheet | `PRESENT_EXPLICIT` | `UX_INSUFFICIENT` | design/app audit requis |
| Funding Source Engine | `PRESENT_EXPLICIT` | `PARTIAL` | orchestration nécessaire |
| Jini Financial Action Layer | `PRESENT_EXPLICIT` | `PARTIAL` | LLM non autorité |
| Rewards Wallet | `PRESENT_EXPLICIT` | `PARTIAL` | ledger rewards séparé |
| Privacy Preferences | `PRESENT_EXPLICIT` | `PARTIAL` | consent registry |
| Protection Hub/Claims | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | assureurs/merchants |
| Card Control Center | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | issuer capabilities |
| Disposable card | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | issuer/network |
| MANSA Checkout | `PRESENT_EXPLICIT` | `PARTIAL` | deep links + payments |
| Universal Checkout Funding | `PRESENT_EXPLICIT` | `PARTIAL` | dépend rails |
| Installments | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | prêteur/merchant |
| Offer Wallet/Benefits | `PRESENT_EXPLICIT` | `PARTIAL` | promotions engine |
| Refund Routing | `PRESENT_EXPLICIT` | `PARTNER_OR_REGULATION_DEPENDENT` | acquiring/issuer |
| Mode Rue/Safe Places/Trusted Wi-Fi | `ABSENT` volontaire | `ABSENT` | explicitement refusé |

---

# 18. Critères d’acceptation globaux

Une capacité benchmark ne peut passer `DONE` que si :

1. parcours UX complet défini ;
2. états loading/empty/pending/success/failure/offline/maintenance couverts ;
3. modèle de données et ownership documentés ;
4. API/événements/webhooks définis ;
5. idempotence et reprise couvertes ;
6. ledger/settlement/reconciliation définis si financier ;
7. permissions RBAC/ABAC et maker-checker définis ;
8. risque/fraude/AML traités ;
9. privacy/retention/consentement traités ;
10. capability/feature flags définis ;
11. dépendances partenaires/réglementation explicites ;
12. observabilité, alertes et dashboards prévus ;
13. support et opérations disposent d’un runbook ;
14. rollback/kill-switch prévus ;
15. tests unitaires, intégration, contract, e2e et scénarios erreurs écrits ;
16. faible réseau/offline évalué ;
17. frais/FX/conditions visibles avant consentement ;
18. aucun bloc explicitement refusé n’est réintroduit ;
19. documentation et implémentation sont vérifiées séparément ;
20. disponibilité publique n’est affichée que si le capability registry confirme `LIVE`.

---

# 19. Scénarios de tests minimum

Pour chaque capacité financière : succès, timeout, double clic, retry, webhook dupliqué, webhook hors ordre, partenaire down, insuffisance de fonds, limite dépassée, KYC insuffisant, capacité désactivée, frais modifiés entre preview et confirmation, remboursement, reversal, dispute si applicable, réconciliation en écart.

Pour Commerce : conflits stock, double réservation, retour cross-store, panier draft concurrent, split tender partiellement échoué, shift non clôturé, cash drawer écart, livraison exception.

Pour Junior/family : retrait co-parent, majorité atteinte, allowance sans fonds, catégorie interdite, trusted contact révoqué.

Pour Jini : hallucination de solde impossible, tool failure, tentative d’action sans autorisation, prompt injection mini-app, suggestion de moyen de paiement avec frais incorrects bloquée par source de vérité.

Pour partenaires : credentials expirés, SLA dégradé, cut-off settlement, fichier dupliqué, montant inattendu, maintenance et kill-switch.

---

# 20. Règle de synchronisation documentaire des deux dépôts

`zoumana007/mansa-fin` et `zoumana007/mansa-fin2` doivent contenir le même contenu fonctionnel pour ce référentiel canonique. Les hashes de commit peuvent différer si l’historique diffère, mais le blob de ce fichier doit être identique après synchronisation.

Toute divergence future doit être traitée comme une anomalie documentaire et non comme une variante produit autorisée, sauf décision explicite de gouvernance.

---

# 21. Décision finale

Toutes les vagues de benchmark validées listées dans ce document font désormais partie du périmètre canonique MANSA. Elles doivent être utilisées comme exigences de conception, de développement et de validation, sans copier l’identité d’un concurrent et sans transformer une référence benchmark en dépendance produit.

Le bloc `Mode Rue / Safe Places / Trusted Wi-Fi / géolocalisation intrusive pour limites` reste explicitement exclu.

Le principe directeur reste : **MANSA est une plateforme financière multi-produits, multi-pays, multi-devises et multi-partenaires, pilotée par MANSA Control, fondée sur un ledger double entrée, des intégrations abstraites, une sécurité universelle non intrusive, une gouvernance auditable et une disponibilité strictement conditionnée aux partenaires et à la réglementation.**
