# 94 — Services publics, identité MANSA, accueil dynamique et routing PI-SPI — canonique

> **STATUT : CANONIQUE — COMPLÉMENT OBLIGATOIRE À LA CARTOGRAPHIE 92**
>
> Ce document complète `92-cartographie-produit-canonique-mansa-2026.md`. Il fixe l’UX client MANSA, l’identité transverse, les services publics configurables, l’accueil dynamique et le rôle des rails de paiement. En cas de contradiction avec une ancienne spécification inspirée d’une super-app externe, ce document prévaut.

## 1. Règle UX MANSA

MANSA ne copie pas l’organisation de Max it ni celle d’une autre super-app. Les captures, benchmarks et références externes servent uniquement d’inspiration fonctionnelle. Toute intégration externe s’adapte à la cartographie, aux moteurs et aux règles MANSA ; la cartographie MANSA ne se réorganise pas autour d’un fournisseur ou d’un partenaire.

Un fournisseur, un rail de paiement, une administration, un contenu, un partenaire ou une capability technique ne devient jamais automatiquement un espace principal de navigation.

## 2. Les cinq espaces principaux de l’application MANSA

La navigation principale de l’application client MANSA conserve explicitement ces cinq espaces :

1. `Accueil`
2. `Virements`
3. `Finances (Crédit & Projets)`
4. `MANSA+`
5. `Services`

Ces cinq espaces sont la structure UX canonique de l’application client. Crédit & Projets reste un sous-espace de Finances, avec ses routes, permissions, analytics et moteurs métier propres. Les services, partenaires, contenus, rails, produits techniques et intégrations sont routés à l’intérieur de ces espaces ou via des deep links contrôlés. Ils ne créent pas de sixième espace principal par simple ajout dans MANSA Control.

Les anciennes navigations décrites dans des documents legacy sont explicitement supersédées lorsqu’elles contredisent cette structure ; le registre 93 documente ces cas.

## 3. Identité MANSA — capacité transverse native

L’identité est native à MANSA et transverse à la plateforme. Elle n’est pas un sous-service de l’État.

Le socle couvre notamment : compte MANSA, authentification, sessions/appareils, récupération, KYC, niveaux de vérification, justificatifs, attributs d’identité autorisés, consentements, permissions, provenance des attributs, dates d’expiration et audit.

Chaque attribut sensible doit pouvoir porter : `source`, `verificationLevel`, `verifiedAt`, `expiresAt`, `allowedPurposes`, `allowedRecipients`, `consentVersion/baseLegal`, `retentionPolicy` et statut de révocation lorsque pertinent.

Les identifiants publics ou nationaux, dont NINA lorsqu’applicable, ne sont récupérés, vérifiés ou réutilisés que lorsqu’une base légale, un accord, une API ou un partenaire autorisé existe réellement. Aucun document ne doit présenter une telle intégration comme active sans preuve contractuelle et juridique.

Les services publics peuvent réutiliser certains attributs déjà présents dans l’identité MANSA uniquement avec :

- consentement ou autre base légale applicable ;
- permission explicite par service ;
- minimisation ;
- journalisation de l’accès ;
- finalité déterminée ;
- contrôle de rétention ;
- refus propre lorsque le partage n’est pas autorisé.

Une administration consomme les attributs autorisés ; elle ne devient pas propriétaire de l’identité MANSA.

## 4. Univers Services publics dans `Services`

L’espace `Services` peut exposer un univers Gouvernement/Services publics pour les démarches réellement disponibles via accord, API, intégration ou workflow autorisé.

Catégories possibles, sans présumer de leur disponibilité réelle :

- passeport ;
- état civil ;
- contraventions et amendes ;
- taxes et redevances ;
- documents administratifs ;
- scolarité et frais publics ;
- bourses et aides ;
- collectivités ;
- rendez-vous publics ;
- futurs organismes ou démarches autorisés.

Tout service possède un statut de disponibilité par pays, zone, organisme, environnement, contrat, version, dates et hard gates Legal/Security/Provider/Risk.

Statuts de disponibilité recommandés : `DRAFT`, `MOCK`, `SANDBOX`, `PILOT`, `ACTIVE`, `DEGRADED`, `MAINTENANCE`, `SUSPENDED`, `RETIRED`. Un statut fonctionnel ne vaut jamais preuve contractuelle.

## 5. Parcours administratif générique

Le moteur doit pouvoir composer, selon le service :

`informations/conditions -> pièces nécessaires -> éligibilité -> type/priorité -> bénéficiaire moi/autre si autorisé -> formulaire -> pièces -> rendez-vous si nécessaire -> tarif officiel -> frais de paiement et éventuels frais MANSA autorisés séparés -> paiement -> reçu MANSA et/ou référence officielle -> dossier -> suivi/statuts -> historique -> notifications`.

Aucune étape n’est obligatoire par défaut pour tous les services. Le workflow est versionné et piloté par configuration.

Le moteur doit aussi couvrir lorsque pertinent : délégation/procuration, mineurs/tuteurs, consentements versionnés, documents expirants, rendez-vous/queues, centre de traitement, accessibilité, faible réseau, brouillon/reprise, localisation/traduction, support/escalade, litiges, remboursement, annulation, anti-fraude, duplicate submission, multi-organismes et multi-pays.

## 6. Government Service Builder

MANSA Control doit permettre, lorsque techniquement et juridiquement possible, de créer ou modifier un service public sans republier l’application.

Configuration minimale :

- `serviceId` stable ;
- nom, organisme, pays/zone ;
- description, icône, branding contextuel autorisé ;
- conditions et éligibilité ;
- champs/formulaires dynamiques ;
- validations ;
- pièces requises ;
- étapes et state machine ;
- rendez-vous/queue ;
- délais indicatifs ;
- tarifs et taxes ;
- paiement ;
- reçus/références ;
- providers, API et webhooks ;
- statuts et mapping provider ;
- notifications ;
- langues ;
- dates d’activation/fin ;
- permissions ;
- SLA/support ;
- remboursement/annulation ;
- versioning ;
- rollout ;
- audit ;
- kill switch.

Chaque version publiée doit être immuable pour les dossiers déjà initiés lorsque modifier la version en cours créerait une incohérence réglementaire, tarifaire ou documentaire. Les nouvelles versions s’appliquent selon une date d’effet explicite.

Hard gates Legal, Security, Provider, Compliance et Risk sont non contournables.

## 7. Données et documents administratifs

Les pièces uploadées sont privées par défaut. Elles utilisent stockage chiffré, accès à durée limitée, contrôle d’autorisation, antivirus/malware scanning, validation de type/taille, traçabilité, rétention et suppression/minimisation adaptées au cadre légal.

Le système doit savoir traiter : document expiré, document remplacé, version invalide, fournisseur indisponible, formulaire interrompu, reprise sur faible réseau, brouillon local sécurisé si autorisé et synchronisation idempotente.

Les URLs de téléchargement sont temporaires et signées lorsque l’architecture le permet. Les documents ne doivent pas être servis depuis une URL publique permanente. Les journaux ne contiennent ni contenu de document ni secret d’identité brut.

## 8. Tarifs publics et vérité financière

Toujours distinguer :

- montant officiel de l’administration ;
- taxe/redevance officielle ;
- frais du provider/paiement ;
- éventuels frais MANSA autorisés ;
- total payé.

Un frais MANSA ne doit jamais être présenté comme tarif officiel.

Le `Pricing & Commission Engine` calcule les frais selon configuration versionnée ; un snapshot immuable des règles appliquées est conservé avec la transaction. La vérité financière reste : `Payment -> Ledger -> Settlement -> Reconciliation`.

Le succès du paiement et le succès de la démarche administrative sont deux états distincts.

Exemple valide : `PAYMENT_SUCCEEDED` alors que `APPLICATION_PENDING_PROVIDER`.

Une modification de prix ou de frais après démarrage du dossier doit déclencher soit maintien du snapshot valide, soit re-cotation explicite avant confirmation ; jamais une modification silencieuse du total.

## 9. Reçus et preuves

MANSA distingue :

- reçu de paiement MANSA ;
- référence de transaction MANSA ;
- reçu/référence officielle de l’organisme lorsque réellement fournie ;
- statut financier ;
- statut administratif du dossier.

QR, code de vérification, signature ou référence officielle ne sont générés comme preuve de l’organisme que si le contrat ou l’intégration l’autorise. MANSA ne fabrique jamais une preuve administrative qui n’existe pas côté organisme.

## 10. Accueil, Services et moteur de placements

Un service public, film, sport, contenu TV, partenaire ou autre service peut :

- être disponible dans le catalogue `Services` ;
- être retrouvé via recherche ;
- être favorisé/récent si cette capability existe ;
- être mis en avant sur `Accueil` via bannière, carte ou section dynamique ;
- être atteint via deep link contrôlé.

Cela ne change jamais les cinq espaces principaux.

MANSA Control pilote au minimum : média image/vidéo autorisé, texte, CTA, ordre, priorité, audience, pays, segment, langue, dates/heures, destination, deep link, entitlement, fréquence, campagne, A/B test si disponible, version d’app, dépendances, fallback, kill switch et analytics respectueux de la vie privée.

Si une destination devient indisponible, illégale, non entitlementée ou coupée par provider, le placement doit pouvoir être masqué automatiquement afin d’éviter un dead link.

La propagation de configuration doit être versionnée, observable et compatible avec invalidation de cache. Le kill switch a priorité sur les caches UI ; un service retiré pour raison Legal/Security ne doit pas rester visible à cause d’un cache obsolète.

## 11. PI-SPI/BCEAO — règle canonique

Le PI-SPI/BCEAO est traité principalement comme une infrastructure ou un rail de paiement sous-jacent, selon le statut réglementaire, les contrats et l’accès effectif de MANSA ou de ses partenaires.

Il n’est pas un gros bouton ou un espace client par défaut.

Le client reste dans l’expérience MANSA, notamment `Virements` ou un parcours de paiement. Le `Payment Routing Engine` sélectionne le rail autorisé et approprié. Le nom du rail n’est affiché que lorsqu’il est utile, requis pour transparence/réglementation ou nécessaire au parcours.

La documentation et l’UI ne doivent jamais affirmer que MANSA est participante directe, membre ou connectée directement au PI-SPI sans preuve réglementaire et contractuelle réelle.

## 12. Payment Routing Engine

Le routage doit abstraire les rails et providers. Il peut choisir, selon disponibilité réelle et permissions :

- rail interopérable/PI-SPI ;
- banques ;
- Mobile Money ;
- cartes ;
- autres rails futurs autorisés.

Critères de sélection : pays, devise, type de bénéficiaire, provider capabilities, disponibilité/health, coût, SLA, montant, limites, conformité, risque, entitlement, contrat et préférences autorisées.

Exigences obligatoires :

- state machine transactionnelle ;
- `idempotencyKey` ;
- référence MANSA stable ;
- corrélation provider ;
- signed/validated webhooks lorsque pertinent ;
- replay protection ;
- retries bornés ;
- observabilité ;
- ledger ;
- settlement ;
- reconciliation ;
- dispute/support ;
- audit.

Le failover n’est permis que s’il est légal, sûr et n’introduit pas de risque de double débit/double paiement. Avant tout reroutage après timeout ou état inconnu, MANSA doit résoudre autant que possible le statut du premier rail. `UNKNOWN/PENDING` ne doit pas être traité comme échec certain.

Le moteur conserve une `routingDecision` auditable : règles évaluées, providers éligibles, rail choisi, raison de sélection, version de policy, timestamp et motif de failover lorsqu’il existe. Les données sensibles non nécessaires ne sont pas copiées dans cet audit.

## 13. MANSA Control — control plane total

Les changements prévus comme configurables doivent être administrables sans recoder les apps : visibilité, ordre, pays, segments, entitlements, offres, prix/frais/commissions, providers, services, formulaires, workflows, bannières, contenus, partenaires, rollouts, feature flags, scheduled changes, maker-checker, audit, maintenance, status et kill switches.

Les changements sensibles conservent au minimum : qui, quand, ancienne valeur, nouvelle valeur, raison, approbateur si requis, date d’effet et scope.

Un admin ne peut pas contourner un hard gate Legal/Compliance/Security/Risk/Provider par simple feature flag.

## 14. Séparation des rôles et sécurité

Prévoir RBAC/ABAC, maker-checker pour changements à fort impact, séparation Product/Operations/Finance/Compliance/Security, audit immuable des actions critiques, secrets provider en vault, scopes minimaux et isolation par pays/organisation/tenant.

Pour les workflows publics, empêcher duplicate submission et replay. Les actions financières utilisent idempotence et références stables. Les actions administratives possèdent aussi une clé de déduplication adaptée au service lorsque cela est compatible avec l’organisme.

Les fonctions de délégation/procuration et mineurs/tuteurs doivent enregistrer l’autorité, le périmètre, la durée, les preuves, les révocations et l’identité des personnes concernées sans élargir les droits au-delà du service visé.

## 15. Statuts génériques

Le modèle doit séparer au minimum :

- `paymentStatus` ;
- `administrativeCaseStatus` ;
- `providerStatus` ;
- `documentStatus` ;
- `appointmentStatus` ;
- `refundStatus` si applicable.

Les statuts provider sont mappés vers des états MANSA stables tout en conservant le statut brut pour audit/support. Un provider indisponible ou en maintenance doit produire un message clair et un parcours de reprise, pas un faux échec métier.

## 16. Critères d’acceptation obligatoires

1. Un service public activé apparaît dans `Services` sans créer un nouvel espace principal.
2. Le même service peut être mis en avant par bannière sur `Accueil` sans nouvelle version app lorsque le composant est déjà supporté.
3. L’identité MANSA peut préremplir un champ autorisé après consentement/permission.
4. Le refus de consentement empêche le partage sans casser l’identité MANSA.
5. Tarif officiel et frais MANSA/provider sont séparés.
6. Un paiement réussi peut coexister avec un dossier administratif en attente.
7. Paiement échoué, timeout et état inconnu utilisent des statuts distincts.
8. Duplicate submission est détecté/idempotent selon le workflow.
9. Provider public indisponible déclenche maintenance/fallback autorisé, jamais une fausse réussite.
10. Brouillon et reprise fonctionnent sur faible réseau lorsque la politique l’autorise.
11. Document expiré est détecté et remplacé proprement.
12. Rendez-vous/queue utilise un statut séparé du paiement.
13. Paiement/dossier pour une autre personne n’est permis que si le service l’autorise et que les permissions/procurations requises existent.
14. PI-SPI peut être sélectionné en backend sans bouton PI-SPI obligatoire.
15. Un autre rail peut être sélectionné si les règles de routage le déterminent.
16. Un failover ne peut se produire tant qu’un premier rail reste dans un état pouvant conduire à un double paiement non maîtrisé.
17. Reçu MANSA et preuve officielle sont distingués.
18. Un changement Control prévu comme dynamique ne nécessite pas une nouvelle version app.
19. Désactiver un service dans Control retire son accessibilité selon la politique de cache/propagation.
20. Country/legal/provider gates sont évalués avant exposition et exécution.
21. RBAC/ABAC et isolation de données sont respectés.
22. Analytics et logs appliquent minimisation et rétention.
23. Une version de formulaire publiée ne change pas silencieusement un dossier déjà initié.
24. Un kill switch Legal/Security masque une destination même si un cache client est encore valide.
25. Une décision de routing est explicable sans exposer de secrets provider.
26. Une procuration révoquée ne peut plus être utilisée pour une nouvelle soumission.

## 17. Règle de non-invention

Aucun exemple fonctionnel dans ce document ne constitue une preuve de partenariat. Toute capacité gouvernementale, bancaire, PI-SPI, Mobile Money, carte ou autre reste `PLANNED`, `MOCK`, `SANDBOX`, `PILOT` ou autre statut explicite tant qu’un accord réel, un accès technique et les validations nécessaires ne sont pas établis.

## 18. Consentement et partage d’attributs

Le partage de données d’identité vers un service doit être défini par une politique versionnée : attributs demandés, attributs obligatoires/facultatifs, finalité, destinataire, durée, base légale/consentement et texte présenté à l’utilisateur.

Le système doit pouvoir prouver quelle version de cette politique a été appliquée. Une révocation de consentement arrête les futurs partages lorsque juridiquement applicable ; elle ne réécrit pas l’historique légitime déjà transmis à un organisme.

## 19. Brouillons, faible réseau et synchronisation

Un brouillon administratif doit utiliser un `draftId` stable et une version de formulaire. Les uploads volumineux supportent reprise/chunking lorsque pertinent. La reconnexion ne doit jamais créer automatiquement une seconde demande ou un second paiement.

La couche offline ne peut pas inventer un statut provider. Elle affiche `LOCAL_DRAFT`, `SYNC_PENDING` ou équivalent jusqu’à confirmation backend.

## 20. Remboursements, annulations et litiges

Les règles de remboursement doivent distinguer ce qui relève de MANSA, du rail de paiement et de l’organisme public. Un remboursement financier n’annule pas automatiquement le dossier administratif, et l’annulation d’un dossier n’implique pas automatiquement un remboursement si l’organisme ne l’autorise pas.

Chaque service définit les transitions permises, délais, responsabilités, pièces, frais remboursables/non remboursables et voies d’escalade.

## 21. Provider health, maintenance et serviceability

Avant exposition et avant exécution, vérifier la `serviceability` réelle : pays/zone, contrat, calendrier, maintenance, limites, version API, entitlement et dépendances.

Un provider peut être `UP`, `DEGRADED`, `MAINTENANCE`, `DOWN` ou `UNKNOWN`. `UNKNOWN` ne doit pas être assimilé automatiquement à `UP` pour une opération critique.

La maintenance planifiée doit pouvoir être publiée dans MANSA Control avec message utilisateur, dates, impact et stratégie de reprise.

## 22. Observabilité et corrélation bout en bout

Les opérations utilisent des identifiants de corrélation distincts mais reliables : `mansaRequestId`, `mansaTransactionId` si paiement, `administrativeCaseId`, `providerReference`, `appointmentId` et `documentId` selon besoin.

Les métriques suivent au minimum : taux de réussite technique, taux de réussite métier, latence provider, time-to-complete dossier, abandons de formulaire, erreurs de validation, retries, duplicate prevented, refunds, disputes et disponibilité. Les analytics respectent minimisation et ne doivent pas exposer les documents ou attributs d’identité bruts.

## 23. Accessibilité et localisation

Les formulaires dynamiques doivent supporter labels lisibles, ordre de focus, tailles de texte, contraste, messages d’erreur accessibles, lecteurs d’écran et alternatives aux interactions uniquement visuelles lorsque possible.

Les traductions sont versionnées avec le service. Une traduction ne doit pas modifier le sens juridique d’une condition, d’un consentement ou d’un tarif. Lorsque seul un texte officiel est juridiquement opposable, l’UI doit le préciser selon les règles locales.

## 24. Checklist d’implémentation

Avant activation d’un service public ou d’un nouveau rail :

1. vérifier contrat/base légale et statut réel ;
2. vérifier Provider Capability/Serviceability ;
3. valider formulaire, pièces et version ;
4. valider consentements et partage d’attributs ;
5. valider tarification et snapshots ;
6. valider state machines paiement/dossier/rendez-vous/remboursement ;
7. tester idempotence, duplicate submission et retries ;
8. tester provider down/timeout/maintenance ;
9. tester faible réseau et reprise ;
10. tester sécurité documents et permissions ;
11. tester reçus MANSA vs preuve officielle ;
12. tester routing et failover sans double paiement ;
13. tester kill switch et propagation Control ;
14. valider analytics, rétention et audit ;
15. enregistrer le statut de lancement `PILOT/ACTIVE/...` sans sur-promesse.
