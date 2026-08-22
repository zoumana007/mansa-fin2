# MANSA — Matrice de traçabilité benchmark PDF/captures vers UX Client

> Statut : référentiel de benchmark UX, non spécification d’une copie de Revolut.
> Cible : **application Client MANSA**, avec configuration Admin uniquement lorsque nécessaire.
> Règle géographique : **Mali -> Afrique de l’Ouest -> Afrique -> international**.

## 1. Objet

Ce document sert de matrice de traçabilité entre les deux PDF/captures de référence analysés (80 + 76 pages) et les captures complémentaires fournies ensuite, et les décisions produit MANSA.

Il complète, sans les remplacer :

- `docs/06-applications/42-application-client-mansa-architecture-navigation-fonctionnalites-securite-et-experience-utilisateur.md` ;
- `docs/06-applications/74-application-client-mansa-compte-onboarding-kyc-wallet-paiements-transferts-cartes-epargne-securite-support-jini-administration-centralisee.md` ;
- `docs/06-applications/59-design-system-mansa-identite-visuelle-composants-mobiles-web-animations-accessibilite-themes-et-administration-centralisee.md` ;
- `docs/03-plateforme-transverse/105-fidelite-cashback-recompenses-mansa.md` ;
- `docs/loyalty-rewards-promotions.md` ;
- `docs/modules/investissements/03-investissements-avances.md` ;
- `docs/modules/crypto/04-crypto-bitcoin-avance.md` ;
- `docs/modules/credit/09-credit.md` ;
- `docs/modules/open-banking/11-open-banking-connexion-banques.md`.

Aucun nom de marque, logo, texte marketing, layout, code couleur ou asset du benchmark ne devient un asset MANSA par défaut.

## 2. Codes de décision

- `AJOUTER` : manque fonctionnel à documenter/implémenter côté Client.
- `DÉJÀ_COUVERT` : existe dans un document MANSA ; cette matrice en donne la référence.
- `ADAPTER` : principe utile mais à repenser pour Mali/Afrique et le design MANSA.
- `CONDITIONNEL` : dépend d’un partenaire, d’un agrément, d’une règle pays ou d’une disponibilité réelle.
- `NE_PAS_REPRENDRE` : copie visuelle, marque, promesse ou comportement incompatible avec MANSA.

## 3. Matrice de couverture fonctionnelle

| Source benchmark observée | Fonctionnalité / micro-fonction | Adaptation Mali / Afrique | Décision MANSA | Document cible principal |
|---|---|---|---|---|
| Accueil / header / recherche | recherche globale persistante, actions rapides, widgets, solde | recherche transactions, personnes, banques, Mobile Money, agents, commerçants, fonctions, documents | ADAPTER | Client 74 + UX benchmark |
| Comptes / patrimoine | compte en devise, joint, pro, enfants, comptes liés, actifs déclarés | XOF prioritaire, banques africaines, Mobile Money/fintech providers autorisés, actifs locaux déclarables | ADAPTER | Open Banking 11 + Client 74 |
| Comptes liés | banque, épargne, courtage, crypto, statut de synchronisation | provider directory par pays, consentement, dernière synchro, refresh, erreur provider | AJOUTER | Open Banking 11 |
| Entre mes comptes | transferts inter-comptes et conversion FX | wallet XOF, poches, pro, joint, devises disponibles, simulation frais/taux | ADAPTER | Change 13 + Client 74 |
| Coordonnées bancaires | IBAN/BIC/SWIFT, partage, documents | IBAN/SWIFT quand applicable + identifiants locaux/régionaux selon partenaires | ADAPTER | Client 74 + paiements |
| P2P / bénéficiaires | nom, alias, téléphone, e-mail, banque, carte, groupe, crypto | ajouter Mobile Money, identifiants locaux, annuaire MANSA, diaspora | ADAPTER | transferts P2P + Client 74 |
| Destinations internationales | recherche pays/région, récent, drapeaux | sections Mali, Afrique de l’Ouest, Afrique, Europe, Amériques, Asie-Pacifique | ADAPTER | transferts internationaux 100 |
| Plus de moyens de paiement | catalogue wallets/Mobile Money multi-pays | Orange Money, Moov Money, Wave, M-Pesa, MTN MoMo, Airtel Money seulement si intégrations réelles | CONDITIONNEL | intégrations 25 + paiements Mobile Money |
| QR / liens | recevoir, payer, partager, importer QR, lien paiement | QR adapté réseau faible, alias/téléphone, liens pro conditionnels | ADAPTER | checkout/liens + Client 74 |
| Scan/photo | photo, galerie, fichier pour extraire données paiement | vérification utilisateur obligatoire ; aucune exécution automatique après scan | AJOUTER | Client 74 |
| Groupes | création, photo, devise, règlement intelligent, split | famille, tontine, école, voyage, association, événement, équipe | ADAPTER | Client 74 + Tontine 02 |
| Activité / transaction | détails, carte, catégorie, marchand, points, support contextuel | catégories locales : marché, transport, télécom, école, santé, énergie, Mobile Money, agent, services publics | ADAPTER | Client 74 |
| Paiements bloqués | marchand/abonnement bloqué, ajout depuis transaction | contrôle récurrents, marchands, carte, Internet, international, DAB selon rails | ADAPTER | abonnements + Client 74 |
| Programme / calendrier | récurrents, échéances, transfert programmé, inter-comptes | factures, salaire, scolarité, tontine, Mobile Money si rail supporté | ADAPTER | abonnements 08 + Client 74 |
| Salary Hub | domiciliation salaire, répartition revenus | salaire + revenus irréguliers/versements périodiques, XOF, PME/employeurs locaux | ADAPTER | paie 96 + Client 74 |
| Analytics | dépenses, entrées, net, patrimoine, voyage | cash-in/out, agent, banque, carte, Mobile Money, international, catégories locales | ADAPTER | analytics 106 + Client 74 |
| Relevés | PDF/CSV, période, compte | PDF/CSV/XLSX si pertinent, reçu XOF, justificatif local | DÉJÀ_COUVERT | account-statements-documents |
| Profil / paramètres | inbox, sécurité, documents, apparence, accessibilité | FR/Bambara, téléphone local, KYC pays, réseau faible | ADAPTER | Client 74 + i18n |
| KYC expiré | bannière, nouveau document, en attente de renouvellement | politique documentaire par pays/partenaire, preuve de renouvellement, relances | ADAPTER | KYC 31 + notifications |
| Cartes | physique, virtuelle, éphémère, gel, infos, wallet | disponibilité par émetteur/réseau/pays ; aucune promesse sans contrat | CONDITIONNEL | cartes 01 + Client 74 |
| Crédit | eligibility, onboarding, contrat, progression | scoring et preuves de revenus adaptés localement, conformité responsable | CONDITIONNEL | crédit 09 |
| Investissement | watchlist, actions/ETF, movers, calendrier, widgets | **BRVM/Afrique de l’Ouest en premier**, Afrique ensuite, marchés internationaux via partenaires | ADAPTER | investissements 03 |
| Crypto | wallet, envoyer/recevoir, staking, learn, movers | disponibilité/réglementation par pays ; éducation risques prioritaire | CONDITIONNEL | crypto 04 |
| Widgets | ajout, suppression, réorganisation, états par widget | appareils Android modestes, cache local, fallback no-blur, data saver | AJOUTER | design 59 + Client 74 |
| États réseau | erreur locale `Réessayer`, contenu restant visible | priorité réseau faible/instable et coût data | AJOUTER | design 59 + Client 74 |
| Rewards / points | solde, taux de base, gagner, utiliser, avantages, plus | points MANSA en XOF ; règles distinctes par plan, pays et programme | ADAPTER | fidélité 105 + loyalty-rewards |
| Grandes marques | logos, grille, 99+, catégories et offres | marques internationales + africaines + régionales + commerces maliens/PME | ADAPTER | `02-rewards-brands-partners-marketplace.md` |
| Cartes d’offres | hero image, logo, récompense, slogan, similaires | assets autorisés, offres localisées, ciblage local, utilité avant publicité | ADAPTER | Rewards benchmark 02 |
| Fiche marque | bio, description, récompense, disponibilité, instructions, CTA | FR/Bambara/autres langues, en ligne/en magasin, règles XOF/pays | AJOUTER | Rewards benchmark 02 |
| Redirection achat | CTA vers site partenaire avec fenêtre d’attribution | allowlist, click tracking, attribution session, webhook/API/affiliate network si réel | AJOUTER | Rewards benchmark 02 |
| Miles | convertir points en miles, pédagogie, partenaires aériens | compagnies desservant Mali/Afrique et diaspora seulement si accords réels | CONDITIONNEL | Rewards benchmark 02 |
| Travel | séjours, eSIM, lounges, fast-track | Afrique de l’Ouest/Afrique/diaspora d’abord, partenaires réels | CONDITIONNEL | Client 74 + Rewards benchmark 02 |
| Motion / haptique | halos, glows, compteurs, sheets, sticky headers | motion légère, battery/data friendly, reduce motion, pas de copie iOS | ADAPTER | design 59 + motion library |
| Glass / blur | surfaces translucides et navigation flottante | réduire blur/transparence ; contraste AA ; fallback opaque Android | ADAPTER | design 59 |

## 4. Hiérarchie géographique normative

Pour tout composant qui affiche marchés, pays, partenaires ou moyens de paiement :

```text
1. Mali
2. Afrique de l’Ouest
3. Afrique
4. International
   - Europe
   - Amériques
   - Asie-Pacifique
   - Moyen-Orient selon disponibilité
```

Cette hiérarchie est une **priorité UX**, pas un hardcode métier. Le `CountryConfig` et les feature flags déterminent la disponibilité réelle.

## 5. Navigation Client recommandée

La barre principale ne doit pas devenir un catalogue de fonctions. Recommandation :

```text
Accueil | Payer/Envoyer | Cartes | Finances | Récompenses
```

Les univers Crédit, Investir, Crypto, Épargne, Assurances, Voyages et autres restent accessibles par hubs, recherche universelle, widgets ou `Voir plus`, selon leur disponibilité pays.

`Récompenses` est l’espace principal des points, marques, offres, avantages, miles, séjours, eSIM et partenaires, plutôt qu’un onglet indépendant par sous-produit.

## 6. Règle de design anti-copie

MANSA peut reprendre les **principes** suivants : hiérarchie, cartes modulaires, carrousels, recherche, widgets, états locaux, bottom sheets, pédagogie avant action, images de partenaire, fiches riches.

MANSA ne reprend pas : nom RevPoints, logo R, palette propriétaire, wording, composition pixel-perfect, assets tiers sans droit, ordre exact de navigation, illustrations ou campagnes spécifiques.

## 7. Critères d’acceptation de la matrice

- chaque capture/page du benchmark doit à terme être rattachée à au moins une ligne ou un sous-item de cette matrice ;
- chaque ligne doit pointer vers un document MANSA cible ;
- toute fonction partenaire est marquée `CONDITIONNEL` tant que contrat et disponibilité ne sont pas validés ;
- toute adaptation Mali/Afrique doit rester configurable par pays ;
- aucune marque externe n’est présentée comme partenaire MANSA sans contrat ;
- les prochaines itérations doivent enrichir la matrice avec les numéros de page/capture source jusqu’à couverture 156/156 + captures additionnelles.
