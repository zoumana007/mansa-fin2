# CODEX START HERE — reprise immédiate du développement Mansa

Date de référence : 2026-08-10.

Ce fichier est un handoff opérationnel. Il ne remplace pas les cahiers des charges présents dans `docs/`.

## 1. Branche de travail

Le code applicatif déjà commencé se trouve sur `dev`.

État vérifié avant ce handoff :

- `dev` et `main` ont divergé ;
- `dev` contient le socle de code et des tests déjà écrits ;
- `main` contient une quantité importante de documentation ajoutée après le démarrage du code ;
- comparaison observée : `dev` est 39 commits devant et 95 commits derrière `main`.

Ne pas repartir de zéro et ne pas écraser `dev` avec `main`.

### Action préalable obligatoire

Avant un nouveau lot fonctionnel important :

1. récupérer `origin/main` et `origin/dev` ;
2. intégrer proprement les changements documentaires de `main` dans `dev` ;
3. préserver tout le code existant sur `dev` ;
4. résoudre les conflits fichier par fichier, sans supprimer un module fonctionnel valide ;
5. exécuter les validations du dépôt après synchronisation.

## 2. Socle déjà présent sur `dev`

Le dépôt contient déjà notamment :

- monorepo PNPM/Turborepo ;
- NestJS API Gateway ;
- Prisma/PostgreSQL et migrations ;
- authentification ;
- sessions et tokens ;
- RBAC et gardes de permissions ;
- KYC de base ;
- profils ;
- Ledger en partie double ;
- Wallet ;
- transferts Mansa internes ;
- paiements internes ;
- notifications internes ;
- Cash Network Agent en développement avancé ;
- migrations Agent, caisse, dépôts, autorisations de retrait, retraits et règles de frais ;
- Admin Web minimal sécurisé ;
- applications mobiles Client, Commerce et Agent avec socles/navigation ;
- tests unitaires, tests de politiques, tests de migrations et pilote PostgreSQL ;
- CI ;
- politique de sécurité ;
- Semgrep, Snyk, GitGuardian et ZAP configurés dans le workflow sécurité sous réserve des secrets/variables GitHub nécessaires.

Ne pas recréer ces briques sous un autre nom sans audit préalable.

## 3. P0-ROADMAP est partiellement obsolète

`P0-ROADMAP.md` a été écrit avant plusieurs lots Agent déjà présents dans le code. Ne pas considérer automatiquement les lignes `Absent` de ce document comme l'état actuel du dépôt.

Toujours vérifier le code, les migrations et les tests avant de conclure qu'un module manque.

## 4. Priorités de développement immédiates

### Priorité 0 — stabilisation et synchronisation

- intégrer la documentation récente de `main` dans `dev` sans écraser le code ;
- lancer `pnpm install --frozen-lockfile` ;
- lancer `pnpm check` ;
- lancer `pnpm build` ;
- lancer le pilote PostgreSQL si l'environnement est disponible ;
- corriger toute régression causée par la synchronisation ;
- ne pas supprimer/désactiver un test uniquement pour rendre la CI verte.

### Priorité 1 — terminer et valider Cash Network Agent

Le code Agent existe déjà. Faire un audit avant tout ajout.

Vérifier complètement :

- activation/suspension Agent ;
- float distinct du wallet personnel ;
- caisse Agent ;
- dépôt cash ;
- retrait cash ;
- autorisation client pour retrait ;
- frais configurables ;
- commissions Agent ;
- idempotence ;
- écritures Ledger atomiques ;
- audit ;
- notifications ;
- limites/plafonds ;
- tests de concurrence ;
- tests d'autorisation négatifs ;
- fonctionnement offline : aucune opération financière non sûre ne doit être validée hors ligne.

Compléter uniquement les écarts réels trouvés.

### Priorité 2 — QR paiement et identification commerçant

Le socle de paiement existe, mais le produit doit disposer d'un module QR complet :

- QR dynamique ;
- QR statique commerçant si autorisé ;
- référence de transaction unique ;
- montant ;
- expiration ;
- signature/intégrité ;
- anti-replay ;
- validation côté serveur ;
- idempotence ;
- identification du commerçant ;
- reçu et notification ;
- parcours Client et Commerce ;
- tests positifs/négatifs.

### Priorité 3 — moteur frais, commissions et tarification

Ne jamais coder les taux en dur.

Implémenter/compléter :

- règles versionnées ;
- pays/devise/canal/type d'opération ;
- partage Mansa/Agent/partenaire/État lorsque pertinent ;
- dates d'effet ;
- plafonds/minimums ;
- simulation avant application ;
- écritures Ledger séparées ;
- historique immuable ;
- tests de régression.

### Priorité 4 — applications mobiles réelles

Les applications mobiles contiennent encore des écrans de socle/placeholder.

Ordre conseillé :

1. Client Mobile ;
2. Commerce Mobile ;
3. Agent Mobile ;
4. TPE Android ;
5. Admin Lite ;
6. Annuaire/Hub selon architecture finale.

Remplacer progressivement les placeholders par les vrais parcours sans refaire la navigation de zéro.

Pour Client : accueil, authentification, KYC, solde, wallet, transfert, QR, paiement, cartes, historique, reçus, budgets/coffres, notifications et profil.

Pour Commerce : onboarding/KYB, tableau de bord, encaissement, QR, catalogue, stock, commandes, factures/reçus, employés, caisse, analytics, fidélité et paramètres.

### Priorité 5 — Admin Web opérationnel

Le shell sécurisé existe mais les consoles métier sont encore à construire.

Ajouter progressivement :

- utilisateurs/KYC/KYB ;
- comptes et wallets ;
- transactions/Ledger ;
- Agents ;
- Commerces ;
- fraude/risque ;
- litiges/support ;
- cartes ;
- paiements ;
- frais/commissions ;
- configuration/feature flags ;
- audit ;
- module État ;
- flotte des équipements ;
- supervision.

Les actions sensibles doivent avoir RBAC, MFA/step-up lorsque prévu, justification et audit.

### Priorité 6 — cartes et paiements externes

Construire les abstractions sans inventer de partenaire :

- carte physique/virtuelle ;
- tokenisation ;
- gel/dégel ;
- plafonds ;
- carte jetable/temporaire si prévue ;
- acquisition EMV/NFC ;
- Mobile Money ;
- webhooks ;
- settlement/rapprochement ;
- adaptateurs fournisseurs en mode mock/sandbox tant que les accès réels ne sont pas fournis.

Aucun PAN, PIN, CVV, clé privée ou secret de production ne doit entrer dans Git.

### Priorité 7 — Support, litiges, fraude et conformité opérationnelle

La documentation existe largement ; le code opérationnel reste à construire/compléter :

- dossiers support ;
- réclamations ;
- litiges ;
- remboursements/reversals ;
- fraude/risk engine ;
- AML/CFT ;
- sanctions/PPE ;
- journaux et preuves ;
- workflows de revue.

### Priorité 8 — module État

Implémenter par sous-domaines isolés derrière permissions et feature flags :

- amendes ;
- taxes ;
- paiements administratifs ;
- bourses ;
- cartes étudiantes/multiservices ;
- transports ;
- péages ;
- RFID/ANPR ;
- espèces/rendu de monnaie ;
- bornes multi-constructeurs ;
- contrôle d'accès et mobilité ;
- anti-corruption et rapprochement.

Ne pas coupler le cœur financier à une marque de borne ou de matériel.

### Priorité 9 — Hub/Annuaire, Jini et fonctions avancées

Après stabilisation du cœur :

- Hub/Annuaire ;
- marketplace/réservations ;
- mini-sites ;
- fidélité/promotions ;
- publicité/sponsoring ;
- plateforme développeur ;
- Jini assistant ;
- Jini Voice comme module indépendant ;
- analytics avancés ;
- fonctions IA.

## 5. Sécurité obligatoire pour chaque lot

Avant de déclarer un lot terminé :

- `pnpm check` ;
- `pnpm build` ;
- tests unitaires ;
- tests d'intégration pertinents ;
- tests négatifs d'autorisation ;
- vérification multi-tenant ;
- Semgrep ;
- Snyk lorsque `SNYK_TOKEN` est configuré ;
- GitGuardian lorsque `GITGUARDIAN_API_KEY` est configuré ;
- `/ultrareview` lorsqu'il est disponible ;
- OWASP ZAP sur staging lorsque le lot expose/modifie une surface HTTP déployée.

Interdictions :

- ne pas désactiver une règle pour faire passer la CI ;
- ne pas supprimer un test défaillant sans comprendre la cause ;
- ne pas ignorer un finding critique/élevé sans acceptation de risque explicite ;
- ne pas mettre de secret dans Git ;
- ne pas exposer Swagger de manière non contrôlée en production ;
- ne pas faire confiance au client mobile/web pour une décision financière ou de sécurité critique.

## 6. Éléments externes qui ne doivent pas bloquer le développement

Utiliser mocks/interfaces/adaptateurs pour :

- banque partenaire ;
- Visa/Mastercard/acquéreur ;
- Mobile Money ;
- SMS/e-mail/push ;
- fournisseur KYC ;
- fournisseur carte ;
- TPE ;
- bornes de péage ;
- RFID ;
- ANPR ;
- téléphonie SIP/Twilio/opérateur ;
- HSM/KMS réels.

Les identifiants réels seront configurés hors Git ultérieurement.

## 7. Définition de « prêt pour le lot suivant »

Un lot est prêt lorsqu'il :

- fonctionne réellement ;
- n'est pas un placeholder ;
- possède ses migrations si nécessaire ;
- respecte Ledger/idempotence pour les flux financiers ;
- possède permissions et isolation ;
- possède audit ;
- possède tests ;
- passe qualité/build ;
- ne contient aucun secret ;
- est documenté ;
- peut être désactivé/configuré sans modifier le code lorsque la fonctionnalité l'exige.

## 8. Instruction de reprise à Codex

Commence par auditer l'état réel de `dev` et synchroniser proprement la documentation récente de `main`. Ensuite exécute les validations. Ne reconstruis pas ce qui existe déjà. Termine d'abord les écarts réels du Cash Network Agent, puis attaque QR + identification commerçant + moteur de tarification/commissions. Avance par petits lots testés et commitables.
