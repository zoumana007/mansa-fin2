# 94 — Services publics, identité MANSA, accueil dynamique et routing PI-SPI — canonique

> **STATUT : CANONIQUE — COMPLÉMENT OBLIGATOIRE À LA CARTOGRAPHIE 92**
>
> Ce document complète `92-cartographie-produit-canonique-mansa-2026.md`. Il fixe l’UX client MANSA, l’identité transverse, les services publics configurables, l’accueil dynamique et le rôle des rails de paiement. En cas de contradiction avec une ancienne spécification inspirée d’une super-app externe, ce document prévaut.

## 1. Règle UX MANSA

MANSA ne copie pas l’organisation de Max it ni celle d’une autre super-app. Les captures, benchmarks et références externes servent uniquement d’inspiration fonctionnelle. Toute intégration externe s’adapte à la cartographie, aux moteurs et aux règles MANSA ; la cartographie MANSA ne se réorganise pas autour d’un fournisseur ou d’un partenaire.

Un fournisseur, un rail de paiement, une administration, un contenu, un partenaire ou une capability technique ne devient jamais automatiquement un espace principal de navigation.

## 2. Les six espaces principaux de l’application MANSA

La navigation principale de l’application client MANSA conserve explicitement ces six espaces :

1. `Accueil`
2. `Virements`
3. `Finances`
4. `Crédit`
5. `MANSA+`
6. `Services`

Ces six espaces sont la structure UX canonique de l’application client. Les services, partenaires, contenus, rails, produits techniques et intégrations sont routés à l’intérieur de ces espaces ou via des deep links contrôlés. Ils ne créent pas de septième espace principal par simple ajout dans MANSA Control.

## 3. Identité MANSA — capacité transverse native

L’identité est native à MANSA et transverse à la plateforme. Elle n’est pas un sous-service de l’État.

Le socle couvre notamment : compte MANSA, authentification, sessions/appareils, récupération, KYC, niveaux de vérification, justificatifs, attributs d’identité autorisés, consentements, permissions, provenance des attributs, dates d’expiration et audit.

Les identifiants publics ou nationaux, dont NINA lorsqu’applicable, ne sont récupérés, vérifiés ou réutilisés que lorsqu’une base légale, un accord, une API ou un partenaire autorisé existe réellement. Aucun document ne doit présenter une telle intégration comme active sans preuve contractuelle et juridique.

Les services publics peuvent réutiliser certains attributs déjà présents dans l’identité MANSA uniquement avec consentement ou autre base légale applicable, permission explicite par service, minimisation, journalisation de l’accès, finalité déterminée et contrôle de rétention. Une administration consomme les attributs autorisés ; elle ne devient pas propriétaire de l’identité MANSA.

## 4. Univers Services publics dans `Services`

L’espace `Services` peut exposer un univers Gouvernement/Services publics pour les démarches réellement disponibles via accord, API, intégration ou workflow autorisé : passeport, état civil, contraventions/amendes, taxes/redevances, documents administratifs, scolarité/frais publics, bourses/aides, collectivités, rendez-vous publics et futurs organismes autorisés.

Tout service possède un statut de disponibilité par pays, zone, organisme, environnement, contrat, version, dates et hard gates Legal/Security/Provider/Risk. Aucun exemple ne constitue une preuve de disponibilité réelle.

## 5. Parcours administratif générique

Le moteur doit pouvoir composer, selon le service : `informations/conditions -> pièces nécessaires -> éligibilité -> type/priorité -> bénéficiaire moi/autre si autorisé -> formulaire -> pièces -> rendez-vous si nécessaire -> tarif officiel -> frais de paiement et éventuels frais MANSA autorisés séparés -> paiement -> reçu MANSA et/ou référence officielle -> dossier -> suivi/statuts -> historique -> notifications`.

Aucune étape n’est obligatoire par défaut pour tous les services. Le workflow est versionné et piloté par configuration. Le moteur couvre lorsque pertinent délégation/procuration, mineurs/tuteurs, consentements versionnés, documents expirants, rendez-vous/queues, centre de traitement, accessibilité, faible réseau, brouillon/reprise, localisation/traduction, support/escalade, litiges, remboursement, annulation, anti-fraude, duplicate submission, multi-organismes et multi-pays.

## 6. Government Service Builder

MANSA Control doit permettre, lorsque techniquement et juridiquement possible, de créer ou modifier un service public sans republier l’application. Configuration minimale : `serviceId` stable, nom, organisme, pays/zone, description, icône, conditions, éligibilité, champs/formulaires, validations, pièces, étapes/state machine, rendez-vous/queue, délais indicatifs, tarifs/taxes, paiement, reçus/références, providers/API/webhooks, statuts et mapping provider, notifications, langues, dates d’activation/fin, permissions, SLA/support, remboursement/annulation, versioning, rollout, audit et kill switch.

Hard gates Legal, Security, Provider, Compliance et Risk sont non contournables.

## 7. Données et documents administratifs

Les pièces uploadées sont privées par défaut : stockage chiffré, accès à durée limitée, autorisation, antivirus/malware scanning, validation type/taille, traçabilité, rétention et suppression/minimisation adaptées. Le système traite document expiré/remplacé, version invalide, fournisseur indisponible, formulaire interrompu, reprise faible réseau, brouillon local sécurisé si autorisé et synchronisation idempotente.

## 8. Tarifs publics et vérité financière

Toujours distinguer montant officiel de l’administration, taxe/redevance officielle, frais provider/paiement, éventuels frais MANSA autorisés et total payé. Un frais MANSA ne doit jamais être présenté comme tarif officiel.

Le `Pricing & Commission Engine` applique une règle versionnée avec snapshot immuable. La vérité financière reste `Payment -> Ledger -> Settlement -> Reconciliation`. Le succès du paiement et le succès de la démarche administrative sont deux états distincts ; `PAYMENT_SUCCEEDED` peut coexister avec `APPLICATION_PENDING_PROVIDER`.

## 9. Reçus et preuves

Distinguer reçu de paiement MANSA, référence transaction MANSA, reçu/référence officielle réellement fournie, statut financier et statut administratif. QR, code, signature ou référence officielle ne sont générés comme preuve de l’organisme que si l’intégration l’autorise. MANSA ne fabrique jamais une preuve administrative.

## 10. Accueil, Services et moteur de placements

Un service public, film, sport, contenu TV, partenaire ou autre service peut être disponible dans `Services`, retrouvé via recherche, mis en avant sur `Accueil` via bannière/carte/section dynamique ou atteint via deep link contrôlé. Cela ne change jamais les six espaces principaux.

MANSA Control pilote média, texte, CTA, ordre, priorité, audience, pays, segment, langue, dates/heures, destination, deep link, entitlement, fréquence, campagne, A/B test si disponible, version d’app, dépendances, fallback, kill switch et analytics minimisés. Si la destination est indisponible, illégale, non entitlementée ou coupée, le placement peut être masqué automatiquement.

## 11. PI-SPI/BCEAO — règle canonique

Le PI-SPI/BCEAO est principalement une infrastructure/rail sous-jacent, selon statut réglementaire, contrats et accès effectif de MANSA ou de ses partenaires. Il n’est pas un gros bouton ou un espace client par défaut.

Le client reste dans l’expérience MANSA, notamment `Virements` ou un paiement. Le `Payment Routing Engine` choisit le rail autorisé. Le nom du rail n’est affiché que s’il est utile ou requis. Ne jamais affirmer que MANSA est participante directe ou connectée directement au PI-SPI sans preuve réglementaire et contractuelle.

## 12. Payment Routing Engine

Le routage abstrait rail interopérable/PI-SPI, banques, Mobile Money, cartes et futurs rails autorisés. Il sélectionne selon pays, devise, bénéficiaire, capabilities, disponibilité/health, coût, SLA, montant, limites, conformité, risque, entitlement et contrat.

Exigences : state machine, `idempotencyKey`, référence MANSA stable, corrélation provider, webhooks validés/signés lorsque pertinent, replay protection, retries bornés, observabilité, ledger, settlement, reconciliation, dispute/support et audit.

Failover uniquement s’il est légal, sûr et sans risque de double paiement. Après timeout ou état inconnu, résoudre autant que possible le statut du premier rail avant reroutage. `UNKNOWN/PENDING` n’est pas un échec certain.

## 13. MANSA Control — control plane total

Administrer sans recoder les changements prévus comme configurables : visibilité, ordre, pays, segments, entitlements, offres, prix/frais/commissions, providers, services, formulaires, workflows, bannières, contenus, partenaires, rollouts, feature flags, scheduled changes, maker-checker, audit, maintenance, status et kill switches. Les changements sensibles conservent qui/quand/ancienne valeur/nouvelle valeur/raison/approbateur/date d’effet/scope.

## 14. Séparation des rôles et sécurité

RBAC/ABAC, maker-checker, séparation Product/Operations/Finance/Compliance/Security, audit immuable des actions critiques, secrets provider en vault, scopes minimaux et isolation par pays/organisation/tenant. Empêcher duplicate submission/replay ; les opérations financières et soumissions compatibles utilisent idempotence et références stables.

## 15. Statuts génériques

Séparer `paymentStatus`, `administrativeCaseStatus`, `providerStatus`, `documentStatus`, `appointmentStatus` et `refundStatus` si applicable. Conserver aussi le statut brut provider pour audit/support. Une maintenance provider produit un message clair et un parcours de reprise, jamais une fausse réussite métier.

## 16. Critères d’acceptation obligatoires

1. Service public visible dans `Services` sans nouvel espace principal.
2. Mise en avant `Accueil` par bannière sans release si composant déjà supporté.
3. Identité MANSA préremplit uniquement avec consentement/permission applicable.
4. Refus de consentement empêche le partage sans casser l’identité.
5. Tarif officiel séparé des frais.
6. Paiement réussi + dossier administratif en attente est supporté.
7. Échec, timeout et état inconnu sont distincts.
8. Duplicate submission est contrôlé.
9. Provider indisponible ne produit pas de fausse réussite.
10. Brouillon/reprise faible réseau fonctionne si autorisé.
11. Document expiré géré proprement.
12. Rendez-vous séparé du paiement.
13. Autre bénéficiaire uniquement si autorisé et permissions/procurations valides.
14. PI-SPI sélectionnable en backend sans bouton dédié obligatoire.
15. Autre rail sélectionnable par règles.
16. Failover bloqué si risque de double paiement non résolu.
17. Reçu MANSA distinct de la preuve officielle.
18. Changement dynamique Control sans nouvelle version app.
19. Service désactivé retiré selon politique de propagation/cache.
20. Country/legal/provider gates avant exposition/exécution.
21. RBAC/ABAC et isolation respectés.
22. Analytics/logs minimisés avec rétention.

## 17. Règle de non-invention

Toute capacité gouvernementale, bancaire, PI-SPI, Mobile Money, carte ou autre reste dans un statut explicite tel que `PLANNED`, `MOCK`, `SANDBOX` ou `PILOT` tant qu’un accord réel, un accès technique et les validations nécessaires ne sont pas établis.