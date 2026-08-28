# Cahier des charges — Vérification de contact, OTP, magic links et approbations sensibles

**Statut : SPECIFIED / DOCUMENTED**

## 1. Autorité et relation avec le socle d’authentification

Ce document **étend** `docs/security/01-authentification-identite-et-controle-acces.md`, en particulier sa section `8. OTP et authentification renforcée`. Il ne crée pas un second système d’identité, de session ou de MFA. Les identités, credentials, sessions, appareils, rôles, politiques et événements existants restent l’autorité canonique ; les concepts décrits ici enrichissent leur comportement pour la vérification de possession d’un numéro/e-mail, l’AutoFill multi-plateforme, les magic links et les approbations in-app.

Principes structurants :

- progressive enhancement : exploiter les capacités iOS/iPadOS, Android et Web quand disponibles sans en dépendre pour terminer le parcours ;
- aucun accès général aux SMS requis par MANSA ;
- aucun OTP en clair dans logs, analytics, traces, dashboards ou outils support ;
- un OTP sert d’abord à vérifier la possession d’un contact ou à faire du step-up ciblé, pas à remplacer systématiquement une authentification forte pour chaque opération financière ;
- les opérations sensibles utilisent de préférence une approbation in-app liée à l’opération, avec authentification appropriée ;
- passkeys/WebAuthn, MFA adaptatif, device binding, risk engine et politiques existantes gardent priorité quand ils offrent un niveau de sécurité supérieur.

## 2. Cas d’usage

Le moteur de vérification couvre au minimum :

1. inscription et vérification initiale du numéro de téléphone ;
2. inscription et vérification initiale de l’e-mail ;
3. récupération de compte ;
4. changement de numéro ou d’e-mail ;
5. ajout d’un nouvel appareil ;
6. connexion à risque ou step-up explicitement demandé par policy ;
7. invitations professionnelles/partenaires selon parcours ;
8. validation d’un contact secondaire quand le produit le prévoit.

Une opération financière sensible ne déclenche pas automatiquement un SMS OTP. Le Risk Engine et les politiques d’authentification choisissent entre authentification récente, biométrie locale, PIN, passkey, push approval, second facteur ou OTP de fallback/step-up.

## 3. Canaux de vérification

Canaux supportés selon pays, application, coût, réglementation, fournisseur et configuration :

- `SMS` ;
- `WHATSAPP` ;
- `EMAIL_OTP` ;
- `EMAIL_MAGIC_LINK` ;
- autres canaux futurs derrière capability/feature flag.

L’UI n’affiche jamais un canal indisponible. Lorsque SMS et WhatsApp sont disponibles, MANSA peut proposer un canal principal et une alternative. Le choix du canal est audité sans exposer le contact complet.

Le backend calcule les canaux éligibles à partir de : pays, application, type de contact, provider health, coûts, règles anti-fraude, consentements, statut du compte, device trust, historique récent et contraintes réglementaires.

## 4. Parcours UX commun

### 4.1 Écran d’envoi

Afficher :

- destination masquée, par exemple `•••• 42` ou `z•••@example.com` ;
- canal utilisé ;
- texte court expliquant qu’un code va être envoyé ;
- action pour modifier le numéro/e-mail si le parcours l’autorise ;
- action de changement de canal si plusieurs canaux sont éligibles.

Ne jamais afficher dans une notification de prévisualisation plus de PII que nécessaire.

### 4.2 Écran de saisie

Composant accessible représentant un code, visuellement sous forme de cases ou de champ segmenté, tout en utilisant une implémentation compatible AutoFill et lecteurs d’écran.

Exigences :

- six chiffres par défaut, longueur et alphabet configurables par policy/provider ;
- focus automatique à l’entrée de l’écran ;
- clavier numérique quand le code est numérique ;
- saisie caractère par caractère ;
- collage d’un code complet ;
- remplacement/correction simple ;
- VoiceOver/TalkBack ;
- Dynamic Type et tailles tactiles accessibles ;
- états `IDLE`, `FILLING`, `VERIFYING`, `SUCCESS`, `ERROR`, `COOLDOWN`, `EXPIRED` ;
- animation sobre non bloquante ;
- haptique légère succès/erreur si la plateforme et l’accessibilité le permettent.

## 5. iOS / iPadOS

Le champ OTP doit être déclaré avec la sémantique système adaptée au `one-time-code` afin qu’iOS/iPadOS puisse détecter un code reçu et le proposer via le clavier/AutoFill.

Comportements à accepter :

1. suggestion du code au-dessus du clavier ;
2. remplissage du champ après tap utilisateur ;
3. remplissage automatique lorsque la plateforme le permet ;
4. collage complet depuis le presse-papiers ;
5. saisie manuelle.

MANSA ne demande pas de permission générale de lecture des SMS. Le message SMS peut suivre un format compatible avec l’association domaine/app quand pertinent pour améliorer la précision d’AutoFill. Les universal links sont utilisés pour les magic links.

Lorsque le champ atteint la longueur attendue, quelle que soit l’origine des caractères, la logique d’auto-submit peut se déclencher selon policy UX.

## 6. Android

MANSA utilise les mécanismes Android/Google appropriés selon disponibilité : SMS Retriever, user consent, Autofill Framework, suggestions de clavier et APIs de vérification supportées par la stack retenue.

Contraintes :

- aucune permission générale de lecture de tous les SMS ;
- aucune dépendance forte à Gboard : autres claviers/autofill compatibles doivent fonctionner ;
- auto-retrieval si supporté et autorisé ;
- suggestion/autofill sinon ;
- fallback manuel systématique ;
- pas de blocage du parcours si Google Play Services ou une API spécifique est indisponible.

L’UI doit rester identique fonctionnellement sur appareils récents, anciens ou constructeurs différents, seules les améliorations automatiques pouvant varier.

## 7. Web

Les champs Web utilisent les annotations/autocomplete adaptées aux OTP lorsque supportées par Safari, Chrome et autres navigateurs compatibles.

Exigences :

- `autocomplete` adapté au one-time code ;
- paste intelligent ;
- responsive mobile/desktop ;
- clavier numérique sur mobile quand code numérique ;
- aucune dépendance exclusive à une API expérimentale ;
- fallback manuel toujours opérationnel ;
- protection CSRF/session fixation/open redirect selon le socle sécurité Web.

## 8. Email OTP et magic links

### 8.1 Email OTP

L’e-mail contient :

- code bien visible ;
- contexte de la demande ;
- durée de validité ;
- avertissement de ne jamais partager le code ;
- moyen de contacter MANSA en cas de demande non initiée ;
- branding vérifiable et cohérent.

L’AutoFill email est considéré comme progressive enhancement : si l’OS/client propose le code, MANSA l’accepte ; sinon le parcours reste entièrement manuel.

### 8.2 Magic link

Pour les parcours autorisés, MANSA peut émettre un lien temporaire signé :

`challenge -> token opaque/signé -> universal link/app link -> app MANSA si installée -> fallback web -> vérification serveur -> continuation du parcours`

Le magic link :

- possède TTL court configurable ;
- est à usage unique ;
- est lié au challenge et au contexte ;
- résiste au replay ;
- ne contient pas de secret métier lisible dans l’URL ;
- utilise une destination allowlistée ;
- invalide les tokens précédents selon policy ;
- supporte installation/non-installation de l’app ;
- ne contourne pas un step-up supplémentaire imposé par le Risk Engine.

## 9. AutoFill et Auto-Submit

Trois niveaux UX sont supportés :

1. `SUGGESTION` : le système propose le code ;
2. `AUTOFILL` : le code remplit le champ ;
3. `AUTO_SUBMIT` : MANSA vérifie immédiatement le code complet.

Dès que le champ contient exactement la longueur attendue, provenant de l’OS, clavier, collage ou saisie, le client peut lancer `verify` automatiquement si `autoSubmitEnabled=true`.

Anti-double-submit :

- lock local tant qu’une vérification est en cours ;
- debounce minimal sur changements de champ ;
- idempotency key par tentative de soumission ;
- challenge ID immuable ;
- réponse backend idempotente ;
- navigation vers l’étape suivante uniquement après succès serveur.

UX de succès : `Vérification…` -> confirmation visuelle brève -> transition automatique vers la prochaine étape. Aucun bouton `Continuer` n’est exigé si l’auto-submit est actif et la vérification réussit.

## 10. Erreurs et récupération UX

Cas normalisés :

- `INVALID_CODE` ;
- `EXPIRED_CODE` ;
- `ALREADY_USED` ;
- `TOO_MANY_ATTEMPTS` ;
- `RESEND_COOLDOWN` ;
- `DELIVERY_DELAYED` ;
- `PROVIDER_UNAVAILABLE` ;
- `NETWORK_ERROR` ;
- `RISK_BLOCKED` ;
- `CONTACT_CHANGED` ;
- `CHALLENGE_CANCELLED`.

L’erreur ne doit pas effacer inutilement le contexte. Après un code incorrect, permettre correction immédiate si attemptsRemaining > 0.

Actions possibles :

- `Renvoyer le code` après cooldown visible ;
- `Changer de méthode` ;
- `Modifier le numéro/e-mail` ;
- aide/support si blocage durable.

Aucune boucle automatique de resend. Une perte réseau ne génère jamais automatiquement un nouveau code.

## 11. Sécurité OTP

Un challenge OTP :

- utilise un code cryptographiquement aléatoire ;
- stocke une représentation protégée/hashée, jamais le code brut ;
- possède TTL court et usage unique ;
- est invalidé après succès ;
- a un maximum de tentatives ;
- a un maximum de renvois ;
- applique cooldown ;
- est lié à `identity/contact/purpose/app/country` selon besoin ;
- ne peut pas être réutilisé pour un autre purpose.

Contrôles anti-abus :

- rate limits par identité, contact, IP, device, ASN/risk bucket et pays ;
- anti-brute-force ;
- anti-enumeration ;
- anti-spam ;
- anti-SMS-pumping/toll-fraud ;
- détection vélocité ;
- signaux device/risk ;
- blocage provider/route/prefix à risque ;
- alertes coût anormal ;
- seuils dynamiques selon historique et réputation.

Aucun code OTP, magic-link token ou approval secret ne doit apparaître en clair dans logs, analytics, crash reports, traces distribuées ou outils support.

## 12. Renvoi, génération et concurrence des codes

La policy définit explicitement l’une des stratégies :

- `SAME_CODE_UNTIL_EXPIRY` si autorisé par le fournisseur et sécurité ;
- `NEW_CODE_INVALIDATES_PREVIOUS` par défaut recommandé ;
- autre stratégie contrôlée explicitement.

Le backend doit éviter plusieurs codes concurrents valides sans règle claire. Chaque resend produit un `DeliveryAttempt` et l’UI indique seulement le cooldown et l’état utile, jamais le code.

## 13. Routage fournisseurs

Abstraction fournisseur par canal et pays. Configuration administrable :

- provider ;
- pays/territoire ;
- sender ID ou numéro ;
- template ;
- coût unitaire ;
- quota ;
- priorité ;
- health ;
- timeout ;
- retry policy ;
- circuit breaker ;
- fallback route ;
- conformité/réglementation ;
- période d’activation.

Le routeur peut optimiser fiabilité/coût, mais ne doit jamais déclencher des retries conduisant à plusieurs codes actifs concurrents. Un échec ambigu est traité avec prudence et idempotence.

## 14. Templates et localisation

Templates versionnés par : `app`, `country`, `language`, `channel`, `purpose`, `provider`.

SMS : court, non ambigu, code mis en évidence, contexte, expiration si utile.

WhatsApp : template conforme aux exigences du fournisseur/plateforme et à son statut d’approbation.

Email : branding MANSA, code ou CTA magic link, contexte, expiration, avertissement sécurité, informations support vérifiables.

Chaque version possède auteur, date d’effet, approbateur, statut `DRAFT/REVIEW/ACTIVE/RETIRED`, preview et historique.

## 15. Approbation in-app des opérations sensibles

Pour paiement, transfert, retrait ou changement financier sensible, MANSA privilégie lorsque la policy le permet :

`opération créée -> ApprovalRequest -> push notification -> tap -> deep link sécurisé -> écran de contexte -> authentification -> Approuver/Refuser -> décision serveur -> résultat`

La notification ne valide jamais l’opération à elle seule.

L’écran d’approbation affiche selon le type :

- montant et devise ;
- bénéficiaire/commerçant masqué ou clairement identifié ;
- type d’opération ;
- date/heure ;
- appareil/origine si utile ;
- message anti-arnaque contextualisé ;
- actions `Approuver` / `Refuser`.

La demande reste retrouvable dans le centre d’approbations/notifications MANSA si la push est ignorée.

## 16. Sécurité des push approvals

`ApprovalRequest` :

- lié à une opération unique ;
- lié à une identité ;
- lié à un ou plusieurs devices autorisés selon policy ;
- TTL court ;
- non réutilisable ;
- états `PENDING`, `OPENED`, `APPROVED`, `REJECTED`, `EXPIRED`, `CANCELLED` ;
- protège contre replay et double décision ;
- supporte concurrence multi-device ;
- invalide toutes les surfaces restantes dès qu’une décision finale est prise.

Le deep link ne contient pas de secret suffisant pour approuver. Le backend récupère la demande après authentification/session et vérifie le contexte.

## 17. Passkeys et MFA professionnels

Pour Mansa Pro, portail partenaire, équipes, administration et MANSA Control :

- invitation professionnelle par e-mail/lien temporaire ou code ;
- enrôlement passkey/WebAuthn recommandé/obligatoire selon rôle ;
- MFA adaptatif ;
- éviter SMS à chaque connexion lorsque méthode plus forte est disponible ;
- recovery sécurisé avec contrôles supplémentaires, cooling-off ou revue humaine selon criticité ;
- aucun agent support ne choisit un secret à la place de l’utilisateur.

## 18. Modèle conceptuel

Enrichir les modèles IAM existants avec les concepts suivants sans dupliquer `Identity`, `Session`, `Device`, `Policy` ou `SecurityEvent` :

### `VerificationChallenge`

Champs indicatifs : `id`, `identityId?`, `purpose`, `targetType`, `targetHash`, `country`, `app`, `status`, `codeLength`, `expiresAt`, `attemptCount`, `maxAttempts`, `resendCount`, `maxResends`, `lastSentAt`, `verifiedAt`, `riskDecisionId?`, `createdAt`.

### `OtpAttempt`

`id`, `challengeId`, `submittedAt`, `result`, `deviceId?`, `ipRiskBucket?`, `correlationId` — jamais le code brut.

### `VerificationChannel`

`SMS`, `WHATSAPP`, `EMAIL_OTP`, `EMAIL_MAGIC_LINK`.

### `DeliveryAttempt`

`id`, `challengeId`, `channel`, `providerRouteId`, `providerMessageId?`, `status`, `requestedAt`, `deliveredAt?`, `failedAt?`, `failureCode?`, `costAmount?`, `costCurrency?`.

### `ProviderRoute`

Configuration versionnée de routage, disponibilité, pays, coût, SLA, quota, health et fallback.

### `MagicLinkChallenge`

Extension/variant de challenge avec `tokenHash`, `redirectTarget`, `openedAt?`, `verifiedAt?`, `expiresAt`.

### `ApprovalRequest`

`id`, `identityId`, `operationType`, `operationId`, `devicePolicy`, `status`, `expiresAt`, `riskDecisionId`, `createdAt`, `openedAt?`, `decidedAt?`.

### `ApprovalDecision`

`id`, `approvalRequestId`, `decision`, `identityId`, `deviceId`, `authContext`, `decidedAt`, `correlationId`.

## 19. API contracts indicatifs

### Verification

- `POST /v1/verifications` — crée un challenge ;
- `POST /v1/verifications/{id}/send` — envoie via canal choisi ;
- `POST /v1/verifications/{id}/verify` — vérifie un code ;
- `POST /v1/verifications/{id}/resend` — renvoie selon cooldown/policy ;
- `POST /v1/verifications/{id}/channel` — change de canal ;
- `POST /v1/verifications/{id}/cancel` — annule ;
- `GET /v1/verifications/{id}` — expose état safe, attempts/cooldown masqués selon policy.

`verify` accepte une idempotency key. Les réponses publiques n’exposent jamais l’existence d’un compte au-delà de ce qui est nécessaire au parcours.

### Magic links

- `POST /v1/magic-links` ;
- `POST /v1/magic-links/{id}/verify` ou endpoint signé équivalent ;
- redirection uniquement vers destinations allowlistées.

### Approval

- `GET /v1/approvals` ;
- `GET /v1/approvals/{id}` ;
- `POST /v1/approvals/{id}/open` ;
- `POST /v1/approvals/{id}/approve` ;
- `POST /v1/approvals/{id}/reject` ;
- `POST /v1/approvals/{id}/cancel` selon autorité métier.

Les commandes de décision sont idempotentes et transactionnelles par rapport à l’état de l’opération protégée.

## 20. Événements

Événements sans PII/code secret :

- `verification.requested` ;
- `verification.sent` ;
- `verification.delivered` ;
- `verification.delivery_failed` ;
- `verification.autofilled` si mesurable de manière respectueuse de la vie privée ;
- `verification.submitted` ;
- `verification.succeeded` ;
- `verification.failed` ;
- `verification.expired` ;
- `verification.resent` ;
- `verification.channel_changed` ;
- `magic_link.issued` ;
- `magic_link.opened` ;
- `magic_link.verified` ;
- `magic_link.expired` ;
- `approval.requested` ;
- `approval.opened` ;
- `approval.approved` ;
- `approval.rejected` ;
- `approval.expired` ;
- `approval.cancelled`.

## 21. Administration MANSA Control

Configuration par application réelle (`Client`, `Commerce`, `TPE`, `Mansa Pro`, portail partenaire, MANSA Control/Admin selon architecture), pays et purpose :

- canaux autorisés ;
- canal par défaut ;
- providers et priorité ;
- templates ;
- longueur/type OTP ;
- TTL ;
- cooldown ;
- max attempts ;
- max resends ;
- stratégie resend ;
- routing/fallback ;
- feature flags AutoFill/auto-submit/magic-link ;
- risk policy ;
- coûts/quota ;
- sender identity ;
- périodes d’effet.

Les changements sensibles sont versionnés, audités et peuvent exiger maker-checker. Preview template et sandbox sont disponibles sans envoyer de vrais codes à des clients.

## 22. Observabilité et coûts

Dashboard par provider/canal/pays/app/purpose :

- send volume ;
- delivered/failed ;
- delivery latency ;
- verification success ;
- resend rate ;
- invalid/expired rate ;
- fallback rate ;
- provider health ;
- coût/message ;
- coût/vérification réussie ;
- anomalies de pumping/fraude ;
- funnel `requested -> sent -> delivered -> submitted -> succeeded` ;
- AutoFill completion uniquement si mesurable sans données sensibles.

Corrélation uniquement via challenge/correlation IDs opaques. Aucun dashboard ne contient l’OTP en clair.

## 23. Dégradation et disponibilité

Si provider principal indisponible :

1. circuit breaker ;
2. route fallback si policy et pays l’autorisent ;
3. sinon proposer canal alternatif ;
4. sinon afficher indisponibilité claire et préserver le parcours.

Un timeout ambigu ne déclenche pas aveuglément plusieurs envois. La décision de retry tient compte de l’idempotence provider et de l’état du challenge.

## 24. Privacy

- stockage minimal du contact ;
- cible normalisée/protégée selon modèle existant ;
- UI et support masquent les contacts ;
- rétention des DeliveryAttempt/OtpAttempt proportionnée à sécurité, fraude, conformité et coût ;
- aucune donnée inutile transmise au provider ;
- analytics agrégées ou pseudonymisées ;
- suppression/anonymisation selon politique de données sans casser les preuves d’audit requises.

## 25. Tests d’acceptation

### UX / plateformes

- iOS suggestion One-Time-Code ;
- iOS AutoFill quand supporté ;
- iPadOS ;
- Android auto-retrieval/autofill quand supporté ;
- Android sans permission SMS ;
- Android sans Play Services ;
- Gboard et clavier alternatif ;
- Safari/Chrome Web autocomplete ;
- paste d’un code complet ;
- saisie manuelle ;
- auto-submit ;
- aucun bouton Continuer requis après succès lorsque auto-submit actif ;
- double-submit bloqué ;
- VoiceOver/TalkBack ;
- Dynamic Type ;
- réduction des animations.

### Delivery / erreurs

- mauvais code ;
- code expiré ;
- code déjà utilisé ;
- trop de tentatives ;
- cooldown resend ;
- max resends ;
- SMS -> WhatsApp ;
- WhatsApp -> SMS ;
- email OTP ;
- provider failure et fallback ;
- faible réseau ;
- timeout ambigu ;
- latence importante ;
- contact modifié.

### Magic links

- app installée ;
- app non installée ;
- fallback Web ;
- lien expiré ;
- lien déjà utilisé ;
- replay ;
- redirect non allowlistée ;
- challenge annulé ;
- step-up supplémentaire demandé par Risk Engine.

### Sécurité

- brute-force ;
- enumeration ;
- SMS pumping ;
- rate limits IP/contact/device/risk bucket ;
- multiple resends ;
- aucun OTP dans logs/traces/crash reports ;
- aucune PII inutile en analytics ;
- multi-device ;
- SIM/device changé ;
- account recovery à risque ;
- provider compromise/kill switch.

### Push approvals

- approve ;
- reject ;
- expire ;
- cancel ;
- push ignorée puis demande retrouvée dans l’app ;
- deep link replay ;
- double tap ;
- décision simultanée sur deux appareils ;
- contexte montant/bénéficiaire correct ;
- authentification insuffisante -> step-up ;
- notification seule incapable d’approuver ;
- opération modifiée après création -> approval invalidée/recréée selon policy.

## 26. Critères de sortie

Le périmètre reste `SPECIFIED / DOCUMENTED` tant que l’implémentation et les preuves de tests ne sont pas livrées.

Pour être considéré prêt en production, il faut au minimum :

- clients iOS/Android/Web compatibles AutoFill avec fallback manuel ;
- provider abstraction et routage observables ;
- OTP usage unique/TTL/attempts/resend sécurisés ;
- aucune fuite OTP ;
- anti-pumping/rate limits actifs ;
- magic links anti-replay ;
- push approvals transaction-bound ;
- passkeys/MFA professionnels selon policy ;
- dashboards coûts/delivery/fraude ;
- tests E2E et sécurité réussis ;
- runbooks provider outage, pumping, account takeover et recovery ;
- configuration Control versionnée et auditée.
