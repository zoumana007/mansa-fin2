import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  acceptClientTontineParticipationShare,
  acceptClientTontineTerms,
  refreshClientTontineKyc,
  prepareClientTontinePayout,
  requestClientTontinePayoutReview,
  type ClientTontineSummary,
  type ClientTontineContributionScheduleItem,
  type ClientTontinePayout,
} from "../api/tontines";
import { formatMinorAmount } from "../api/wallet";
import {
  TontineButton,
  TontineFact,
  TontineHeader,
  TontineSection,
  tontineColors,
  tontineStyles as styles,
} from "../components/TontinePrimitives";
import { useTontineAction } from "../hooks/useTontineAction";
import { TontineStartScreen } from "./TontineStartScreen";
import { TontineInvitationsScreen } from "./TontineInvitationsScreen";
import { TontineShareCreationScreen } from "./TontineShareCreationScreen";
import { TontineRotationScreen } from "./TontineRotationScreen";
import { TontineGovernanceScreen } from "./TontineGovernanceScreen";
import { TontineSupportScreen } from "./TontineSupportScreen";
import { TontineRefundReceiptsScreen } from "./TontineRefundReceiptsScreen";
import {
  contributionAction,
  loadTontineJourney,
  tontineCollectionProgress,
  tontineDate,
  tontineLabel,
  type TontineJourney,
} from "../services/tontine-journey";
import {
  TontineContributionScreen,
  TontineDistributionScreen,
  TontineReceiptScreen,
} from "./TontineFinancialScreen";

const tabs = ["Calendrier", "Parts", "Versements", "Règles"] as const;
type Tab = (typeof tabs)[number];
type Page =
  | { kind: "refund-receipts" }
  | { kind: "support" }
  | { kind: "governance" }
  | { kind: "start" }
  | { kind: "invitations" }
  | { kind: "share-creation" }
  | { kind: "rotation" }
  | { kind: "share-swap" }
  | { kind: "contribution"; record: ClientTontineContributionScheduleItem }
  | { kind: "receipt"; roundNumber: number }
  | { kind: "distribution"; payout: ClientTontinePayout };

export function TontineDetailScreen({
  session,
  connectionState,
  group,
  ownHandle,
  onBack,
}: ClientRuntime & {
  session: ClientSession;
  group: ClientTontineSummary;
  ownHandle: string | null;
  onBack: () => void;
}) {
  const [data, setData] = useState<TontineJourney | null>(null);
  const [tab, setTab] = useState<Tab>("Calendrier");
  const [month, setMonth] = useState<string | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const online = connectionState === "online";
  const action = useTontineAction(`${session.accessToken}:${group.publicReference}`, online);
  const refresh = () => {
    setRevision((value) => value + 1);
  };
  useEffect(() => {
    if (!online) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    void loadTontineJourney(session, group.publicReference)
      .then((value) => {
        if (!cancelled) setData(value);
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Impossible de synchroniser cette tontine. Actualisez avant toute action financière.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, group.publicReference, online, revision]);
  const safe = online && !loading && error === "" && !action.busy;
  const backToDetail = () => {
    setPage(null);
    refresh();
  };
  const runtime = {
    session,
    connectionState,
    reference: group.publicReference,
    onBack: backToDetail,
  };
  if (page?.kind === "receipt")
    return <TontineReceiptScreen {...runtime} roundNumber={page.roundNumber} />;
  if (page?.kind === "refund-receipts")
    return (
      <TontineRefundReceiptsScreen
        key={`${session.apiBaseUrl}:${session.accessToken}:${group.publicReference}`}
        {...runtime}
      />
    );
  if (page?.kind === "support") return <TontineSupportScreen {...runtime} ownHandle={ownHandle} />;
  if (page?.kind === "governance")
    return (
      <TontineGovernanceScreen key={group.publicReference} {...runtime} ownHandle={ownHandle} />
    );
  if (page?.kind === "start") return <TontineStartScreen {...runtime} />;
  if (page?.kind === "invitations") return <TontineInvitationsScreen {...runtime} />;
  if (page?.kind === "share-creation") return <TontineShareCreationScreen {...runtime} />;
  if (page?.kind === "rotation" || page?.kind === "share-swap")
    return (
      <TontineRotationScreen
        key={page.kind}
        kind={page.kind === "share-swap" ? "SHARE_ROTATION_SWAP" : "INITIAL_SHARE_ROTATION"}
        {...runtime}
        creator={group.members.some((member) => member.role === "CREATOR")}
        activeMember={
          ownHandle !== null &&
          (data?.detail.members.some(
            (member) =>
              member.status === "ACTIVE" && member.user.profile?.mansaIdentifier === ownHandle,
          ) ??
            false)
        }
      />
    );
  if (data !== null && page?.kind === "contribution")
    return (
      <TontineContributionScreen
        {...runtime}
        initial={page.record}
        currencyCode={data.detail.currencyCode}
      />
    );
  if (data !== null && page?.kind === "distribution")
    return (
      <TontineDistributionScreen
        {...runtime}
        payout={page.payout}
        currencyCode={data.detail.currencyCode}
        onPaid={refresh}
      />
    );
  const money = (amount: string) =>
    formatMinorAmount(amount, data?.detail.currencyCode ?? group.currencyCode);
  const creator = group.members.some((member) => member.role === "CREATOR");
  const months =
    data === null ? [] : [...new Set(data.rounds.map((round) => round.dueAt.slice(0, 7)))];
  const activeMonth = month !== null && months.includes(month) ? month : null;
  return (
    <View style={styles.screen}>
      <TontineHeader
        title={group.name}
        onBack={onBack}
        onRefresh={refresh}
        disabled={!online || loading || action.busy}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={local.tabBar}
        contentContainerStyle={local.tabs}
        accessibilityRole="tablist"
      >
        {tabs.map((name) => (
          <MotionPressable
            key={name}
            accessibilityRole="tab"
            accessibilityLabel={name}
            accessibilityState={{ selected: tab === name }}
            onPress={() => {
              setTab(name);
            }}
            style={[local.tab, tab === name && local.selectedTab]}
          >
            <Text
              style={{
                color: tab === name ? tontineColors.text : tontineColors.muted,
                fontWeight: "600",
              }}
            >
              {name}
            </Text>
          </MotionPressable>
        ))}
      </ScrollView>
      <ScrollView contentContainerStyle={styles.content}>
        {!online ? (
          <Text accessibilityLiveRegion="polite" style={styles.subtitle}>
            Hors ligne. Les informations affichées peuvent être anciennes ; aucune opération
            financière ne peut être confirmée.
          </Text>
        ) : null}
        {loading ? (
          <ActivityIndicator
            accessibilityLabel="Synchronisation de la tontine"
            color={tontineColors.accent}
          />
        ) : null}
        {error || action.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error || action.error}
          </Text>
        ) : null}
        {action.notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {action.notice}
          </Text>
        ) : null}
        {data === null ? null : (
          <>
            {tab === "Règles" ? (
              <TontineButton
                secondary
                disabled={!safe}
                onPress={() => {
                  setPage({ kind: "support" });
                }}
              >
                Demandes et assistance
              </TontineButton>
            ) : null}
            {tab === "Règles" || tab === "Calendrier" ? (
              <TontineButton
                secondary
                disabled={!safe}
                onPress={() => {
                  setPage({ kind: "governance" });
                }}
              >
                Décisions du groupe
              </TontineButton>
            ) : null}
            {tab === "Parts" && ["ACTIVE", "PAUSED"].includes(data.detail.status) ? (
              <TontineButton
                secondary
                disabled={!safe}
                onPress={() => {
                  setPage({ kind: "share-swap" });
                }}
              >
                Permutations et votes
              </TontineButton>
            ) : null}
            {tab === "Parts" ? (
              <TontineButton
                secondary
                disabled={!safe}
                onPress={() => {
                  setPage({ kind: "rotation" });
                }}
              >
                Ordre des tours et votes
              </TontineButton>
            ) : null}
            {creator &&
            tab === "Parts" &&
            ["DRAFT", "PENDING_CONFIGURATION", "PENDING_MEMBERS"].includes(data.detail.status) ? (
              <TontineButton
                secondary
                disabled={!safe}
                onPress={() => {
                  setPage({ kind: "share-creation" });
                }}
              >
                Proposer une part
              </TontineButton>
            ) : null}
            {creator &&
            [
              "DRAFT",
              "PENDING_CONFIGURATION",
              "PENDING_VERIFICATION",
              "PENDING_MEMBERS",
              "READY_TO_START",
            ].includes(data.detail.status) ? (
              <TontineButton
                secondary
                disabled={!safe}
                onPress={() => {
                  setPage({ kind: "invitations" });
                }}
              >
                Gérer les invitations
              </TontineButton>
            ) : null}
            {creator && ["DRAFT", "READY_TO_START"].includes(data.detail.status) ? (
              <TontineButton
                secondary
                disabled={!safe}
                onPress={() => {
                  setPage({ kind: "start" });
                }}
              >
                Vérifier le démarrage
              </TontineButton>
            ) : null}
            <View style={styles.section}>
              <Text style={styles.title}>{tontineLabel(data.detail.status)}</Text>
              <Text style={styles.subtitle}>
                {money(data.detail.contributionAmount)} par part ·{" "}
                {tontineLabel(data.detail.frequency)}
              </Text>
            </View>
            {tab === "Calendrier" ? (
              <>
                <TontineSection title="Mes cotisations">
                  {data.contributions.length === 0 ? (
                    <Text style={styles.subtitle}>
                      Le calendrier personnel apparaîtra après activation de la tontine.
                    </Text>
                  ) : (
                    data.contributions.map((item) => (
                      <View key={item.publicReference} style={styles.row}>
                        <Text style={styles.heading}>
                          Tour {String(item.round.roundNumber)} · {tontineDate(item.dueAt)}
                        </Text>
                        <TontineFact
                          label={tontineLabel(item.status)}
                          value={money(item.amountDue)}
                        />
                        <Text style={styles.subtitle}>
                          Votre cotisation selon vos parts. Le tarif final est vérifié lors de la
                          préparation.
                        </Text>
                        <TontineButton
                          secondary
                          disabled={!safe}
                          onPress={() => {
                            setPage({ kind: "contribution", record: item });
                          }}
                        >
                          {contributionAction(item.status, data.detail.status, safe) === null
                            ? "Voir la cotisation"
                            : item.status === "INITIATED"
                              ? "Confirmer ma cotisation"
                              : "Régler ma cotisation"}
                        </TontineButton>
                      </View>
                    ))
                  )}
                </TontineSection>
                <TontineSection title="Calendrier des tours">
                  <Text style={styles.subtitle}>Dates et échéances affichées en UTC.</Text>
                  {months.length > 1 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.actions}
                    >
                      <TontineButton
                        secondary={month !== null}
                        onPress={() => {
                          setMonth(null);
                        }}
                      >
                        Tous
                      </TontineButton>
                      {months.map((key) => (
                        <TontineButton
                          key={key}
                          secondary={month !== key}
                          onPress={() => {
                            setMonth(key);
                          }}
                        >
                          {new Date(`${key}-01T12:00:00Z`).toLocaleDateString("fr-FR", {
                            month: "long",
                            year: "numeric",
                            timeZone: "UTC",
                          })}
                        </TontineButton>
                      ))}
                    </ScrollView>
                  ) : null}
                  {data.rounds.length === 0 ? (
                    <Text style={styles.subtitle}>
                      Aucun tour généré. Une part active correspondra à un tour après activation.
                    </Text>
                  ) : (
                    data.rounds
                      .filter(
                        (round) => activeMonth === null || round.dueAt.startsWith(activeMonth),
                      )
                      .map((round) => {
                        const progress = tontineCollectionProgress(
                          round.expectedGrossAmount,
                          round.confirmedGrossAmount,
                        );
                        return (
                          <View key={round.roundNumber} style={styles.row}>
                            <Text style={styles.heading}>
                              Tour {String(round.roundNumber)} · {tontineDate(round.dueAt)}
                            </Text>
                            <Text style={styles.subtitle}>{tontineLabel(round.payoutStatus)}</Text>
                            <TontineFact
                              label="Collecté / brut attendu"
                              value={`${money(round.confirmedGrossAmount)} / ${money(round.expectedGrossAmount)}`}
                            />
                            <View
                              accessibilityRole="progressbar"
                              accessibilityLabel={`Collecte du tour ${String(round.roundNumber)}`}
                              accessibilityValue={{ min: 0, max: 100, now: progress }}
                              style={local.progress}
                            >
                              <View
                                style={[
                                  local.progressFill,
                                  { width: `${String(progress)}%` as `${number}%` },
                                ]}
                              />
                            </View>
                            {round.beneficiaryParticipationShare === null ? (
                              <Text style={styles.subtitle}>
                                Bénéficiaire :{" "}
                                {round.beneficiaryMember?.user.profile?.firstName ?? "À confirmer"}
                              </Text>
                            ) : (
                              round.beneficiaryParticipationShare.holders.map((holder, index) => (
                                <Text key={index} style={styles.subtitle}>
                                  {holder.member.user.profile?.firstName ?? "Participant"} ·{" "}
                                  {String(holder.allocationBps / 100).replace(".", ",")} %
                                </Text>
                              ))
                            )}
                            {round.graceEndsAt === null ? null : (
                              <Text style={styles.subtitle}>
                                Fin du délai de grâce : {tontineDate(round.graceEndsAt)}
                              </Text>
                            )}
                          </View>
                        );
                      })
                  )}
                </TontineSection>
              </>
            ) : tab === "Parts" ? (
              <>
                <TontineSection title="Parts et répartitions">
                  <Text style={styles.subtitle}>
                    Une part active = un tour. Les parts partagées conservent leurs bénéficiaires et
                    leurs pourcentages.
                  </Text>
                  {data.shares.length === 0 ? (
                    <Text style={styles.subtitle}>
                      Aucune part explicite configurée. Les anciennes tontines peuvent conserver un
                      tour par membre.
                    </Text>
                  ) : (
                    data.shares.map((share) => {
                      const own = share.holders.find(
                        (holder) =>
                          ownHandle !== null &&
                          holder.member.user.profile?.mansaIdentifier === ownHandle,
                      );
                      return (
                        <View key={share.publicReference} style={styles.row}>
                          <Text style={styles.heading}>
                            Part {String(share.shareNumber)} ·{" "}
                            {share.payoutMode === "SHARED" ? "Partagée" : "Individuelle"}
                          </Text>
                          <Text style={styles.subtitle}>{tontineLabel(share.status)}</Text>
                          {share.holders.map((holder, index) => (
                            <TontineFact
                              key={index}
                              label={`${holder.member.user.profile?.firstName ?? "Participant"}${holder.acceptedAt === null ? " · Accord attendu" : " · Accord reçu"}`}
                              value={`${String(holder.allocationBps / 100).replace(".", ",")} %`}
                            />
                          ))}
                          {own?.acceptedAt === null ? (
                            <TontineButton
                              disabled={!safe || !data.terms.acceptance.current}
                              onPress={() => {
                                void action.run(
                                  () =>
                                    acceptClientTontineParticipationShare(
                                      session,
                                      group.publicReference,
                                      share.publicReference,
                                    ),
                                  refresh,
                                  "Votre participation est acceptée.",
                                );
                              }}
                            >
                              Accepter ma participation
                            </TontineButton>
                          ) : null}
                        </View>
                      );
                    })
                  )}
                </TontineSection>
                <TontineSection title="Membres">
                  {data.detail.members.map((member, index) => (
                    <View key={index} style={styles.row}>
                      <Text style={styles.heading}>
                        {member.user.profile?.firstName ?? "Participant"}
                      </Text>
                      <Text style={styles.subtitle}>
                        {member.user.profile?.mansaIdentifier === null ||
                        member.user.profile === null
                          ? ""
                          : `@${member.user.profile.mansaIdentifier}`}{" "}
                        · {tontineLabel(member.status)}
                        {member.role === "CREATOR" ? " · Créateur" : ""}
                      </Text>
                    </View>
                  ))}
                </TontineSection>
              </>
            ) : tab === "Versements" ? (
              <TontineSection title="Versements des tours">
                <TontineButton
                  disabled={!safe}
                  onPress={() => {
                    setPage({ kind: "refund-receipts" });
                  }}
                >
                  Mes remboursements et reçus
                </TontineButton>
                <Text style={styles.subtitle}>
                  La collecte, les contrôles et le versement sont distincts. Aucun versement n’est
                  affiché comme reçu avant confirmation du Ledger.
                </Text>
                {data.rounds.length === 0 ? (
                  <Text style={styles.subtitle}>Aucun tour à distribuer pour le moment.</Text>
                ) : (
                  data.rounds.map((round) => {
                    const payout = data.payouts.find(
                      (item) => item.roundNumber === round.roundNumber,
                    );
                    return (
                      <View key={round.roundNumber} style={styles.row}>
                        <Text style={styles.heading}>
                          Tour {String(round.roundNumber)} ·{" "}
                          {tontineLabel(payout?.status ?? round.payoutStatus)}
                        </Text>
                        {payout === undefined ? (
                          <TontineFact
                            label="Brut attendu"
                            value={money(round.expectedGrossAmount)}
                          />
                        ) : (
                          <>
                            <TontineFact label="Brut" value={money(payout.amounts.gross)} />
                            <TontineFact
                              label="Frais / taxes"
                              value={`${money(payout.amounts.fee)} / ${money(payout.amounts.tax)}`}
                            />
                            <TontineFact label="Net réparti" value={money(payout.amounts.net)} />
                          </>
                        )}
                        {creator && round.payoutStatus === "NOT_READY" ? (
                          <TontineButton
                            secondary
                            disabled={
                              !safe ||
                              data.detail.status !== "ACTIVE" ||
                              Date.parse(round.dueAt) > Date.now() ||
                              round.confirmedGrossAmount !== round.expectedGrossAmount
                            }
                            onPress={() => {
                              void action.run(
                                () =>
                                  requestClientTontinePayoutReview(
                                    session,
                                    group.publicReference,
                                    round.roundNumber,
                                  ),
                                refresh,
                                "La revue de distribution est demandée.",
                              );
                            }}
                          >
                            Demander les contrôles
                          </TontineButton>
                        ) : null}
                        {creator &&
                        round.payoutStatus === "PENDING_REVIEW" &&
                        payout === undefined ? (
                          <TontineButton
                            secondary
                            disabled={!safe || data.detail.status !== "ACTIVE"}
                            onPress={() => {
                              void action.run(
                                () =>
                                  prepareClientTontinePayout(
                                    session,
                                    group.publicReference,
                                    round.roundNumber,
                                  ),
                                refresh,
                                "Préparation enregistrée. Les deux validations internes restent nécessaires.",
                              );
                            }}
                          >
                            Préparer le versement
                          </TontineButton>
                        ) : null}
                        {creator && payout?.status === "APPROVED" ? (
                          <TontineButton
                            disabled={!safe || data.detail.status !== "ACTIVE"}
                            onPress={() => {
                              setPage({ kind: "distribution", payout });
                            }}
                          >
                            Vérifier avant de verser
                          </TontineButton>
                        ) : null}
                        {payout?.status === "PAID" ? (
                          <TontineButton
                            secondary
                            disabled={!safe}
                            onPress={() => {
                              setPage({ kind: "receipt", roundNumber: round.roundNumber });
                            }}
                          >
                            Consulter mon reçu
                          </TontineButton>
                        ) : null}
                      </View>
                    );
                  })
                )}
              </TontineSection>
            ) : (
              <>
                <TontineSection title="Règles de la tontine">
                  <TontineFact label="Version des conditions" value={data.terms.termsVersion} />
                  <TontineFact label="Début" value={tontineDate(data.terms.startDate)} />
                  <TontineFact
                    label="Ordre des tours"
                    value={tontineLabel(data.terms.rotationMethod)}
                  />
                  <TontineFact
                    label="Fréquence"
                    value={tontineLabel(data.terms.contribution.frequency)}
                  />
                  <TontineFact
                    label="Montant par part"
                    value={money(data.terms.contribution.amount)}
                  />
                  <TontineFact
                    label="Participants attendus"
                    value={String(data.detail.memberTargetCount)}
                  />
                  <Text style={styles.subtitle}>
                    {data.detail.description ??
                      "Les cotisations et distributions suivent les règles acceptées par les membres."}
                  </Text>
                  <Text style={styles.subtitle}>
                    {data.terms.activeRule?.gracePeriodMinutes === null ||
                    data.terms.activeRule === null
                      ? "Aucun délai de grâce renseigné."
                      : `Délai de grâce : ${String(data.terms.activeRule.gracePeriodMinutes)} minutes.`}
                  </Text>
                </TontineSection>
                <TontineSection title="Parts et gouvernance">
                  <Text style={styles.subtitle}>
                    {data.terms.policies.share?.multipleIndividualPartsAllowed === true
                      ? "Plusieurs parts individuelles sont autorisées."
                      : "Une seule part individuelle par membre."}{" "}
                    {data.terms.policies.share?.coOwnedPartsAllowed === true
                      ? "Les parts à deux ou trois bénéficiaires sont autorisées."
                      : "Les parts partagées ne sont pas activées."}
                  </Text>
                  <Text style={styles.subtitle}>
                    Maximum par membre : {String(data.terms.policies.share?.maxPartsPerMember ?? 1)}{" "}
                    part(s).
                  </Text>
                  <Text style={styles.subtitle}>
                    {data.terms.policies.governance?.memberApprovalRequiredForMaterialChanges ===
                    true
                      ? "Les changements importants nécessitent l’accord des membres."
                      : "Les décisions suivent la politique de gouvernance enregistrée."}
                  </Text>
                </TontineSection>
                <TontineSection title="Décès ou incapacité">
                  <Text style={styles.subtitle}>
                    {data.terms.policies.death === null
                      ? "Aucune politique décès explicite enregistrée. Un incident nécessite une revue dédiée."
                      : `Politique : ${{ FAMILY_PROTECTION: "protection de la famille", SUCCESSION_RESPONSIBILITY: "responsabilité de la succession", GROUP_CONTINUITY: "continuité du groupe" }[data.terms.policies.death.policy]}.`}
                  </Text>
                  {data.terms.policies.death === null ? null : (
                    <Text style={styles.subtitle}>
                      Cotisations après décès :{" "}
                      {
                        {
                          WAIVE: "renonciation selon la politique acceptée",
                          GROUP_SOLIDARITY: "solidarité du groupe",
                          SUCCESSION_CONTINUES: "poursuite par la succession",
                          REPLACEMENT: "remplacement encadré",
                        }[data.terms.policies.death.contributionAfterDeath]
                      }
                      .{" "}
                      {data.terms.policies.death.requireBeneficiary
                        ? "Un proche bénéficiaire doit être renseigné."
                        : "La désignation d’un proche n’est pas obligatoire."}{" "}
                      Aucun versement successoral automatique.
                    </Text>
                  )}
                </TontineSection>
                <TontineSection title="Mon accord">
                  <Text style={styles.subtitle}>
                    {data.terms.acceptance.current
                      ? `Conditions acceptées${data.terms.acceptance.acceptedAt === null ? "." : ` le ${tontineDate(data.terms.acceptance.acceptedAt)}.`}`
                      : "Lisez les règles avant de les accepter. L’acceptation d’une invitation ne suffit pas."}
                  </Text>
                  {data.terms.acceptance.current ? null : (
                    <TontineButton
                      disabled={!safe}
                      onPress={() => {
                        void action.run(
                          () =>
                            acceptClientTontineTerms(
                              session,
                              group.publicReference,
                              data.terms.termsVersion,
                            ),
                          refresh,
                          "Conditions acceptées.",
                        );
                      }}
                    >
                      Accepter ces conditions
                    </TontineButton>
                  )}
                  <TontineButton
                    secondary
                    disabled={!safe}
                    onPress={() => {
                      void action.run(
                        () => refreshClientTontineKyc(session, group.publicReference),
                        refresh,
                        "Éligibilité actualisée.",
                      );
                    }}
                  >
                    Actualiser mon éligibilité
                  </TontineButton>
                </TontineSection>
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const local = StyleSheet.create({
  tabBar: { flexGrow: 0, maxHeight: 64 },
  tabs: { padding: 12, gap: 8 },
  tab: { paddingVertical: 12, paddingHorizontal: 16, minHeight: 44, borderRadius: 22 },
  selectedTab: {
    backgroundColor: tontineColors.surface,
    borderColor: tontineColors.border,
    borderWidth: 1,
  },
  progress: {
    height: 4,
    borderRadius: 2,
    backgroundColor: tontineColors.border,
    overflow: "hidden",
  },
  progressFill: { height: 4, backgroundColor: tontineColors.accent },
});
