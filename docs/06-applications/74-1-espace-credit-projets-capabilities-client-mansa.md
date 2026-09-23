# App Client MANSA — espace Crédit, Projets et capabilities associées

## 1. Statut

Ce document complète le cahier canonique App Client et le `MANSA Capability & Feature Control Center`. Il formalise la décision produit suivante : **Crédit & Projets est un sous-espace permanent de `Finances`, mais toutes ses capacités peuvent être activées ou désactivées depuis MANSA Control ; Projets est une fonctionnalité durable et indépendante qui peut rester disponible avec ou sans crédit actif.**

Les cinq espaces officiels de l’App Client sont :

1. `Accueil`
2. `Virements`
3. `Finances (Crédit & Projets)`
4. `Mansa+`
5. `Services`

Le label `Crédit & Projets` est le nom affiché dans `Finances`. MANSA Control peut modifier les contenus et disponibilités via le Navigation & Icon Configuration Engine, mais **l’identifiant métier interne Crédit reste stable** pour préserver routes, analytics, permissions, API et historique.

---

## 2. Crédit doit être développé même s’il est OFF au lancement

Le fait que le crédit ne soit pas commercialement disponible au lancement ne doit pas conduire à laisser le moteur non développé. Le module doit prévoir au minimum :

- aperçu ;
- simulation ;
- offres partenaires ;
- demande ;
- suivi des demandes ;
- crédits actifs ;
- contrat et documents ;
- échéancier ;
- prochaines échéances ;
- remboursement ;
- remboursement partiel/anticipé lorsque permis ;
- autopay lorsque permis ;
- retards ;
- restructuration/report lorsque le partenaire le permet ;
- coûts, taux, frais, montant total et disclosures applicables ;
- eligibility/scoring via acteur autorisé lorsque pertinent ;
- support et difficulté de remboursement ;
- historique ;
- Jini explicatif.

Aucune fonctionnalité de crédit ne doit être présentée comme disponible sans partenaire, contrat, pays et readiness juridique/compliance réels.

---

## 3. Capabilities Crédit minimales

Clés conceptuelles :

```text
creditModule
newCreditApplications
creditSimulation
creditOffers
creditServicing
creditRepayment
creditEarlyRepayment
creditAutopay
creditDocuments
creditSupport
creditComingSoonCard
```

La nomenclature technique peut évoluer mais la granularité fonctionnelle reste obligatoire.

Si `creditModule=false`, les nouveaux parcours Crédit sont masqués ou remplacés par les sous-modules autorisés. Si `newCreditApplications=false`, aucune nouvelle demande ne peut être créée, y compris par deep link/API. Si `creditServicing=true`, les crédits existants restent gérables.

---

## 4. Servicing existant obligatoire

Désactiver les nouvelles demandes ne doit jamais faire disparaître un crédit existant.

Un client ayant un crédit actif doit continuer à pouvoir accéder selon son contrat et la réglementation applicable à :

- contrat ;
- échéancier ;
- solde restant ;
- prochaines échéances ;
- remboursements ;
- reçus ;
- documents ;
- historique ;
- support ;
- réclamation/litige ;
- informations réglementaires nécessaires.

Règle type :

```text
newCreditApplications = false
creditServicing = true
```

---

## 5. Projets est permanent

`Projets` n’est pas un contenu temporaire destiné à disparaître lorsque Crédit est lancé. C’est un vrai sous-module durable de l’écosystème Client.

Capabilities minimales :

```text
projects
projectCalculator
purchasePlanner
spendingCapacity
projectDeadlines
projectChecklist
projectSavingsLink
sharedProjects
jiniProject
```

Chaque capability est pilotable indépendamment depuis MANSA Control.

---

## 6. Types de projets

Catégories configurables :

- logement ;
- véhicule ;
- moto ;
- études ;
- voyage ;
- mariage ;
- business ;
- équipement ;
- urgence ;
- événement ;
- projet familial ;
- autre.

Pour chaque projet :

- titre ;
- catégorie ;
- montant cible ;
- apport actuel ;
- date cible ;
- progression ;
- priorité ;
- statut ;
- notes ;
- rappels ;
- contributions ;
- coffre/objectif lié éventuel ;
- participants éventuels ;
- historique ;
- date de réalisation/abandon/pause.

États possibles : `DRAFT`, `ACTIVE`, `PAUSED`, `COMPLETED`, `CANCELLED`, `ARCHIVED`.

---

## 7. Calculateur de projet

Entrées : coût cible, épargne actuelle, date cible, périodicité souhaitée.

Sorties : effort hebdomadaire/mensuel, durée estimée, progression et scénarios alternatifs.

Le calculateur est un outil de planification budgétaire. Il ne doit jamais être affiché comme une pré-approbation, un scoring officiel ou une garantie de crédit.

---

## 8. Planificateur d’achat

Permettre de comparer :

- acheter maintenant avec fonds disponibles ;
- attendre X mois ;
- épargner progressivement ;
- modifier le montant cible ;
- décaler la date ;
- utiliser un coffre/cagnotte autorisé ;
- consulter une solution de crédit uniquement si cette capability est réellement disponible et l’utilisateur éligible.

L’outil doit expliquer les hypothèses utilisées.

---

## 9. Capacité de dépense

Estimation indicative basée sur budget, revenus/dépenses autorisés et préférences de l’utilisateur.

Toujours afficher qu’il s’agit d’un indicateur de planification. Ne jamais utiliser une formulation de type `pré-approuvé`, `garanti` ou `vous pouvez emprunter X` sans processus réglementé réel.

---

## 10. Mes échéances / grosses dépenses futures

Calendrier permettant d’enregistrer :

- dépense prévue ;
- montant ;
- date ;
- projet associé ;
- statut ;
- rappel ;
- impact estimé sur budget/coffre.

Ce module ne crée aucune dette automatiquement.

---

## 11. Préparer mon projet

Checklist personnalisable par catégorie :

- budget ;
- étapes ;
- tâches ;
- documents ;
- échéance ;
- apport ;
- objectif/coffre ;
- rappels.

Les modèles sont versionnés et configurables par pays/catégorie dans MANSA Control.

---

## 12. Coffre lié au projet

Un projet peut créer ou lier un coffre/objectif d’épargne. La progression doit être cohérente et explicable.

Ne jamais déplacer automatiquement des fonds ou mélanger un solde réglementé/partenaire si le cadre ne le permet pas. Toute contribution financière réelle utilise les primitives ledger/paiement existantes et les confirmations applicables.

---

## 13. Projets partagés

Si les capacités espaces partagés/cagnottes/comptes joints sont disponibles, un projet peut être partagé avec famille, couple ou groupe selon permissions.

Réutiliser les primitives existantes de membres, rôles, consentement, contributions et retrait de participant ; ne pas créer un deuxième système de gouvernance parallèle.

---

## 14. Jini Projet

Exemples :

- « Je veux acheter une moto dans 8 mois » ;
- « Combien dois-je mettre de côté chaque mois ? » ;
- « Décale mon objectif de deux mois » ;
- « Pourquoi je suis en retard sur mon objectif ? ».

Jini peut expliquer, calculer et préparer un plan, mais ne peut pas ouvrir un crédit, transférer de l’argent ou créer une obligation financière silencieusement. Toute action réelle passe par les moteurs sécurisés et confirmations requis.

---

## 15. Quand Crédit est OFF

L’espace peut continuer à afficher selon configuration :

- Projets ;
- calculateur ;
- planificateur d’achat ;
- capacité de dépense ;
- échéances ;
- préparation ;
- coffres liés ;
- projets partagés ;
- Jini Projet.

Une carte `Crédit bientôt disponible` peut être affichée uniquement si `creditComingSoonCard=true`. Elle doit être administrable et ne jamais annoncer une date, un taux ou un partenaire non confirmé.

---

## 16. Quand Crédit est ON

Structure possible, configurable :

```text
Aperçu | Projets | Simuler | Offres | Mes demandes | Mes crédits
```

Projets reste visible si `projects=true`.

Un projet peut proposer : continuer à épargner ; utiliser un coffre/cagnotte autorisé ; consulter des solutions de crédit réellement disponibles.

---

## 17. Backend et sécurité

Les checks de capabilities sont obligatoires côté serveur pour toute nouvelle opération. Contrôler notamment :

- capability effective ;
- pays ;
- partenaire ;
- legal/compliance readiness ;
- KYC ;
- éligibilité ;
- pricing/terms ;
- version de config ;
- idempotence ;
- permissions ;
- maintenance ;
- servicing vs new application.

Les deep links et anciennes versions d’app ne contournent jamais ces contrôles.

---

## 18. MANSA Control

L’Admin autorisé doit pouvoir :

- activer/désactiver chaque capability ;
- cibler pays, segment, plan, KYC, partenaire, campagne, environnement et version d’app ;
- changer label/icône/ordre via le Navigation Engine ;
- planifier activation/désactivation ;
- preview ;
- simuler un profil utilisateur ;
- publier avec maker-checker selon criticité ;
- rollback prospectif ;
- voir pourquoi une capability est effective ON/OFF ;
- consulter propagation et audit.

Le Support peut expliquer un blocage sans modifier les règles si son rôle ne l’autorise pas.

---

## 19. États UX

Prévoir : `loading`, `empty`, `offline`, `disabled`, `maintenance`, `notEligible`, `partnerUnavailable`, `legalUnavailable`, `upgradeRequired`, `error`, `success`, `servicingOnly`.

Si une sous-fonction est masquée, la navigation se recompose sans trou visuel.

---

## 20. Analytics

Les IDs techniques restent stables même après renommage. Événements utiles : création projet, modification, contribution, completion, calculateur utilisé, simulation crédit ouverte, demande démarrée/abandonnée, servicing ouvert, capability denied et version de config.

Ne jamais utiliser le label affiché comme clé analytique primaire.

---

## 21. Tests d’acceptation

Couvrir :

- Crédit OFF + Projets ON ;
- Crédit ON + Projets ON ;
- Crédit ON + Projets OFF ;
- nouvelles demandes OFF + servicing ON ;
- partenaire indisponible ;
- legal readiness false ;
- pays non éligible ;
- client avec crédit existant ;
- ancienne app ;
- deep link direct ;
- API directe ;
- renommage onglet ;
- changement icône ;
- reordering ;
- coming soon ON/OFF ;
- projet lié à coffre ;
- projet partagé ;
- Jini Projet ;
- calculateur ;
- capacité de dépense ;
- désactivation/réactivation ;
- aucun contrat/échéancier existant ne disparaît ;
- analytics restent liés aux IDs stables.

---

## 22. Documents reliés

- `docs/06-applications/74-application-client-mansa-compte-onboarding-kyc-wallet-paiements-transferts-cartes-epargne-securite-support-jini-administration-centralisee.md` ;
- `docs/03-plateforme-transverse/112-capability-feature-control-center-mansa.md` ;
- `docs/03-plateforme-transverse/111-navigation-icon-configuration-engine-mansa.md` ;
- `docs/06-applications/69-gouvernance-parametres-globaux-moteur-configuration-mansa.md` ;
- documents Crédit, Pricing, Legal/Compliance, Entitlements, Jini et Coffres/Goals existants.

Ce document ne remplace pas les moteurs spécialisés : il fixe l’UX et la gouvernance Client officielle de l’espace Crédit/Projets.
