# MANSA — Réseau agents, cartes, TPE et logistique terrain

## 1. Objectif
Définir les conditions non-code de déploiement, contrôle et exploitation d’un réseau physique MANSA : agents, cash/float, cartes, TPE, stocks, maintenance, sécurité et traçabilité. Aucun matériel, réseau carte ou partenaire n’est considéré disponible tant qu’un contrat, une certification et une validation opérationnelle n’existent pas.

## 2. Périmètre
Agents indépendants ou points partenaires ; commerçants équipés ; dépôts/retraits selon activités autorisées ; float électronique ; espèces ; cartes physiques ; consommables ; TPE et accessoires ; inventaire ; transport ; installation ; remplacement ; maintenance ; retour ; destruction ; branding ; contrôles terrain.

## 3. Recrutement et due diligence agents
Avant activation : identité/KYB selon statut ; adresse et zone ; responsable ; capacité de liquidité ; expérience ; risques fraude ; conflits ; sécurité physique ; conditions contractuelles ; formation ; équipements ; limites ; canaux autorisés ; preuve de visite ou validation distante selon politique.

Statuts opérationnels recommandés : `CANDIDATE`, `DUE_DILIGENCE`, `TRAINING`, `READY_TO_ACTIVATE`, `ACTIVE`, `WATCH`, `SUSPENDED`, `TERMINATED`.

## 4. Contrat et responsabilités agents
Le contrat doit préciser services autorisés, commissions, frais, interdictions, fonds/float, horaires, sécurité, confidentialité, KYC éventuel, affichage tarifs, reçus, gestion plaintes, audits, matériel, assurance éventuelle, suspension, résiliation et traitement des soldes de clôture.

Aucun agent ne doit pouvoir modifier les frais MANSA localement hors mécanisme autorisé.

## 5. Cash et float
Chaque point a limites de cash/float, seuils `NORMAL/WATCH/LOW/CRITICAL`, procédure de réapprovisionnement, clôture, écarts, inventaire, contrôle surprise, suspension et escalade. La trésorerie MANSA doit distinguer cash réellement détenu localement et valeur électronique.

Les opérations manuelles de correction sont justifiées, auditées et maker-checker au-delà des seuils.

## 6. Formation agents
Formation initiale + recyclage : application/terminal ; KYC si applicable ; fraude ; faux billets/espèces si pertinent ; confidentialité ; sécurité ; tarification ; reçus ; litiges ; panne réseau ; mode hors ligne autorisé ; incident ; support ; interdiction de demander PIN/mot de passe client.

Une activation ne passe à `ACTIVE` qu’après preuve de formation et validation des prérequis.

## 7. Cartes physiques
Pour chaque programme carte réellement contracté : qui émet juridiquement ; qui personnalise ; stock de cartes vierges ; données imprimées autorisées ; transport ; stockage sécurisé ; activation ; PIN selon modèle partenaire ; carte perdue/volée ; remplacement ; expiration ; retour ; destruction ; inventaire et rapprochement des stocks.

Les cartes non émises restent des actifs sensibles. Tout écart d’inventaire déclenche investigation.

## 8. TPE et équipements
Maintenir inventaire unique : numéro d’actif interne, modèle, numéro de série, propriétaire, fournisseur, site/agent/commerçant, version, état, date installation, garantie, accessoires, dernière maintenance, statut et historique de mouvement.

Statuts : `IN_STOCK`, `ASSIGNED`, `IN_TRANSIT`, `INSTALLED`, `MAINTENANCE`, `LOST`, `STOLEN`, `QUARANTINED`, `RETURNED`, `RETIRED`, `DESTROYED`.

## 9. Installation et acceptance terrain
Avant mise en service : site validé ; alimentation ; connectivité ; SIM/Wi-Fi selon modèle ; profil terminal ; configuration pays/devise ; canal paiement autorisé ; tests transactionnels ; reçus ; mise à jour ; sécurité physique ; formation utilisateur ; numéro support ; signature d’acceptance.

## 10. Maintenance et remplacement
Définir SLA matériel, stock tampon, diagnostic, RMA, remplacement, prêt, effacement sécurisé, retour fournisseur et suivi des pannes récurrentes. Un terminal perdu/volé est désactivé sans attendre le retour physique.

## 11. Sécurité terrain
Interdire stockage de secrets en clair ; limiter droits locaux ; protéger écrans et reçus ; sensibiliser social engineering ; prévoir procédure vol/agression ; géolocalisation uniquement si légale et nécessaire ; minimiser données visibles ; contrôler accès aux stocks cartes/TPE.

## 12. Inspections et qualité réseau
Inspections planifiées + surprise selon risque : affichage tarifs ; identité point ; cash/float ; qualité service ; plaintes ; demandes illégitimes de PIN ; équipement ; reçus ; branding ; fraude ; opérations hors procédure. Chaque finding a criticité, owner, date cible et preuve de correction.

## 13. Suspension et fermeture
Motifs : fraude présumée ; écarts répétés ; manque de liquidité critique ; violation KYC ; surfacturation ; matériel compromis ; plainte grave ; contrat expiré ; exigence partenaire/réglementaire validée. La fermeture comprend blocage, inventaire, récupération matériel, règlement des soldes, conservation des preuves et communication aux clients concernés.

## 14. Preuves attendues
- politique recrutement agents ;
- modèle contrat ;
- registre agents et statuts ;
- preuves formation ;
- limites cash/float ;
- inventaire cartes/TPE ;
- PV installation ;
- procédures maintenance/RMA ;
- registre inspections ;
- procédure perte/vol ;
- procédure suspension/termination ;
- rapprochement stock/logistique.

## 15. Risques
Détournement cash ; faux agent ; surfacturation ; manque de float ; vol matériel ; fuite données ; carte perdue ; stock non rapproché ; terminal compromis ; panne prolongée ; installation non certifiée ; fraude interne ; mauvaise expérience client.

## 16. RACI
Agent Operations `R` réseau ; Merchant Operations `R` équipements commerçants ; Treasury `R/C` cash/float ; Risk/Fraud `C/R` contrôles ; Compliance `C` onboarding ; Security `R` sécurité matériel ; Logistics `R` stocks ; Partner Management `C` fournisseurs ; Finance `C` inventaire/actifs ; Direction Ops `A` activation/suspension selon matrice.

## 17. Critères READY
Agents pilotes contractualisés et formés ; cash/float testé ; inventaire à jour ; cartes/TPE traçables ; installation acceptance signée ; perte/vol testée ; maintenance/RMA prête ; inspections planifiées ; aucun écart matériel critique non résolu.

## 18. Checklist opérationnelle
- [ ] Finaliser critères d’onboarding agents.
- [ ] Signer contrats et commissions approuvées.
- [ ] Former/certifier les agents pilotes.
- [ ] Tester cash/float et clôture.
- [ ] Inventorier cartes et TPE.
- [ ] Tester installation et transaction réelle de recette.
- [ ] Tester perte/vol d’un terminal.
- [ ] Tester maintenance et remplacement.
- [ ] Réaliser une inspection terrain pilote.
- [ ] Valider suspension/fermeture d’un point.
- [ ] Obtenir l’approbation Operations/Risk avant go-live.