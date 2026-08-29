# Sécurité, confidentialité et contrôles — services publics, références et kiosks

## Objet

Cette spécification complète les documents 96 à 100 sans créer de nouveau produit. Elle fixe les règles de sécurité, de confidentialité, d'autorisation et de preuve applicables aux références enregistrées, aux démarches publiques et véhicules dans Mansa Client, aux échanges MANSA Services ↔ Mansa Control et aux bornes commerciales `SELF_SERVICE_KIOSK` de Mansa Pro avec Mansa Pay.

## Architecture canonique inchangée

- **Mansa Client** : expérience utilisateur et espace `Services`.
- **MANSA Services** : portail externe authentifié des gouvernements, institutions et autres partenaires autorisés.
- **Mansa Control** : unique produit interne de contrôle, validation, configuration, supervision et audit.
- **Mansa Pro Commerce/POS** : moteur métier des bornes commerciales libre-service.
- **Mansa Pay** : couche de paiement et d'orchestration financière.
- Aucun produit autonome `Mansa Access` ne doit être créé.
- Une borne publique multiservice générale ne manipule pas de cash.
- Une borne commerciale libre-service n'est ni une borne publique générale ni un GAB/DAB.

## Principe du moindre privilège

Chaque acteur ne voit et ne modifie que les données nécessaires à sa mission. Les droits doivent être évalués par organisation, pays, entité, site, service, rôle, action, environnement et, lorsque nécessaire, attribut métier.

Un partenaire connecté à MANSA Services ne reçoit jamais les privilèges internes de Mansa Control. Un commerçant utilisant Mansa Pro ne reçoit jamais les privilèges d'administration globale de Mansa. Les opérateurs internes ne doivent pas obtenir automatiquement l'accès au contenu sensible des dossiers utilisateurs.

Les opérations sensibles doivent supporter RBAC/ABAC, maker-checker, journal d'audit et élévation temporaire de privilèges lorsque la politique l'exige.

## Références enregistrées inter-services

Une référence enregistrée peut représenter notamment un compteur, numéro client, contrat, abonnement, matricule, véhicule, plaque ou référence administrative.

Règles obligatoires :

- enregistrer uniquement les champs utiles à la réutilisation ;
- associer la référence à son type et à son fournisseur/organisme ;
- permettre un libellé utilisateur tel que `Maison`, `Ma voiture` ou `Maman` ;
- ne jamais transformer une simple référence de paiement en preuve d'identité ou de propriété ;
- permettre la suppression/dissociation par l'utilisateur lorsque les obligations légales le permettent ;
- séparer référence enregistrée, document source et résultat de vérification ;
- chiffrer les identifiants sensibles au repos et en transit ;
- masquer les valeurs dans les écrans, logs et outils support lorsque leur affichage intégral n'est pas nécessaire.

Le paiement pour un tiers reste possible : l'utilisateur doit toujours pouvoir saisir ou scanner une nouvelle référence sans l'ajouter définitivement à son compte.

## Identification multi-méthodes

Chaque service publie une politique d'identification versionnée indiquant les méthodes autorisées : plaque, numéro de dossier, numéro client, compteur, matricule, QR/code-barres, NFC, carte/pass, référence enregistrée, scan documentaire ou autre méthode contractuellement autorisée.

Mansa Control gouverne l'activation technique des méthodes. L'organisme partenaire peut proposer des changements depuis MANSA Services, mais ne peut pas contourner les validations Mansa.

Une méthode indisponible ou non vérifiable ne doit jamais être présentée comme ayant réussi. Les réponses doivent distinguer au minimum : `VERIFIED`, `NOT_FOUND`, `INVALID`, `UNAVAILABLE`, `EXPIRED`, `REVIEW_REQUIRED`.

## Documents et scan intelligent

Le scan d'une carte grise, facture, carte étudiante, permis ou autre document doit privilégier l'extraction des champs nécessaires plutôt que la conservation systématique de l'image complète.

Avant réutilisation, l'utilisateur confirme les données extraites lorsque le risque d'erreur le justifie. Les images brutes doivent avoir une durée de conservation limitée et configurable selon finalité, contrat et droit applicable. Une preuve de vérification ou des attributs structurés peuvent avoir une durée différente du document source.

Les documents d'identité à forte sensibilité ne doivent être demandés que lorsqu'une démarche l'exige réellement.

## Véhicules et services publics

Le dossier véhicule peut relier plaque, VIN/châssis, caractéristiques, carte grise, assurance, contrôle technique, vignette, taxes, parking, péage et autres références autorisées, sans supposer que toutes ces données appartiennent au même fournisseur.

Pour une vignette, amende, immatriculation, carte grise ou autre obligation publique :

1. Mansa identifie la référence selon une méthode autorisée.
2. La source officielle ou le partenaire habilité fournit le statut et/ou le montant faisant foi.
3. Mansa affiche clairement l'organisme bénéficiaire, la référence et le montant avant paiement.
4. Mansa Pay exécute ou route le paiement selon le contrat.
5. Le succès utilisateur n'est affiché qu'après obtention du niveau de confirmation requis.
6. Le reçu Mansa et la preuve administrative officielle restent distinguables lorsqu'ils ne sont pas juridiquement équivalents.
7. Toute correction, annulation, remboursement ou contestation conserve la traçabilité du dossier initial.

Mansa ne doit jamais inventer une dette, une amende, une taxe, un statut administratif ou une validation officielle.

## Workflow partenaire public

Les créations et changements soumis depuis MANSA Services sont immuablement attribués à l'organisation et à l'auteur externe. Une soumission doit conserver version, date, champs modifiés, pièces justificatives éventuelles et motif.

Mansa Control peut approuver, refuser, demander des modifications ou classer la demande `INTEGRATION_REQUIRED`. Une publication ne peut intervenir que lorsque les validations nécessaires sont terminées.

Pour les changements à fort impact — coordonnées de règlement, barème, logique de calcul, nouvelles permissions, nouvelle API, changement d'identité d'organisme — une validation renforcée et, si nécessaire, un délai de prise d'effet doivent être configurables.

Les secrets API, certificats et identifiants techniques d'un partenaire ne doivent jamais être exposés en clair dans MANSA Services ou les journaux d'audit.

## Notifications et anti-usurpation

Une notification de changement dans Mansa Control doit identifier clairement l'organisation source, le service concerné, la version précédente, la nouvelle version et le niveau de risque.

Les notifications ne constituent pas à elles seules une autorisation de publication. Les actions sensibles doivent être réalisées dans le workflow authentifié et audité.

## Bornes commerciales `SELF_SERVICE_KIOSK`

La borne est une surface Mansa Pro Commerce/POS entièrement white-label. Le branding du commerçant est du contenu métier ; il ne donne aucun droit sur l'administration interne Mansa.

La borne doit fonctionner avec un profil d'appareil limité : elle ne doit pas stocker de secrets d'administration globale, de clés privées réutilisables hors appareil ni de données de carte bancaire non nécessaires.

Les paiements carte sont délégués à un terminal/couche certifiée compatible avec Mansa Pay. Le logiciel de commande ne doit pas accéder aux données sensibles de carte au-delà des jetons/statuts nécessaires.

À la fin de chaque session client :

- panier et données temporaires sont purgés selon politique ;
- aucune information du client précédent ne reste visible ;
- l'écran revient à un état neutre ;
- les reçus numériques ne sont accessibles qu'au destinataire prévu.

## White-label et droits de marque

Mansa doit permettre logo, couleurs, contenus, médias, promotions, ticket, message d'accueil et thème du commerçant selon le contrat. La présence de `Propulsé par Mansa` peut être configurable.

Le partenaire est responsable de disposer des droits nécessaires sur les logos, marques, photos, vidéos, textes et autres contenus qu'il fournit. Mansa doit conserver la provenance et la version du contenu publié et permettre son retrait rapide en cas de litige ou de demande valide.

Un changement de branding d'une chaîne doit être versionné, prévisualisable et déployable par périmètre avant généralisation.

## Chaînes, franchises et héritage

Les politiques peuvent être héritées du siège vers pays, entité, site et borne. Les règles centrales obligatoires doivent être distinguées des champs modifiables localement.

Une franchise ne doit pas pouvoir modifier une politique imposée par le siège si son contrat ne l'autorise pas. Inversement, un siège ne doit pas accéder à des données personnelles locales au-delà de ce que le modèle contractuel et réglementaire autorise.

## Gestion du parc et commandes à distance

Chaque borne doit avoir une identité d'appareil unique, un état d'enrôlement, une version logicielle, un site et une politique appliquée. Les commandes distantes sensibles — désactivation, réinitialisation, changement de configuration critique — sont authentifiées, autorisées et auditées.

Un appareil perdu, compromis ou retiré doit pouvoir être révoqué sans compromettre les autres bornes. Les mises à jour doivent supporter signature, contrôle d'intégrité, déploiement progressif et retour arrière lorsque techniquement possible.

## Logs, télémétrie et confidentialité

Les logs doivent privilégier identifiants techniques, codes d'état et corrélations plutôt que contenu personnel brut. Sont interdits dans les logs ordinaires : secrets, mots de passe, PIN, données carte complètes, images de documents et jetons réutilisables.

La télémétrie d'une borne peut inclure disponibilité, température si matériel compatible, état imprimante, papier, réseau, terminal de paiement, version et erreurs ; elle ne doit pas devenir un canal de collecte indiscriminée des comportements individuels.

## Rétention, export et suppression

Chaque catégorie de donnée doit avoir une politique de rétention documentée : transaction, preuve administrative, référence enregistrée, document source, audit, télémétrie, ticket, contenu partenaire et données temporaires de borne.

Lorsque la loi et les obligations de conservation le permettent, l'utilisateur ou le partenaire doit pouvoir demander suppression ou dissociation. Lorsqu'une suppression est impossible pour une donnée réglementaire ou comptable, l'interface doit expliquer qu'elle est conservée pour l'obligation applicable plutôt que simuler une suppression.

## Contrôles avant mise en production

Avant activation d'un nouveau service public ou d'une nouvelle famille de bornes, vérifier au minimum : propriétaire métier, contrat/habilitation, méthodes d'identification, source officielle, règles tarifaires, moyens de paiement, gestion des erreurs, réconciliation, confidentialité, rétention, audit, support, SLA, kill switch et plan de retour arrière.

Aucun service ne doit passer `ACTIVE` uniquement parce qu'une configuration existe : les dépendances critiques doivent être prêtes et validées.

## Critères d'acceptation

- Un partenaire externe ne peut jamais publier directement en production sans la politique de validation applicable.
- Une référence enregistrée ne confère jamais automatiquement identité ou propriété.
- Une dette publique affichée est traçable vers sa source autorisée.
- Une borne ne révèle aucune donnée de la session précédente.
- Le branding white-label est versionné et son périmètre de déploiement est contrôlable.
- Les secrets et données de paiement sensibles n'apparaissent pas dans les logs ordinaires.
- La révocation d'une borne n'affecte pas les autres appareils.
- Les actions sensibles Mansa Control et MANSA Services sont attribuées et auditables.
- La borne publique générale reste sans cash ; le cash relève des produits/canaux explicitement conçus pour cela.
