# Clôture naturelle Tontine — modes validés

## Portée

Le mode opérationnel est MANUAL par défaut. Mansa Control permet de consulter un dossier, choisir MANUAL ou AUTOMATIC avec motif et confirmation, puis clôturer manuellement un cycle intégralement réglé. Les règles de remboursement ne sont pas remplacées : la configuration est stockée séparément dans `governancePolicy.completionOperations` (version 1).

Il ne s'agit ni d'une fermeture anticipée, ni d'une annulation, ni d'un effacement. Aucun compte, tour, membre, reçu ou écriture historique n'est modifié par la clôture. La seule transition de groupe est ACTIVE → COMPLETED ; décision, audit horodaté et notifications sont atomiques dans une transaction sérialisable. Aucun état intermédiaire n'est exposé puisqu'aucune opération externe n'est requise.

## Contrôles communs

- Nombre et ordre des tours cohérents avec les parts actives ; parcours historique sans parts vérifié par les bénéficiaires membres.
- Tous les tours à échéance et PAID, cotisations CONFIRMED et montants collectés complets.
- Cotisations liées à des transactions Ledger postées, équilibrées, dans le même contexte, avec crédit effectif de la collecte.
- Snapshots de payout intacts et écritures conformes au vérificateur de distribution partagé.
- Compte technique de collecte dans le bon contexte et solde posté nul.
- Aucun litige non FINAL, incident non CLOSED, sortie PENDING ou décision proposée/en vote/approuvée en attente.
- Les instructions de remboursement non rejetées restent bloquantes sauf si elles sont liées à un tour réduit payé dont la réconciliation complète est vérifiée. Voir le complément ci-dessous. Aucun opérateur ne peut forcer la clôture d'un dossier non réglé.

## Accès et automatisation

La migration additive enregistre deux permissions critiques, sans les attribuer :
`tontine.completion.configure` et `tontine.completion.execute`.
Les routes Control exigent authentification et MFA ; le service revérifie l'acteur actif et son rôle GLOBAL non révoqué/non expiré, son pays et son environnement, y compris pour le worker.

- GET `/v1/tontines/:reference/completion?countryCode=ML&environment=SANDBOX` : lecture et blocages.
- POST `/v1/tontines/:reference/completion/configuration` : contexte, mode et motif.
- POST `/v1/tontines/:reference/completion` : contexte et motif, mode manuel exclusivement.

Le panneau Control est réservé à la permission d'exécution ; modifier le mode exige aussi la permission de configuration. Il ne stocke aucun dossier dans le navigateur. Les doubles clics sont bloqués, les changements de contexte invalident le dossier et une réponse incertaine exige une relecture. La vérification React a porté sur ces protections, les champs étiquetés et les boutons explicites, sans refonte visuelle de Mansa Client.

Le worker parcourt au plus 100 groupes par passage avec curseur. Il exige à la fois le mode de groupe AUTOMATIC, `TONTINE_COMPLETION_AUTOMATION_ENABLED=true` et `TONTINE_COMPLETION_AUTOMATION_ACTOR_ID` désignant un UUID explicitement provisionné et autorisé. Sans activation, il ne fait rien. Aucun compte technique ou rôle n'est créé automatiquement. Le worker appelle le même service que la clôture manuelle. Aucun déploiement, activation réelle ni migration de base utilisateur n'a été effectué.

## Preuves et limites

Les fixtures HTTP réutilisent des groupes à une part partagée 75/25 déjà à échéance, cotisés et distribués via HTTP/Prisma/Ledger réels sur PostgreSQL temporaire. Les groupes initiaux sont synthétiques ; cela ne simule pas l'écoulement d'un calendrier futur créé aujourd'hui.

Les essais couvrent mode manuel implicite, cycle incomplet refusé, permissions/MFA/pays, configuration automatique explicite, refus de la route manuelle dans ce mode, déploiement automatique désactivé, acteur révoqué, concurrence de deux processors et de deux requêtes manuelles, rejeu stable, audit unique et deux notifications uniques. Les tours et toutes les écritures Ledger sont comparés avant/après. Les migrations sont rejouées et l'alignement Prisma global vérifié dans l'environnement isolé.

Les tests Control vérifient transport privé, validation, absence de succès fabriqué et refus de dossier substitué. Le build ne vaut pas test navigateur interactif. Aucun aperçu, simulateur, livraison push réelle ou fournisseur externe n'est qualifié par ce lot. L'[annulation après remboursement intégral et l'archivage](tontine-cancellation-archive-v1.md) disposent désormais de leur parcours distinct : cela ne déclare pas toute la Tontine terminée.

## Complément : cycle réduit après remboursement partiel

La clôture réutilise le vérificateur de distribution réduite et le vérificateur de remboursement payé. Elle exige la correspondance entre brut historique, principal remboursé et brut réduit, le vote unanime du replan exécuté, les consentements de remboursement liés aux règlements, leurs empreintes et leur contexte, ainsi qu'une réserve de remboursement soldée. Une simple instruction approuvée ou une réserve constituée ne suffit pas.

Le consentement de remboursement peut rester historiquement APPROVED alors que son règlement unique est PAID. Seuls les identifiants des consentements ainsi vérifiés sont exclus de la liste des décisions en attente. Aucun statut historique n'est réécrit pour rendre la clôture possible ; les autres décisions approuvées restent bloquantes.

Le scénario PostgreSQL prépare dès l'origine deux tours déjà échus : les cotisations historiques du premier sont postées directement par la fixture via Ledger ; remboursement partiel, consentements et versement réduit passent par HTTP. Les cotisations et le versement du dernier tour passent ensuite par HTTP, avant deux demandes concurrentes de clôture. Aucune date exécutée n'est déplacée. Les transactions/écritures, cotisations et tours sont comparés avant/après la clôture.

Les tests unitaires de combinaison utilisent des doubles transactionnels pour les refus : principal incohérent, brut historique modifié, absence d'unanimité, remboursement seulement réservé, réserve résiduelle et instruction supplémentaire non résolue. Ils complètent le parcours réel, sans prétendre remplacer sa vérification financière.
