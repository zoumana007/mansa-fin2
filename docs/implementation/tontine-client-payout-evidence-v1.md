# Tontine Client — projection et confirmation des distributions

## Écarts corrigés

Après introduction de l’arrondi validé, l’ordre figé des bénéficiaires est une
information financière : il départage les restes égaux. Le Client ne trie donc
plus les allocations avant de comparer la préparation affichée à sa relecture.
Un ordre différent impose une actualisation, même si les crédits sont égaux.

L’historique serveur peut contenir la préparation originale conservée et le
paiement réduit d’un même tour. L’écran utilisait la première réponse trouvée.
Sa projection sélectionne désormais l’unique réponse `PAID` avec date et référence
Ledger, indépendamment de l’ordre de la liste ou de dates de création identiques.
Les données historiques du serveur ne sont ni supprimées ni réécrites.

Les doublons de référence, deux paiements concurrents pour le même tour, plusieurs
préparations non départageables et les preuves `PAID` incomplètes sont refusés,
plutôt que choisis arbitrairement. L’erreur emprunte le traitement déjà existant
de chargement/actualisation ; aucun nouveau parcours visuel n’est créé.

## Contrôles avant confirmation

- Montants entiers canoniques dans les limites `BIGINT`, sans conversion en `Number`.
- Brut = net + frais + taxes ; crédits individuels positifs dont la somme égale le net.
- Membres distincts et allocations entières dont la somme vaut 10 000 points de base.
- Groupe actif, devise, référence, statut approuvé et montants affichés inchangés.
- Allocations conservées dans leur ordre ; aucune redistribution/re-tarification mobile.
- Aucun marqueur de paiement déjà présent dans une préparation à confirmer.
- Paiement réduit confirmé : l’ancienne préparation ne peut pas redevenir confirmable.

Ces contrôles portent sur la cohérence de la réponse publique. Le Client ne
certifie pas lui-même le Ledger et ne remplace pas les contrôles serveur de
pricing, consentement, conformité, KYC, immuabilité ou idempotence.

## Vérifications

Tests Client couvrant les montants exacts et arrondis, les grands entiers, les
historiques dans les deux ordres, les doublons, les préparations remplacées,
l’ordre des bénéficiaires et les réponses incohérentes. Vérifications TypeScript,
ESLint, formatage et exports Expo Android/iOS. Aucun aperçu ou test interactif
sur appareil n’est lancé ; aucun écran, token de design ou backend n’est modifié.
