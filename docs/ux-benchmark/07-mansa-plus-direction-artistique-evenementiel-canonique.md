# Mansa+ — nouvelle direction artistique et billetterie

## Décisions produit à conserver

- Conserver le shell, l'entête et la carte/hero actuels, la navigation et les espaces existants. Mansa+ est la vitrine de découverte et d'avantages ; Services conserve ses missions utilitaires. Ne pas dupliquer une fonctionnalité entre ces espaces.
- Direction premium propre à Mansa : noir, graphite, blanc, gris, surfaces translucides ponctuelles ; or champagne réservé aux micro-accents, jade au succès et rouge aux erreurs. Éviter les fonds multicolores et les badges décoratifs. Prévoir mode clair et sombre, contraste accessible, taille dynamique du texte et animations réduites ; ne pas copier une interface tierce.
- Ordre de l'accueil Mansa+ : entête et fidélité, Smart Banners existants, mini-produits réellement disponibles, découverte/filtres et éditorial, marketplace (marques, boutiques, partenaires, offres), puis campagnes et historique réel. Le contrôle de publication garde la priorité dans chaque famille de sections.
- Les catégories, espaces et offres proviennent des publications et de l'éligibilité côté serveur. Aucun faux événement, faux tarif, faux stock, faux partenaire ou faux billet en production. Une page sans donnée affiche un état vide clair.

## Événementiel — catalogue, promoteurs et publication

Un seul site Mansa, avec espaces authentifiés pour partenaires/promoteurs et contrôle interne par Mansa Control ; un parcours public d'achat web sans installation ni compte Mansa obligatoire. Ne pas multiplier les sites ni les interfaces de gestion ; utiliser les surfaces déjà prévues dans l'architecture.

Les promoteurs choisissent le type d'événement à la demande de publication ; Mansa Control doit pouvoir gérer les catégories, modèles préremplis, champs obligatoires, lieux vérifiés et conditions. Types prévus : concerts, festivals (y compris les festivals locaux), showcases, chill, soirées, ventes privées, spectacles, cinéma, sport, culture, conférences, salons/foires et autres. Sous-types extensibles, notamment événements étudiants, scènes et fan zones. Référentiel de salles, scènes et lieux au Mali (dont le Cinquantenaire à vérifier et référencer précisément), villes, capacités et accès, sans inventer des événements réels ni de coordonnées. Adresse, date/heure, organisateur, visuel officiel, règlement, accessibilité et contacts restent complétés et confirmés par le promoteur.

- Événement public : accessible et visible dans le catalogue.
- Vente privée commerciale ouverte à tous : un type d'offre, pas automatiquement un événement restreint.
- Privé sur invitation : page non indexée ; code ou lien d'invitation sécurisé délivré aux personnes habilitées, restrictions et quotas contrôlés serveur. Un code ne remplace jamais l'autorisation ni la confirmation de paiement. Ne pas exposer les invitations dans le catalogue public.
- Événement à entrée unique, pass par jour, pass multi-jours ou intégral, catégories grand public/VIP/autres selon la réalité de l'événement ; jauges et règles d'accès propres au promoteur.
- Le client ne voit que les catégories et offres effectivement disponibles et publiées.

## Billet et parcours d'achat à construire

1. Fiche événement : affiche officielle, informations pratiques, lieu, date/heure et fuseau adapté, organisateur, catégories encore en vente, conditions et montant final.
2. Choix de la catégorie, quantité, réservation temporaire du stock côté serveur, identification adaptée (invité ou compte Mansa), récapitulatif des prix, frais et conditions avant confirmation.
3. Paiement : confirmation par le serveur avec idempotence, traitement des callbacks authentifiés, rapprochement, libération des réservations expirées ; ne jamais déduire une réussite du client. L'émission est liée à une transaction vérifiée et ne doit pas créer de doublon.
4. Succès : récapitulatif et accès « Mes billets ». Billet nominatif lorsque requis, nom de l'événement, visuel, type d'accès, jour/date/heure, lieu et adresse, siège/zone si applicable, prix et devise, numéro de commande et identifiant unique du billet, organisateur et assistance, conditions et statut. Billet mobile lisible en mode clair/sombre et PDF imprimable, QR réel à fort contraste et zone calme conforme ; pas de QR décoratif ni de code de paiement réutilisé. Prévoir Mansa Pass et export portefeuille numérique seulement après validation technique.
5. Le billet peut être récupéré sans smartphone via un PDF imprimé, une référence sécurisée ou un point de vente/guichet autorisé ; le téléphone simple reçoit une confirmation minimisée, sans données personnelles inutiles. Le contrôle à l'entrée passe par un appareil et un agent autorisés, même lorsque le promoteur ne possède pas de TPE Mansa. Aucun contournement manuel non audité.
6. Revente : selon les règles de l'événement, mise en vente avec verrouillage de l'ancien billet ; le vendeur n'est payé que lorsque l'achat du nouvel acquéreur est confirmé et rapproché. Ancien QR révoqué, nouveau billet émis atomiquement. Expiration/annulation de l'annonce et retour du billet selon son état ; commissions, plafond de revente et résolution des litiges contrôlés côté serveur. L'annulation d'un événement et les remboursements obligatoires sont des parcours distincts de la revente volontaire.

## Sponsors et affichage payant

Les sponsors intégrés dans le fichier de l'affiche du promoteur ne doivent pas être confondus avec une prestation de visibilité native Mansa. Prévoir un module de visibilité payante : validation du visuel et des droits, plan d'exposition et tarifs explicites, logos par niveau (principal, majeur, officiel, soutien), plusieurs sponsors au même niveau, traçabilité et identification claire des placements sponsorisés. Réutiliser Smart Banners pour les placements approuvés ; ne pas accorder une promotion supplémentaire gratuite par défaut. Les fonctionnalités et facturations de sponsoring restent désactivées au lancement via Mansa Control ; aucune création ni activation commerciale sans décision explicite.

## Sécurité et préparation du lancement

L'offre publique n'est pas une autorisation d'acheter. Le serveur doit porter les règles d'accès, le stock et le prix, les états, l'expiration, l'idempotence, la signature des tickets, les contrôles d'intégrité et de révocation, l'anti-rejeu et l'audit. Prévoir cloisonnement des promoteurs, contrôle d'accès par rôle et par événement, limitation des tentatives, minimisation des données, journalisation sécurisée, protections contre fraude, usurpation et spéculation. Synchronisation de scans hors ligne : signature vérifiable, gestion des conflits et politique de refus sécurisé ; ne jamais annoncer qu'un scan hors ligne empêche tous les doublons. Ne pas révéler les secrets ou les données d'un acheteur dans un QR public. Les règles financières et réglementaires, la protection des données, les contrats et la politique de remboursement nécessitent validation avant lancement. Toute modification du ledger, de l'authentification ou des droits d'accès exige une validation séparée conformément aux règles du dépôt.

## Phase 1 — implémentation de cette branche

- Accueil Mansa+ et marketplace composés à partir du snapshot publié/actif et de la disponibilité explicite.
- Catalogue événementiel public en lecture seule : modèle éditorial optionnel `publicEvent` pour les items `EVENTS`, catégorie initiale fermée avec `OTHER`, visibilité exclusivement `PUBLIC`, organisateur, ville, lieu, début et fin optionnelle en ISO UTC, filtrage des offres expirées et recherche. Les métadonnées privées ne sont pas admises dans ce modèle. Extensions de catégories à versionner dans Control. La publication continue d'utiliser le pipeline existant.
- Le client ne présente pas d'affiche générique comme une affiche officielle. Fiche de découverte et entrée « Mes billets » explicitement non connectée à l'émission. Palette neutre clair/sombre du nouvel écran, accueil existant conservé et simplifié.
- Aucun paiement, QR, billet, réservation, revente, sponsoring, invitation ou publication de données réelles n'est activé par cette branche. Les champs et modèles de demande du promoteur, l'achat sans compte, la gestion des billets et le scanner nécessitent leurs lots dédiés et leurs validations de sécurité. Les aperçus des autres mini-produits existants ne sont pas refondus par ce lot.
