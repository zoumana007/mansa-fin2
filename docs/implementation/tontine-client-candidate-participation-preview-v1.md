# Aperçu personnel du candidat au remplacement

L’invitation approuvée présente désormais, avant consentement, les parts actives du membre remplacé, le pourcentage conservé pour chaque part et ses cotisations futures persistées non engagées. Les montants et leur total restent des entiers exacts.

L’accès reste réservé au candidat désigné, pour une décision approuvée et une sortie encore en attente. Aucun nom de co-titulaire, vote, identifiant interne ou paiement historique n’est ajouté à cette projection.

Cet aperçu ne garantit pas l’exécution. Les contrôles existants de gouvernance, KYC, règlement et intégrité des parts restent nécessaires. Le mobile relit les conditions avant consentement et bloque un serveur ancien sans aperçu.

Les tours bénéficiaires futurs sont présentés avec leur date, pourcentage et brut attendu, sans promesse de net ni encaissement garanti.

L’empreinte `REPLACEMENT_COMMITMENT_V1` couvre la décision, le candidat, le groupe, la devise, la version des règles, les parts et pourcentages, les cotisations et les tours bénéficiaires présentés. Elle reste stable malgré l’ordre de retour des données et préserve chaque unité monétaire. La lecture est cohérente en transaction sérialisable ; l’acceptation recalcule l’empreinte dans la transaction qui crée l’adhésion et son audit. Les contrôles de préparation et d’exécution la comparent ensuite au consentement enregistré. Un engagement modifié ou un ancien consentement sans empreinte ne peut pas autoriser le transfert.

Compatibilité : l’API d’acceptation exige maintenant `commitmentHash`. Les anciens clients doivent être actualisés ; aucun consentement historique n’est migré artificiellement. Une participation déjà acceptée dont les engagements changent reste bloquée et exige un traitement explicite, sans renouvellement automatique du consentement. Le dépôt sécurisé de preuves d’incident reste hors de ce correctif.

Aucun test sur PostgreSQL réel ou simulateur n’est revendiqué ici.
