# Périodes documentaires dans le fuseau du compte

Règle validée par l'utilisateur le 19 octobre 2026 : fuseau de référence piloté
depuis Mansa Control, UTC pour les comptes existants et aucun recalcul des anciens
relevés. Ce lot implémente le serveur, pas de nouveaux écrans.

## Configuration gouvernée

La migration additive crée `Wallet.statementTimeZone` (UTC) et
`statementTimeZoneVersion` (1). Ces champs ne sont ni les limites financières du
wallet, ni le fuseau du téléphone, d'une caisse ou d'un commerce.

- `GET /v1/financial-documents/wallets/:walletId/statement-time-zone`
- `PATCH /v1/financial-documents/wallets/:walletId/statement-time-zone`

Ces API Control exigent MFA et `statement.period.manage`. La permission est
enregistrée sans attribution automatique. Le PATCH reçoit `timeZone`,
`expectedVersion` et `reason`. Le fuseau est validé/canonicalisé par Intl ; la base
vérifie son existence et la progression de version. La mise à jour conditionnelle
et l'audit Wallet immuable sont dans la même transaction. Un conflit oblige à
relire la configuration. Une valeur inchangée ne crée pas une nouvelle révision.

## Résolution propriétaire

`POST /v1/financial-documents/me/wallets/:walletId/statement-periods/resolve`
exige MFA, `statement.generate.self` et la propriété du compte.

Entrées :

```json
{ "type": "MONTH", "anchorDate": "2024-03-15" }
```

Types : DAY, WEEK, MONTH, QUARTER, YEAR, CUSTOM_RANGE. Les presets utilisent une
date civile d'ancrage ; CUSTOM_RANGE utilise `startDate` et `endDate`, fin exclue.
La règle `ACCOUNT_CALENDAR_V1` définit la semaine ISO du lundi au lundi ; ce n'est
pas la politique complète de localisation du premier jour de semaine.

Le serveur retourne `periodStart`/`periodEnd` UTC et le contexte `calendarPeriod`
(fuseau, révision, dates civiles et demande). Les fenêtres doivent être terminées
et respecter la limite synchrone existante de 366 × 24 heures. Un mois en cours
n'est pas silencieusement tronqué. Les dates civiles acceptées sont strictes et
bornées ; aucun fuseau n'est déduit du pays ou de la langue.

## Création et reprise

La route de création existante accepte une option supplémentaire :

```json
{
  "periodStart": "2024-02-29T23:00:00.000Z",
  "periodEnd": "2024-03-31T22:00:00.000Z",
  "requestKey": "33333333-3333-4333-8333-333333333333",
  "calendar": {
    "expectedVersion": 2,
    "period": { "type": "MONTH", "anchorDate": "2024-03-15" }
  }
}
```

Cet exemple suppose un compte configuré en Europe/Paris à la révision 2.
Avant lecture du Ledger, le serveur verrouille uniquement le compte propriétaire,
vérifie la révision et recalcule les bornes. Une paire UTC altérée est refusée.
Le contexte réel est conservé dans le snapshot et son hash. L'identité de demande
comprend l'intention calendaire ; changer celle-ci impose une nouvelle demande.

Une reprise identique retrouve le snapshot historique **avant** consultation de la
politique actuelle. Modifier le fuseau n'altère donc ni sa période, ni son hash,
ni son PDF archivé. La validation historique vérifie la structure de la preuve
sans recalculer les UTC avec une autre version des règles de fuseaux.

Sans option `calendar`, le contrat UTC existant reste strictement compatible.
Le formulaire Client actuel reste explicitement UTC. Le futur sélecteur de périodes
devra conserver aussi l'intention calendaire lors des reprises : ce lot ne prétend
pas l'avoir raccordé visuellement. Les modèles PDF/CSV existants gardent leur
présentation UTC ; une présentation locale du document demanderait un modèle
versionné distinct, pas une modification silencieuse du modèle historique.

## Cas limites et vérifications

La conversion choisit le premier minuit d'une journée répétée et le premier instant
valide après un saut à minuit. Une journée civile entièrement inexistante est
refusée. Les cas UTC, Bamako, Kathmandu, Kiritimati, Paris (23/25 heures), São Paulo,
La Havane et Apia sont testés. Les calculs de montants restent ceux du Ledger.

La migration est testée dans PostgreSQL jetable, jamais appliquée à la base
utilisateur. Elle doit précéder le déploiement de l'API utilisant le nouveau client
Prisma. Aucun rôle, fournisseur, environnement de production ou écran Control
n'est activé par ce lot.

## Résultats exécutés

- Suite API complète : 945 tests réussis, un test optionnel ignoré.
- Tests ciblés finaux : sept tests calendaires et cinq PDF réussis, dont l'empreinte
  historique du PDF v1 inchangée.
- PostgreSQL jetable : historique appliqué deux fois, diff Prisma global sans
  divergence et parcours HTTP/Ledger réussis. Vérifications des rôles, propriétaire,
  MFA, configuration UTC initiale, passage à Paris puis New York, audit, reprise
  du même snapshot, politique périmée, bornes altérées et révision SQL interdite.
- Build NestJS, TypeScript API pilote, validation Prisma, ESLint ciblé, 16 contrôles
  racine/sécurité et revue du diff réussis.

La suite Client et la qualification visuelle ne sont pas relancées : aucun fichier
Client ni écran n'est modifié. Aucun simulateur ou aperçu lancé. Les dépendances et
compilations produites pour la vérification sont nettoyées après le lot.
