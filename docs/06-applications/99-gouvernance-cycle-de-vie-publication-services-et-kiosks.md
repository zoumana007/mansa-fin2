# 99 — Gouvernance et cycle de vie : services, références, véhicules et kiosks

> **STATUT : CANONIQUE — DOCUMENTATION UNIQUEMENT**
>
> Ce document complète 96, 97 et 98 sans créer de nouveau produit. Il formalise les états, responsabilités, notifications, publication, suspension et traçabilité des capacités discutées.

## 1. Frontières produits

- **Mansa Client** : surface usager ; `Services` reste l’entrée canonique des démarches et paiements de services.
- **MANSA Services** : portail externe authentifié des organisations, commerçants et institutions autorisés.
- **Mansa Control** : unique plan de contrôle interne MANSA ; validation, activation, suspension, audit et gouvernance.
- **Mansa Pro** : surface métier Commerce/POS, incluant `SELF_SERVICE_KIOSK`.
- **Mansa Pay** : couche d’encaissement lorsque disponible et activée.
- Access & Mobility reste une capacité transverse ; aucun produit autonome « Mansa Access » n’est créé.

## 2. Cycle de vie d’un service configurable

États documentaires recommandés :

`DRAFT -> SUBMITTED -> UNDER_REVIEW -> CHANGES_REQUESTED | INTEGRATION_REQUIRED | APPROVED -> SCHEDULED -> ACTIVE -> SUSPENDED | RETIRED`

Règles :

1. un organisme externe peut préparer et soumettre dans MANSA Services ;
2. `SUBMITTED` génère une notification et un diff dans Mansa Control ;
3. aucune soumission externe ne devient `ACTIVE` sans les contrôles MANSA requis ;
4. `INTEGRATION_REQUIRED` bloque l’exposition d’une capability non supportée ;
5. une activation peut être datée, progressive et limitée à un périmètre ;
6. suspension et kill switch restent disponibles aux rôles internes autorisés ;
7. toute transition sensible est auditée.

## 3. Propriété des changements

L’organisme reste propriétaire de ses données métier autoritatives : tarifs officiels, références, critères, pièces demandées, règles administratives et statut de dossier lorsque le contrat le prévoit. MANSA reste propriétaire du contrôle de sa plateforme : sécurité, conformité, intégrations supportées, moyens de paiement, exposition UX, disponibilité technique et activation.

Une modification de tarif ou procédure ne doit donc jamais être interprétée comme une autorisation automatique de publication.

## 4. Notification et boucle de correction

Pour chaque proposition externe, Mansa Control présente au minimum : organisme, service, version courante, version proposée, diff, justification, date d’effet souhaitée, impacts déclarés et pièces justificatives éventuelles.

Si MANSA demande une correction, MANSA Services affiche la demande, son motif et les champs concernés. L’organisme corrige puis resoumet une nouvelle révision. Les révisions précédentes restent auditables.

## 5. Méthodes d’identification configurables

Chaque service déclare ses méthodes autorisées, par exemple :

`SAVED_REFERENCE`, `SAVED_VEHICLE`, `PLATE_NUMBER`, `VIN`, `DOCUMENT_SCAN`, `QR_SCAN`, `BARCODE_SCAN`, `NFC`, `RFID`, `CUSTOMER_NUMBER`, `METER_NUMBER`, `CONTRACT_NUMBER`, `STUDENT_ID`, `CASE_REFERENCE`, `TAXPAYER_ID`, `PHONE_NUMBER`, `MANSA_PROFILE`.

Une méthode n’est présentée dans Mansa Client que si elle est supportée par le provider, autorisée contractuellement/réglementairement, activée dans Mansa Control et disponible techniquement.

## 6. Références enregistrées et objets réutilisables

Les références sauvegardées sont transverses : véhicule, compteur, contrat, abonnement, profil étudiant, pass, police d’assurance, référence publique ou autre objet compatible. Elles peuvent recevoir un libellé utilisateur.

La sauvegarde d’une référence n’enregistre pas une dette ou un tarif comme vérité permanente. À chaque nouvelle opération, MANSA refait l’inquiry auprès de la source autoritative lorsque le service l’exige.

`Utiliser une autre référence` reste disponible pour les services permettant le paiement ou la démarche pour un tiers.

## 7. Véhicules et obligations récurrentes

Les parcours véhicule peuvent couvrir, uniquement lorsqu’ils sont réellement intégrés et autorisés : vignette, immatriculation, carte grise, amende, parking, péage, assurance, contrôle technique et démarches liées au permis.

Pour une vignette annuelle, le véhicule peut être réutilisé l’année suivante mais le montant, l’éligibilité, la dette, la preuve et l’échéance doivent être récupérés à nouveau depuis la source compétente.

Les modalités physiques ou numériques — retrait, livraison, preuve numérique — sont des capabilities séparées activées selon le dispositif officiel applicable.

## 8. Obligations et échéances

`À faire prochainement` peut agréger des échéances fiables : vignette, assurance, contrôle technique, taxe/redevance, frais universitaires ou abonnement. Chaque rappel doit identifier sa source et l’objet concerné. MANSA ne fabrique pas une échéance absente de la source ou des données utilisateur validées.

## 9. Cycle de vie `SELF_SERVICE_KIOSK`

La borne commerciale reste une surface de Mansa Pro Commerce/POS. Son cycle de configuration recommandé est :

`KIOSK_DRAFT -> PREVIEW -> PUBLISHED -> ACTIVE -> MAINTENANCE | SUSPENDED -> RETIRED`.

La configuration peut inclure : identité visuelle, catalogue, médias, menus, variantes, suppléments, promotions, langues, accessibilité, modes de commande, ticket, routage cuisine/KDS, moyens de paiement autorisés et règles de site.

Le branding est white-label selon contrat. La mention « Propulsé par MANSA » est facultative sauf obligation contractuelle ou réglementaire.

## 10. Héritage chaînes et franchises

Une propriété de configuration peut être :

- `MANDATORY` : imposée par le siège ;
- `INHERITED` : héritée mais mise à jour par la source parente ;
- `LOCAL_OVERRIDE_ALLOWED` : modifiable localement dans les limites autorisées.

Toute publication centrale importante doit proposer aperçu, périmètre, date d’effet, historique de version et rollback de configuration.

## 11. Matériel et gestion de parc

MANSA ne dépend pas d’un constructeur unique. Une borne compatible peut être existante, fournie par un intégrateur, vendue ou louée selon l’offre commerciale. Les capacités dépendent des adaptateurs, périphériques, certifications et contraintes locales.

Le parc peut remonter version logicielle, connectivité, état des périphériques, incidents et télémétrie autorisée. Mansa Control conserve la gouvernance plateforme ; Mansa Pro expose au commerçant les contrôles correspondant à son propre périmètre.

## 12. Séparation stricte des surfaces

- borne commerciale libre-service : Mansa Pro + Commerce/POS + Mansa Pay ;
- borne publique générale : services publics/multiservices, **sans cash par défaut** ;
- GAB/DAB et équipements cash : domaine spécialisé distinct.

Le partage de composants matériels ne fusionne jamais leurs responsabilités métier, sécurité ou conformité.

## 13. Audit minimum

Les événements sensibles conservent au minimum : acteur, organisation, rôle, action, objet, version avant/après, horodatage, motif lorsqu’exigé, résultat et corrélation technique disponible. Les secrets et données inutiles ne doivent pas être copiés dans les journaux.

## 14. Critères d’acceptation

La gouvernance est conforme si :

- MANSA Services peut proposer mais jamais publier seul en production ;
- Mansa Control reçoit les changements et conserve le contrôle final ;
- les modifications nécessitant du développement restent bloquées en `INTEGRATION_REQUIRED` ;
- les méthodes d’identification sont déclaratives et activables par service ;
- les références enregistrées restent réutilisables sans figer les données autoritatives ;
- les parcours véhicule et échéances restent conditionnés aux intégrations réelles ;
- `SELF_SERVICE_KIOSK` reste white-label, hardware-agnostic et porté par Mansa Pro ;
- Mansa Pay reste la couche d’encaissement ;
- les bornes publiques générales restent sans cash par défaut ;
- aucune branche ou implémentation de code n’est requise par cette spécification.
