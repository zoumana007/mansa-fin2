# Tontine — distribution standard via HTTP authentifié

Le test opt-in de reconstruction PostgreSQL inclut désormais un scénario HTTP utilisant AppModule, les contrôleurs, les guards JWT/session/MFA/permissions, ValidationPipe, Prisma, Ledger et notifications réels. Aucun service métier ni guard n'est remplacé par un double.

## Scénario

Une fixture privée fournit une tontine active à deux membres, leurs wallets/KYC, un pricing gouverné et deux cotisations réellement comptabilisées dans le Ledger de test. Le bénéficiaire utilise le chemin individuel historique, pas les parts partagées. La préparation, les revues conformité/fraude, le règlement et les reçus sont ensuite appelés par HTTP.

Le test vérifie :

- absence de token, session sans MFA, droits absents ou révoqués : refus sans paiement ;
- préparation réservée au créateur et reviewers indépendants ;
- refus d'une revue fraude prématurée et d'un champ montant injecté ;
- fonds inchangés après préparation et revues ;
- configuration désactivée : refus de règlement, aucune écriture de distribution ;
- règlement de 20 000 XOF, net 19 560, frais 300, commission 100, taxe 40 ;
- rejeu HTTP : même transaction, une seule distribution, un document et une notification ;
- reçu privé inaccessible au second membre non bénéficiaire et à un étranger ;
- PDF binaire valide, attachment, nosniff et consultation privée/no-store ;
- révocation de session : le token précédemment valide est refusé.

Les assertions sont liées à la référence du dossier de ce scénario, pour ne pas compter les opérations du test Ledger précédent.

## Environnement

Les secrets JWT/HMAC sont générés en mémoire et ne sont pas enregistrés. Le serveur de test écoute uniquement sur loopback, sur un port choisi automatiquement ; il est fermé après le test, sans lancer d'aperçu, de simulateur ou de serveur utilisateur. PostgreSQL est créé et supprimé par le harness existant, sans utilisation de DATABASE_URL utilisateur.

Le scénario est compilé avec `tsconfig.pilot.json` pour conserver les métadonnées de dépendances et de DTO NestJS. Avec une installation `--ignore-scripts`, Argon2 doit disposer d'un binaire natif ; au besoin exécuter `pnpm --filter @mansa/api-gateway rebuild argon2`. Un précontrôle échoue avant la reconstruction SQL si ce prérequis manque. Les règles allowBuilds du dépôt ne sont pas élargies.

## Limites

Ce premier scénario concerne le **versement standard**. Il est maintenant complété par le [parcours HTTP réduit après remboursement](tontine-http-reduced-distribution-v1.md). Les workflows de succession/remplacement restent distincts. Les sessions MFA et la configuration initiale sont préprovisionnées dans la fixture : cela ne teste pas l'inscription, le mot de passe ou l'enrôlement MFA. Aucun fournisseur externe, fonds réel, stockage documentaire distant, écran mobile ou déploiement n'est utilisé.

Un avertissement pg sur les requêtes parallèles au sein d'un client transactionnel a été observé ; il n'est pas masqué et devra être traité avant une migration vers pg 9. La version actuelle reste inchangée.

Aucun écran, cahier des charges officiel ou code métier de production n'est modifié dans ce lot.
