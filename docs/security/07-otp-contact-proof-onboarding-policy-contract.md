# MANSA — OTP, preuve de contact et intégration onboarding

## Statut
`SPECIFIED / DOCUMENTED`

> Cette annexe complète le socle Identity/OTP existant. Elle ne crée aucun moteur d’authentification parallèle et ne remplace pas les documents OTP `01` à `06`. Son objectif est de verrouiller la frontière entre **challenge OTP réussi** et **preuve de possession d’un contact réellement utilisable par l’identité MANSA** : inscription, récupération, changement de téléphone/email, invitations professionnelles, multi-device et step-up explicitement autorisé.

## 1. Principe fondamental

Un `VerificationChallenge` réussi prouve seulement qu’un acteur a satisfait un challenge donné, pour un `purpose`, un contact, une application, une policy et un contexte précis.

Il ne doit pas automatiquement signifier :

- que le numéro/email devient contact principal du compte ;
- que tous les anciens contacts sont invalidés ;
- que la preuve est réutilisable indéfiniment ;
- que cette preuve suffit pour une opération financière sensible ;
- que le device courant devient trusted ;
- que le KYC ou l’identité légale est validé.

La promotion du résultat OTP vers une **preuve de contact** doit être une décision métier explicite, auditable et idempotente.

## 2. Modèle conceptuel `ContactProof`

Réutiliser les modèles Identity existants et introduire/enrichir conceptuellement une preuve de contact versionnée, par exemple :

`ContactProof`

- `id` ;
- `subjectId` ou `identityId` ;
- `contactRef` protégé ;
- `contactType` (`PHONE`, `EMAIL`) ;
- `normalizedContactVersion` ;
- `country` si téléphone ;
- `verificationChallengeId` ;
- `verificationPurpose` ;
- `verifiedAt` ;
- `proofStrength` ;
- `policyVersion` ;
- `app` ;
- `deviceContextRef` optionnelle ;
- `riskDecisionRef` ;
- `status` (`ACTIVE`, `SUPERSEDED`, `REVOKED`, `EXPIRED`, `COMPROMISED`) ;
- `validUntil` optionnel selon purpose/policy ;
- `createdAt/updatedAt`.

Aucun OTP en clair, hash d’OTP, secret provider ou contact complet inutile ne doit apparaître dans les logs ou analytics.

## 3. Types de preuve et force

La policy doit distinguer au minimum :

- `CONTACT_OWNERSHIP_BASIC` : possession ponctuelle du contact ;
- `CONTACT_OWNERSHIP_RECENT` : possession vérifiée récemment ;
- `CONTACT_CHANGE_STRONG` : preuve obtenue dans un parcours renforcé de changement de contact ;
- `RECOVERY_CONTACT_PROOF` : preuve produite dans un recovery, non réutilisable comme approval financière ;
- `PROFESSIONAL_INVITE_PROOF` : preuve liée à une invitation donnée ;
- autres niveaux futurs enregistrés dans le catalogue de policy.

La force ne doit jamais être déduite uniquement du canal (`SMS`, `WHATSAPP`, `EMAIL`). Elle dépend du purpose, du contexte, du risk engine, du device, de la fraîcheur et des contrôles complémentaires.

## 4. Inscription — téléphone

Parcours canonique :

1. saisie du numéro ;
2. normalisation serveur ;
3. résolution pays/policy ;
4. création du challenge `SIGNUP_PHONE_VERIFY` ;
5. livraison via canal autorisé ;
6. AutoFill / suggestion / paste / saisie manuelle selon plateforme ;
7. auto-submit si autorisé ;
8. challenge `VERIFIED` ;
9. création atomique de `ContactProof` ;
10. liaison du contact à l’identité ou à l’onboarding intent ;
11. continuation du parcours.

Le client ne doit pas considérer le numéro « vérifié » avant confirmation autoritative du serveur.

Si la réponse réseau est perdue après succès, la reprise par `challengeId`/intent doit retrouver la preuve existante et ne pas refaire payer un SMS.

## 5. Inscription — email

Même principe avec `SIGNUP_EMAIL_VERIFY`.

Le parcours peut proposer :

- code OTP ;
- magic link ;
- ou les deux selon policy.

Si magic link et code coexistent, leur relation doit être définie :

- soit deux méthodes alternatives vers la même preuve ;
- soit l’une supersède l’autre après succès.

Une ouverture de lien par scanner email ne doit pas consommer irréversiblement la preuve. Le serveur doit distinguer ouverture technique et action utilisateur confirmée lorsque nécessaire.

## 6. Promotion atomique après vérification

La séquence `challenge VERIFIED -> ContactProof ACTIVE -> contact lié` doit être transactionnelle ou protégée par outbox/idempotence.

Il faut empêcher :

- challenge vérifié mais contact non lié ;
- contact lié deux fois ;
- deux identités créées par double-submit ;
- deux preuves actives concurrentes incompatibles ;
- événement `contact.verified` dupliqué.

Une `verificationRequestId` ou clé d’intent stable doit permettre la reprise sûre.

## 7. Contact principal vs contact vérifié

`verified=true` et `primary=true` sont deux notions séparées.

Un compte peut posséder :

- plusieurs emails vérifiés ;
- plusieurs téléphones vérifiés si produit/policy le permet ;
- un téléphone principal ;
- un email principal ;
- contacts secondaires dédiés à recovery/notifications.

Changer le contact principal est une opération métier distincte, potentiellement plus forte que simplement vérifier un nouveau contact.

## 8. Changement de téléphone/email

Le changement de contact doit être modélisé comme un intent sécurisé :

`ContactChangeIntent`

avec :

- ancien contact ;
- nouveau contact ;
- subject ;
- device/session ;
- risk decision ;
- challenges requis ;
- cooling-off éventuel ;
- statut ;
- timestamps ;
- audit.

Selon risk/policy, exiger :

- authentification récente ;
- preuve du nouveau contact ;
- éventuellement preuve de l’ancien contact ;
- passkey/biométrie/PIN/in-app approval ;
- délai de sécurité ;
- notifications de sécurité sur anciens canaux ;
- revue support uniquement via processus renforcé.

Un OTP sur le nouveau numéro seul ne doit pas forcément suffire pour remplacer le numéro principal d’un compte à risque.

## 9. SIM swap, numéro recyclé et compromission

Le fait qu’un numéro ait déjà été vérifié historiquement ne garantit pas qu’il soit toujours contrôlé par la même personne.

Prévoir des signaux et policies pour :

- changement récent de SIM/device lorsque disponible légalement ;
- longue période d’inactivité ;
- recovery depuis device inconnu ;
- réaffectation potentielle de numéro ;
- tentative de changement de contact suivie d’opérations sensibles ;
- mismatch pays/device/comportement.

Réponses possibles : preuve plus fraîche, méthode forte, période de refroidissement, limitation temporaire d’actions sensibles ou revue.

Ne pas afficher au client des détails exploitables du score fraude.

## 10. Fraîcheur de preuve

La policy doit pouvoir exiger une preuve récente, par exemple :

- `verifiedWithin <= 5 min` ;
- `verifiedWithin <= 24 h` ;
- ou preuve durable pour simple affichage de statut.

La fraîcheur est évaluée côté serveur.

Un contact vérifié lors de l’inscription il y a plusieurs mois ne doit pas être automatiquement considéré comme une preuve récente suffisante pour un changement de sécurité critique.

## 11. Reuse contrôlé

Réutiliser une preuve existante est autorisé uniquement si :

- purpose compatible ;
- proof strength suffisante ;
- fraîcheur acceptable ;
- contact identique et toujours actif ;
- risk policy autorise le reuse ;
- aucune révocation/compromission ;
- app/context compatibles si requis.

Le serveur retourne alors un résultat du type `PROOF_ALREADY_SATISFIED` sans renvoyer inutilement un nouveau message.

Cela réduit coût et friction sans affaiblir la sécurité.

## 12. Séparation OTP et opérations financières sensibles

Une `ContactProof` ne doit jamais être confondue avec une `ApprovalDecision` transactionnelle.

Pour paiement, transfert, retrait ou action financière risquée :

- privilégier l’approbation in-app liée à l’opération ;
- afficher montant, bénéficiaire/commerçant, type d’action ;
- authentification appropriée selon policy ;
- approuver/refuser ;
- session courte, non réutilisable, auditable.

OTP hors bande n’est qu’un fallback/step-up lorsque réglementation, risque ou partenaire l’exige.

## 13. UX iOS/iPadOS

Le champ reste compatible One-Time-Code AutoFill système.

Comportements attendus :

- suggestion du code au-dessus du clavier lorsque disponible ;
- remplissage automatique lorsque la plateforme le permet ;
- paste complet ;
- saisie manuelle ;
- auto-submit dès complétion exacte si `autoSubmitAllowed=true` ;
- état `Vérification…` ;
- succès et transition immédiate ;
- aucune dépendance à une permission générale SMS.

Le succès visuel ne doit apparaître qu’après confirmation serveur.

## 14. UX Android

Progressive enhancement :

- SMS Retriever / mécanisme système approprié quand disponible ;
- autofill framework ;
- suggestion clavier ;
- paste ;
- fallback manuel ;
- aucune permission générale de lecture de tous les SMS.

Le parcours doit rester fonctionnel sans Google Play Services, sans Gboard ou avec un clavier tiers.

Auto-retrieval et auto-submit ne doivent pas modifier la sémantique serveur de la preuve.

## 15. UX Web

Prévoir :

- `autocomplete="one-time-code"` lorsque pertinent ;
- WebOTP uniquement en progressive enhancement si supporté ;
- paste complet ;
- desktop/mobile responsive ;
- focus correct ;
- accessibilité ;
- reprise après refresh via intent/challenge serveur.

Jamais de blocage du parcours si l’API navigateur n’existe pas.

## 16. UX multi-canal

L’écran ne montre que les canaux réellement autorisés par le serveur.

Exemple :

`Code envoyé au +223 •• •• 42`

Actions :

- `Renvoyer le code` avec cooldown ;
- `Essayer WhatsApp` si autorisé ;
- `Utiliser l’email` si compatible avec le purpose ;
- `Modifier le numéro` ;
- aide/support si bloqué.

Changer de canal ne remet pas les compteurs fraude à zéro et ne crée pas de nouvelle preuve indépendante du même intent.

## 17. Recovery

Le recovery doit produire une preuve explicitement typée `RECOVERY_CONTACT_PROOF`.

Il peut combiner :

- contact proof ;
- trusted device ;
- passkey ;
- email sécurisé ;
- KYC/review ;
- délai de sécurité ;
- notifications de compte.

Le support ne doit jamais pouvoir « marquer un numéro vérifié » manuellement sans workflow audité, permissions fortes et preuves suffisantes.

## 18. Invitations professionnelles

Pour Commerce, Mansa Pro, partenaires et Control :

- invitation liée à organisation/role/email ;
- expiration ;
- magic link ou code ;
- preuve liée à l’invitation ;
- MFA/passkey selon rôle ;
- séparation invitation acceptée / identité vérifiée / rôle activé.

Une invitation transférée à une autre personne ne doit pas automatiquement conférer le rôle.

## 19. Événements

Ajouter/réutiliser :

- `contact.proof.created` ;
- `contact.proof.superseded` ;
- `contact.proof.revoked` ;
- `contact.proof.expired` ;
- `contact.primary.change.requested` ;
- `contact.primary.changed` ;
- `contact.change.blocked` ;
- `contact.security_notification.sent` ;
- `contact.recovery.proof.accepted`.

Payloads : IDs opaques, type, purpose, app, country, policyVersion, timestamps. Pas de contact complet ni OTP.

## 20. Admin / MANSA Control

Configurer par app/pays/purpose :

- proof strength minimale ;
- durée de fraîcheur ;
- canaux autorisés ;
- providers ;
- possibilité de reuse ;
- authentification préalable requise ;
- double preuve ancien/nouveau contact ;
- cooling-off ;
- notifications de sécurité ;
- risk step-up ;
- recovery path ;
- feature flags.

Tout changement sensible : versioning, maker-checker, audit, preview/test sandbox et rollback.

## 21. Observabilité

Mesurer sans PII sensible :

- challenge -> proof conversion ;
- temps moyen de vérification ;
- AutoFill/suggestion/paste/manual agrégés si mesurables proprement ;
- taux de resend ;
- changement de canal ;
- proof reuse ;
- contact change success/block ;
- recovery success/block ;
- coûts par preuve réussie ;
- fraude/pumping ;
- provider health.

Corrélation par IDs opaques.

## 22. Tests d’acceptation supplémentaires

1. OTP inscription réussi crée une seule `ContactProof`.
2. Double auto-submit ne crée pas deux preuves.
3. Timeout après succès retrouve la preuve existante.
4. `verified` ne rend pas automatiquement le contact `primary`.
5. Contact proof ancienne refusée quand preuve récente exigée.
6. Reuse autorisé évite un nouveau SMS.
7. Reuse interdit pour purpose incompatible.
8. Changement de numéro exige nouveau contact vérifié.
9. Policy forte peut exiger ancien + nouveau contact.
10. Device inconnu déclenche step-up selon risk.
11. Numéro potentiellement compromis peut révoquer/limiter la preuve.
12. Recovery proof ne valide pas une transaction financière.
13. Push approval reste distinct de ContactProof.
14. iOS AutoFill -> auto-submit -> preuve créée après confirmation serveur.
15. Android retrieval -> auto-submit sans permission SMS générale.
16. Android sans Play Services garde fallback manuel.
17. Web sans WebOTP reste fonctionnel.
18. Magic link scanné techniquement ne consomme pas la preuve utilisateur.
19. SMS -> WhatsApp conserve le même intent et les limites.
20. Contact complet et OTP absents des logs/analytics.
21. Invitation professionnelle ne crée pas de rôle avant contrôles requis.
22. Support ne peut pas forcer une preuve sans workflow autorisé.
23. Cooling-off bloque une action sensible selon policy.
24. Notification de changement est envoyée sur ancien canal lorsque configurée.
25. Révocation d’une preuve empêche son reuse.
26. Une preuve `SUPERSEDED` reste historisée mais inutilisable.
27. Deux devices concurrents ne créent pas deux identités.
28. Maker-checker requis pour modification de policy sensible.
29. Coût par preuve réussie calculé sans exposer le contact.
30. Tous les parcours restent accessibles VoiceOver/TalkBack/clavier web.

## 23. Non-régression

Cette annexe ne modifie pas la règle canonique suivante :

- OTP = mécanisme de vérification de contact / recovery / step-up explicitement autorisé ;
- approval transactionnelle = mécanisme séparé, contextualisé sur l’opération ;
- passkeys/MFA = privilégiés pour les accès professionnels et administratifs lorsque disponibles ;
- AutoFill et auto-submit = amélioration UX progressive, jamais source de vérité sécurité ;
- le serveur reste autoritatif pour preuve, identité, risque, policy et transitions.
