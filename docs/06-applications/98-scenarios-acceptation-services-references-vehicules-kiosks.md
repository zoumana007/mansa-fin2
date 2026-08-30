# 98 — Scénarios d’acceptation : Services, références, véhicules et bornes

> **STATUT : CANONIQUE — DOCUMENTATION UNIQUEMENT**
>
> Ce document complète les extensions 96 et 97 avec des scénarios vérifiables. Il ne crée aucun produit, aucune API réelle et aucune disponibilité réglementaire implicite.

## 1. Principes

- MANSA Client reste la surface usager.
- MANSA Services reste la surface externe des organisations autorisées.
- MANSA Control reste l’unique plan de contrôle interne.
- MANSA Pro porte Commerce/POS et `SELF_SERVICE_KIOSK`.
- MANSA Pay porte l’encaissement lorsque celui-ci est activé.
- Les capacités Access & Mobility restent transverses et ne constituent pas un produit autonome.
- Toute capacité réglementée dépend des contrats, habilitations, intégrations et activations réelles.

## 2. Matrice d’identification attendue

| Cas | Méthodes possibles selon provider | Réutilisation possible |
|---|---|---|
| Vignette | véhicule enregistré, plaque, carte grise, VIN, QR/référence officielle | véhicule |
| Amende véhicule | véhicule, plaque, scan plaque, QR avis, n° contravention/dossier | véhicule/référence |
| Parking | véhicule, plaque, ticket/QR, NFC/RFID/pass, abonnement | véhicule/pass |
| Péage | véhicule, plaque, RFID, QR/pass, référence de passage | véhicule/tag |
| Électricité/eau | référence enregistrée, n° client, compteur, contrat, QR/code-barres, scan facture | logement/compteur |
| Télécom | mon numéro, numéro enregistré, contact, saisie | personne/numéro |
| Éducation | profil étudiant, matricule, carte/QR, n° étudiant, recherche provider | profil étudiant |
| Taxe/redevance | profil autorisé, identifiant contribuable, avis/QR, dossier, recherche provider | profil/référence |
| Assurance véhicule | véhicule, plaque, VIN, carte grise, n° police | véhicule/police |
| Démarche publique | profil MANSA autorisé, dossier, QR/référence, document | profil/dossier |

Une méthode n’est affichée que si elle est supportée, activée, autorisée et techniquement disponible.

## 3. Scénario — première vignette puis réutilisation

1. L’usager ouvre `Services > Services publics > Véhicules & Transport > Vignette`.
2. MANSA propose les méthodes réellement autorisées : par exemple plaque, QR/référence, scan carte grise ou véhicule enregistré.
3. L’usager identifie le véhicule.
4. MANSA interroge la source autoritative ; le montant et le statut ne sont jamais inventés localement.
5. L’usager confirme la démarche et paie si le paiement est disponible.
6. MANSA restitue reçu, preuve et statut officiel disponible.
7. MANSA peut proposer `Enregistrer ce véhicule ?`.
8. L’année suivante, le véhicule enregistré est proposé en premier ; MANSA refait l’inquiry pour obtenir les données courantes.

Critère : aucune ancienne dette, ancien tarif ou ancienne échéance ne doit être réutilisé comme vérité actuelle.

## 4. Scénario — payer pour un tiers

Une référence enregistrée ne doit jamais enfermer l’usager dans ses propres objets. Sur un service compatible, `Utiliser une autre référence` reste disponible. Le consentement et les contrôles du provider s’appliquent normalement.

## 5. Scénario — scan documentaire

Pour une carte grise, carte étudiante, facture ou document autorisé :

`capture -> classification -> extraction -> affichage des champs -> correction/confirmation -> utilisation -> sauvegarde facultative`.

Le document source et les attributs extraits ont des politiques de rétention distinctes. Les pièces d’identité ne sont pas recopiées dans chaque domaine métier si un attribut vérifié ou une référence au coffre suffit.

## 6. Scénario — obligation et rappel

Une obligation peut apparaître dans `À faire prochainement` seulement si MANSA dispose d’une source fiable et d’un droit d’usage approprié. Le rappel contient le service, l’objet concerné, l’échéance connue et une action. Une échéance inconnue ne doit pas être déduite arbitrairement.

## 7. Scénario — proposition d’un organisme public

1. L’organisme autorisé ouvre son espace dans MANSA Services.
2. Il crée ou modifie un service en brouillon.
3. Il soumet la proposition avec justification et date d’effet souhaitée.
4. MANSA Control reçoit une notification et un diff auditable.
5. Les revues requises sont appliquées.
6. Résultat : `APPROVED`, `CHANGES_REQUESTED`, `INTEGRATION_REQUIRED` ou `REJECTED`.
7. En cas de correction, la demande revient dans MANSA Services.
8. Une approbation peut être programmée, déployée progressivement, suspendue ou annulée par les contrôles internes autorisés.

Critère : aucune organisation externe ne peut publier directement en production.

## 8. Scénario — changement nécessitant une intégration

Si un partenaire ajoute une nouvelle API, un nouveau format de document ou une capability non supportée, MANSA Control marque `INTEGRATION_REQUIRED`. Le service ne doit pas afficher cette capability aux utilisateurs avant intégration, tests, conformité et activation.

## 9. Scénario — borne restaurant white-label

1. Le siège ou commerçant configure la borne dans MANSA Pro.
2. Il sélectionne branding, catalogue, menus, options, promotions, langues, modes de commande, ticket et routage cuisine.
3. Il prévisualise puis publie selon ses permissions.
4. La borne affiche uniquement la marque commerciale configurée ; `Propulsé par MANSA` reste contractuel/facultatif sauf exigence contraire.
5. La commande utilise les moteurs Commerce/POS communs.
6. L’encaissement utilise MANSA Pay lorsque activé.
7. La commande est routée vers KDS/fulfilment.
8. Le parc remonte état, versions et incidents selon les droits.

Critère : aucune logique métier critique ne doit être dupliquée spécifiquement pour une enseigne si elle peut être exprimée par configuration.

## 10. Scénario — chaîne/franchise

Le siège peut publier une configuration héritée par plusieurs sites. Les propriétés sont classées en `obligatoire`, `héritable` ou `modifiable localement`. Une modification centrale doit permettre aperçu, date d’effet et rollback de configuration. Un site ne peut outrepasser une règle marquée obligatoire.

## 11. Scénario — matériel existant

Un commerçant possédant une borne compatible peut utiliser le runtime/adaptateur approuvé sans être obligé d’acheter du matériel MANSA. Les capacités réellement exposées dépendent du modèle, des périphériques, certifications et adaptateurs disponibles.

## 12. Séparation des bornes

- `SELF_SERVICE_KIOSK` commercial : MANSA Pro + Commerce/POS + MANSA Pay.
- borne publique générale : surface de services publics/multiservices selon documentation dédiée, sans cash par défaut.
- GAB/DAB et équipements cash spécialisés : domaine séparé et contrôlé.

Aucune de ces surfaces ne doit être fusionnée sous prétexte qu’elles utilisent toutes un écran tactile.

## 13. Contrôles MANSA Control

Les services/capabilities doivent pouvoir être gouvernés selon le besoin par pays, organisation, zone, site, environnement, version, segment, dates d’effet et feature flags. Les contrôles sensibles incluent approbation, maker-checker, audit, maintenance, rollout, suspension et kill switch.

## 14. Critères de clôture documentaire

La documentation est acceptable si :

- les références enregistrées et objets réutilisables sont transverses ;
- les services exposent plusieurs méthodes d’identification configurables ;
- les scans ne deviennent pas des duplications incontrôlées de documents ;
- les parcours véhicule couvrent vignette, amende, parking, péage et démarches activables ;
- MANSA Services permet la proposition externe mais jamais la publication autonome ;
- MANSA Control conserve le dernier mot sur l’activation de plateforme ;
- la borne commerciale est une surface MANSA Pro white-label ;
- MANSA Pay reste la couche d’encaissement ;
- le matériel reste multi-fournisseurs ;
- les chaînes/franchises disposent d’un modèle d’héritage ;
- les bornes publiques générales restent sans cash par défaut.
