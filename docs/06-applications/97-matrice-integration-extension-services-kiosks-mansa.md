# 97 — Matrice d’intégration de l’extension Services, références, véhicules et bornes libre-service

> **STATUT : CANONIQUE — DOCUMENTATION UNIQUEMENT**
>
> Ce document rend opérationnelle l’extension `96-extension-canonique-references-identification-bornes-white-label-services.md` en indiquant où chaque capacité doit vivre dans l’écosystème MANSA. Il ne crée aucun nouveau produit et ne remplace pas les documents canoniques existants.

## 1. Règles d’autorité

- **MANSA** : application client pour particuliers et usagers.
- **MANSA Pro** : produit professionnel, incluant Commerce/POS et les surfaces de borne libre-service commerciale.
- **MANSA Pay** : couche d’acceptation et d’encaissement.
- **MANSA Services** : portail externe authentifié multi-espace pour administrations, institutions, entreprises, partenaires, développeurs et autres organisations autorisées.
- **MANSA Control** : unique produit d’administration interne, de gouvernance, d’activation, de revue et de publication.
- Les fonctions accès/mobilité restent des capabilities/moteurs transverses ; aucun produit autonome `Mansa Access` ne doit être créé.
- Les bornes publiques générales n’acceptent pas d’espèces par défaut. Le cash reste réservé aux surfaces explicitement prévues pour ce besoin.

## 2. Matrice de placement des capacités

| Capacité | Surface utilisateur | Surface organisation externe | Contrôle interne | Moteur transverse / dépendances |
|---|---|---|---|---|
| Référence enregistrée | MANSA | selon service dans MANSA Services | MANSA Control | Saved Reference / consent / provider lookup |
| Identification multi-méthodes | MANSA | configuration proposée dans MANSA Services | activation dans MANSA Control | Service Identification Engine |
| Scan QR / code-barres | MANSA, MANSA Pro | configuration du service | politiques/capabilities | scanner adapter / validation |
| Scan documentaire | MANSA | pièces/champs déclarés dans MANSA Services | conformité, rétention, feature flags | identité, document extraction |
| Profil véhicule | MANSA → Services | organisme public/privé selon contrat | règles et disponibilité | Vehicle / Access & Mobility capabilities |
| Vignette / taxe véhicule | MANSA → Services publics → Véhicules & Transport | Espace Gouvernement/Institutions | validation, activation, calendrier | services publics, paiement, provider API |
| Amende / contravention | MANSA → Services publics | Espace Gouvernement/Institutions | validation et supervision | obligation publique, paiement, QR/référence |
| Parking | MANSA → Services / mobilité | opérateur autorisé | configuration et audit | Access & Mobility Engine |
| Péage | MANSA / surface mobilité | État ou concessionnaire | configuration et audit | tolling/access engine, RFID/ANPR |
| Carte grise / immatriculation | MANSA → Services publics | administration compétente | publication contrôlée | workflow public, documents, paiement |
| Échéances / rappels | MANSA | source partenaire si autorisée | politiques de notification | notification engine |
| Borne commerciale libre-service | MANSA Pro | commerçant/enseigne | supervision interne | Commerce/POS + Device Management |
| Paiement borne commerciale | borne MANSA Pro | commerçant/acquéreur | capacités et risques | MANSA Pay |
| Branding white-label | borne MANSA Pro | commerçant/siège/franchise | garde-fous et politiques | design/configuration engine |
| Parc de bornes | MANSA Pro | organisation propriétaire | supervision MANSA Control | Device/Fleet Management |

## 3. Contrat de configuration d’un service dans MANSA

Chaque service configurable doit pouvoir déclarer au minimum :

```text
serviceId
providerId
country
organizationScope
category
status
effectiveFrom
effectiveTo
identificationMethods[]
requiredFields[]
optionalFields[]
requiredDocuments[]
savedReferencePolicy
savedObjectPolicy
paymentMethods[]
receiptPolicy
notificationPolicy
providerCapabilities[]
legalRequirements[]
riskRequirements[]
releaseState
```

La configuration effective est résolue par les moteurs de MANSA Control. Une proposition externe ne devient jamais automatiquement une configuration de production.

## 4. Identification multi-méthodes : règle de priorité UX

Lorsqu’un service accepte plusieurs méthodes, MANSA doit les présenter dans cet ordre logique lorsque pertinent :

1. objet ou référence déjà enregistrée ;
2. méthode la plus fiable et la plus rapide supportée par le partenaire, par exemple QR ou NFC ;
3. scan caméra/document si autorisé ;
4. saisie manuelle de référence ;
5. recherche provider lorsque l’API le permet.

L’utilisateur doit toujours pouvoir choisir une autre référence lorsque le service le permet, notamment pour payer pour un proche ou un tiers.

## 5. Références et objets réutilisables

La sauvegarde d’une référence doit distinguer :

```text
SavedServiceReference
- userId
- serviceId / providerId
- referenceType
- value chiffrée ou tokenisée selon sensibilité
- maskedDisplay
- alias
- metadata minimale
- verificationStatus
- consentScope
- favorite / default
- createdAt
- lastUsedAt
```

Les objets métier peuvent agréger plusieurs références sans dupliquer les sources sensibles :

```text
Vehicle
Home
EducationProfile
SubscriptionAsset
InsuranceAsset
PublicServiceProfile
```

Une pièce d’identité ou un document sensible ne doit pas être dupliqué dans chaque service. Le service doit réutiliser les attributs vérifiés autorisés ou une référence vers le coffre documentaire.

## 6. Parcours véhicule de référence

Exemple de parcours dans MANSA :

```text
Services
→ Services publics / Gouvernement
→ Véhicules & Transport
→ choisir : Ma voiture / Moto / Ajouter un véhicule / Utiliser une autre référence
→ identifier par plaque, QR, carte grise, VIN ou autre méthode autorisée
→ retrouver le service : vignette, amende, immatriculation, carte grise, contrôle, assurance, parking, péage
→ inquiry auprès de la source autoritative
→ afficher montant/statut actuel
→ paiement ou démarche
→ reçu/preuve/statut
→ proposer sauvegarde ou mise à jour de la référence
```

La source publique ou privée compétente reste l’autorité sur la dette, le statut et la validité officielle.

## 7. Cycle de vie d’un changement partenaire

Le flux canonique est :

```text
Organisation externe
→ MANSA Services
→ DRAFT_PARTNER
→ SUBMITTED
→ notification / dossier dans MANSA Control
→ UNDER_REVIEW
→ APPROVED | CHANGES_REQUESTED | INTEGRATION_REQUIRED | REJECTED
→ si correction : retour dans MANSA Services
→ si intégration : travail technique hors du portail, puis validation
→ SCHEDULED
→ PUBLISHED
→ disponible dans MANSA selon scope et date d’effet
```

Toute modification importante doit conserver auteur, organisation, diff, justification, approbateur, date d’effet et historique d’audit.

## 8. Borne commerciale libre-service

`SELF_SERVICE_KIOSK` est une **surface MANSA Pro Commerce/POS**, jamais un produit autonome.

Le runtime doit consommer les mêmes sources que les autres surfaces MANSA Pro : catalogue, prix, stock, promotions, fidélité, commande, fulfilment/KDS, reçus et analytics. L’encaissement est délégué à MANSA Pay lorsque le paiement est activé.

### 8.1 Personnalisation autorisée

Le commerçant ou siège autorisé peut configurer :

- logo et nom de marque ;
- couleurs et thème ;
- écrans d’accueil ;
- catégories et ordre ;
- produits, photos, vidéos et descriptions ;
- menus, tailles, sauces, suppléments et options ;
- upsell/cross-sell ;
- promotions et fidélité ;
- langues ;
- accessibilité ;
- sur place / à emporter / pickup / drive-through selon métier ;
- ticket et reçu numérique ;
- routage cuisine/KDS ;
- moyens de paiement réellement activés.

Une mention `Propulsé par MANSA` peut être facultative selon contrat et réglementation.

### 8.2 Kiosk Experience Builder

Le configurateur vit dans MANSA Pro. Il doit supporter brouillon, aperçu, validation, publication programmée, rollback de configuration, héritage siège/franchise/site et overrides locaux autorisés.

Les changements sensibles de paiement, sécurité, conformité ou capacités matériel restent gouvernés par MANSA Control et les moteurs transverses.

## 9. Matériel et gestion de parc

La surface borne doit rester hardware-agnostic : matériel existant compatible, matériel acheté chez un fournisseur, matériel fourni/intégré/revendu par MANSA ou partenaire, location contractuelle ou parc mixte.

Le parc doit exposer au minimum : identité terminal, organisation, site, modèle, capacités, version runtime, version adaptateur, état réseau, dernière synchronisation, incidents, périphériques, maintenance, mise à jour et état de sécurité.

Le commerçant voit et gère uniquement son périmètre dans MANSA Pro. MANSA Control conserve les capacités internes de supervision, suspension, rollout, configuration, audit et réponse incident selon permissions.

## 10. Cohérence avec les documents existants

Cette extension doit être lue avec :

- `92-cartographie-produit-canonique-mansa-2026.md` ;
- `94-mansa-control-operating-model-entitlements-pricing-canonique.md` ;
- `94-services-publics-identite-mansa-paiement-routing-pispi-canonique.md` ;
- `96-extension-canonique-references-identification-bornes-white-label-services.md` ;
- les spécifications Application Client MANSA ;
- les spécifications MANSA Pro / Commerce / POS ;
- les spécifications MANSA Pay ;
- les spécifications MANSA Services ;
- les documents Access & Mobility, péage, parking et gestion de parc matériel.

## 11. Critères d’acceptation documentaire

L’ensemble est cohérent lorsque :

- aucune nouvelle application autonome n’est créée pour les références, véhicules ou bornes ;
- l’app Client place les nouveaux parcours dans `Services` ;
- chaque service peut déclarer plusieurs méthodes d’identification ;
- les références réutilisables sont sauvegardables avec consentement et masquage ;
- les organismes externes proposent leurs changements via MANSA Services ;
- MANSA Control conserve la validation, l’activation, le scheduling et le kill switch ;
- les bornes commerciales sont white-label et rattachées à MANSA Pro ;
- MANSA Pay reste responsable de la couche d’encaissement ;
- le matériel reste multi-fournisseurs ;
- aucune borne publique générale n’accepte du cash par défaut ;
- chaque capacité réglementée reste conditionnée par contrat, conformité et activation réelle.
