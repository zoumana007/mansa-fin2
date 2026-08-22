# 93 — MANSA Hub canonique : commerce local, onboarding métier, disponibilité, adressage et livraison

> **STATUT : CANONIQUE POUR LES AJOUTS HUB VALIDÉS DANS LA SÉQUENCE HUB→CONTROL**
>
> Ce document complète `47-application-hub-annuaire-mansa...`. En cas de contradiction de nomenclature produit, `92-cartographie-produit-canonique-mansa-2026.md` prévaut. Le document 47 reste la base fonctionnelle historique du Hub ; ce document ajoute les lacunes et règles plus récentes.

## 1. Positionnement

MANSA Hub (`mansa.hub`) est le produit de découverte locale, recherche économique, marketplace locale, réservation et mise en relation de l’écosystème MANSA.

Il couvre et préserve : recherche textuelle/sémantique, géolocalisation facultative, carte, catégories, filtres, fiches commerces/professionnels/produits/services, mini-sites, domaines personnalisés, promotions, favoris/listes, avis vérifiés/modération, badges, abonnements, sponsoring, réservation, commandes, paiements, agents/DAB, services publics, événements, Jini, notifications, réseau faible/offline, accessibilité, multi-langues/pays, administration, API, analytics, marketplace, boutique, rendez-vous, catalogue, employés, créneaux, retours, remboursements, fidélité, messagerie, litiges et synchronisation ERP/caisse/e-commerce/calendrier/CRM.

## 2. Fiches, claim et qualité des données

### 2.1 Lifecycle de propriété

Toute fiche professionnelle doit supporter au minimum :

`UNCLAIMED -> CLAIM_PENDING -> CLAIMED -> VERIFIED -> SUSPENDED/CLOSED`

Les transitions sensibles sont auditées. Le paiement d’un abonnement ne suffit jamais à obtenir `VERIFIED` lorsqu’un contrôle KYB, licence, identité professionnelle, pays, risque, sécurité ou conformité est requis.

### 2.2 Revendication d’une fiche

Le claim doit permettre :

1. identifier la fiche ;
2. prouver un lien avec l’activité ;
3. vérifier l’identité/organisation selon le niveau de risque ;
4. vérifier les preuves complémentaires si activité réglementée ;
5. attribuer les permissions au bon `Organization/Space` ;
6. conserver historique de propriété et des responsables ;
7. refuser/suspendre le claim en cas d’incohérence ou fraude.

### 2.3 Fusion, déduplication et community edits

Le Hub doit détecter les doublons par nom, téléphone, localisation, identifiants, domaine/site et autres signaux. Une fusion ne doit jamais perdre l’historique, les avis, données transactionnelles ou identités d’organisation. Les suggestions de modification communautaires sont des propositions modérées, jamais des modifications autoritatives directes.

### 2.4 Enseigne et établissements

Modéliser `Brand/Organization -> Establishment/Location`. Les horaires, services, stock, prix indicatifs, contacts et capacités peuvent varier par établissement.

### 2.5 Horaires avancés

Supporter horaires réguliers, pause, jours spéciaux, fêtes, fermetures exceptionnelles, ouverture 24/7, service sur rendez-vous et statut temporaire. Afficher clairement lorsque l’information n’a pas été reconfirmée récemment.

### 2.6 Data Freshness Engine

Chaque donnée sensible à l’obsolescence possède source, `lastConfirmedAt`, fréquence de reconfirmation et score de fraîcheur. Le Hub peut demander au professionnel de reconfirmer horaires, disponibilité, téléphone, adresse ou catalogue. Une donnée ancienne ne doit jamais être présentée comme temps réel.

## 3. Recherche locale adaptée Mali/Afrique

La recherche doit fonctionner même sans adresse postale occidentale complète. Indexer lorsque disponibles :

- pays, région, cercle/commune, ville, quartier, village ;
- repères locaux ;
- variantes orthographiques ;
- français, bambara et langues activées ;
- noms commerciaux et noms courants ;
- catégories/métiers ;
- produits/services ;
- coordonnées GPS facultatives.

Un utilisateur doit pouvoir chercher `pain`, `Coca`, `pharmacie`, `menuisier`, un quartier ou un repère. La proximité ne doit pas exiger l’autorisation GPS : permettre recherche par zone choisie manuellement.

## 4. Disponibilité produits et services

### 4.1 Source de vérité

Toute disponibilité visible utilise un statut de provenance :

- `LIVE` ;
- `RECENTLY_SYNCED` ;
- `MERCHANT_DECLARED` ;
- `ESTIMATED` ;
- `UNKNOWN`.

L’UI affiche une formulation adaptée et la fraîcheur. Ne jamais présenter un stock ancien comme `LIVE`.

### 4.2 Deux modes de stock

**Mode inventaire complet** : synchronisé depuis MANSA Pro/ERP/caisse/e-commerce/connecteur autorisé.

**Mode simplifié petite boutique** : `AVAILABLE`, `LOW`, `UNAVAILABLE`, sans obliger le commerçant à gérer un ERP complet.

### 4.3 Recherche produit prioritaire

Une recherche produit peut retourner directement les points de vente proches qui déclarent ou synchronisent ce produit. Classement par pertinence, distance, disponibilité et prix uniquement lorsque ces données sont suffisamment fiables. Les prix indicatifs doivent être distingués des prix garantis au checkout.

## 5. Connexion d’un site/e-commerce existant

Le mini-site MANSA est optionnel. Un professionnel peut conserver son site, e-commerce ou système existant et connecter MANSA via API, SDK, widgets, liens/QR, webhooks ou connecteurs réellement supportés.

Prévoir catalogue, stock, commandes, paiements, réservations et données autorisées avec mapping, idempotence, retries, conflits, logs, sécurité, tenant isolation et environnements appropriés. Aucun fournisseur externe ne doit être annoncé comme supporté avant intégration réelle.

## 6. Onboarding Hub par type de profil

À l’inscription, proposer au minimum :

- particulier/utilisateur simple gratuit ;
- artisan ;
- commerçant ;
- pharmacien/pharmacie ;
- restaurant ;
- hôtel ;
- prestataire ;
- entreprise ;
- profession réglementée ;
- autres catégories administrables.

Les catégories, offres, prix, quotas et modules sont pilotés depuis MANSA Control. Des montants comme `500 FCFA/mois` ou `1000 FCFA/mois` sont seulement des exemples configurables et ne doivent jamais être codés en dur.

Un même compte peut posséder plusieurs espaces : Personnel, Atelier, Boutique, etc. Après activation, l’utilisateur est dirigé vers l’espace correspondant. Les métiers réglementés restent conditionnés aux gates KYB/licence/verification/country/legal/provider/risk pertinents.

## 7. MANSA Pro et cohérence métier

Le même principe d’onboarding s’applique à MANSA Pro : type d’activité, taille, modules utiles, rôle et entitlements déterminent l’UX effective. Une petite boutique peut recevoir une interface simple ; une organisation avancée peut activer stock détaillé, comptabilité opérationnelle, multi-sites, workflows ou API selon droits.

Hub et Pro réutilisent la même `Organization`, les mêmes établissements et les mêmes données autoritatives plutôt que de recréer des profils divergents.

## 8. Commande locale, retrait et livraison

### 8.1 Parcours de commande

`Cart -> OrderPlaced -> MerchantAccepted/Rejected -> Preparing -> Ready -> Pickup/OutForDelivery -> Delivered/Completed`

Les transitions réelles peuvent être adaptées par métier. Une commande rejetée, expirée ou annulée ne doit pas apparaître comme livrée.

### 8.2 Modèles de fulfillment

- retrait client ;
- livraison par le commerce ;
- partenaire externe uniquement si réellement disponible et contracté.

### 8.3 Livraison par employé interne

Le commerçant peut affecter un employé/livreur autorisé. Pour une livraison de proximité, le déplacement à pied est un mode normal et ne doit pas imposer un véhicule. Prévoir itinéraire GPS lorsqu’utilisable, fallback repère/téléphone et statut de mission.

Les paramètres sont administrables : zone, distance max, horaires, frais, minimum panier, employés autorisés, capacité simultanée, modes de paiement et règles pays/risque.

## 9. MANSA Address

Une adresse de livraison MANSA peut combiner :

- pin GPS facultatif ;
- quartier/zone ;
- point de repère ;
- instructions ;
- téléphone ;
- photo facultative de l’entrée ;
- partage live temporaire de position ;
- libellé sauvegardé (`Maison`, `Travail`, etc.) ;
- code d’adresse MANSA sécurisé.

Ne pas exiger rue + numéro + code postal lorsque ce format n’existe pas ou n’est pas utile localement.

### 9.1 Confidentialité

Le code d’adresse MANSA ne doit pas exposer publiquement l’adresse privée. Les partages live ont expiration automatique, scope limité, consentement, révocation et politique de rétention. Les photos/instructions sont données sensibles avec accès limité au besoin opérationnel.

Prévoir faible précision GPS, absence GPS, appels au client, saisie manuelle et correction de repère.

## 10. Preuve de livraison

Selon politique :

- confirmation client ;
- QR de remise ;
- code court/OTP de remise ;
- preuve alternative compatible faible réseau.

Prévoir anti-replay, expiration, tentative limitée, audit et idempotence. Lorsque la politique exige une preuve, la déclaration unilatérale du livreur ne suffit pas.

`deliveryStatus` et `paymentAtDeliveryStatus` sont séparés : une livraison physique peut réussir alors qu’un paiement reste en attente, et inversement un paiement ne prouve pas automatiquement la remise.

## 11. Paiement à la commande ou à la réception

Le client peut payer immédiatement via moyens réellement disponibles ou à réception si le commerçant, le pays, le risque et la politique le permettent.

À réception : espèces ou paiement MANSA/rail activé. Le système doit distinguer montant attendu, moyen choisi, montant reçu, confirmation autoritative, écart et rapprochement. Aucun statut financier ne doit être déduit uniquement d’un clic côté livreur.

## 12. Fonctions Hub supplémentaires

Prévoir, derrière capabilities/entitlements si nécessaire :

- collections éditoriales ;
- Follow distinct de Favori ;
- disponibilité d’un professionnel ;
- demande de devis ;
- portfolio avancé ;
- Q&A public modéré ;
- comparateur non financier prudent ;
- partage QR/lien et deep links ;
- SEO local ;
- historique de propriété de fiche ;
- anti-extorsion et anti-chantage aux avis ;
- politiques pour catégories sensibles ;
- découverte de services critiques/urgence avec règles adaptées ;
- accessibilité riche ;
- informations parking/transport lorsque disponibles ;
- no-show ;
- waitlist ;
- réservation de ressources (table, chambre, équipement, professionnel, etc.).

## 13. Avis, modération et intégrité

Les avis doivent distinguer expérience vérifiée lorsque possible, empêcher manipulation évidente, permettre signalement, réponse professionnelle, recours/modération et protections contre extorsion. Aucun abonnement payant ne doit permettre de supprimer arbitrairement un avis légitime ou d’obtenir une note artificielle.

## 14. Capability, Entitlement et pricing

Toute fonctionnalité commercialisable Hub/Pro utilise les moteurs globaux : Capability, Entitlement, Subscription/Bundle, Pricing & Commission, Limits & Quotas, Country/Jurisdiction, Provider Matrix, RBAC/ABAC, Promotions/Trials, Overrides, Rollout, Audit et Usage.

Aucune offre payée ne contourne les gates Legal/Compliance/Security/Provider/Risk.

## 15. Bundles cross-produits

Un plan MANSA peut inclure Hub/Pro/Pay ; un plan Pro peut inclure Hub/Pay/API. Réutiliser SSO, Organizations et Spaces.

Un utilisateur particulier obtenant `mansa.pro` ne reçoit pas automatiquement un faux commerce : il doit créer ou activer une activité. Résoudre entitlements directs, bundles, promotions et overrides de façon déterministe, versionnée, sans double facturation incohérente. Prévoir grandfathering et dates d’effet.

## 16. Événements temps réel

Les mises à jour pertinentes peuvent produire des événements : catalogue, stock, order, reservation, delivery, review, claim, subscription, entitlement, payment. MANSA Hub, Pro, Pay et Control consomment des projections adaptées. La vérité financière reste Ledger -> Commission -> Settlement -> Reconciliation.

## 17. Critères d’acceptation

1. Une recherche produit peut fonctionner sans GPS.
2. Chaque résultat de disponibilité indique sa provenance/fraîcheur.
3. Une petite boutique peut fonctionner avec trois états simples de stock.
4. Une fiche non revendiquée peut être claimée avec preuve et audit.
5. Un professionnel peut connecter son site existant sans mini-site MANSA obligatoire.
6. Une commande locale peut être retirée ou livrée par employé interne, y compris à pied.
7. Une adresse peut fonctionner avec quartier + repère sans rue occidentale.
8. Un partage live d’adresse expire et peut être révoqué.
9. Une preuve de livraison ne peut pas être rejouée.
10. Paiement et livraison conservent des statuts distincts.
11. Les métiers réglementés restent bloqués sans gates requis.
12. Aucune disponibilité ancienne n’est présentée comme live.
13. Hub et Pro partagent la même organisation/établissement autoritatif.
14. Les prix/plans/quotas sont administrables et non hardcodés.
