# Control — versement réduit Tontine

Le panneau réutilise les composants et styles Control existants. Il ne modifie pas les écrans Client ni le cahier des charges officiel.

## Parcours

- Conformité : relire le consentement unanime REDUCED_PAYOUT, retrouver une préparation existante ou préparer le dossier distinct.
- Conformité puis Fraude : effectuer deux nouvelles revues sur l’empreinte du dossier affiché. Le backend impose la séparation des opérateurs.
- Exécution : permission dédiée `tontine.payout.reduced.execute`, MFA et contrôles backend courants. Une préparation approuvée n’est pas une preuve de paiement.
- Affichage : brut initial, principal remboursé, brut restant, frais, taxe, commission incluse dans les frais, net, parts et preuve du versement effectif.

La lecture Exécution expose uniquement les faits publics du dossier ; elle ne nécessite pas la permission Conformité et ne divulgue pas les comptes Ledger ou identités des reviewers.

## Réponses incertaines

Une action envoie un seul POST puis rapproche le résultat par GET. En cas de réponse perdue, le panneau conserve l’intention et verrouille les nouvelles mutations ; le bouton de rapprochement effectue uniquement des lectures. Une préparation absente ou une lecture non payée ne prouve pas que la demande a échoué.

Ce verrou est en mémoire, pas un journal durable. Un changement de session, MFA, API ou permissions réinitialise le panneau ; les réponses tardives de l’ancien panneau sont ignorées. Le backend demeure responsable de l’autorisation, de l’idempotence et de la protection contre les doubles paiements. Aucun token ni dossier financier n’est sauvegardé dans localStorage.

## Vérification et limites

Tests des contrats et parcours avec réponses HTTP simulées : montants exacts, parts, ordre des revues, permissions/MFA/TLS, substitutions et réponses perdues. Rendu statique testé pour les faits, états et accès ; ce n’est pas un test interactif navigateur.

La validation ne constitue pas un E2E avec API, Prisma et Ledger réels. Aucun paiement réel, migration de production, déploiement ou simulateur n’est lancé pour ce lot. La qualification E2E et opérationnelle reste nécessaire avant production.

## Compatibilité avec l’arrondi validé — 16 octobre 2026

L’API expose désormais `allocationPolicy`, dérivée uniquement de la version du
snapshot de distribution persistant : `EXACT_V1` pour la version 1,
`LARGEST_REMAINDER_V1` pour la version 2. La version de l’enveloppe de préparation
réduite reste 1 ; elle ne doit pas être confondue avec cette version imbriquée.
Ce champ de lecture ne peut pas être choisi dans le corps d’une revue ou d’un paiement.

Control accepte les anciens contrats sans ce champ uniquement comme une preuve
exacte. Une valeur inconnue, une attribution d’unité incorrecte ou un mauvais
départage des restes égaux est refusé, même si le total paraît équilibré. La liste
des bénéficiaires affichée conserve son ordre. Aucun montant n’est recalculé puis
substitué à celui du serveur ; le validateur vérifie la preuve et ne modifie pas
la répartition.

La politique fait partie de la comparaison locale des intentions : un changement
de règle entre affichage, revue et rapprochement interdit de confirmer la même
opération. Le POST ne transmet toujours que contexte, justification et empreinte
figée, avec le choix de revue quand nécessaire.

Tests de parité avec le calcul backend : deux et trois bénéficiaires, restes
égaux, grands entiers `BIGINT`, montants erronés, ancien contrat et politique
substituée. Le scénario HTTP/PostgreSQL réel vérifie le champ émis ; les tests
Control vérifient lecture, validation et rapprochement avec réponses simulées.
Ce rapprochement de contrats n’est pas une validation interactive du navigateur.
Aucun écran ou schéma n’est modifié dans cette correction.
