# Annulation remboursée et archivage Tontine

## Conditions validées

L'annulation finale est manuelle dans Mansa Control. Le vote unanime existant reste obligatoire et conduit d'abord à CANCEL_PENDING. L'opérateur ne remplace ni ce vote ni le parcours de remboursement : il peut passer à CANCELLED seulement après remboursement de 100 % du principal confirmé, vérifié par les services de règlement existants. Aucun frais ou taxe supplémentaire n'est remboursé par cette transition.

Un tour reçu, un versement ou engagement de distribution, une cotisation en cours de paiement, une réserve non soldée, un solde de collecte non nul ou un dossier non résolu bloque la finalisation. Le calendrier futur non commencé n'est pas supprimé ; les paiements restent interdits par le statut du groupe. Aucun prêt, abandon de dette ou transfert de bénéficiaire n'est créé.

L'archivage manuel accepte uniquement COMPLETED ou CANCELLED avec audit de la transition source et relecture des preuves financières/dossiers. Il ne supprime ni compte, ni membre, ni date, ni tour, ni cotisation, ni décision, ni reçu. L'historique demeure accessible selon ses autorisations existantes.

## API et permissions

- GET/POST `/v1/tontines/:reference/cancellation` : contexte pays/environnement ; POST impose un motif.
- GET/POST `/v1/tontines/:reference/archive` : même contrat.
- Permissions critiques distinctes : `tontine.cancellation.execute`, `tontine.archive.execute`. La migration les enregistre sans les attribuer à un rôle.
- Authentification, MFA, contexte et rôle GLOBAL actif/non expiré/non révoqué revérifiés ; réponses `private, no-store`.

Les deux opérations utilisent une transaction sérialisable : revendication du statut, audit attribué et notifications privées atomiques. Les réessais reprennent uniquement les conflits de sérialisation. Une répétition sur le même état terminal relit l'audit existant et restitue son horodatage, sans nouvelle notification ou écriture financière. Une nouvelle anomalie peut bloquer cette relecture ; aucun paiement n'est inféré.

Les vérifications de réserve/collecte, dossiers et consentements de remboursement sont partagées avec la clôture naturelle. Les consentements historiquement APPROVED ne sont reconnus comme consommés qu'avec leur règlement PAID, leur vote unanime et leurs preuves liées. Aucun statut historique n'est réécrit pour débloquer l'opération.

## Mansa Control

Le panneau de clôture existant est réutilisé avec trois variantes explicitement autorisées : clôture naturelle, annulation remboursée et archivage. Les deux nouvelles variantes sont manuelles uniquement et ne proposent pas de configuration automatique. Navigation et rendu suivent les permissions dédiées.

Les protections React existantes sont conservées : champs étiquetés, confirmation et motif, contexte invalidé après modification, portée session/API/type d'action, verrou anti-double-clic, relecture après mutation et retrait des actions en cas de résultat incertain. Aucun dossier n'est persisté dans le navigateur. Aucun écran Mansa Client n'est redessiné.

## Qualification

Le scénario HTTP/PostgreSQL crée une fixture initiale ACTIVE avec deux membres et deux tours. Les cotisations sont réglées par HTTP, puis le vote d'annulation est proposé et approuvé par les deux membres via HTTP. Chaque remboursement intégral de principal utilise les revues indépendantes, consentements unanimes et véritables écritures de règlement internes dans la base temporaire.

Le test refuse la finalisation avant vote, avant remboursements et après remboursement d'un seul membre. Il vérifie ensuite droits/MFA/pays, demandes concurrentes d'annulation puis d'archivage, audit unique et invariance des transactions/écritures, tours et cotisations pendant les transitions terminales. Il refuse également l'annulation d'un groupe avec tour payé, archive un cycle partagé COMPLETED et relit son reçu privé après archivage.

Les tests unitaires complètent ces preuves pour non-unanimité, bénéfice antérieur, engagement de distribution, décision en attente, groupe non terminal et opérateur non autorisé. Les tests Control vérifient séparation des permissions, contrat HTTP et refus de configuration automatique sur les variantes terminales.

Il ne s'agit pas d'une certification de tous rails, types de tontine ou règles juridiques pays. Les comptes/KYC sont des fixtures ; les interfaces ne sont pas qualifiées par un navigateur interactif ou un appareil. Aucun simulateur, déploiement, transfert réel ou migration de base utilisateur n'a été lancé.

## Complément de qualification sécurité

La matrice HTTP couvre les lectures et commandes d'annulation/archivage : absence
de session, utilisateur étranger sans permission, permission de l'autre opération,
attribution révoquée, expirée ou pas encore effective, portée SELF au lieu de GLOBAL,
pays/environnement incompatibles, rôle archivé, utilisateur suspendu et session
révoquée. Le même jeton est réutilisé après restriction pour vérifier la relecture
des droits. Ces refus ne créent ni transition, ni audit métier de finalisation,
ni notification ; les contrôles Ledger et historiques existants restent appliqués.

Les commandes refusent aussi une assurance PASSWORD, un motif vide/trop long et
les champs inattendus `amount`/`mode`. Les lectures refusent un dossier inexistant
ou un contexte incompatible. La migration des deux permissions critiques est
rejouée deux fois sur PostgreSQL isolé, sans attribution automatique à un rôle.

Après archivage du groupe annulé, chacun des deux bénéficiaires récupère son reçu
de remboursement JSON et un véritable PDF (`%PDF-`, type `application/pdf`, réponse
`private, no-store`). Le co-membre et un tiers ne peuvent consulter ni le reçu
JSON ni son PDF. Le reçu de distribution du groupe terminé/archivé reste lui aussi
inaccessible au tiers. Ce périmètre ne vaut pas pentest exhaustif de toutes les
routes Tontine ni qualification du téléchargement sur appareil.
