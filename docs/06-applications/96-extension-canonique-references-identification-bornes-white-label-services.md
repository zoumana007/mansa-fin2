# 96 — Extension canonique : références enregistrées, identification multi-méthodes, services véhicules/État et bornes libre-service white-label

> **STATUT : CANONIQUE — EXTENSION DOCUMENTAIRE UNIQUEMENT**
>
> Ce document complète les spécifications existantes de l’application Client MANSA, de MANSA Pro, de MANSA Pay, de MANSA Services, de MANSA Control, des services publics, du moteur Commerce/POS et de la gestion de parc matériel. Il ne crée aucun nouveau produit autonome.
>
> En cas de chevauchement avec une ancienne documentation, les règles de ce document s’appliquent lorsqu’elles sont plus strictes ou plus récentes, sans supprimer les exigences valides déjà présentes.

## 1. Règles de produit non négociables

1. **MANSA Control** reste l’unique plan de contrôle interne de MANSA.
2. **MANSA Services** reste le portail externe authentifié multi-espace pour administrations, institutions, partenaires et autres organisations autorisées.
3. Il ne faut pas créer un produit autonome nommé **Mansa Access** : les fonctions accès/mobilité restent des moteurs/capabilities transverses.
4. Les **bornes publiques générales** ne doivent pas accepter d’espèces par défaut. Les fonctions cash restent limitées aux surfaces explicitement prévues pour le cash (GAB/DAB, agents, équipements spécialisés autorisés).
5. Les **bornes commerciales libre-service** sont une surface de **MANSA Pro / Commerce-POS** ; **MANSA Pay** assure l’encaissement lorsque le paiement est activé.
6. Toute borne, caisse, TPE ou périphérique doit rester **multi-fournisseurs** et piloté par des adaptateurs documentés.
7. Les expériences white-label peuvent masquer la marque MANSA côté client final selon contrat ; une mention `Propulsé par MANSA` est facultative sauf obligation contractuelle ou réglementaire.
8. Aucune capacité réglementée, API publique, vérification d’identité, paiement public, vignette, immatriculation, document officiel ou fournisseur externe ne doit être présentée comme réellement disponible sans contrat, habilitation, conformité, intégration et activation effective.

---

# 2. Références enregistrées transverses

MANSA doit généraliser le principe déjà utilisé pour les bénéficiaires, factures et favoris : lorsqu’un service demande une référence réutilisable, l’utilisateur peut l’enregistrer pour ne pas la ressaisir à chaque opération.

## 2.1 Types de références

Exemples non exhaustifs :

- numéro client ;
- numéro de compteur ;
- numéro de contrat ;
- téléphone ;
- identifiant d’abonné ;
- référence de facture ;
- matricule étudiant ;
- numéro de carte/pass ;
- plaque d’immatriculation ;
- VIN / numéro de châssis ;
- numéro de carte grise ;
- numéro de police d’assurance ;
- identifiant contribuable ;
- numéro de dossier administratif ;
- référence d’amende/contravention ;
- identifiant transport/péage/parking ;
- identifiant d’un service public ou privé partenaire.

## 2.2 UX de sauvegarde

Après une utilisation réussie, MANSA peut proposer :

`Enregistrer cette référence pour la prochaine fois ?`

L’utilisateur peut attribuer un alias : `Maison`, `Maison parents`, `Ma voiture`, `Moto`, `Mon abonnement TV`, `Université`, etc.

Au retour sur le service, les références enregistrées apparaissent avant la saisie manuelle, mais la saisie d’une autre référence doit toujours rester disponible.

Exemple :

```text
Électricité
- Maison ···6789
- Maison parents ···4215
- + Utiliser une autre référence
```

Une référence sauvegardée ne doit jamais figer un ancien montant. MANSA doit relancer l’inquiry/provider lookup lorsque le fournisseur le permet afin de récupérer le montant et le statut courants.

## 2.3 Objets personnels réutilisables

Les références peuvent être regroupées dans des objets métier :

- `Person` / profil autorisé ;
- `Home` / logement ;
- `Vehicle` / véhicule ;
- `EducationProfile` ;
- `SubscriptionAsset` ;
- `InsuranceAsset` ;
- `PublicServiceProfile`.

Exemple `Vehicle` : plaque, VIN, carte grise, assurance, contrôle technique, vignette, pass parking/péage si ces attributs sont disponibles et légalement réutilisables.

---

# 3. Moteur d’identification multi-méthodes des services

Chaque service doit pouvoir déclarer plusieurs méthodes pour retrouver la dette, la facture, le dossier, le véhicule, le bénéficiaire ou l’obligation concernée.

Le moteur doit être **configurable par service**, et non codé en dur écran par écran.

## 3.1 Méthodes génériques

Exemples de capabilities :

```text
SAVED_REFERENCE
SAVED_OBJECT
MANUAL_REFERENCE
CUSTOMER_NUMBER
CONTRACT_NUMBER
METER_NUMBER
PHONE_NUMBER
PLATE_NUMBER
VIN
REGISTRATION_DOCUMENT_NUMBER
STUDENT_ID
TAXPAYER_ID
NOTICE_REFERENCE
CASE_REFERENCE
QR_SCAN
BARCODE_SCAN
NFC_READ
RFID_READ
DOCUMENT_SCAN
CAMERA_PLATE_SCAN
PROFILE_MANSA
CONTACT_PICKER
PROVIDER_SEARCH
```

## 3.2 Exemples de parcours

### Amende / contravention véhicule

Options possibles selon l’organisme :

- choisir un véhicule enregistré ;
- saisir la plaque ;
- scanner la plaque via caméra ;
- scanner le QR/code-barres de l’avis ;
- saisir le numéro de contravention ;
- utiliser une référence de dossier.

### Parking

- véhicule/plaque enregistré ;
- saisie de plaque ;
- QR ou ticket ;
- numéro de ticket ;
- pass NFC/RFID ;
- compte ou abonnement parking.

### Péage

- véhicule enregistré ;
- plaque ;
- tag RFID ;
- QR/pass ;
- carte/pass mobilité ;
- référence de passage si le système la fournit.

### Électricité / eau

- compteur ou contrat enregistré ;
- numéro client ;
- numéro compteur ;
- QR/code-barres facture ;
- scan de facture pour extraire la référence utile.

### Télécom / recharge

- mon numéro ;
- numéro enregistré ;
- contact ;
- saisie manuelle ;
- partage/import d’un numéro lorsqu’autorisé.

### Éducation

- profil étudiant enregistré ;
- matricule ;
- scan carte étudiante / QR ;
- numéro de carte ;
- sélection établissement + recherche dossier si l’API le permet.

### Taxes / redevances / démarches publiques

- profil MANSA autorisé ;
- identifiant contribuable ;
- numéro de dossier ;
- QR/référence de l’avis ;
- scan du document ;
- recherche provider si l’administration le permet.

## 3.3 Règle d’affichage

MANSA n’affiche que les méthodes :

- supportées par le service ;
- activées par pays/organisme ;
- techniquement disponibles ;
- contractuellement autorisées ;
- compatibles avec le terminal/appareil ;
- non bloquées par Legal/Compliance/Security/Risk/Provider.

---

# 4. Scan documentaire et préremplissage

Le scan documentaire complète, mais ne remplace pas, le moteur d’identification.

MANSA peut permettre de scanner, selon cadre légal et capacités réelles :

- carte grise ;
- carte étudiante ;
- facture ;
- permis ;
- passeport ;
- CNI ;
- attestation d’assurance ;
- carte/pass transport ;
- document fiscal ;
- avis administratif.

Le flux doit être :

`capture -> détection du type -> extraction des champs -> validation/correction par l’utilisateur -> usage ponctuel ou proposition d’enregistrement`.

Les documents d’identité ne doivent pas être recopiés inutilement dans chaque service. L’identité MANSA et le coffre documentaire/attributs vérifiés restent la source transverse lorsque leur réutilisation est autorisée.

---

# 5. Dossier véhicule et services récurrents

L’app Client MANSA doit pouvoir exposer un dossier véhicule dans `Services`, sans créer un nouvel onglet principal.

Exemples de services activables selon contrats publics/privés :

- vignette annuelle ;
- immatriculation ;
- carte grise ;
- amendes ;
- TTR ou taxes assimilées ;
- contrôle technique ;
- permis et démarches liées lorsque pertinent ;
- assurance ;
- parking ;
- péage ;
- pass/RFID ;
- historique des paiements, reçus, échéances et démarches.

## 5.1 Vignette

Selon le modèle autorisé par l’État :

1. paiement dans MANSA + retrait physique ;
2. paiement + livraison/point relais autorisé ;
3. preuve/vignette numérique lorsque le droit et le système public l’autorisent.

MANSA ne crée jamais seule la validité officielle. La source d’autorité reste l’organisme public compétent.

## 5.2 Échéances

MANSA peut proposer une section `À faire prochainement` :

- vignette annuelle ;
- assurance ;
- contrôle technique ;
- redevance ;
- frais universitaires ;
- autres obligations configurées.

Les alertes reposent sur des données fiables et consenties ; elles ne doivent pas inventer une échéance absente de la source officielle.

---

# 6. MANSA Services → MANSA Control → publication

Les administrations et partenaires autorisés gèrent leurs propositions de services dans **MANSA Services**, tandis que MANSA conserve le contrôle de publication dans **MANSA Control**.

## 6.1 MANSA Services

Une organisation externe peut, selon permissions :

- créer/proposer un nouveau service ;
- modifier description, conditions, pièces, champs, catégories, tarifs officiels, dates, points de retrait, contenu, workflow et paramètres métier autorisés ;
- déclarer une nouvelle version d’API/provider ;
- demander l’activation d’une nouvelle méthode d’identification ;
- consulter l’état de validation ;
- répondre aux demandes de correction ;
- gérer ses dossiers, statistiques, règlements et opérations autorisées.

## 6.2 MANSA Control

Toute proposition externe significative doit générer un changement visible et auditable dans MANSA Control.

États recommandés :

```text
DRAFT_PARTNER
SUBMITTED
UNDER_REVIEW
CHANGES_REQUESTED
INTEGRATION_REQUIRED
APPROVED
SCHEDULED
PUBLISHED
REJECTED
SUSPENDED
RETIRED
```

MANSA Control peut :

- approuver ;
- refuser ;
- demander une modification ;
- exiger revue Legal/Compliance/Security/Risk/Finance ;
- marquer `INTEGRATION_REQUIRED` ;
- programmer une date d’effet ;
- activer/désactiver par pays, zone, organisme, site, version app ou segment ;
- effectuer rollout progressif ;
- passer en maintenance ;
- utiliser un kill switch.

Un partenaire externe ne peut jamais publier directement en production en contournant MANSA Control.

---

# 7. Placement dans l’application Client MANSA

Les nouveaux services restent dans l’espace principal canonique `Services`.

Exemple :

```text
Services
  └─ Services publics / Gouvernement
      ├─ Véhicules & Transport
      │   ├─ Vignette
      │   ├─ Immatriculation
      │   ├─ Carte grise
      │   ├─ Amendes
      │   └─ Autres services activés
      ├─ Documents administratifs
      ├─ Taxes & redevances
      ├─ Éducation
      └─ Autres catégories autorisées
```

Un service peut aussi être mis en avant sur `Accueil`, dans la recherche, les récents ou les favoris, sans créer de nouvel onglet principal.

---

# 8. Borne libre-service commerciale white-label

MANSA doit formaliser une surface `SELF_SERVICE_KIOSK` dans l’écosystème Commerce/POS.

Cette surface couvre notamment :

- fast-food ;
- restaurant ;
- café ;
- boulangerie ;
- supermarché ;
- billetterie ;
- cinéma/événement lorsque pertinent ;
- station-service côté boutique/service ;
- hôtel ;
- boutique ;
- campus/cantine ;
- autres métiers configurés dans MANSA Pro.

## 8.1 Architecture

```text
Borne physique multi-fournisseurs
  -> MANSA Kiosk Runtime / POS UI
  -> Commerce/POS Orchestrator
  -> Catalogue / prix / stock / promotions / fidélité
  -> Commande
  -> Cuisine/KDS ou fulfilment selon métier
  -> MANSA Pay si paiement
  -> Ticket/reçu
  -> Analytics / supervision / parc matériel
```

La borne n’est pas un produit autonome distinct : c’est une surface de **MANSA Pro**.

## 8.2 White-label complet

Selon contrat, le client peut personnaliser :

- logo ;
- nom de marque ;
- couleurs ;
- thème ;
- typographie autorisée ;
- écran d’accueil ;
- photos/vidéos ;
- catégories ;
- produits ;
- menus ;
- suppléments ;
- tailles ;
- sauces/options ;
- recommandations ;
- promotions ;
- messages ;
- ticket/reçu ;
- langues ;
- accessibilité ;
- ordre d’affichage ;
- comportement `sur place`, `à emporter`, `pickup`, `drive-through` lorsque le métier le supporte.

La mention `Propulsé par MANSA` est facultative selon contrat et réglementation.

## 8.3 Kiosk Experience Builder dans MANSA Pro

MANSA Pro doit fournir un configurateur de borne permettant au commerçant autorisé de gérer :

- branding ;
- écrans/parcours ;
- catalogue ;
- disponibilité produit ;
- ruptures ;
- menus et options ;
- upsell/cross-sell ;
- promotions ;
- fidélité ;
- langues ;
- horaires ;
- modes de commande ;
- moyens de paiement réellement disponibles ;
- impression ;
- reçu numérique ;
- routage cuisine/KDS ;
- numéros de commande ;
- politiques offline ;
- contenu promotionnel ;
- analytics.

Pour les chaînes/franchises, le siège peut imposer ou recommander une configuration et permettre des overrides locaux selon politique.

## 8.4 Matériel

MANSA doit accepter :

1. matériel existant compatible du commerçant ;
2. matériel acheté chez un fournisseur certifié/testé ;
3. matériel fourni/intégré/revendu par MANSA ou un partenaire ;
4. location/abonnement matériel si proposé contractuellement ;
5. parc mixte.

L’écosystème doit gérer grand écran tactile, TPE, imprimante, scanner, NFC et autres périphériques via adaptateurs.

Le logiciel ne doit pas bloquer artificiellement un équipement compatible parce qu’il n’a pas été vendu par MANSA.

---

# 9. Gestion centralisée des bornes et terminaux

Le Device/Fleet Management doit reconnaître `SELF_SERVICE_KIOSK` comme type de surface ou rôle fonctionnel, avec capacités séparées.

Exemples :

```text
TOUCH_DISPLAY
CARD_PAYMENT
NFC
QR_SCAN
BARCODE_SCAN
PRINTER
CUSTOMER_DISPLAY
CAMERA
OFFLINE_QUEUE
KITCHEN_ROUTING
REMOTE_CONFIG
REMOTE_UPDATE
```

Le parc doit permettre :

- inventaire ;
- affectation organisation/site ;
- état de santé ;
- version logicielle ;
- télémétrie proportionnée ;
- incidents ;
- maintenance ;
- mises à jour progressives ;
- rollback ;
- verrouillage/révocation ;
- configuration distante ;
- audit.

Une mise à jour ne doit pas redémarrer la borne au milieu d’une commande ou d’un paiement actif.

---

# 10. MANSA Control — contrôle global

MANSA Control conserve le contrôle interne sur les capabilities, versions, contrats, entitlements et risques de toutes ces fonctions.

Il doit pouvoir piloter :

- activation/désactivation d’un service ;
- activation/désactivation d’une méthode d’identification ;
- disponibilité d’un provider ;
- pays/zone/organisme ;
- entitlements ;
- version app/borne ;
- moyen de paiement ;
- rollout ;
- maintenance ;
- kill switch ;
- politique white-label ;
- catalogue de matériel compatible ;
- version runtime/adaptateur ;
- changement demandé par un partenaire ;
- audit et maker-checker.

Les hard gates Legal/Compliance/Security/Risk/Provider ne sont jamais contournables par simple feature flag.

---

# 11. Sécurité, vie privée et données

1. Les références sensibles sont chiffrées au repos lorsque nécessaire et masquées dans l’UI.
2. Les documents ne sont pas dupliqués inutilement entre services.
3. Les scans sont des entrées non fiables jusqu’à validation.
4. Les données d’identité sont partagées selon finalité, consentement/base légale, permission et minimisation.
5. Les données carte sensibles restent dans le domaine monétique certifié.
6. Une borne publique/commerciale efface le contexte client précédent après clôture de session.
7. Les logs ne contiennent pas PAN complet, PIN, CVV, document d’identité brut ou secret provider.
8. Les références enregistrées sont modifiables/supprimables selon politique de rétention et obligations légales.
9. Toute action externe de création/modification de service reste traçable dans MANSA Services et MANSA Control.

---

# 12. Critères d’acceptation

1. Un utilisateur peut enregistrer une référence après usage réussi et la réutiliser sans ressaisie.
2. Il peut toujours choisir `Utiliser une autre référence`.
3. Un service peut exposer plusieurs méthodes d’identification configurables.
4. Une méthode non supportée par le provider n’apparaît pas.
5. Un véhicule enregistré peut être réutilisé pour parking, amende, péage, vignette ou assurance lorsque ces services sont activés.
6. Le scan d’un document ne déclenche aucune action financière avant validation.
7. Une administration peut soumettre une nouvelle version de service dans MANSA Services.
8. Toute modification sensible soumise par un partenaire apparaît dans MANSA Control.
9. Un partenaire ne peut pas publier directement en production.
10. MANSA Control peut approuver, refuser, demander modification, programmer, suspendre ou couper le service.
11. Les services publics restent dans `Services` de l’app Client MANSA.
12. Une borne commerciale peut être entièrement personnalisée à la marque du commerçant.
13. La borne commerciale utilise le moteur Commerce/POS de MANSA Pro et MANSA Pay pour le paiement.
14. La borne reste compatible avec plusieurs fabricants via adaptateurs.
15. Le commerçant peut gérer son expérience borne dans MANSA Pro ; MANSA conserve le contrôle plateforme dans MANSA Control.
16. Une chaîne peut pousser une politique commune à plusieurs sites avec overrides autorisés.
17. Les bornes publiques générales ne proposent pas d’acceptation cash par défaut.
18. Aucune fonction publique/réglementée n’est affichée comme disponible sans support réel et activation.

---

# 13. Matrice de rattachement canonique

| Capacité | Surface canonique |
|---|---|
| Références enregistrées | App Client MANSA + moteur transverse |
| Identification multi-méthodes | App Client MANSA + moteur transverse + providers |
| Scan documentaire | App Client MANSA / identité / services concernés |
| Dossier véhicule | `Services` dans App Client MANSA |
| Vignette, amende, carte grise, taxes | Services publics dans App Client MANSA |
| Administration/partenaire qui propose un service | MANSA Services |
| Revue, activation, rollout, kill switch | MANSA Control |
| Borne de commande commerciale | MANSA Pro / Commerce-POS |
| Paiement sur borne commerciale | MANSA Pay |
| Branding borne commerçant | MANSA Pro |
| Gestion parc bornes/terminaux | Device/Fleet Management + MANSA Control |
| Accès/parking/péage | moteurs transverses Access/Mobility, sans produit autonome `Mansa Access` |
| Cash GAB/DAB/agents | surfaces cash dédiées uniquement |

Ce document doit être utilisé comme référence documentaire pour les évolutions futures de ces parcours afin d’éviter de recréer des solutions isolées par service ou par fabricant.