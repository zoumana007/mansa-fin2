# 91A — Épargne MANSA : positionnement dans Finances, séparation Ledger / Points et contrats transverses

> Statut : `SPECIFIED / DOCUMENTED`.
>
> Ce document est un **complément normatif** de `91-epargne-avancee-objectifs-coffres-automatisations-mansa.md`. Il ne crée ni second moteur d’épargne, ni second Ledger, ni second modèle de coffre. Il fixe les règles de placement produit, de navigation, de séparation avec MANSA+ / Points, d’automatisation consentie, d’états financiers, de réconciliation et d’administration qui doivent être appliquées par toutes les surfaces.

## 1. Placement dans les cinq espaces Client

La navigation Client de référence reste :

```text
Accueil · Virements · Finances (Crédit & Projets) · Mansa+ · Services
```

L’épargne monétaire appartient canoniquement à :

```text
Finances > Épargne
```

`Finances` est la destination de gestion. `Accueil` peut exposer des résumés et deep links. `Mansa+` peut exposer une récompense liée à une campagne d’épargne, mais ne devient jamais la surface de gestion de l’argent épargné. `Services` ne doit pas héberger le compte d’épargne principal. `Crédit` peut exploiter certaines données d’épargne uniquement lorsque le droit, la politique de risque et le consentement l’autorisent.

## 2. Distinction obligatoire entre argent et Points

Trois concepts qui peuvent paraître proches visuellement restent juridiquement, comptablement et techniquement distincts :

```text
Finance > Épargne monétaire
MANSA+ > Pocket de Points / Miles
Dons > Arrondi solidaire
```

Aucune UI, copy, API ou règle d’automatisation ne doit les fusionner.

### 2.1 Épargne monétaire

Représente de l’argent réel, détenu/protégé/placé selon l’architecture financière et les partenaires applicables. Les mouvements passent par Ledger, états transactionnels, réconciliation et contrôles financiers.

### 2.2 Pocket de Points / Miles

Représente une mécanique de fidélité. Les unités de récompense sont gouvernées par le moteur Loyalty/Rewards et son propre ledger ou sous-ledger de fidélité. Elles ne doivent pas être présentées comme un dépôt bancaire ou une épargne monétaire.

### 2.3 Promotion liée à l’épargne

Une campagne peut attribuer des Points lorsque l’utilisateur respecte des conditions d’épargne. Dans ce cas :

```text
mouvement monétaire -> vérité Ledger
éligibilité campagne -> Reward Rule
attribution Points -> Points Ledger
```

Le rendement financier éventuel et les Points promotionnels sont deux écritures distinctes, deux règles distinctes et deux explications utilisateur distinctes.

## 3. Taxonomie produit

Les types conceptuels minimaux sont :

```text
SAVINGS_GOAL
SAVINGS_POCKET
EMERGENCY_FUND
LOCKED_SAVINGS
PARTNER_SAVINGS_PRODUCT
```

Ils complètent les catégories métier déjà décrites dans le document 91. Ils ne supposent pas qu’ils sont tous disponibles au lancement ni dans tous les pays.

- `SAVINGS_GOAL` : objectif avec montant cible éventuel.
- `SAVINGS_POCKET` : poche monétaire flexible sans objectif obligatoire.
- `EMERGENCY_FUND` : objectif de précaution avec recommandations non contraignantes.
- `LOCKED_SAVINGS` : blocage/préavis uniquement si le cadre contractuel et réglementaire le permet.
- `PARTNER_SAVINGS_PRODUCT` : produit réellement fourni par banque, établissement de monnaie électronique ou autre partenaire autorisé selon juridiction.

## 4. Surface Finances > Épargne

La racine doit pouvoir afficher, selon capacités actives :

- total épargné par devise ;
- répartition par coffre/objectif ;
- objectifs actifs ;
- progression ;
- prochaine contribution ;
- automatismes actifs ;
- intérêts/rémunération réellement acquis si applicable ;
- Points promotionnels gagnés séparément si applicable ;
- événements récents ;
- CTA `Créer un objectif`, `Ajouter`, `Retirer`, `Gérer les règles` ;
- documents/relevés ;
- aide et conditions.

Le total affiché doit distinguer si nécessaire : `AVAILABLE`, `PENDING`, `LOCKED`, `RESTRICTED` ou autres composantes autoritatives. L’interface n’invente jamais un « solde disponible » à partir d’une simple somme locale.

## 5. Carte objectif / coffre

Une carte peut contenir :

- nom ;
- icône/image ;
- montant actuel ;
- montant cible ;
- pourcentage ;
- date cible ;
- estimation d’atteinte ;
- prochaine contribution ;
- statut ;
- règle automatique active ;
- éventuel badge produit partenaire ;
- CTA contextuel.

La progression peut être animée de manière sobre après synchronisation, mais l’animation ne doit jamais faire croire à un montant non confirmé.

## 6. Création d’un objectif

Parcours recommandé :

```text
Choisir type/catégorie
-> nom et visuel
-> montant cible facultatif
-> date cible facultative
-> contribution initiale facultative
-> automatisation facultative
-> source des fonds
-> récapitulatif
-> consentement/confirmation
-> création
```

L’utilisateur peut créer un objectif sans activer d’automatisation si le produit le permet.

## 7. Automatisations d’épargne

Automatismes possibles selon pays/compte :

- montant fixe périodique ;
- pourcentage d’un revenu entrant ;
- règle « save when paid » ;
- arrondi après dépense ;
- transfert de l’excédent au-dessus d’un seuil ;
- règle liée à une date ;
- répartition entre plusieurs objectifs ;
- contribution issue de ventes/revenus professionnels pour une organisation autorisée.

Toute automatisation est `opt-in`. Le système conserve :

- auteur du consentement ;
- date/heure ;
- version de la règle ;
- source des fonds ;
- destination ;
- fréquence ;
- limites ;
- seuil de sécurité ;
- date d’effet ;
- pause/désactivation ;
- historique des modifications.

Une suggestion Jini ou une recommandation UI n’est jamais une autorisation de déplacer des fonds.

## 8. Destination explicite de l’arrondi

L’arrondi est un mécanisme partagé mais sa destination doit être explicitement typée :

```text
SAVINGS
DONATION
REWARDS
```

Le consentement à `SAVINGS` ne vaut jamais consentement à `DONATION` ou `REWARDS`. Un changement de destination exige une nouvelle action utilisateur explicite et une trace de consentement.

Exemple :

```text
Paiement 2 750 FCFA
Arrondi 250 FCFA
Destination SAVINGS -> Objectif Urgence
```

L’écriture de 250 FCFA est un mouvement monétaire réel. Si une campagne attribue aussi des Points, cette attribution est un événement Loyalty séparé.

## 9. Protection du solde courant

L’utilisateur peut définir ou recevoir par policy un seuil de sécurité compatible avec le document 91 :

```text
ne pas exécuter l’automatisation si disponible_after < protected_floor
```

Le calcul utilise le solde disponible autoritatif, après fonds réservés, holds, transactions en cours et limites applicables. Une automatisation d’épargne ne doit jamais créer un découvert artificiel ni provoquer volontairement l’échec d’un paiement prioritaire déjà autorisé.

## 10. États transactionnels

Les mouvements d’alimentation/retrait utilisent au minimum des états financiers compatibles avec le moteur transactionnel :

```text
PENDING
PROCESSING
COMPLETED
FAILED
REVERSED
UNKNOWN
```

`UNKNOWN` signifie que MANSA ne peut pas confirmer l’état final à cet instant. Dans cet état :

- aucun nouveau débit aveugle n’est lancé ;
- la même intention utilise sa clé d’idempotence ;
- une vérification provider/reconciliation est déclenchée ;
- l’UI indique qu’une vérification est en cours ;
- le résultat final est communiqué après résolution.

Un timeout réseau n’est jamais assimilé automatiquement à un échec financier.

## 11. Idempotence et double-entry

Toute mutation monétaire possède une `idempotencyKey` et une référence métier stable. Lorsqu’un mouvement touche des comptes internes au Ledger, la comptabilisation suit le modèle double-entry applicable.

Exemple conceptuel d’un transfert wallet -> coffre :

```text
Debit  Wallet disponible
Credit Compte/coffre d’épargne correspondant
```

Les projections UX ne remplacent jamais les écritures autoritatives. Un retry client avec la même intention ne crée pas une deuxième contribution.

## 12. Alimentation par fournisseur externe

Si l’épargne est alimentée par banque, Mobile Money, carte ou partenaire externe :

```text
intent -> provider request -> pending/processing -> provider evidence
-> ledger posting -> reconciliation -> final state
```

Les adapters provider déclarent leurs capacités, identifiants, timeout policy, callbacks/webhooks, statuts mappés et règles de réconciliation. Aucun provider n’est codé dans l’UX comme vérité universelle.

## 13. Réconciliation

Chaque produit partenaire définit :

- source de vérité externe ;
- identifiant de transaction ;
- identifiant de compte/produit ;
- fréquence des fichiers/API de rapprochement ;
- cut-off ;
- tolérance ;
- processus de break ;
- correction/reversal ;
- SLA ;
- escalade.

Les écarts sont représentés par un objet de type `ReconciliationBreak` ou modèle canonique équivalent, jamais corrigés par modification manuelle silencieuse du solde affiché.

## 14. Retrait

Le retrait peut être instantané, différé, soumis à préavis ou impossible avant échéance uniquement si les règles du produit le prévoient. Avant confirmation, afficher :

- montant retiré ;
- montant restant ;
- destination ;
- délai ;
- éventuels frais autorisés ;
- éventuelle perte d’un avantage ;
- conséquence sur l’objectif ;
- statut de blocage ;
- conditions contractuelles pertinentes.

Le retrait partiel et total sont différenciés. Une fermeture d’objectif ne supprime jamais l’historique financier.

## 15. Produit rémunéré vs produit non rémunéré

Un produit non rémunéré n’affiche :

- aucun APY/APR fictif ;
- aucune courbe de rendement future présentée comme acquise ;
- aucune « garantie » non contractuelle ;
- aucune promesse de dépôt protégé si le statut juridique ne le permet pas.

Un produit rémunéré fourni par un partenaire autorisé précise :

- fournisseur ;
- nature du produit ;
- devise ;
- méthode de calcul ;
- taux/version ;
- période d’effet ;
- conditions ;
- fiscalité/retention éventuelle lorsque connue et applicable ;
- risques ;
- règles de retrait ;
- documentation contractuelle.

## 16. InterestAccrual et RewardAccrual

Si intérêt réel :

```text
InterestAccrual -> posting financier -> Ledger
```

Si bonus de fidélité :

```text
RewardAccrual -> Points/Miles Ledger
```

Un écran peut présenter les deux mais avec libellés, unités, source et historique distincts.

## 17. Accueil

`Accueil` peut montrer :

- progression d’un objectif favori ;
- prochaine contribution ;
- alerte objectif atteint ;
- total épargné résumé ;
- suggestion facultative.

Toute action de gestion profonde renvoie vers `Finances > Épargne` en conservant le contexte. Le widget Accueil ne devient pas une implémentation parallèle.

## 18. Statistiques de dépenses

Un transfert de son wallet vers son propre coffre n’est normalement pas classé comme consommation/dépense externe. Le moteur analytics doit le classifier comme transfert interne/épargne, sauf modèle financier différent explicitement défini.

Les retraits du coffre vers wallet ne doivent pas artificiellement apparaître comme « revenu » utilisateur. Les vues budget et cashflow distinguent :

```text
spending
income
internal_transfer
saving_contribution
saving_withdrawal
interest_income
reward
```

## 19. Crédit

`Crédit` ne peut utiliser l’épargne pour scoring/éligibilité que si :

- la base juridique le permet ;
- la finalité est documentée ;
- le consentement ou autre base valide est respecté ;
- les modèles de risque sont gouvernés ;
- l’utilisateur reçoit les informations requises ;
- aucun produit interdit n’est déduit arbitrairement d’un simple objectif d’épargne.

Une épargne ne doit jamais être bloquée comme garantie sans contrat explicite et capacité produit correspondante.

## 20. MANSA+

MANSA+ peut afficher :

- campagne `épargnez X -> gagnez Y Points` ;
- bonus plan ;
- défi volontaire ;
- récompense de régularité si autorisée.

MANSA+ ne déplace pas directement l’argent. Le CTA renvoie vers `Finances > Épargne` ou vers une activation de campagne clairement séparée. L’éligibilité du reward repose sur des événements confirmés, pas sur l’ouverture d’un écran.

## 21. Services

`Services` peut exposer un service externe relié à l’épargne (ex. produit institutionnel/éducation) mais ne remplace pas la destination canonique de gestion du solde épargne Client. Si un partenaire possède un portail contractuel distinct, le deep link et les responsabilités sont affichés explicitement.

## 22. Jini

Jini peut :

- expliquer ;
- simuler ;
- proposer un montant ;
- comparer des scénarios ;
- préparer la configuration d’une règle ;
- rappeler un objectif ;
- expliquer un échec.

Jini ne peut pas, sur simple conversation :

- activer un débit récurrent sans consentement ;
- déplacer de l’argent sans authentification/policy ;
- modifier une échéance contractuelle ;
- promettre un rendement ;
- masquer un frais ou un risque.

## 23. MANSA Control

Control administre, selon permissions :

- pays ;
- legal entity ;
- devise ;
- type de produit ;
- provider ;
- minimum/maximum ;
- limite de contribution ;
- fréquence ;
- règles de retrait ;
- période de lock/préavis ;
- frais/pénalités autorisés ;
- taux financiers versionnés si applicable ;
- reward rate promotionnel séparé ;
- campagnes ;
- eligibility ;
- KYC/KYB ;
- textes/disclosures ;
- documents ;
- feature flags ;
- dates début/fin ;
- seuils de risque ;
- routage provider ;
- templates de notification.

Les modifications sensibles utilisent RBAC/ABAC, maker-checker, audit et versioning. Une nouvelle version n’altère pas rétroactivement les conditions historiques d’un produit déjà souscrit sauf mécanisme contractuel valide.

## 24. Configuration versionnée

Concepts recommandés :

```text
SavingsProduct
SavingsProductVersion
SavingsRule
SavingsAutomation
SavingsPartner
```

`SavingsProductVersion` fige les paramètres applicables à une période/adhésion : taux, règles de retrait, frais, devise, fournisseur, textes, limites et références contractuelles. Les migrations sont explicites.

## 25. Événements

Événements à produire ou mapper vers le catalogue canonique :

```text
SAVINGS_GOAL_CREATED
SAVINGS_GOAL_UPDATED
SAVINGS_GOAL_PAUSED
SAVINGS_GOAL_REACHED
SAVINGS_GOAL_CLOSED
SAVINGS_CONTRIBUTION_SCHEDULED
SAVINGS_CONTRIBUTION_INITIATED
SAVINGS_CONTRIBUTION_POSTED
SAVINGS_CONTRIBUTION_FAILED
SAVINGS_CONTRIBUTION_REVERSED
SAVINGS_WITHDRAWAL_REQUESTED
SAVINGS_WITHDRAWAL_POSTED
SAVINGS_WITHDRAWAL_FAILED
SAVINGS_AUTOMATION_ENABLED
SAVINGS_AUTOMATION_PAUSED
SAVINGS_AUTOMATION_DISABLED
SAVINGS_PRODUCT_ACTIVATED
SAVINGS_PRODUCT_SUSPENDED
SAVINGS_INTEREST_POSTED
SAVINGS_REWARD_EARNED
SAVINGS_REWARD_REVERSED
```

Aucune payload analytics ne contient un secret ou une information bancaire inutile.

## 26. Notifications

Notifications possibles :

- contribution réussie ;
- contribution échouée ;
- règle mise en pause ;
- objectif 25/50/75/100 % ;
- objectif atteint ;
- retrait terminé ;
- changement contractuel important ;
- produit arrivant à échéance ;
- reward promotionnel obtenu ;
- réconciliation nécessitant information utilisateur uniquement si cela affecte réellement son opération.

Éviter la gamification culpabilisante et les relances agressives. Les rappels de contribution sont désactivables lorsque la loi/policy le permet.

## 27. Faible réseau et offline

Le client peut afficher le dernier snapshot connu avec horodatage, mais :

- ne présente pas une valeur cachée comme temps réel ;
- n’exécute pas une mutation financière sans réponse sûre du backend ;
- conserve une intention locale avec clé idempotente lorsque le design de reprise l’autorise ;
- distingue `envoyé`, `en attente de confirmation`, `confirmé` ;
- permet de revenir plus tard sans perdre l’objectif sélectionné.

## 28. UX et motion

Principes :

- progression animée après données confirmées ;
- montants lisibles avant effets visuels ;
- skeletons plutôt que faux montants ;
- transitions d’ouverture/fermeture cohérentes avec le Design System ;
- conservation du scroll/contexte ;
- reduced-motion ;
- contrastes et tailles tactiles accessibles ;
- erreurs financières sans animation ambiguë ;
- confirmation renforcée pour action à conséquence réelle selon policy.

## 29. Modèles conceptuels

Réutiliser les modèles existants ; les noms suivants servent de concepts, pas d’instruction de duplication :

`SavingsAccount`, `SavingsGoal`, `SavingsPocket`, `SavingsRule`, `SavingsContribution`, `SavingsWithdrawal`, `SavingsAutomation`, `SavingsProduct`, `SavingsProductVersion`, `SavingsPartner`, `InterestAccrual`, `RewardAccrual`, `LedgerEntry`, `ReconciliationBreak`, `AuditLog`.

Avant création d’une nouvelle table, vérifier l’autorité des modèles Wallet/Ledger/Goal/Automation déjà présents.

## 30. Critères d’acceptation

1. L’épargne Client est gérée dans `Finances > Épargne`.
2. Accueil peut afficher un widget mais le deep link ouvre Finances.
3. Pocket de Points MANSA+ n’est jamais présenté comme épargne monétaire.
4. Cash Ledger et Points Ledger restent distincts.
5. Création d’objectif sans automatisation fonctionne si le produit le permet.
6. Contribution ponctuelle est idempotente.
7. Contribution récurrente exige un consentement enregistré.
8. Une règle peut être mise en pause et reprise.
9. Fonds insuffisants n’entraînent pas de découvert ni de retry aveugle.
10. `UNKNOWN` déclenche vérification/réconciliation sans second débit.
11. Retrait partiel et total respectent le contrat.
12. Objectif atteint conserve tout l’historique.
13. Arrondi `SAVINGS` est opt-in.
14. Consentement d’arrondi `SAVINGS` ne vaut pas pour `DONATION` ou `REWARDS`.
15. Un produit non rémunéré n’affiche aucun rendement.
16. Un produit rémunéré utilise un taux versionné réellement fourni.
17. Intérêt financier et reward Points sont comptabilisés séparément.
18. Transfert vers son propre coffre n’est pas classé comme dépense externe.
19. Retrait vers wallet n’est pas classé comme revenu externe.
20. Pays/produit/provider indisponible est masqué ou expliqué sans impasse.
21. Changement sensible Control passe par maker-checker/audit.
22. Faible réseau ne transforme pas un timeout en échec définitif.
23. Double tap/retry ne crée pas deux contributions.
24. Reconciliation break ne modifie jamais silencieusement un solde.
25. Épargne bloquée n’est proposée que si juridiquement/contractuellement supportée.
26. Une fermeture de produit ne supprime pas ledger, statements ou audit.
27. Jini ne déplace aucun fonds sur simple suggestion.
28. Une campagne MANSA+ récompense uniquement des événements d’épargne confirmés.
29. Accessibilité couvre VoiceOver/TalkBack, tailles dynamiques, contraste et reduced-motion.
30. Les cinq espaces restent cohérents après activation/désactivation d’un produit d’épargne.
