# Tontine Client — gestion collective du remplacement

## Parcours livré

Depuis **Règles → Demandes et assistance → Gestion des remplacements** :

1. le créateur actif choisit une demande de sortie en attente, un candidat Mansa et la fin du vote via le calendrier natif ;
2. un récapitulatif explicite précède la proposition, avec revalidation des données serveur ;
3. les membres actifs peuvent approuver, refuser ou s'abstenir sur une décision encore ouverte, avec confirmation de leur vote enregistré ;
4. le candidat utilise le parcours d'invitation et d'acceptation livré précédemment ;
5. les membres consultent les contrôles de consentement, KYC, accord collectif, parts, preuves de position et situation financière ;
6. le créateur peut confirmer l'exécution uniquement si le serveur et les contrôles détaillés la permettent. Le serveur conserve son exigence MFA et ses vérifications transactionnelles.

Le récapitulatif présente les répartitions actuelles des parts lorsque la demande de sortie est accessible, les montants exacts confirmés/non réglés/en retard/futurs, ainsi que les nombres de cotisations et de tours transférables. Il s'agit d'une photographie recontrôlée avant exécution, pas d'une promesse de règlement.

## Sécurité et confirmation

- Aucun montant financier, quorum, identité interne de membre ou résultat comptable n'est choisi par le Client lors de l'exécution.
- Les réponses de contrôles sont validées à l'exécution avant rendu : types des états, montants sous forme de chaînes entières, compteurs et structure du plan de transfert.
- Les contrôles frais doivent correspondre au récapitulatif accepté. Des prérequis incomplets ou une position future vide bloquent l'action.
- Les propositions, votes et décisions exécutées sont relus depuis les données persistées ; aucune réussite n'est déduite d'un simple clic ou d'un HTTP 200.
- Un résultat incertain interdit une nouvelle mutation jusqu'à actualisation, sans relance automatique. Le hook existant protège les doubles actions et les composants démontés.
- Une réponse `REQUIRES_MANUAL_REVIEW` exige un dossier de litige accessible ayant la bonne référence de décision. Elle n'est jamais présentée comme un remplacement exécuté.
- Une demande de revue seule ne réutilise pas l'endpoint d'exécution : dans un cas bloqué, le Client renvoie vers l'ouverture de litige, évitant qu'une demande non financière puisse devenir une exécution après un changement concurrent.

## Limites et vérification restante

Le transfert reste celui des positions futures intactes, selon la politique serveur existante. Les successions, remboursements, changements de créateur et obligations déjà engagées restent soumis à leurs revues internes ; aucun règlement artificiel n'est ajouté.

Le détail du calendrier et des parts repris par le candidat, son empreinte d’engagement et le renouvellement de son consentement sont désormais décrits dans `tontine-client-candidate-participation-preview-v1.md`. Le dépôt et le téléchargement privés des preuves d’incident sont décrits dans `tontine-incident-documents.md`. La validation interactive sur appareil/API/base réels reste à effectuer. Ce lot ne déclare ni toute la Tontine ni l'application Client terminées. Aucun simulateur n'est lancé sans demande.

Les tests mobiles couvrent notamment les droits, les états obsolètes, les trois choix de vote, l'absence de relance automatique, les réponses incomplètes, les contrôles divergents, le refus MFA, la revue manuelle et les confirmations persistantes. Les tests serveur Tontine existants vérifient la préservation du Ledger et des répartitions de parts partagées.
