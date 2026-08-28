# MANSA — Vérification OTP, routage communications et approbations in-app

## Statut
`SPECIFIED / DOCUMENTED`

> Ce document décrit l’intégration Identity côté produits. La spécification détaillée de sécurité et de runtime est `docs/security/02-verification-contact-otp-magic-link-push-approval.md`. Les deux doivent rester cohérents ; aucun produit ne crée un second moteur OTP, magic-link ou Approval.

## 1. Principes
MANSA sépare : (a) vérification d’un canal de contact, (b) authentification, (c) approbation d’une opération sensible. Un OTP valide prouve principalement le contrôle temporaire du canal ; il ne remplace pas le KYC.

## 2. Inscription Client
La vérification du numéro est obligatoire dans le parcours d’inscription Client lorsque le produit/pays utilise le téléphone comme identifiant initial. Après saisie du numéro, l’utilisateur peut choisir parmi les canaux activés pour son pays, notamment `SMS` ou `WHATSAPP`. MANSA Control peut imposer un canal, en désactiver un ou modifier les règles sans nouvelle version de l’app.

UX : écran premium et très lisible, choix sous forme de cartes, numéro masqué, modification du numéro, OTP 6 cases si politique correspondante, autofill système lorsque disponible, countdown, resend, `Essayer une autre méthode`, loading/error/success states, accessibilité, haptique/animations sobres et cohérence Design System MANSA.

## 3. Le client choisit le canal, MANSA choisit le fournisseur
L’utilisateur choisit `SMS` ou `WhatsApp`, jamais le fournisseur technique. Le `Communication Provider Router` sélectionne automatiquement le provider selon pays, opérateur lorsque pertinent, disponibilité, coût, taux de délivrance, latence, quotas, rate limits, SLA, conformité, contrat et santé du provider.

Exemple : `Mali + SMS -> provider local prioritaire -> provider secours`. Un autre pays peut utiliser une autre chaîne. Les règles sont configurables dans Control.

## 4. Providers locaux et internationaux
Architecture multi-provider et multi-pays. MANSA peut contractualiser directement avec des opérateurs/agrégateurs locaux ou utiliser des providers internationaux. Aucun provider n’est codé en dur dans les apps. Secrets uniquement côté serveur/Vault. Provider onboarding, sandbox, production readiness et audit restent requis.

## 5. Fallback
Fallback configurable : WhatsApp -> SMS ou SMS -> WhatsApp lorsque l’utilisateur le demande et que la politique l’autorise ; provider A -> provider B automatiquement pour un même canal en cas d’indisponibilité/quota/SLA. Le changement de provider ne doit jamais créer plusieurs challenges valides incohérents.

## 6. Types de challenges
Purposes minimum : `SIGNUP_PHONE`, `ACCOUNT_RECOVERY`, `NEW_DEVICE`, `PHONE_CHANGE`, `EMAIL_VERIFICATION`, `PASSWORD_RESET`, `PARTNER_ONBOARDING`, `HIGH_RISK_FALLBACK`.

Chaque purpose possède expiration, longueur/format, max attempts, resend cooldown, max resend, canaux, providers, anti-abus, risk policy et templates versionnés.

## 7. Sécurité OTP
Code usage unique, jamais journalisé en clair, stockage sécurisé/hash lorsque applicable, expiration courte, tentative limitée, anti-bruteforce, anti-enumeration, device/IP/phone velocity, bot protection, replay prevention, challenge binding et audit. Un resend peut invalider l’ancien code selon policy.

## 8. Opérations sensibles : priorité aux approbations in-app
Pour les opérations sensibles, MANSA n’utilise pas un SMS OTP par défaut. Le système crée une `ApprovalRequest`, envoie une notification push et rend la même demande visible dans `Notifications > Actions requises`.

Le push n’est jamais la preuve d’autorisation. Il ouvre par deep link l’écran exact dans l’app authentifiée. L’utilisateur voit ce qu’il autorise puis approuve/refuse via facteur adapté : PIN MANSA, biométrie, passkey, device trust ou step-up défini par Risk Engine.

États : `PENDING`, `APPROVED`, `DECLINED`, `EXPIRED`, `CANCELLED`.

Si le push n’arrive pas, l’action reste accessible dans l’app. SMS/WhatsApp peut redevenir un fallback exceptionnel pour récupération, nouvel appareil ou policy de risque, pas le fonctionnement financier normal.

## 9. Réduction des coûts
Push/in-app approval est privilégié après enrôlement d’un appareil fiable. SMS/WhatsApp servent principalement au bootstrap, vérification de contact, récupération et fallback. MANSA mesure coût par provider, canal, pays et vérification réussie.

## 10. Communication Cost & Quality Engine
Control affiche volumes, coût total, coût moyen, coût par vérification réussie, delivery rate, latency, failure rate, fallback rate, provider health et économies de routage. Budgets/alertes : 70/90/100% quota, hausse anormale du coût, chute délivrabilité, provider outage et fraude OTP.

## 11. Email
Email est un canal de vérification/invitation distinct. Il peut être préféré pour certains comptes professionnels/partenaires. Il n’est pas imposé universellement à toutes les apps ni à chaque connexion.

## 12. MANSA Client
Inscription : téléphone -> choix SMS/WhatsApp selon pays -> OTP -> téléphone vérifié -> suite onboarding/KYC. Opérations sensibles : in-app Approval Engine en priorité.

## 13. MANSA Pro
Petit commerçant/indépendant : téléphone + OTP possible. Organisation plus structurée : email professionnel/invitation et téléphone selon policy. Connexions suivantes via passkey/biométrie/PIN/appareil reconnu selon niveau de risque ; pas d’OTP SMS systématique.

## 14. MANSA Pay / TPE
Pas de création de compte SMS répétée sur chaque TPE. Terminal provisionné/appairé à une organisation existante via workflow sécurisé, QR/code court, device binding/certificate lorsque disponible et authentification de l’opérateur autorisé.

## 15. MANSA Hub / Annuaire
Un utilisateur MANSA déjà authentifié ne recrée pas un compte Hub. Hub consomme l’identité MANSA. Les professionnels administrant une présence Hub utilisent leur organisation/role MANSA Pro/Services. Les notifications et vérifications ne doivent pas être dupliquées entre apps.

## 16. MANSA Services — portail partenaires
MANSA Services n’impose pas l’email à chaque connexion. L’authentification est adaptative selon organisation, utilisateur, appareil, pays et risque.

Activation initiale possible via invitation email, téléphone, lien d’activation, QR sécurisé ou création contrôlée par l’organisation. Connexions suivantes : passkey, biométrie, PIN/MFA ou SSO selon politique. Nouvel appareil/situation anormale -> step-up.

## 17. État, administrations, banques et grandes organisations
Support d’un `Enterprise Identity Router` : SSO/OIDC/SAML ou autre fédération autorisée lorsque l’organisation possède son Identity Provider ; MFA/passkeys et policies organisationnelles. Petite structure sans IdP : compte MANSA professionnel avec téléphone/email selon policy.

Aucun compte générique partagé entre dizaines d’agents. Hiérarchie possible : organisation -> ministère/direction/service/établissement -> agent. Chaque agent possède identité, rôles, permissions, appareils/sessions et audit propres. Revocation immédiate, départ/remplacement, délégation temporaire et maker-checker pour actions sensibles.

## 18. Poste partagé
Sur poste partagé, identification/sélection de l’agent puis authentification personnelle. Session courte, verrouillage, logout clair, aucune persistance de secret, et impossibilité pour l’agent suivant d’hériter de la session précédente.

## 19. MANSA Control
Aucune inscription publique par SMS. Comptes internes invités/provisionnés, SSO/passkey/MFA, device trust, RBAC/ABAC, audit renforcé et step-up pour opérations critiques.

## 20. Jini
Jini ne crée pas son propre système OTP. Il consomme Identity/Verification/Approval MANSA. Toute action sensible initiée par Jini passe par le workflow d’approbation normal.

## 21. Configuration Control
Par pays/app/purpose/segment : canaux actifs, ordre/fallback, provider priority, sender ID, templates/langues, expiry, attempts, resend, quotas, budgets, rate limits, provider health thresholds, email policies, push policies et risk step-up. Les hard gates sécurité/compliance ne sont pas désactivables par configuration métier.

## 22. Modèle conceptuel
`VerificationChallenge`, `VerificationAttempt`, `CommunicationChannel`, `CommunicationProvider`, `ProviderRoute`, `MessageTemplate`, `DeliveryAttempt`, `ApprovalRequest`, `ApprovalDecision`, `TrustedDevice`, `EnterpriseIdentityConnection`, `CommunicationCostRecord`, `ProviderHealthSnapshot`, `AuditLog`.

## 23. Événements
`VERIFICATION_CREATED`, `OTP_SENT`, `OTP_DELIVERED`, `OTP_FAILED`, `OTP_VERIFIED`, `OTP_EXPIRED`, `OTP_LOCKED`, `CHANNEL_CHANGED`, `PROVIDER_FAILOVER`, `APPROVAL_CREATED`, `APPROVAL_PUSHED`, `APPROVAL_OPENED`, `APPROVAL_APPROVED`, `APPROVAL_DECLINED`, `APPROVAL_EXPIRED`, `DEVICE_TRUST_CHANGED`, `ENTERPRISE_IDENTITY_LOGIN`.

## 24. Tests minimum
1. inscription téléphone impossible sans vérification lorsque requise ; 2. choix SMS/WhatsApp respecte disponibilité pays ; 3. utilisateur ne voit jamais le provider interne ; 4. provider A indisponible -> B selon policy ; 5. quota dépassé -> routage contrôlé ; 6. OTP expiré refusé ; 7. brute force verrouillé ; 8. resend respecte cooldown ; 9. deep link push ouvre la bonne ApprovalRequest ; 10. push absent -> demande visible dans Actions requises ; 11. push seul ne valide rien ; 12. approbation exige facteur défini ; 13. demande expirée impossible à approuver ; 14. recovery peut déclencher fallback ; 15. Client déjà connecté ne recrée pas identité Hub ; 16. TPE utilise provisioning, pas signup SMS ; 17. Services ne demande pas email à chaque connexion ; 18. SSO organisation respecte tenant/roles ; 19. poste partagé ne conserve pas session précédente ; 20. Control n’a pas signup public ; 21. coût/provider mesuré ; 22. templates versionnés/localisés ; 23. secrets providers absents des apps/logs ; 24. changement Control audité ; 25. OTP ne remplace jamais KYC.

## 25. Progressive enhancement OTP par plateforme

L’expérience de saisie ne suppose jamais que l’OS saura récupérer le code. Le même challenge doit fonctionner avec quatre niveaux, du plus automatisé au plus universel :

```text
AUTO_RETRIEVED_AND_SUBMITTED
AUTOFILLED_AND_SUBMITTED
SUGGESTED_BY_OS_THEN_SUBMITTED
MANUAL_OR_PASTE_THEN_SUBMITTED
```

Le backend ne fait aucune différence de confiance entre un code saisi, collé ou fourni par l’AutoFill système : seule la vérification cryptographique du challenge fait foi. L’origine UX peut être mesurée sous forme agrégée sans OTP ni PII.

### 25.1 iOS / iPadOS

Le champ est déclaré comme champ de code à usage unique afin que le système puisse proposer le code reçu. MANSA doit accepter :

- suggestion au-dessus du clavier ;
- remplissage système lorsqu’il est offert par la plateforme ;
- collage complet ;
- saisie manuelle ;
- retour depuis Mail ou Messages sans perte de challenge.

Aucune permission générale de lecture des SMS n’est demandée. Les templates SMS utilisent, lorsque pertinent, le format d’association domaine/app compatible avec la plateforme afin de réduire les propositions de code au mauvais contexte.

### 25.2 Android

MANSA utilise uniquement les mécanismes d’assistance officiellement compatibles avec la version/appareil : SMS Retriever, user-consent, Autofill Framework ou suggestion clavier selon disponibilité. L’application :

- ne dépend pas de Gboard ;
- ne demande pas la permission générale de lire tous les SMS ;
- conserve toujours collage et saisie manuelle ;
- ne bloque jamais l’inscription si une API Google/constructeur est absente ;
- annule proprement les listeners locaux quand le challenge expire ou change.

### 25.3 Web

Les champs utilisent les annotations standards permettant `autocomplete="one-time-code"` ou équivalent supporté par le navigateur, sans rendre le parcours dépendant de cette capacité. Safari, Chrome et autres navigateurs compatibles peuvent proposer le code ; desktop reste utilisable par saisie/collage.

## 26. Auto-submit sans tap supplémentaire

Quand la policy UX l’autorise, dès que le champ contient exactement la longueur attendue, l’application déclenche la vérification automatiquement. Cela s’applique de manière identique si les caractères viennent :

- d’un AutoFill système ;
- d’une suggestion clavier ;
- d’un collage ;
- de la saisie manuelle.

Machine d’état locale minimale :

```text
EMPTY -> PARTIAL -> COMPLETE -> SUBMITTING -> VERIFIED
                                 |             |
                                 -> REJECTED   -> NEXT_STEP
```

Contraintes :

- un seul submit actif par `challengeId` ;
- debounce/lock local contre les changements de focus rapides ;
- idempotency côté API ;
- le bouton `Continuer` peut disparaître lorsque l’auto-submit est actif mais reste un fallback accessible si nécessaire ;
- état `Vérification…` immédiat ;
- succès bref puis transition automatique ;
- en erreur, le champ reste corrigeable sans perdre le parcours.

## 27. Champ OTP accessible et robuste

Le rendu peut afficher six cases visuelles sans imposer six inputs indépendants fragiles. L’implémentation doit privilégier un champ sémantique accessible ou une abstraction équivalente permettant :

- focus stable ;
- lecture cohérente VoiceOver/TalkBack ;
- Dynamic Type ;
- collage du code complet ;
- suppression/correction simple ;
- clavier numérique si le challenge est numérique ;
- longueur et alphabet configurables ;
- états loading/success/error sans animation bloquante ;
- `reduced motion` ;
- haptique légère facultative, jamais comme seul signal de résultat.

## 28. OTP email et magic links

Un email peut contenir un code et, si la policy le permet, un magic link. Le lien :

```text
issued -> opened -> validated -> consumed
                  |          |
                  -> expired -> rejected
```

Il est signé/opaque, à durée de vie courte, lié au purpose et à la destination attendue, usage unique et protégé contre replay. Universal Link / App Link ouvre l’app installée ; le fallback web continue le même challenge sans créer une seconde identité. Le code manuel reste disponible lorsqu’exigé.

La page ouverte par un lien expiré n’affiche pas de détail permettant d’énumérer les comptes ; elle permet de redemander une vérification via le parcours normal.

## 29. Normalisation et binding du contact

Avant émission d’un challenge :

- téléphone normalisé dans un format international canonique côté serveur ;
- pays de numérotation distingué du pays réglementaire du compte ;
- email normalisé sans transformations destructrices spécifiques à un fournisseur ;
- destination masquée stockée séparément de la valeur complète ;
- `challengeId` lié au `purpose`, au contact visé, au tenant/product et au contexte de risque.

La réussite d’un OTP pour une ancienne valeur ne doit jamais valider silencieusement une nouvelle valeur modifiée pendant le parcours.

## 30. Resend, concurrence et changement de canal

`Renvoyer` ne crée pas une boucle automatique coûteuse. La policy définit explicitement :

- cooldown ;
- nombre maximal de renvois ;
- ancien code encore valide ou invalidé ;
- règle du `latest valid challenge` ;
- changement SMS <-> WhatsApp <-> email ;
- comportement si deux appareils demandent simultanément un code.

Un changement de canal peut créer une nouvelle `DeliveryAttempt` ou un nouveau challenge selon la policy, mais le moteur garantit qu’il n’existe pas plusieurs chemins contradictoires permettant de consommer deux validations pour le même purpose.

## 31. Privacy et analytics de l’AutoFill

Les événements additionnels autorisés sont par exemple :

`OTP_AUTOFILL_AVAILABLE`, `OTP_AUTOFILLED`, `OTP_PASTED`, `OTP_AUTO_SUBMIT_STARTED`, `OTP_AUTO_SUBMIT_SUCCEEDED`, `OTP_AUTO_SUBMIT_FAILED`, `MAGIC_LINK_OPENED`.

Ils ne contiennent jamais le code, le numéro/email complet, le texte du SMS/email ou un identifiant public permettant de retrouver directement la personne. Les dashboards utilisent `challengeId` opaque et agrégations conformes aux règles de rétention.

## 32. Tests d’acceptation additionnels

En plus des tests minimum :

1. iOS propose le one-time-code quand l’environnement le supporte ;
2. AutoFill complet déclenche l’auto-submit sans tap supplémentaire si policy active ;
3. Android fonctionne sans permission de lecture SMS ;
4. Android sans services d’AutoFill supportés reste entièrement utilisable ;
5. Web mobile propose l’autocomplete quand disponible ;
6. collage des six chiffres déclenche exactement une vérification ;
7. changement rapide de focus ne crée pas deux requêtes ;
8. email OTP fonctionne indépendamment du client mail ;
9. magic link ouvre l’app installée et le bon challenge ;
10. magic link fallback web conserve le contexte ;
11. lien expiré/rejoué est refusé ;
12. changement de numéro pendant le flow invalide le binding précédent ;
13. resend respecte la policy du dernier code valide ;
14. changement SMS -> WhatsApp ne crée pas deux validations consommables ;
15. faible réseau conserve le challenge et permet retry sûr ;
16. VoiceOver/TalkBack annonce correctement le champ et les erreurs ;
17. aucun OTP/PII n’apparaît dans logs, crash reports ou analytics ;
18. métrique AutoFill reste agrégée et privacy-safe ;
19. push ignorée laisse l’ApprovalRequest retrouvable dans l’app ;
20. aucune notification push seule ne peut autoriser une transaction.
