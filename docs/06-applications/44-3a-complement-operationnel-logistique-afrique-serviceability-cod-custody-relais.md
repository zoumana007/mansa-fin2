# 44-3a — Complément opérationnel canonique MANSA Logistics Afrique

## Statut et relation au document 44-3

Ce document complète, sans le remplacer ni le dupliquer, `44-3-extension-canonique-logistique-afrique-fulfillment-groupage-points-relais-last-mile.md`.

Il ferme les lacunes opérationnelles restantes identifiées après revue du parcours réel Afrique : couverture territoriale, joignabilité, coût de livraison, paiement à réception, garde physique des colis, abandon en point relais, emballage, responsabilités documentaires, réconciliation bout-en-bout et continuité en faible réseau.

Toute intégration transporteur, transitaire, marketplace ou partenaire reste `MOCK`, `ADAPTER_READY` ou `CONTRACT_REQUIRED` tant qu'un contrat et des capacités réelles ne sont pas validés.

---

## 1. Serviceability Engine — savoir si une livraison est réellement possible

MANSA doit déterminer la faisabilité avant d'afficher une option de livraison.

Objet conceptuel `ServiceabilityDecision` :

- pays ;
- région/cercle/commune/quartier/village ;
- coordonnées approximatives si autorisées ;
- type de destination `HOME | BUSINESS | PICKUP_POINT | CARRIER_AGENCY | HUB` ;
- provider candidat ;
- route logistique ;
- catégorie produit ;
- poids/volume/dimensions ;
- valeur ;
- restrictions ;
- mode de transport ;
- couverture `AVAILABLE | LIMITED | UNSERVICEABLE | MANUAL_REVIEW` ;
- raison ;
- SLA/ETA estimé ;
- date de fraîcheur ;
- version de règle.

Une zone peut être servie par point relais mais pas à domicile. Une zone rurale peut exiger retrait dans une ville voisine. L'UX doit le dire clairement, sans promettre un dernier kilomètre inexistant.

La matrice de couverture est administrable dans MANSA Control et peut être suspendue immédiatement par provider, route, zone ou type de marchandise.

---

## 2. Devis de livraison, validité et prix final

Un `LogisticsQuote` doit distinguer :

- prix estimé ;
- prix confirmé ;
- surcharge éventuelle ;
- taxes ;
- frais de point relais ;
- assurance optionnelle ;
- COD fee éventuel ;
- devise ;
- provider ;
- durée de validité ;
- hypothèses de poids/volume ;
- source du tarif.

Le devis possède `quotedAt`, `expiresAt` et un snapshot immuable utilisé à la confirmation de commande.

Si le poids réel ou volumétrique diffère après prise en charge, l'écart ne doit jamais être appliqué silencieusement : il devient `LogisticsPriceAdjustment` avec motif, preuve/provider source, politique d'acceptation et audit.

MANSA Control peut définir des subventions commerciales, livraison gratuite, seuil de panier ou partage du coût commerçant/client, mais ces règles restent distinctes du coût réel provider.

---

## 3. Joignabilité adaptée à l'Afrique

Le téléphone est un canal opérationnel first-class, pas un substitut permanent à une adresse.

Avant départ dernier kilomètre, selon policy :

- validation du numéro ;
- préférence d'appel/SMS/WhatsApp/push ;
- plage horaire autorisée ;
- contact secondaire facultatif ;
- langue préférée ;
- possibilité de demander un rappel ;
- instructions de repère.

Le livreur ne reçoit que les données nécessaires à la mission. Les numéros peuvent être masqués/proxyfiés si le provider et le pays le permettent.

La non-réponse ne signifie jamais automatiquement `DELIVERED` ou `REFUSED`. Elle génère un `DeliveryAttempt` avec motif normalisé et politique de nouvelle tentative.

---

## 4. Délégation de réception

Le client peut, si autorisé, déléguer la réception à une autre personne : famille, employé, gardien, réception, collègue.

`RecipientDelegation` contient :

- shipmentId ;
- délégant ;
- destinataire délégué ;
- téléphone minimal si nécessaire ;
- durée/expiration ;
- méthode d'autorisation ;
- contraintes ;
- révocation ;
- audit.

Le code/QR de remise doit être régénérable ou révoqué selon policy. Une délégation ne transfère pas les droits financiers du compte MANSA.

---

## 5. Paiement à réception / COD

Le COD est une capability optionnelle par pays/provider/contrat et ne doit jamais être activé implicitement.

États séparés :

`DELIVERY_PENDING`, `DELIVERED`, `COD_COLLECTION_PENDING`, `COD_COLLECTED`, `COD_REMITTED`, `COD_RECONCILED`, `COD_DISPUTED`.

Le cash collecté par un livreur ou partenaire ne devient pas automatiquement un solde MANSA. Il suit un flux de remise, comptage, rapprochement et settlement défini contractuellement.

Pour un paiement numérique à la porte, le client peut payer via les moyens MANSA autorisés ; le statut `PAID` vient du Payment/Ledger, jamais du terminal du livreur seul.

MANSA Control doit permettre limites COD par montant, zone, catégorie, client, commerçant et provider, ainsi que suspension immédiate pour risque.

---

## 6. Cash custody et sécurité COD

Lorsque du cash est autorisé :

- plafond de cash par livreur/tournée ;
- preuve de collecte ;
- compte de caisse distinct ;
- dépôt/remise à fréquence définie ;
- rapprochement livreur -> tournée -> commandes -> montant remis ;
- écarts `SHORT | OVER | COUNTERFEIT_SUSPECTED | MISSING` ;
- double contrôle lorsque requis ;
- journal d'audit ;
- règles d'incident et suspension.

Aucune logique COD ne contourne le moteur financier central.

---

## 7. Custody renforcée aux points relais

Chaque point relais doit tenir un registre de garde physique par colis :

`EXPECTED -> RECEIVED -> STORED -> READY_FOR_PICKUP -> RELEASED | RETURN_INITIATED | LOST | DAMAGED | DISPUTED`.

À réception relais :

- scan identifiant colis ;
- date/heure ;
- opérateur ;
- état apparent ;
- poids si prévu ;
- anomalie/photo seulement si policy ;
- emplacement interne facultatif ;
- preuve de custody.

À remise : code/QR/autorisation -> contrôle anti-replay -> événement `released` -> commission éventuelle.

La garde physique et le paiement du relais restent deux domaines distincts.

---

## 8. Durée de stockage, colis non réclamés et abandon

Chaque point relais/provider peut avoir :

- `freeStorageDays` ;
- `maxStorageDays` ;
- frais de stockage éventuels contractuels ;
- rappels avant échéance ;
- règles de prolongation ;
- retour expéditeur après délai ;
- traitement exceptionnel si retour impossible.

Un colis non retiré ne devient jamais la propriété du relais ou de MANSA par simple expiration applicative. Le traitement suit contrat, droit local et policy.

Les notifications de retrait doivent être dédupliquées et respecter préférences/consentements.

---

## 9. Capacité relais et réservation de capacité

La capacité ne doit pas être un simple chiffre statique.

`PickupPointCapacity` peut distinguer :

- petits/moyens/grands colis ;
- poids ;
- volume ;
- catégories ;
- température si future cold-chain autorisée ;
- capacité totale ;
- capacité réservée ;
- occupation ;
- seuil d'alerte ;
- fermeture temporaire.

Lorsqu'un provider le permet, MANSA réserve de la capacité avant routage. Sinon, une marge de sécurité configurable évite de saturer le relais.

---

## 10. Emballage et prévention des dommages

Avant expédition, le système peut imposer ou recommander des exigences d'emballage selon produit : fragile, liquide, électronique, textile, pièce détachée, volumineux, etc.

Données : type d'emballage, scellé, nombre de colis, dimensions, poids, photos facultatives, déclaration fragile, exigences provider.

Un dommage ne peut pas être attribué automatiquement au transporteur si la preuve montre un emballage non conforme ; la responsabilité suit le contrat et le dossier de claim.

---

## 11. Responsabilités documentaires et Incoterms

Pour l'approvisionnement international MANSA Pro, le système doit indiquer qui est responsable de chaque document et coût : fournisseur, acheteur, marketplace, transitaire, broker ou autre partie.

Lorsque l'Incoterm est connu et applicable, il est stocké comme donnée contractuelle/versionnée et jamais déduit automatiquement d'un simple texte vendeur.

Documents possibles : facture commerciale, packing list, certificat d'origine, licences, documents transport, déclaration douane et justificatifs spécifiques pays/catégorie.

Un document manquant peut placer le shipment en `DOCUMENT_REQUIRED` ou `CUSTOMS_HOLD` sans falsification ni génération trompeuse.

---

## 12. Réconciliation bout-en-bout

La logistique internationale doit pouvoir rapprocher au minimum quatre sources :

1. commande marketplace/fournisseur ;
2. shipment/parcel/provider ;
3. facture transporteur/transitaire ;
4. paiement/ledger/settlement MANSA quand MANSA intervient financièrement.

`LogisticsReconciliationCase` détecte :

- commande sans shipment ;
- shipment sans commande ;
- poids facturé incohérent ;
- surcharge inconnue ;
- livraison déclarée sans POD ;
- COD collecté non remis ;
- remboursement sans retour requis ;
- commission relais manquante ;
- facture provider dupliquée ;
- montant devise/FX incohérent.

Aucune correction financière n'est appliquée directement depuis un événement de tracking.

---

## 13. Frais et commissions — séparation économique

Pour éviter la confusion, MANSA distingue :

- coût fournisseur ;
- coût marketplace ;
- revenu d'affiliation marketplace éventuel ;
- frais de paiement ;
- coût logistique ;
- marge/subvention logistique éventuelle ;
- commission relais ;
- commission livreur/provider si applicable ;
- taxes ;
- assurance ;
- remboursement/claim.

Une commission d'affiliation Alibaba/AliExpress/SHEIN/futur partenaire ne doit jamais être utilisée comme preuve que MANSA contrôle la livraison ou la relation contractuelle transporteur.

---

## 14. Faible réseau et mode manuel contrôlé

Les opérations terrain critiques doivent supporter une queue locale signée/logiquement protégée :

- scan custody ;
- tentative livraison ;
- POD ;
- réception relais ;
- remise relais ;
- réception entrepôt ;
- inventaire Pro à réception.

Chaque événement porte `eventId`, `deviceId`, horodatage local, horodatage serveur à sync, version, acteur, statut sync et clé d'idempotence.

En cas de conflit, les règles sont déterministes et les événements financiers ne sont jamais reconstitués depuis un cache terrain non autoritatif.

---

## 15. Continuité opérationnelle sans API provider

Un provider sans API peut être utilisé via une `ManualProviderAdapter` contrôlée :

- saisie devis ;
- création référence transport ;
- import CSV/fichier si autorisé ;
- mise à jour manuelle de milestone ;
- upload de document/preuve ;
- rapprochement facture ;
- maker-checker pour opérations sensibles.

Le mode manuel produit les mêmes objets et événements canoniques qu'un connecteur API afin de pouvoir migrer plus tard sans casser Hub/Pro.

---

## 16. KPIs et scorecards logistiques

KPIs minimaux par pays/provider/route :

- taux de livraison ;
- first-attempt delivery rate ;
- délai médian/P90 ;
- taux de colis perdus/endommagés ;
- taux de retours ;
- taux de claims ;
- écart quote -> facture ;
- taux de COD rapproché ;
- occupation relais ;
- délai moyen de retrait ;
- taux de colis non réclamés ;
- coût moyen par livraison ;
- taux de webhooks/API en erreur ;
- satisfaction/support incidents si mesurable.

Les scorecards servent à l'exploitation et au routage prudent, mais ne doivent pas contourner contractual/legal gates.

---

## 17. Tests d'acceptation supplémentaires

À ajouter au plan 44-3 :

1. adresse servie uniquement via point relais ;
2. zone non desservie ;
3. devis expiré avant checkout ;
4. poids réel supérieur au devis ;
5. client injoignable ;
6. délégation de réception puis révocation ;
7. COD cash collecté puis remis et rapproché ;
8. COD avec écart de caisse ;
9. paiement numérique à la porte confirmé uniquement par Ledger ;
10. point relais proche de saturation ;
11. colis non retiré après délai ;
12. retour automatique selon policy après stockage maximal ;
13. scan custody dupliqué ;
14. remise relais avec code déjà utilisé ;
15. emballage non conforme et claim ;
16. document douane manquant ;
17. facture transporteur avec surcharge inconnue ;
18. shipment déclaré livré sans POD ;
19. provider sans API géré en manuel ;
20. appareil terrain offline puis synchronisation ;
21. conflit de sync ;
22. affiliation marketplace séparée de la responsabilité logistique ;
23. changement de provider sur une route sans changement UX majeur ;
24. suspension instantanée d'une zone/provider depuis Control.

---

## 18. Règle de cohérence finale

MANSA Logistics Platform doit fonctionner dans des environnements où l'adresse postale formelle peut être incomplète, le réseau intermittent, la livraison coordonnée par téléphone et les responsabilités réparties entre marketplace, vendeur, transitaire, douane, hub, relais et livreur.

La plateforme orchestre et trace ; elle ne prétend pas être transporteur, assureur, broker ou détenteur d'un droit logistique sans contrat réel.

Le design doit permettre à MANSA de commencer avec redirection marketplace + transport tiers + fallback manuel, puis d'évoluer vers des intégrations API profondes sans modifier les contrats fonctionnels Hub, Pro, Agent, Control, Pricing, Ledger, Settlement et Reconciliation.