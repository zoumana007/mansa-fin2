# MANSA — OTP platform binding, device risk et preuves de production

## Statut
`SPECIFIED / DOCUMENTED`

> Ce document **complète** `docs/security/02-verification-contact-otp-magic-link-push-approval.md` et `docs/modules/identity/01-verification-otp-communications-et-approbations-in-app.md`. Il ne crée aucun nouveau moteur OTP, aucune nouvelle identité et aucun système d’approbation concurrent. `VerificationChallenge`, `OtpAttempt`, `DeliveryAttempt`, `MagicLinkChallenge`, `ApprovalRequest`, `ApprovalDecision`, `TrustedDevice`, le Risk Engine, le Communication Provider Router et les politiques IAM existantes restent canoniques.

## 1. Objectif de ce complément

Le socle existant définit déjà les canaux, l’AutoFill iOS/Android/Web, l’auto-submit, les magic links, les approbations in-app, les passkeys/MFA, le routage fournisseurs, les coûts, l’observabilité et les tests. Ce complément verrouille les détails qui deviennent critiques au passage à une implémentation réellement multi-plateforme et multi-pays :

- liaison correcte entre message OTP, domaine, application et challenge ;
- comportement exact au passage background/foreground et entre plusieurs appareils ;
- prévention des validations sur un numéro recyclé ou après signaux SIM-swap ;
- gestion des ambiguïtés de livraison et des codes concurrents ;
- sécurité des universal links/app links/deep links ;
- confidentialité des notifications et des aperçus système ;
- cohérence entre auto-retrieval, paste, saisie manuelle et auto-submit ;
- preuve exploitable avant de déclarer la capacité `IMPLEMENTED` ou `PRODUCTION READY`.

## 2. Binding fort du challenge

Chaque `VerificationChallenge` doit être lié au minimum à :

- `purpose` ;
- `targetType` et cible normalisée protégée ;
- application/produit ;
- tenant ou legal entity lorsque pertinent ;
- pays de routage communication ;
- pays réglementaire du compte lorsque distinct ;
- identité si elle existe déjà ;
- session/onboarding flow opaque ;
- policy version ayant créé le challenge ;
- risk decision/risk snapshot lorsque requis.

Le backend refuse toute tentative où le contexte courant n’est plus compatible avec le contexte du challenge. Exemple : l’utilisateur modifie son numéro pendant que l’ancien SMS arrive. Le code de l’ancien numéro ne peut jamais valider silencieusement le nouveau numéro.

Le client ne décide jamais seul qu’un contact est vérifié. L’état local `SUCCESS` n’apparaît qu’après réponse serveur autoritative.

## 3. iOS / iPadOS — liaison système et cycle de vie

### 3.1 Champ OTP

L’implémentation iOS/iPadOS utilise la sémantique système de one-time code sur un champ réellement éditable et accessible. Le rendu à six cases peut être purement visuel au-dessus d’un champ sémantique unique afin d’éviter les problèmes de focus, de collage, de VoiceOver et d’AutoFill provoqués par six champs indépendants.

Le composant doit accepter sans différence métier :

- saisie manuelle ;
- paste complet ;
- suggestion du clavier ;
- AutoFill système ;
- retour depuis Messages ou Mail ;
- reprise de l’app après verrouillage temporaire de l’écran.

### 3.2 Association domaine/app

Quand le canal et la plateforme le permettent, les SMS sont formatés selon les conventions système d’association domaine/code pour réduire le risque qu’un code soit suggéré au mauvais contexte. Le domaine utilisé doit appartenir à MANSA ou à une infrastructure officiellement contrôlée par MANSA et être cohérent avec les universal links configurés.

La présence d’une ligne ou d’un marqueur facilitant l’AutoFill n’est jamais traitée comme preuve d’authenticité côté backend. Le serveur continue de vérifier le challenge, son TTL, son usage unique, ses tentatives et son binding.

### 3.3 Background / foreground

Si l’utilisateur quitte l’app pour consulter Messages/Mail puis revient :

- le challenge courant reste conservé tant qu’il n’a pas expiré ;
- le countdown est recalculé depuis `expiresAt` serveur et non décrémenté aveuglément en local ;
- l’écran ne renvoie pas automatiquement un nouveau code ;
- l’auto-submit peut se déclencher si le champ est complété au retour ;
- un challenge expiré bascule vers un état explicite sans détruire le contexte d’onboarding.

Si l’app est tuée puis rouverte, elle peut restaurer un identifiant de flow/challenge non secret et demander au backend l’état safe du challenge. Aucun OTP n’est persisté en clair dans un stockage applicatif durable.

## 4. Android — auto-retrieval sans lecture générale des SMS

### 4.1 Capacités

Selon stack, appareil, version Android, présence de Google Play Services et politique choisie, MANSA peut exploiter :

- SMS Retriever ;
- User Consent API ;
- Autofill Framework ;
- suggestion du clavier ;
- paste manuel ;
- saisie manuelle.

Aucune variante ne doit exiger la permission générale de lecture des SMS. Une absence de Google Play Services ou une ROM constructeur différente ne bloque jamais la vérification.

### 4.2 App hash / message binding

Si SMS Retriever est utilisé, le template SMS correspondant doit contenir les éléments nécessaires au mécanisme retenu, notamment l’identifiant/hash d’application lorsqu’il est requis par la plateforme. Les templates sont versionnés et testés par build flavor/signing configuration, car un changement de signature/application peut rendre le mécanisme de retrieval inopérant même si la livraison SMS fonctionne.

L’admin ne modifie pas librement une partie technique du template qui casserait le binding de plateforme sans validation technique. Control peut gérer le contenu métier autorisé, mais les champs techniques critiques sont verrouillés ou validés par schéma.

### 4.3 Listeners et lifecycle

Les listeners locaux liés au retrieval :

- sont attachés au challenge actif ;
- expirent avec le challenge ;
- sont supprimés lors du changement de canal ;
- ne soumettent jamais un code pour un ancien `challengeId` ;
- tolèrent les rotations/recréations d’activité ;
- ne créent jamais deux `verify` concurrents.

## 5. Web — autocomplete, WebOTP et isolation d’origine

Le Web utilise les standards disponibles comme progressive enhancement, mais la saisie manuelle reste obligatoire comme fallback.

Exigences supplémentaires :

- l’OTP est lié à la session/onboarding flow serveur ;
- aucun code n’est placé dans query string, fragment ou analytics URL ;
- les pages OTP sensibles appliquent protection CSRF/session fixation selon architecture ;
- pas d’open redirect depuis un magic link ;
- `autocomplete="one-time-code"` ou mécanisme compatible sans dépendance exclusive ;
- toute API de récupération OTP navigateur n’est utilisée que dans un contexte sécurisé et borné à l’origine autorisée ;
- les iframes tierces ne peuvent pas détourner le parcours de vérification ;
- le code collé est normalisé strictement avant soumission sans supprimer silencieusement des caractères valides d’un OTP alphanumérique.

Le navigateur peut proposer une valeur, mais seul le backend valide la possession du contact.

## 6. Auto-submit — contrat unique toutes origines

L’auto-submit repose sur une fonction de transition unique :

```text
onOtpValueChanged(value, source)
  -> normalize according to challenge policy
  -> if length != expected: PARTIAL
  -> if active submission exists: ignore duplicate trigger
  -> lock challenge locally
  -> POST verify with idempotency key
  -> server result
```

`source` peut être `MANUAL`, `PASTE`, `IOS_AUTOFILL`, `ANDROID_RETRIEVER`, `ANDROID_AUTOFILL`, `WEB_AUTOCOMPLETE`, `EMAIL_AUTOFILL` ou autre source future. La source ne modifie jamais le niveau de confiance du code.

Cas à gérer :

- l’OS remplit deux fois le même code ;
- le composant déclenche `onChange` plusieurs fois ;
- l’utilisateur tape le dernier chiffre pendant qu’un AutoFill arrive ;
- un paste contient espaces ou tirets visuels ;
- l’utilisateur corrige immédiatement un code invalide ;
- la réponse `verify` arrive après navigation/back ;
- réseau lent puis réponse tardive ;
- retry HTTP après timeout client.

Le backend s’appuie sur `challengeId + idempotencyKey + attempt semantics` pour éviter plusieurs consommations.

## 7. Politique du dernier code valide

Chaque purpose/pays/provider possède une stratégie explicite :

### `NEW_CODE_INVALIDATES_PREVIOUS`

Stratégie par défaut recommandée. Dès qu’un nouveau code est effectivement créé, tout code précédent du même challenge/purpose devient invalide.

### `SAME_CODE_UNTIL_EXPIRY`

Autorisé uniquement lorsqu’un provider ou parcours le nécessite et que le Security Owner l’approuve. Un resend crée une nouvelle `DeliveryAttempt`, pas un nouveau secret.

### Ambiguïté de livraison

Un timeout fournisseur ne signifie ni `DELIVERED` ni `FAILED`. Le moteur utilise un état intermédiaire tel que `UNKNOWN`/`ACCEPTANCE_UNKNOWN` si nécessaire. Il ne génère pas automatiquement un second code contradictoire uniquement parce que l’appel provider a expiré.

Control et support doivent pouvoir voir : challenge actif, canal, provider route, dernières tentatives et statut de livraison — jamais le code.

## 8. Changement de canal

Le passage `SMS -> WhatsApp -> Email` ou inverse respecte une policy explicite :

- conserver le même challenge avec nouveau `DeliveryAttempt`, ou
- invalider l’ancien challenge et en créer un nouveau lié au même flow.

Dans les deux cas :

- un seul chemin final peut réussir pour un purpose donné ;
- l’utilisateur voit clairement le canal courant ;
- le cooldown peut être partagé ou distinct selon politique anti-abus ;
- le changement de canal ne remet pas à zéro les protections de vélocité ;
- changer cinq fois de canal ne permet pas de contourner `maxResends` ou les budgets fraude.

## 9. Numéros recyclés, SIM-swap et fraîcheur de vérification

Un OTP prouve le contrôle du canal au moment du challenge, pas l’identité durable de son détenteur.

Le Risk Engine peut augmenter le niveau de contrôle si des signaux existent :

- changement récent de SIM lorsque le signal est disponible légalement via partenaire ;
- portabilité récente ;
- changement soudain de device ;
- changement pays/IP/ASN anormal ;
- recovery + nouvel appareil + nouveau numéro dans une courte fenêtre ;
- numéro récemment réassigné/recyclé selon données provider disponibles ;
- historique de takeover ou de fraude.

Conséquences possibles :

- OTP autorisé mais non suffisant pour terminer recovery ;
- cooling-off ;
- exigence d’un facteur existant ;
- passkey/device déjà enrôlé ;
- contrôle documentaire/KYC additionnel ;
- revue humaine pour cas exceptionnels.

Le modèle doit distinguer `contactVerifiedAt` de `identityVerifiedAt`. Une vérification de téléphone vieille de plusieurs années n’est pas équivalente à un contrôle récent de possession.

## 10. Changement de numéro ou e-mail

Pour remplacer un contact déjà lié à un compte :

1. authentifier l’utilisateur selon policy ;
2. vérifier le nouveau contact ;
3. lorsque le risque l’exige, notifier l’ancien contact/appareil ;
4. appliquer cooling-off avant certaines opérations sensibles si nécessaire ;
5. invalider les anciens challenges associés au contact remplacé ;
6. auditer l’opération ;
7. ne pas supprimer immédiatement les preuves d’audit nécessaires.

Si l’utilisateur n’a plus accès à l’ancien contact, utiliser le recovery flow renforcé ; ne jamais réduire le contrôle simplement parce que l’utilisateur peut recevoir un OTP sur un nouveau numéro.

## 11. Email — anti-phishing et délivrabilité

Les emails OTP/magic link utilisent une identité d’envoi MANSA contrôlée et une configuration de domaine cohérente. La production doit inclure les contrôles de délivrabilité et d’authentification de domaine appropriés (par exemple SPF/DKIM/DMARC selon infrastructure choisie), monitoring des bounces/complaints et protection contre les domaines ressemblants dans les communications officielles.

Le contenu :

- explique pourquoi le message a été envoyé ;
- affiche la durée ;
- avertit de ne jamais partager le code ;
- ne demande jamais de répondre avec le code ;
- ne demande jamais PIN, mot de passe, CVV ou secret bancaire ;
- contient un lien d’aide vers un domaine MANSA officiel ;
- évite d’exposer des informations financières dans le preview du mail.

Un scanner de sécurité d’email peut ouvrir automatiquement un magic link avant l’utilisateur. Le design serveur doit donc éviter qu’un simple `GET` de prévisualisation/scan suffise à consommer irréversiblement le challenge lorsque cela créerait un faux succès. La consommation finale peut exiger une confirmation/session contrôlée selon le type de parcours.

## 12. Universal links, App Links et deep links

Les magic links et Approval deep links sont strictement allowlistés.

Règles :

- domaines officiels uniquement ;
- association app/domaine maintenue par configuration de plateforme ;
- destination métier représentée par un identifiant opaque, pas une URL libre fournie par le client ;
- aucun token d’approbation suffisant pour autoriser une transaction dans l’URL ;
- si l’app n’est pas installée, fallback web sûr ;
- une installation ultérieure ne doit pas reprendre un secret expiré ;
- les paramètres analytics ne doivent pas contenir de secrets/PII ;
- redirections externes interdites sauf allowlist explicite d’un parcours public non sensible.

## 13. Push approval — snapshot transactionnel

Une `ApprovalRequest` ne doit pas être liée uniquement à `operationId`. Elle doit aussi référencer un snapshot ou hash des éléments significatifs approuvés, selon le type d’opération :

- montant ;
- devise ;
- bénéficiaire/commerçant ;
- compte source ;
- type d’action ;
- frais significatifs lorsqu’ils font partie du consentement ;
- autres attributs qui changeraient le sens de l’autorisation.

Si un champ significatif change après création de l’ApprovalRequest, l’ancienne demande devient invalide/cancelled et une nouvelle approbation est créée. L’utilisateur ne doit jamais approuver visuellement 10 000 FCFA alors que l’opération serveur est devenue 100 000 FCFA.

## 14. Confidentialité des push et lock screens

Les notifications ne doivent pas exposer par défaut des secrets ou des données financières excessives sur écran verrouillé.

La policy peut choisir un preview minimal, par exemple `Une action MANSA nécessite votre confirmation`, puis afficher le détail complet après ouverture de l’app authentifiée.

Si le produit décide d’afficher montant/commerçant dans une notification, ce comportement doit être compatible avec les réglages de confidentialité du système et la classification des données. Le code OTP, PIN, token, numéro de compte complet et données KYC ne sont jamais placés dans la payload visible.

## 15. Multi-device et concurrence

Un même compte peut posséder plusieurs appareils fiables. Le moteur définit :

- quels appareils reçoivent une ApprovalRequest ;
- si un seul ou plusieurs peuvent décider ;
- la première décision finale gagne ;
- les autres surfaces basculent immédiatement en état final ;
- un appareil révoqué ne peut plus ouvrir une approval ;
- un appareil offline qui revient plus tard ne peut pas rejouer une ancienne décision.

Pour OTP, plusieurs appareils peuvent afficher le même onboarding seulement si le flow le permet. Le serveur reste autoritaire sur l’état du challenge ; chaque client rafraîchit l’état avant de présenter un succès.

## 16. Centre `Actions requises`

Une push ignorée n’entraîne pas la perte de la demande. L’app expose un centre sûr regroupant les `ApprovalRequest` actives.

Chaque élément affiche :

- type d’action ;
- contexte minimum ;
- heure de création ;
- expiration ;
- statut ;
- CTA `Examiner`.

Une demande expirée reste éventuellement visible en historique mais ne propose plus `Approuver`.

Les actions sont récupérées depuis le backend ; elles ne sont pas reconstruites à partir du contenu de la notification locale.

## 17. Provider callbacks et authenticité

Les callbacks de delivery status SMS/WhatsApp/email :

- sont authentifiés/signés selon le provider ;
- utilisent idempotence ;
- tolèrent ordre non garanti et doublons ;
- ne peuvent pas modifier un challenge vérifié/expiré de manière incohérente ;
- enregistrent timestamps provider et MANSA séparément ;
- mappent les codes provider vers une taxonomie interne stable ;
- n’acceptent jamais de contenu client arbitraire dans les logs.

Le statut `DELIVERED` d’un provider ne signifie pas `VERIFIED`. Seule une tentative de vérification valide consomme le challenge.

## 18. Anti-pumping et budget guardrails

Au-delà du rate limit brut, le moteur surveille :

- coût/minute et coût/heure par pays/prefix/provider ;
- conversion `sent -> verified` ;
- ratio resend ;
- taux de numéros uniques ;
- bursts par ASN/device/prefix ;
- destinations à coût anormal ;
- échec répété sans progression onboarding ;
- variations brutales par campagne/app/version.

Actions automatiques possibles :

- ralentissement ;
- CAPTCHA/risk challenge lorsque adapté ;
- désactivation temporaire d’un route/prefix ;
- bascule de provider ;
- exigence d’un autre canal ;
- blocage temporaire avec message neutre ;
- alerte fraude/ops.

Les guardrails coût ne doivent pas provoquer une fuite d’information sur l’existence d’un compte.

## 19. Contrats d’erreur client

L’API retourne des erreurs métier stables, séparées des détails provider. Exemples :

- `VERIFICATION_INVALID_CODE` ;
- `VERIFICATION_EXPIRED` ;
- `VERIFICATION_ALREADY_USED` ;
- `VERIFICATION_TOO_MANY_ATTEMPTS` ;
- `VERIFICATION_RESEND_COOLDOWN` ;
- `VERIFICATION_CHANNEL_UNAVAILABLE` ;
- `VERIFICATION_DELIVERY_DELAYED` ;
- `VERIFICATION_RISK_BLOCKED` ;
- `VERIFICATION_CONTEXT_CHANGED` ;
- `VERIFICATION_CANCELLED`.

Le client n’affiche pas `Twilio error 300xx`, `provider X rejected`, ou une information exploitable par fraudeur. Les détails techniques restent observables côté ops via correlation ID.

## 20. Données, rétention et support

Le support peut consulter un résumé contrôlé :

- challenge ID ;
- purpose ;
- canal ;
- contact masqué ;
- timestamps ;
- delivery statuses ;
- nombre de tentatives ;
- reason code safe ;
- provider route interne selon permission ;
- état final.

Le support ne peut jamais voir : OTP brut, magic-link token brut, secret de deep link, PIN, CVV ou credential.

Toute capacité de resend depuis un outil support respecte les mêmes limites/policies et est auditée ; un agent ne peut pas contourner librement les contrôles anti-abus.

## 21. Configuration Control — validations supplémentaires

Les écrans Control doivent valider avant activation :

- route provider possède credentials valides et secrets hors UI ;
- pays/prefix autorisés ;
- template compatible avec le canal ;
- template Android Retriever compatible avec app/signature si utilisé ;
- domaine iOS/Web autorisé ;
- TTL dans bornes sécurité ;
- attempts/resends dans bornes ;
- fallback ne crée pas de boucle ;
- deux routes actives ne créent pas de conflit ;
- budget/quotas configurés ;
- localisation complète ;
- période d’effet cohérente ;
- approbation maker-checker pour changement sensible.

Le preview affiche le rendu utilisateur sans révéler un vrai OTP de production. Les tests sandbox utilisent destinations test et codes explicitement marqués non-production.

## 22. Événements additionnels

Sans code ni PII brute :

- `verification.context_changed` ;
- `verification.delivery_unknown` ;
- `verification.channel_switch_requested` ;
- `verification.channel_switch_completed` ;
- `verification.lifecycle_restored` ;
- `verification.auto_submit_started` ;
- `verification.auto_submit_deduplicated` ;
- `verification.number_risk_detected` ;
- `verification.cooling_off_started` ;
- `provider.callback_received` ;
- `provider.callback_rejected` ;
- `approval.snapshot_invalidated` ;
- `approval.device_revoked` ;
- `approval.notification_redacted` ;
- `magic_link.scanner_open_detected` si détectable sans fingerprinting abusif.

## 23. Métriques de qualité UX

Mesures agrégées, privacy-safe :

- temps médian `sent -> submitted` ;
- temps médian `submitted -> verified` ;
- taux suggestion/AutoFill/paste/manual quand mesurable ;
- taux auto-submit réussi ;
- taux correction après invalid code ;
- abandon avant expiration ;
- resend par plateforme ;
- changement de canal ;
- différence de conversion par OS/app version sans identifiants sensibles ;
- part des challenges terminés sans interaction supplémentaire après réception du code lorsque la plateforme le permet.

Objectif UX : l’automatisation réduit les frictions sans rendre le parcours dépendant d’une capacité système non garantie.

## 24. Preuves de production requises

Avant de promouvoir la capacité au-delà de `SPECIFIED / DOCUMENTED`, fournir au minimum :

### iOS/iPadOS

- preuve AutoFill sur appareil réel ;
- preuve paste et saisie manuelle ;
- preuve retour background/foreground ;
- preuve universal link magic link ;
- preuve VoiceOver/Dynamic Type ;
- preuve qu’aucune permission SMS générale n’est demandée.

### Android

- appareil avec Google Play Services ;
- appareil/émulateur sans capacité retrieval automatique ;
- clavier alternatif ;
- preuve SMS Retriever/User Consent selon mécanisme choisi ;
- preuve app hash/template correct si utilisé ;
- preuve absence permission générale de lecture SMS ;
- lifecycle recreation et listener cleanup.

### Web

- Safari mobile ;
- Chrome mobile ;
- desktop ;
- autocomplete/paste ;
- fallback manuel ;
- protections redirect/session.

### Backend

- code usage unique ;
- expiration ;
- brute force ;
- resend concurrency ;
- idempotency ;
- provider timeout ambigu ;
- callbacks doublés/hors ordre ;
- anti-pumping ;
- challenge context binding ;
- audit sans secret.

### Approval

- snapshot montant/bénéficiaire ;
- modification opération invalide l’approbation ;
- push ignorée puis retrouvée ;
- multi-device race ;
- deep-link replay ;
- device révoqué ;
- notification privacy.

Aucune capture seule ne suffit pour la preuve backend : tests automatisés, traces redacted et résultats d’intégration sont nécessaires.

## 25. Tests d’acceptation supplémentaires

1. OTP iOS proposé puis auto-submit sans tap supplémentaire après remplissage ;
2. paste complet déclenche exactement un verify ;
3. AutoFill + frappe simultanée ne génère pas deux attempts ;
4. retour depuis Messages conserve le challenge ;
5. expiration pendant background affiche Expiré au retour ;
6. Android Retriever lié au bon build/app hash ;
7. Android sans Play Services termine manuellement ;
8. listener Android d’un ancien challenge ne peut pas soumettre sur le nouveau ;
9. WebOTP/autocomplete absent n’empêche pas le parcours ;
10. code dans URL interdit ;
11. ancien numéro modifié pendant challenge ne peut pas valider le nouveau ;
12. resend avec `NEW_CODE_INVALIDATES_PREVIOUS` refuse l’ancien code ;
13. timeout provider ambigu n’envoie pas automatiquement deux secrets concurrents ;
14. switch SMS -> WhatsApp ne contourne pas max resend ;
15. challenge multi-device ne peut réussir qu’une fois ;
16. changement de SIM/risk signal peut déclencher step-up sans prétendre qu’OTP suffit à l’identité ;
17. changement de numéro à risque applique cooling-off si policy ;
18. email security scanner n’entraîne pas un faux succès irréversible ;
19. magic-link redirect externe non allowlistée refusée ;
20. deep link Approval ne contient pas de secret suffisant pour approuver ;
21. modification du montant après création Approval invalide la demande ;
22. modification du bénéficiaire invalide la demande ;
23. notification lock-screen n’expose pas OTP/PII interdite ;
24. device révoqué ne peut plus approuver ;
25. deux devices approuvent simultanément : une seule décision finale transactionnelle ;
26. provider callback signé accepté ; callback invalide rejeté ;
27. callbacks doublés/hors ordre ne corrompent pas l’état ;
28. delivered provider n’est jamais confondu avec verified ;
29. SMS pumping déclenche guardrail sans enumeration ;
30. support ne voit jamais le code ;
31. support resend respecte policy et audit ;
32. template Android incompatible ne peut pas être activé en Control ;
33. domaine non allowlisté ne peut pas devenir destination magic link ;
34. métriques AutoFill ne contiennent ni code ni contact brut ;
35. restauration d’un flow ne persiste jamais l’OTP en clair.

## 26. Définition de terminé

Ce complément reste `SPECIFIED / DOCUMENTED` tant que l’implémentation n’est pas livrée.

Une capacité OTP multi-plateforme ne peut être qualifiée de prête uniquement parce que `send` et `verify` fonctionnent. La sortie exige simultanément :

- expérience iOS/Android/Web progressive et accessible ;
- auto-submit dédupliqué ;
- fallback manuel ;
- binding challenge/contact/purpose/app ;
- provider routing idempotent ;
- risques numéro/device traités ;
- magic/deep links bornés ;
- push approval transaction-bound ;
- notifications respectueuses de la confidentialité ;
- observabilité sans secrets ;
- anti-pumping opérationnel ;
- preuves multi-device et faible réseau ;
- Control validé et audité ;
- runbooks incident provider, fraude OTP, takeover, SIM-swap/recovery et compromission de canal.
