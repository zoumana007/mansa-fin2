# Tontine Client — gouvernance collective

## Grand lot livré

Une page dédiée « Décisions du groupe », accessible depuis les règles et le calendrier, raccorde quatre workflows existants : pause, reprise, demande d’annulation et changement d’une échéance future. Aucun sixième espace, fournisseur ou parcours financier fictif n’est introduit.

Le créateur actif sélectionne l’action, choisit les dates avec le sélecteur natif, consulte le récapitulatif et soumet la proposition. Les membres actifs peuvent approuver, refuser ou s’abstenir après confirmation distincte. La page affiche les propositions, leurs dates, les approbations requises, le vote personnel et les résultats historiques.

L’annulation collective aboutit à `CANCEL_PENDING`, jamais à la suppression du groupe, du ledger ou des obligations. La suspension pour risque demeure une action interne protégée et n’est pas exposée au créateur.

## Cohérence et sécurité

- Trois ressources authentifiées sont chargées en parallèle ; une réponse d’un autre groupe ou une ressource en échec bloque le parcours.
- Les propositions et votes rechargent le contexte avant mutation et vérifient leur confirmation persistée après mutation.
- Le rôle vient du détail authentifié ; le serveur conserve ses contrôles d’identité, de quorum et d’électorat. Aucun pouvoir administratif n’est transféré au client.
- Les doubles appuis sont verrouillés par le mécanisme d’action existant. Après un résultat incertain, une actualisation est requise, sans succès fabriqué.
- Les opérations sont désactivées hors connexion. Les effets et résultats asynchrones respectent le démontage de la page.
- Une échéance doit rester après l’ouverture et entre les tours voisins. Le serveur refuse les tours engagés ou payés, une date devenue obsolète et un groupe suspendu.
- Le changement d’échéance conserve la durée du délai de grâce et modifie uniquement les cotisations encore attendues, sans changer les montants ou bénéficiaires.
- Les propositions expirées ne bloquent plus les nouvelles propositions équivalentes.
- Les propositions utilisent les reprises sérialisables existantes. La décision, l’audit et les notifications de résultat sont enregistrés dans la transaction ; une erreur de notification annule l’ensemble de cette opération.

## Design et revue React

La page réutilise les composants Tontine graphite, les CTA clairs, les cibles tactiles accessibles et les comportements de mouvement existants. Aucun écran d’un autre espace n’est redessiné. La revue React a guidé le chargement parallèle, la portée des actions, l’absence de composants définis dans le rendu et l’annulation des mises à jour après démontage.

## Vérification

Suite Tontine backend : 234 tests. Suite Tontine et finance-shell mobile : 82 tests. Les nouveaux tests exercent les transitions, autorisations, quorum, refus/abstention, notifications, rollback, échéances, confirmations persistées, chronologie et échec réseau. TypeScript, ESLint, build NestJS et exports Android/iOS complètent ces contrôles.

Les transactions sont simulées dans ces tests : cela ne constitue pas un test de concurrence sur PostgreSQL réelle ni une validation visuelle sur appareil. Aucun simulateur ni déploiement de production n’a été lancé. La documentation officielle de main n’est pas modifiée.

Ce lot ne prétend pas terminer l’ensemble Tontine : sorties/remplacements, incidents/succession et litiges restent des parcours distincts à raccorder côté Client.
