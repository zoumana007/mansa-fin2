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
