# MANSA — Gouvernance, conformité opérationnelle et contrôles

## 1. Objectif
Définir qui décide, qui contrôle et qui peut arrêter une activité MANSA avant ou après lancement. Ce document couvre la gouvernance d’entreprise, la conformité opérationnelle, la séparation des responsabilités, les délégations et la gestion des décisions sensibles.

Aucune obligation réglementaire précise n’est présumée universelle. AML/CFT, sanctions, PEP, déclarations aux autorités, conservation des preuves et fonctions réglementées doivent être validées par pays.

## 2. Gouvernance cible
Mettre en place au minimum : Direction générale ; Finance ; Operations ; Risk ; Compliance ; Security ; Legal ; Product/Engineering ; Support ; Partner Management. Chaque fonction critique possède un titulaire, un suppléant, une délégation documentée et des limites de décision.

Les décisions matérielles sont consignées dans un registre avec objet, participants, décision, justification, risques, actions, owner et échéance.

## 3. Délégations et maker-checker
Définir une matrice d’autorisation par type d’action : virements de trésorerie ; changement de tarifs ; hausse de plafonds ; déblocage de compte ; remboursement exceptionnel ; write-off ; modification d’un partenaire ; changement KYC/risk rules ; accès privilégié ; publication d’une communication réglementaire ; activation d’un pays/produit.

Aucune personne ne doit initier et approuver seule une opération sensible au-dessus du seuil défini. Les dérogations urgentes sont limitées dans le temps, justifiées et revues a posteriori.

## 4. Compliance Operating Model
Compliance maintient un cadre couvrant au minimum : KYC/KYB ; vérification identité ; bénéficiaires effectifs ; sanctions ; PEP ; risque géographique ; surveillance transactionnelle ; alertes ; investigations ; dossiers de preuve ; escalades ; déclarations réglementaires si applicables ; formation ; revue périodique ; contrôle des produits avant lancement.

Les seuils, obligations et durées de conservation sont paramétrés par juridiction et documentés comme `A_VALIDER_PAR_JURIDICTION` tant qu’ils ne sont pas confirmés.

## 5. Gestion des alertes et investigations
Chaque alerte conformité/risque possède un identifiant, source, score, motif, client/entité concerné, données minimales nécessaires, owner, statut, chronologie, pièces, décision et validation. Statuts recommandés : `OPEN`, `UNDER_REVIEW`, `ESCALATED`, `ACTION_REQUIRED`, `CLOSED_FALSE_POSITIVE`, `CLOSED_CONFIRMED`, `REFERRED_TO_AUTHORITY` uniquement si juridiquement pertinent.

Aucune alerte ne doit être supprimée pour améliorer artificiellement les indicateurs.

## 6. Sanctions et PEP
Avant production, documenter fournisseurs de données, fréquence de mise à jour, périmètre, translittérations, fuzzy matching, revue humaine, seuils de similarité, traitement des faux positifs, blocage éventuel et procédure d’escalade. L’activation automatique d’un blocage doit être validée juridiquement.

## 7. Formation obligatoire
Prévoir formations initiales et recyclages pour employés, agents et fonctions exposées : AML/CFT ; sanctions ; fraude ; données personnelles ; sécurité ; conflits d’intérêts ; anti-corruption ; signalement interne ; support des personnes vulnérables ; incidents ; procédures de gel/restriction si applicables.

La preuve comprend participant, contenu, date, score ou attestation et prochaine échéance.

## 8. Conflits d’intérêts et anti-corruption
Maintenir registre des conflits, cadeaux/hospitalité, relations partenaires, emplois secondaires, opérations avec parties liées et signalements. Les fonctions achats/partenariats ne valident pas seules leurs fournisseurs. Toute ouverture manuelle de contrôle financier ou opérationnel reste auditée.

## 9. Comités
Selon taille et maturité : comité Risk & Compliance ; comité Finance/Treasury ; comité Security/Incident ; comité Product Launch ; comité Partner Review. Chaque comité a mandat, fréquence, quorum, décisions réservées et compte rendu.

## 10. Contrôles de deuxième ligne
Risk/Compliance doivent pouvoir challenger Operations/Product indépendamment. Contrôles minimum : revue échantillons KYC/KYB ; alertes non traitées ; comptes restreints ; dérogations ; limites ; fraude ; rapprochements matériels ; incidents ; accès privilégiés ; formations ; obligations réglementaires ; partenaires critiques.

## 11. Whistleblowing et incidents éthiques
Définir un canal de signalement confidentiel, non géré uniquement par le manager direct. Prévoir accusé de réception, triage, protection contre représailles, enquête, conservation, décision et escalade gouvernance.

## 12. Preuves attendues
- organigramme et délégations signées ;
- matrice maker-checker ;
- politiques Compliance/Risk ;
- procédure KYC/KYB ;
- procédure sanctions/PEP ;
- registre des alertes et investigations ;
- registre conflits/cadeaux ;
- calendrier de formation ;
- comptes rendus des comités ;
- registre des exceptions et dérogations ;
- preuves de revues de deuxième ligne.

## 13. Risques
Fraude interne ; concentration de pouvoirs ; alertes non traitées ; faux positifs excessifs ; non-déclaration lorsque requise ; violation données ; décisions non documentées ; conflits d’intérêts ; partenaire non contrôlé ; absence de suppléant ; culture de contournement.

## 14. RACI
Direction `A` gouvernance globale ; Compliance `R` conformité ; Risk `R` cadre de risques ; Operations `R` exécution contrôlée ; Security `R` sécurité ; Legal `C` interprétation juridique ; Finance `R/C` contrôles financiers ; HR `R` formation/conflits ; Internal Audit ou revue indépendante `C/A` selon gouvernance.

## 15. Critères READY
Responsables nommés ; délégations actives ; maker-checker testé ; procédures compliance validées ; sanctions/PEP opérationnalisés avec revue humaine ; backlog d’alertes sous contrôle ; formations critiques réalisées ; aucun conflit majeur non traité ; comités et escalades testés.

## 16. Checklist opérationnelle
- [ ] Nommer responsables et suppléants.
- [ ] Signer délégations et limites.
- [ ] Valider maker-checker des actions sensibles.
- [ ] Finaliser KYC/KYB et sanctions/PEP par pays.
- [ ] Tester une investigation de bout en bout.
- [ ] Former les équipes et agents concernés.
- [ ] Activer registre conflits/cadeaux/dérogations.
- [ ] Tenir un premier comité Risk & Compliance.
- [ ] Tester l’escalade d’un incident critique.
- [ ] Obtenir le go-live Compliance/Risk.