# Dons institutionnels, cagnottes utilisateur et impact — séparation canonique

> Statut : `SPECIFIED / DOCUMENTED`.
>
> Ce document complète `01-cagnottes-dons-collectes-solidaires.md`. Il introduit une séparation stricte entre les **cagnottes créées par des utilisateurs/organisations** et les **campagnes de dons institutionnelles vérifiées et publiées par MANSA**. Il ne remplace ni le ledger, ni le moteur KYC/KYB/AML, ni le pricing central, ni les règles de règlement existantes.

## 1. Principe fondamental

`Cagnotte` et `Don institutionnel` sont deux familles produit différentes.

```text
CAGNOTTE
= initiative créée par un utilisateur ou une organisation autorisée
= objectif social, familial, communautaire, scolaire, événementiel ou autre cas permis
= visibilité privée, par lien, organisationnelle ou publique selon règles

DON_INSTITUTIONNEL
= campagne portée par association, ONG, fondation, institution, partenaire ou initiative officielle approuvée
= soumission et vérification avant publication
= visible dans l’espace Dons de MANSA uniquement après validation
```

Aucune simple création de compte ne permet à une organisation de publier librement une campagne de dons auprès de tous les utilisateurs.

## 2. Sources de soumission d’un don institutionnel

Une campagne institutionnelle peut être initiée via :

- portail partenaire / association ;
- portail institutionnel MANSA ;
- formulaire MANSA Services ;
- dossier reçu par email puis créé dans le back-office par un agent habilité ;
- partenariat contractuel direct ;
- campagne officielle co-publiée avec une autorité ou organisation vérifiée.

Quel que soit le canal d’entrée, la campagne doit converger vers le même workflow de revue, audit et publication.

## 3. Organisation porteuse

`DonationOrganization` :

```text
id
legalName
displayName
organizationType
countryCode
registrationNumber?
legalStatus
kybStatus
verificationStatus
beneficialOwnersRequired?
representatives[]
publicContacts
payoutAccountRef
riskLevel
sanctionsScreeningStatus
brandAssets
website?
publicProfileStatus
createdAt
updatedAt
```

Types possibles :

```text
ASSOCIATION
NGO
FOUNDATION
PUBLIC_INSTITUTION
COMMUNITY_ORGANIZATION
RELIGIOUS_ORGANIZATION_IF_ALLOWED
INTERNATIONAL_ORGANIZATION
CORPORATE_FOUNDATION
OTHER_APPROVED
```

La disponibilité dépend du droit local et des politiques MANSA.

## 4. Workflow institutionnel

Cycle canonique :

```text
SUBMISSION_DRAFT
-> SUBMITTED
-> IDENTITY_REVIEW
-> KYB_REVIEW
-> DOCUMENT_REVIEW
-> FINANCIAL_DESTINATION_REVIEW
-> RISK_REVIEW
-> CONTENT_REVIEW
-> APPROVED
-> SCHEDULED
-> PUBLISHED
-> ACTIVE
-> GOAL_REACHED | ENDED | SUSPENDED
-> IMPACT_REPORTING
-> CLOSED
```

États d’exception :

```text
CHANGES_REQUESTED
REJECTED
SUSPENDED_RISK
SUSPENDED_LEGAL
PAYOUT_BLOCKED
UNDER_INVESTIGATION
CANCELLED
```

Les transitions sensibles utilisent maker-checker et audit.

## 5. Dossier de campagne

Une organisation peut soumettre :

- titre ;
- résumé ;
- histoire / contexte ;
- cause ;
- objectif ;
- montant recherché ;
- devise ;
- pays/régions concernés ;
- bénéficiaire final ;
- utilisation prévue des fonds ;
- ventilation budgétaire facultative ou obligatoire selon niveau de risque ;
- date de début/fin ;
- logo ;
- images ;
- vidéo facultative ;
- pièces officielles ;
- preuve de mandat du représentant ;
- compte de réception ;
- justificatifs d’activité ;
- partenaires associés ;
- politique de remboursement si applicable ;
- documents ou rapports publics ;
- engagements de reporting d’impact.

Les contenus publics sont distincts des documents conformité privés.

## 6. DonationCampaign

```text
id
organizationId
title
slug
causeCategory
localizedStory
targetAmount?
currency
countryScope[]
regionScope[]
beneficiaryDescription
fundUseDescription
startsAt
endsAt?
visibility
featuredPriority?
emergencyFlag
verifiedBadgePolicy
showDonorCount
showCollectedAmount
allowAnonymousPublicDisplay
allowRecurring
allowRoundUp
minimumContribution?
maximumContributionPolicyId
pricingPolicyId
payoutPolicyId
status
publishedVersion
termsVersion
createdAt
updatedAt
```

Le montant collecté public ne doit pas être un champ manipulable. Il est dérivé du ledger et des contributions confirmées.

## 7. Dons officiels MANSA / co-publication

MANSA peut co-publier une campagne exceptionnelle uniquement lorsqu’un bénéficiaire ou organisme responsable est identifié et vérifié.

Exemples : urgence naturelle, crise humanitaire, reconstruction d’infrastructure sociale, campagne nationale de solidarité.

Une campagne `MANSA_OFFICIAL_CO_PUBLISHED` doit afficher :

- organisme bénéficiaire ;
- rôle exact de MANSA ;
- destination financière ;
- frais ;
- règles de distribution ;
- calendrier ;
- statut ;
- rapports d’impact.

MANSA ne doit jamais donner l’impression d’être le bénéficiaire lorsque ce n’est pas le cas.

## 8. Cagnotte utilisateur

`CrowdfundCampaign` reste une initiative créée par un utilisateur ou une organisation autorisée.

Champs structurants :

```text
organizerId
beneficiaryId?
title
description
purpose
targetAmount?
currency
deadline?
visibility
sharePolicy
coverAsset
allowMessages
allowAnonymousDisplay
payoutPolicy
status
riskStatus
```

Visibilités :

```text
PRIVATE_INVITE_ONLY
UNLISTED_LINK
ORGANIZATION_ONLY
PUBLIC_IF_APPROVED
```

Une cagnotte publique peut nécessiter modération mais ne devient pas pour autant un `DonationCampaign` institutionnel.

## 9. UX espace Dons

L’espace Dons peut afficher :

- urgences ;
- campagnes en vedette ;
- associations vérifiées ;
- causes locales ;
- causes nationales ;
- campagnes internationales autorisées ;
- catégories de causes ;
- recommandations ;
- campagnes récemment mises à jour ;
- `Mes contributions` ;
- `Impact`.

Filtres : cause, pays, région, urgence, organisme, montant, récurrent possible, arrondi possible.

Recherche : titre, organisation, cause, région.

## 10. Carte campagne

Une carte peut afficher :

- image ;
- titre ;
- organisation ;
- badge `Organisme vérifié` selon politique ;
- cause ;
- progression ;
- montant collecté si public ;
- nombre de donateurs si public ;
- urgence ;
- date de fin ;
- favori.

Aucune donnée non publique de l’organisation n’est exposée.

## 11. Fiche campagne

La fiche détaille :

- contexte ;
- bénéficiaire ;
- organisme ;
- badge et type de vérification ;
- utilisation prévue des fonds ;
- montant cible ;
- progression ;
- dates ;
- frais ;
- conditions ;
- dernières mises à jour ;
- rapports ou justificatifs publics ;
- CTA `Faire un don` ;
- favori ;
- partage ;
- signalement.

Le bouton de don ne doit jamais précéder les informations obligatoires au point de masquer les conditions ou frais.

## 12. Contribution ponctuelle

Parcours :

1. montant preset ou libre ;
2. rail de paiement ;
3. visibilité publique du nom ;
4. message facultatif ;
5. frais et montant net ;
6. consentement ;
7. authentification adaptée ;
8. paiement idempotent ;
9. confirmation ;
10. reçu ;
11. événement `donation_contributed` ;
12. mise à jour agrégat.

États :

```text
INITIATED
PENDING_PAYMENT
AUTHORIZED
CONFIRMED
FAILED
EXPIRED
REFUND_PENDING
REFUNDED
CHARGEBACK
REVERSED
UNDER_REVIEW
```

## 13. Don récurrent

Activable seulement si le rail, le droit local et le mandat le permettent.

Le donateur voit : montant, fréquence, prochaine échéance, cause, bénéficiaire, moyen de paiement, historique, pause/annulation.

Une campagne fermée bloque automatiquement les futures exécutions.

## 14. Arrondi / petite monnaie vers une cause

Fonction strictement opt-in.

```text
RoundUpDonationPreference
userId
campaignId | causeRuleId
enabled
roundingRule
periodCap?
monthlyCap?
minimumTransferThreshold?
startsAt
endsAt?
consentVersion
```

Exemple : arrondir un paiement de 1 450 FCFA à 1 500 FCFA et affecter 50 FCFA à une réserve de dons, puis verser selon la politique configurée.

Règles :

- jamais activé par défaut ;
- consentement explicite ;
- désactivation immédiate ;
- historique détaillé ;
- plafonds ;
- aucune confusion avec les frais ;
- traitement comptable séparé ;
- reverse cohérent si transaction source annulée selon politique.

## 15. Impact personnel

`Mes contributions` / `Impact` peut afficher :

- total donné ;
- campagnes soutenues ;
- contributions ponctuelles ;
- dons récurrents ;
- arrondis ;
- reçus ;
- updates des campagnes suivies ;
- impact déclaré par les organismes ;
- rapports publiés ;
- préférences de notification.

Le mot `impact` ne doit pas transformer une estimation marketing en fait. Toute métrique doit afficher sa source ou nature : `déclaré par l’organisme`, `calculé`, `estimé`, etc.

## 16. Impact global

Une campagne peut publier des `ImpactUpdate` :

```text
id
campaignId
title
body
mediaAssets[]
reportedMetrics[]
sourceType
publishedAt
reviewStatus
```

Les updates sensibles passent par modération avant diffusion générale.

## 17. Vérification et badge

Le badge ne signifie pas que MANSA garantit le résultat d’une campagne. Il signifie uniquement le niveau de vérification défini.

Exemples de niveaux :

```text
IDENTITY_VERIFIED
ORGANIZATION_VERIFIED
KYB_VERIFIED
CAMPAIGN_REVIEWED
OFFICIAL_PARTNER
```

L’UI peut afficher une explication du badge.

## 18. Sécurité financière

Les fonds utilisent le ledger central et des comptes logiques séparés.

Objets possibles :

- compte collecte campagne ;
- réserve risque ;
- frais ;
- taxes ;
- compte payout ;
- suspense ;
- remboursement.

Aucun `balance` métier librement modifiable.

## 19. Décaissement institutionnel

Avant payout :

- statut campagne valide ;
- destination financière inchangée ou revalidée ;
- KYB toujours valable ;
- sanctions/AML si requis ;
- réserve chargeback ;
- justificatifs ou jalons si requis ;
- maker-checker au-dessus des seuils ;
- pricing snapshot ;
- reconciliation provider.

Payout par jalon possible :

```text
MILESTONE_1_APPROVED
-> PAYOUT_PARTIAL
-> EVIDENCE_REQUIRED
-> MILESTONE_2_APPROVED
```

## 20. Frais

Tous les frais sont configurés par le moteur pricing et présentés avant paiement.

Possibilités :

- frais pris sur contribution ;
- frais absorbés par sponsor ;
- frais pris sur payout ;
- campagne sans frais MANSA ;
- subvention partielle.

Aucun taux n’est hardcodé dans le module.

## 21. Reçus fiscaux

Un reçu de paiement MANSA peut toujours documenter la transaction.

Une attestation fiscale ou reçu ouvrant droit à avantage fiscal ne peut être émis que si l’organisme, le pays et le cadre juridique permettent réellement cette qualification.

L’UI distingue `Reçu de contribution` et `Document fiscal éligible`.

## 22. Refund / annulation

Politiques possibles :

```text
NON_REFUNDABLE_AFTER_SETTLEMENT
REFUND_IF_CAMPAIGN_CANCELLED
REFUND_IF_FRAUD_CONFIRMED
MANUAL_REVIEW
PARTIAL_REFUND
RAIL_DEPENDENT
```

Un remboursement conserve la relation avec la contribution d’origine.

## 23. Anti-fraude

Signaux :

- organisation nouvellement créée + gros volume ;
- changement de compte payout ;
- identité bénéficiaire incohérente ;
- multiples campagnes dupliquées ;
- trafic artificiel ;
- chargebacks anormaux ;
- contributions circulaires ;
- self-funding suspect ;
- justificatifs falsifiés ;
- contenu copié ;
- payout vers juridiction ou bénéficiaire non prévu.

Actions : review, limite, réserve, pause, blocage payout, suspension, clôture, remboursement contrôlé.

## 24. Modération contenu

Le contenu public peut être :

```text
DRAFT
PENDING_REVIEW
APPROVED
CHANGES_REQUESTED
REJECTED
REMOVED
```

Les raisons de refus ou demande de modification sont historisées.

## 25. Administration

Le back-office doit permettre :

- queue de soumissions ;
- dossier organisation ;
- dossier campagne ;
- KYB ;
- documents ;
- bénéficiaire ;
- payout account ;
- scoring risque ;
- preview public ;
- maker-checker ;
- planification publication ;
- suspension ;
- rollback contenu ;
- demandes de preuves ;
- journal d’audit ;
- historique payout ;
- remboursements ;
- analytics ;
- export contrôlé.

## 26. Portail organisation

Une organisation approuvée peut :

- gérer son profil public ;
- soumettre campagne ;
- répondre aux demandes de pièces ;
- suivre statut ;
- publier updates soumis à règles ;
- voir contributions agrégées ;
- télécharger relevés ;
- déposer justificatifs ;
- suivre payouts ;
- gérer membres et permissions.

Elle ne peut pas s’auto-attribuer un badge ni modifier une règle de conformité.

## 27. Notifications

Événements :

```text
donation_organization_submitted
donation_organization_verified
donation_campaign_submitted
donation_campaign_changes_requested
donation_campaign_approved
donation_campaign_published
donation_campaign_suspended
donation_contributed
donation_recurring_created
donation_recurring_failed
donation_roundup_transferred
donation_impact_update_published
donation_campaign_goal_reached
donation_campaign_closed
donation_payout_requested
donation_payout_completed
```

Les donateurs peuvent choisir de recevoir les updates d’une cause.

## 28. Analytics

Mesures agrégées :

- campagnes publiées ;
- taux soumission -> approbation ;
- contributions ;
- récurrence ;
- montant moyen ;
- conversion fiche -> don ;
- taux refund/chargeback ;
- délai review ;
- délai payout ;
- causes ;
- pays/régions ;
- impact updates publiés ;
- fraude et suspensions.

Les dashboards n’exposent pas inutilement l’identité des donateurs.

## 29. Recherche et recommandations

L’algorithme peut prendre en compte : cause suivie, localisation générale, urgence, nouveauté, organisme vérifié, campagnes suivies et préférences explicites.

Interdictions :

- cibler une vulnérabilité sensible de manière manipulatrice ;
- fausse urgence ;
- faux nombre de donateurs ;
- faux objectif atteint ;
- sponsorisation non déclarée.

## 30. Modèles conceptuels

```text
DonationOrganization
DonationOrganizationMember
DonationCampaign
DonationCampaignVersion
DonationContribution
RecurringDonationMandate
RoundUpDonationPreference
ImpactUpdate
DonationDocument
DonationVerification
DonationPayout
DonationRefund
CrowdfundCampaign
CrowdfundContribution
CrowdfundPayout
AuditLog
```

Les modèles financiers réutilisent les autorités ledger/pricing existantes.

## 31. UX des cagnottes

Une cagnotte doit permettre : création progressive, bénéficiaire, objectif, image, montant cible, date, visibilité, partage lien/QR/contact, progression, contributions, messages facultatifs, co-organisateurs, retraits selon règles, historique, clôture.

Elle possède des états vides : aucune contribution, aucune mise à jour, aucun co-organisateur.

## 32. Cagnotte vs Don — garde-fous d’interface

La navigation et le wording doivent rendre la différence compréhensible :

```text
Créer une cagnotte
≠
Soumettre une campagne de dons
```

Une association peut avoir les deux capacités si elle y est autorisée, mais les workflows, contrôles et surfaces restent distincts.

## 33. Tests d’acceptation

1. utilisateur crée cagnotte privée ;
2. utilisateur partage par lien ;
3. tentative de publication publique soumise à policy ;
4. ONG soumet dossier institutionnel ;
5. dossier incomplet -> changes requested ;
6. KYB approuvé ;
7. campagne preview avant publication ;
8. maker-checker publication ;
9. don ponctuel confirmé ;
10. don anonyme publiquement mais identifié côté conformité ;
11. don récurrent ;
12. arrêt récurrent après clôture ;
13. round-up opt-in ;
14. round-up désactivé immédiatement ;
15. payout par jalon ;
16. changement compte payout -> revalidation ;
17. campagne suspendue risque ;
18. contributions bloquées pendant suspension ;
19. impact update publié ;
20. reçu de contribution distinct document fiscal ;
21. refund sur campagne annulée ;
22. chargeback et réserve ;
23. pays non autorisé ;
24. badge expliqué ;
25. analytics sans fuite d’identité.

## 34. Règle finale

Les cagnottes servent la création décentralisée d’objectifs collectifs autorisés. Les dons institutionnels servent la publication contrôlée de causes vérifiées à grande audience. Les deux partagent certains rails de paiement, contrôles et composants UX, mais ne doivent jamais partager un workflow d’autorisation simplifié qui permettrait à une campagne institutionnelle d’échapper à la revue MANSA.