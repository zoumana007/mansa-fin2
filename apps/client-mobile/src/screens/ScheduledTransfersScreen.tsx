import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import { openScheduledSupportTicket, SupportRequestError } from "../api/support";
import {
  createTransferIdempotencyKey,
  getScheduledTransfers,
  getScheduledTransferRuns,
  majorAmountToMinor,
  transitionScheduledTransfer,
} from "../api/transfers";
import type { ScheduledTransfer, ScheduledTransferRun } from "../api/transfers";
import {
  buildScheduledTiming,
  formatScheduledExecution,
  scheduledCalendarDays,
  scheduledFrequencyLabels,
  scheduledUpcomingEntries,
} from "../api/scheduled-transfer-form";
import {
  closeScheduledCreation,
  loadScheduledCreation,
  submitScheduledCreation,
  type ScheduledCreation,
} from "../services/scheduled-transfer-creation";
import { formatMinorAmount, getWalletContext } from "../api/wallet";
import type { ClientWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { SupportScreen } from "./SupportScreen";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";

const scheduledTheme = clientSpaceThemes.transfers;
const statusLabels: Record<string, string> = {
  ACTIVE: "Actif",
  PAUSED: "En pause",
  CANCELLED: "Annulé",
  COMPLETED: "Terminé",
  FAILED: "En échec",
};
const runLabels: Record<ScheduledTransferRun["status"], string> = {
  PROCESSING: "En cours",
  COMPLETED: "Exécuté",
  FAILED: "Échec confirmé",
  UNDER_REVIEW: "À vérifier",
  UNCONFIRMED: "Résultat non confirmé",
  REVERSED: "Virement extourné",
};

export function ScheduledTransfersScreen(props: ClientRuntime) {
  return (
    <ScheduledTransferJourney
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function ScheduledTransferJourney({ connectionState, session }: ClientRuntime) {
  const content = useRef<ScrollView>(null);
  const [items, setItems] = useState<ScheduledTransfer[]>([]);
  const [historyReference, setHistoryReference] = useState<string | null>(null);
  const [historyItems, setHistoryItems] = useState<ScheduledTransferRun[]>([]);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const historyRevision = useRef(0);
  const supportPending = useRef(false);
  const [detailRunId, setDetailRunId] = useState<string | null>(null);
  const [supportTicketId, setSupportTicketId] = useState<string | null>(null);
  const [supportBusy, setSupportBusy] = useState(false);
  const [supportError, setSupportError] = useState<string | null>(null);
  const [handle, setHandle] = useState("");
  const [amount, setAmount] = useState("");
  const [frequency, setFrequency] = useState<ScheduledTransfer["frequency"]>("ONCE");
  const [intervalDays, setIntervalDays] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [maxOccurrences, setMaxOccurrences] = useState("");
  const calendarDays = useMemo(() => scheduledCalendarDays(), []);
  const [executionDate, setExecutionDate] = useState(() => dateKey(calendarDays[0]));
  const [executionTime, setExecutionTime] = useState("09:00");
  const [currency, setCurrency] = useState<string | null>(null);
  const [wallet, setWallet] = useState<ClientWalletContext | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [scheduleUnavailable, setScheduleUnavailable] = useState(false);
  const readRevision = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const mutation = useRef(false);
  const [pendingCreation, setPendingCreation] = useState<ScheduledCreation | null>(null);
  const [closurePending, setClosurePending] = useState(false);
  const [creationStorage, setCreationStorage] = useState<"loading" | "ready" | "error">("loading");
  const apiBaseUrl = session?.apiBaseUrl;
  const payerWalletId = session?.payerWalletId;
  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined) return;
    let active = true;
    void loadScheduledCreation({ apiBaseUrl, payerWalletId })
      .then((command) => {
        if (!active) return;
        setPendingCreation(command);
        setCreationStorage("ready");
      })
      .catch(() => {
        if (active) setCreationStorage("error");
      });
    return () => {
      active = false;
    };
  }, [apiBaseUrl, payerWalletId]);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const revision = ++readRevision.current;
    setRefreshing(true);
    const [transfers, context] = await Promise.allSettled([
      getScheduledTransfers(session),
      withDocumentRequestDeadline((signal) =>
        getWalletContext(session, (input, init) => fetch(input, { ...init, signal })),
      ),
    ]);
    if (revision !== readRevision.current) return;
    if (transfers.status === "fulfilled" && Array.isArray(transfers.value)) {
      setItems(transfers.value);
      setScheduleUnavailable(false);
    } else setScheduleUnavailable(true);
    const walletContext = context.status === "fulfilled" ? context.value : null;
    setWallet(walletContext);
    setCurrency(walletContext?.currencyCode ?? null);
    setRefreshing(false);
  }, [connectionState, session]);
  useEffect(() => {
    void load();
    return () => {
      readRevision.current++;
      historyRevision.current++;
    };
  }, [load]);
  if (session === null || connectionState !== "online")
    return (
      <ContentState state="empty" message="Connectez-vous pour gérer les virements planifiés." />
    );
  const submit = async () => {
    if (mutation.current || refreshing || creationStorage !== "ready") return;
    mutation.current = true;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      let command = pendingCreation;
      if (closurePending && command !== null) {
        await closeScheduledCreation(session, command);
        setPendingCreation(null);
        setClosurePending(false);
        setNotice("Suivi local clôturé. Aucun virement n’a été renvoyé.");
        return;
      }
      if (command === null) {
        if (currency === null || wallet === null)
          throw new Error("Le contexte du wallet n’est pas disponible.");
        const minor = majorAmountToMinor(amount, currency);
        const recipient = handle.trim().replace(/^@/, "").toLowerCase();
        if (!/^[a-z0-9_.-]{3,30}$/.test(recipient) || minor === null)
          throw new Error("Saisissez un bénéficiaire et un montant valides.");
        const timing = buildScheduledTiming({
          date: executionDate,
          time: executionTime,
          frequency,
          intervalDays,
          endDate: endsAt,
          maxOccurrences,
        });
        command = {
          senderWalletId: session.payerWalletId,
          recipientHandle: recipient,
          amount: minor,
          currencyCode: currency,
          countryCode: wallet.countryCode,
          environment: wallet.environment,
          idempotencyKey: createTransferIdempotencyKey(),
          frequency,
          ...timing,
        };
      }
      const { result: created, closed } = await submitScheduledCreation(session, command);
      setPendingCreation(closed ? null : command);
      setClosurePending(!closed);
      setItems((previous) => [
        created,
        ...previous.filter((item) => item.publicReference !== created.publicReference),
      ]);
      setNotice(
        !closed
          ? "Programmation confirmée par Mansa. Il reste à clôturer son suivi local."
          : pendingCreation === null
            ? "Virement programmé."
            : "Programmation d’origine retrouvée.",
      );
      setHandle("");
      setAmount("");
    } catch (caught) {
      try {
        const saved = await loadScheduledCreation(session);
        setPendingCreation(saved);
        setError(
          closurePending
            ? "Programmation confirmée. Impossible de clôturer son suivi local."
            : saved === null
              ? caught instanceof Error
                ? caught.message
                : "Création impossible."
              : "Programmation non confirmée. Reprenez la programmation d’origine.",
        );
      } catch {
        setCreationStorage("error");
      }
    } finally {
      mutation.current = false;
      setLoading(false);
    }
  };
  const transition = async (item: ScheduledTransfer, action: "pause" | "resume" | "cancel") => {
    if (mutation.current || refreshing || scheduleUnavailable) return;
    mutation.current = true;
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await transitionScheduledTransfer(session, item.publicReference, action);
      setItems((previous) =>
        previous.map((row) => (row.publicReference === updated.publicReference ? updated : row)),
      );
      setNotice(`Statut confirmé : ${statusLabels[updated.status] ?? updated.status}.`);
    } catch {
      setError("La modification n’a pas été confirmée. Le statut est en cours d’actualisation.");
      await load();
    } finally {
      mutation.current = false;
      setLoading(false);
    }
  };
  const readHistory = async (reference: string, cursor?: string) => {
    const revision = ++historyRevision.current;
    setHistoryReference(reference);
    setHistoryBusy(true);
    setHistoryError(false);
    if (cursor === undefined) {
      setDetailRunId(null);
      setSupportError(null);
      setHistoryItems([]);
      setHistoryCursor(null);
    }
    try {
      const page = await getScheduledTransferRuns(session, reference, cursor);
      if (historyRevision.current !== revision) return;
      setHistoryCursor(page.nextCursor);
      setHistoryItems((previous) =>
        cursor === undefined
          ? page.items
          : [...new Map([...previous, ...page.items].map((run) => [run.id, run])).values()],
      );
    } catch {
      if (historyRevision.current === revision) setHistoryError(true);
    } finally {
      if (historyRevision.current === revision) setHistoryBusy(false);
    }
  };
  const upcoming = scheduledUpcomingEntries(items);
  const selectedHistory = items.find((item) => item.publicReference === historyReference);
  const openHistory = (reference: string) => {
    content.current?.scrollTo({ y: 0, animated: false });
    void readHistory(reference);
  };
  const openSupport = async (run: ScheduledTransferRun) => {
    if (supportPending.current) return;
    if (run.supportTicketId) {
      setSupportTicketId(run.supportTicketId);
      return;
    }
    supportPending.current = true;
    const revision = historyRevision.current;
    setSupportBusy(true);
    setSupportError(null);
    try {
      const ticket = await openScheduledSupportTicket(session, run.id);
      if (revision === historyRevision.current) setSupportTicketId(ticket.id);
    } catch (caught) {
      if (revision === historyRevision.current)
        setSupportError(
          caught instanceof SupportRequestError && caught.status === 409
            ? "L’état de cette échéance a changé. Actualisez l’historique avant de réessayer."
            : "Impossible d’ouvrir le dossier. Réessayez : la même échéance garde le même dossier.",
        );
    } finally {
      supportPending.current = false;
      setSupportBusy(false);
    }
  };
  if (supportTicketId !== null)
    return (
      <SupportScreen
        session={session}
        connectionState={connectionState}
        initialTicketId={supportTicketId}
        backLabel="Retour aux virements planifiés"
        onBack={() => {
          setSupportTicketId(null);
          if (historyReference !== null) void readHistory(historyReference);
        }}
      />
    );
  return (
    <ScrollView ref={content} contentContainerStyle={styles.container} indicatorStyle="white">
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>
          Virements planifiés
        </Text>
        <Text style={styles.body}>Chaque exécution est vérifiée par Mansa avant débit.</Text>
      </View>
      {scheduleUnavailable || refreshing ? null : (
        <View style={styles.calendarPanel}>
          <Text accessibilityRole="header" style={styles.calendarTitle}>
            Prochaines échéances
          </Text>
          <Text style={styles.body}>
            Dates prévues par Mansa. Elles ne constituent pas des débits.
          </Text>
          {upcoming.length === 0 ? (
            <Text style={styles.body}>Aucune programmation active.</Text>
          ) : (
            upcoming.map(({ item, overdue }) => (
              <MotionPressable
                key={item.publicReference}
                accessibilityRole="button"
                accessibilityHint="Ouvre les exécutions enregistrées pour cette programmation"
                style={styles.upcomingRow}
                onPress={() => {
                  openHistory(item.publicReference);
                }}
              >
                <View style={styles.upcomingCopy}>
                  <Text style={styles.heading}>@{item.recipientHandle}</Text>
                  <Text style={styles.body}>{formatScheduledExecution(item.nextExecutionAt)}</Text>
                  {overdue ? <Text style={styles.body}>Échéance à vérifier</Text> : null}
                </View>
                <Text accessible={false} style={styles.upcomingChevron}>
                  ›
                </Text>
              </MotionPressable>
            ))
          )}
        </View>
      )}
      {historyReference === null ? null : (
        <GlassPanel style={styles.calendarPanel} accentColor={scheduledTheme.accent}>
          <Text accessibilityRole="header" style={styles.calendarTitle}>
            Historique des exécutions
            {selectedHistory === undefined ? "" : ` · @${selectedHistory.recipientHandle}`}
          </Text>
          {historyBusy ? <ContentState state="loading" message="Lecture des exécutions…" /> : null}
          {historyError ? (
            <ContentState
              state="error"
              message="Impossible de confirmer l’historique de cette programmation."
            />
          ) : null}
          {!historyBusy && !historyError && historyItems.length === 0 ? (
            <ContentState
              state="empty"
              message="Aucune exécution enregistrée pour cette programmation."
            />
          ) : null}
          {supportError === null ? null : <ContentState state="error" message={supportError} />}
          {historyItems.map((run) => (
            <View key={run.id} style={styles.card}>
              <Text style={styles.heading}>
                {run.retryPending
                  ? "Reprise prévue · résultat non confirmé"
                  : runLabels[run.status]}
              </Text>
              <Text style={styles.body}>Prévu : {formatScheduledExecution(run.scheduledAt)}</Text>
              {run.completedAt === null ? null : (
                <Text style={styles.body}>
                  Exécuté le {formatScheduledExecution(run.completedAt)}
                </Text>
              )}
              {run.transferReference === null ? null : (
                <Text selectable style={styles.body}>
                  {run.transferReference}
                </Text>
              )}
              {run.supportTicketId ||
              run.status === "FAILED" ||
              run.status === "UNDER_REVIEW" ||
              run.status === "UNCONFIRMED" ? (
                <>
                  <ActionButton
                    accessibilityHint="Affiche l’état de l’échéance et l’accès à l’assistance"
                    variant="secondary"
                    disabled={supportBusy}
                    onPress={() => {
                      setSupportError(null);
                      setDetailRunId(detailRunId === run.id ? null : run.id);
                    }}
                  >
                    {detailRunId === run.id ? "Masquer le suivi" : "Détail et assistance"}
                  </ActionButton>
                  {detailRunId !== run.id ? null : (
                    <>
                      <Text style={styles.body}>
                        {run.status === "COMPLETED"
                          ? "Le débit de cette échéance est confirmé."
                          : run.status === "REVERSED"
                            ? "Le virement de cette échéance a été extourné."
                            : run.status === "FAILED"
                              ? "Le serveur a confirmé l’échec du virement."
                              : "Le résultat financier n’est pas confirmé. Le support peut vérifier cette échéance sans déclencher de paiement."}
                      </Text>
                      <ActionButton
                        accessibilityHint="Ouvre le dossier de cette échéance sans relancer le virement"
                        disabled={supportBusy}
                        onPress={() => void openSupport(run)}
                      >
                        {run.supportTicketId
                          ? "Suivre le dossier"
                          : "Ouvrir un dossier d’assistance"}
                      </ActionButton>
                    </>
                  )}
                </>
              ) : null}
            </View>
          ))}
          {historyCursor === null ? null : (
            <ActionButton
              variant="secondary"
              disabled={historyBusy}
              accessibilityHint="Charge les exécutions précédentes de cette programmation"
              onPress={() => void readHistory(historyReference, historyCursor)}
            >
              Exécutions plus anciennes
            </ActionButton>
          )}
          <ActionButton
            variant="secondary"
            disabled={historyBusy}
            accessibilityHint="Relit les exécutions depuis Mansa"
            onPress={() => void readHistory(historyReference)}
          >
            Actualiser l’historique
          </ActionButton>
          <ActionButton
            variant="secondary"
            accessibilityHint="Ferme les exécutions sans modifier la programmation"
            onPress={() => {
              historyRevision.current++;
              setHistoryReference(null);
              setHistoryItems([]);
            }}
          >
            Fermer l’historique
          </ActionButton>
        </GlassPanel>
      )}
      <ActionButton
        accessibilityHint="Recharge les programmations et le contexte du portefeuille"
        disabled={loading || refreshing}
        onPress={() => void load()}
        variant="secondary"
      >
        {refreshing ? "Actualisation…" : "Actualiser"}
      </ActionButton>
      {scheduleUnavailable ? (
        <ContentState
          state="error"
          message="Impossible de vérifier les programmations. Actualisez pour réessayer."
        />
      ) : null}
      {!refreshing && wallet === null && pendingCreation === null ? (
        <ContentState
          state="error"
          message="Impossible de vérifier le portefeuille pour une nouvelle programmation."
        />
      ) : null}
      {items.map((item) => (
        <GlassPanel
          accentColor={scheduledTheme.accent}
          key={item.publicReference}
          style={styles.card}
        >
          <Text style={styles.heading}>
            {formatMinorAmount(item.amount, item.currencyCode)} · @{item.recipientHandle}
          </Text>
          <Text style={styles.body}>
            {scheduledFrequencyLabels[item.frequency]} · {statusLabels[item.status] ?? item.status}
          </Text>
          <ActionButton
            accessibilityHint="Consulte les exécutions sans déclencher de virement"
            onPress={() => {
              openHistory(item.publicReference);
            }}
            variant="secondary"
          >
            Voir les exécutions
          </ActionButton>
          {item.status === "ACTIVE" || item.status === "PAUSED" ? (
            <Text style={styles.body}>
              {item.status === "ACTIVE" ? "Prochain passage" : "Date prévue avant reprise"} :{" "}
              {formatScheduledExecution(item.nextExecutionAt)}
            </Text>
          ) : null}
          {item.status === "ACTIVE" ? (
            <ActionButton
              accessibilityHint="Met en pause ce virement"
              disabled={loading || refreshing || scheduleUnavailable}
              onPress={() => void transition(item, "pause")}
            >
              Pause
            </ActionButton>
          ) : null}
          {item.status === "PAUSED" ? (
            <ActionButton
              accessibilityHint="Reprend ce virement"
              disabled={loading || refreshing || scheduleUnavailable}
              onPress={() => {
                if (Date.parse(item.nextExecutionAt) > Date.now()) {
                  void transition(item, "resume");
                  return;
                }
                Alert.alert(
                  "Reprendre la programmation ?",
                  "La date prévue est passée. Une échéance encore due peut être traitée dès la reprise.",
                  [
                    { text: "Garder en pause", style: "cancel" },
                    { text: "Reprendre", onPress: () => void transition(item, "resume") },
                  ],
                );
              }}
            >
              Reprendre
            </ActionButton>
          ) : null}
          {item.status !== "COMPLETED" && item.status !== "CANCELLED" ? (
            <ActionButton
              accessibilityHint="Annule ce virement"
              disabled={loading || refreshing || scheduleUnavailable}
              onPress={() => {
                Alert.alert(
                  "Annuler la programmation ?",
                  "Une occurrence déjà en cours peut encore être exécutée.",
                  [
                    { text: "Garder", style: "cancel" },
                    {
                      text: "Annuler la programmation",
                      style: "destructive",
                      onPress: () => void transition(item, "cancel"),
                    },
                  ],
                );
              }}
              variant="secondary"
            >
              Annuler
            </ActionButton>
          ) : null}
        </GlassPanel>
      ))}
      {pendingCreation === null ? (
        <>
          <View style={styles.composerHeader}>
            <Text style={styles.heading}>Programmer une occurrence</Text>
            <Text style={styles.body}>Sélectionnez le premier passage, puis la fréquence.</Text>
          </View>
          <GlassPanel accentColor={scheduledTheme.accent} style={styles.calendarPanel}>
            <View style={styles.calendarHeader}>
              <Text style={styles.calendarTitle}>Premier virement</Text>
              <Text style={styles.calendarMonth}>
                {new Intl.DateTimeFormat("fr-FR", { month: "long" }).format(calendarDays[0])}
              </Text>
            </View>
            <View style={styles.dayRail}>
              {calendarDays.map((day) => {
                const key = dateKey(day);
                const selected = key === executionDate;
                return (
                  <MotionPressable
                    accessibilityHint={`Programme le premier virement le ${day.toLocaleDateString("fr-FR")}`}
                    accessibilityLabel={day.toLocaleDateString("fr-FR", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
                    accessibilityState={{ selected }}
                    key={key}
                    onPress={() => {
                      setExecutionDate(key);
                    }}
                    style={[styles.dayCell, selected && styles.dayCellSelected]}
                  >
                    <Text style={[styles.dayName, selected && styles.dayTextSelected]}>
                      {new Intl.DateTimeFormat("fr-FR", { weekday: "short" })
                        .format(day)
                        .slice(0, 3)}
                    </Text>
                    <Text style={[styles.dayNumber, selected && styles.dayTextSelected]}>
                      {day.getDate()}
                    </Text>
                  </MotionPressable>
                );
              })}
            </View>
            <TextInput
              accessibilityLabel="Date de première exécution, année mois jour"
              onChangeText={setExecutionDate}
              placeholder="AAAA-MM-JJ"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={executionDate}
            />
            <TextInput
              accessibilityLabel="Heure de première exécution"
              onChangeText={setExecutionTime}
              placeholder="09:00"
              placeholderTextColor={colors.textMuted}
              style={styles.timeInput}
              value={executionTime}
            />
          </GlassPanel>
          <View style={styles.frequencies}>
            {(["ONCE", "WEEKLY", "MONTHLY", "CUSTOM_DAYS"] as const).map((item) => (
              <ActionButton
                key={item}
                accessibilityHint={`Choisit la fréquence : ${scheduledFrequencyLabels[item]}`}
                onPress={() => {
                  setFrequency(item);
                }}
                variant={frequency === item ? "primary" : "secondary"}
              >
                {scheduledFrequencyLabels[item]}
              </ActionButton>
            ))}
          </View>
          {frequency === "CUSTOM_DAYS" ? (
            <TextInput
              accessibilityLabel="Intervalle personnalisé en jours"
              keyboardType="number-pad"
              onChangeText={setIntervalDays}
              placeholder="Tous les combien de jours ?"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={intervalDays}
            />
          ) : null}
          {frequency === "ONCE" ? null : (
            <>
              <TextInput
                accessibilityLabel="Date de fin facultative, année mois jour"
                onChangeText={setEndsAt}
                placeholder="Date de fin (AAAA-MM-JJ)"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                value={endsAt}
              />
              <TextInput
                accessibilityLabel="Nombre maximal d’occurrences facultatif"
                keyboardType="number-pad"
                onChangeText={setMaxOccurrences}
                placeholder="Nombre maximal d’occurrences"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                value={maxOccurrences}
              />
            </>
          )}
          <TextInput
            accessibilityLabel="Bénéficiaire du virement planifié"
            autoCapitalize="none"
            onChangeText={setHandle}
            placeholder="identifiant Mansa"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={handle}
          />
          <TextInput
            accessibilityLabel="Montant du virement planifié"
            keyboardType="decimal-pad"
            onChangeText={setAmount}
            placeholder={`Montant ${currency ?? ""} (ex. 5 000,00)`}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={amount}
          />
        </>
      ) : (
        <GlassPanel accentColor={scheduledTheme.accent} style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            Programmation à reprendre
          </Text>
          <Text style={styles.body}>
            {formatMinorAmount(pendingCreation.amount, pendingCreation.currencyCode)} · @
            {pendingCreation.recipientHandle}
          </Text>
          <Text style={styles.body}>
            {scheduledFrequencyLabels[pendingCreation.frequency]} ·{" "}
            {formatScheduledExecution(pendingCreation.firstExecutionAt)}
          </Text>
        </GlassPanel>
      )}
      {creationStorage === "error" ? (
        <ContentState
          state="error"
          message="Stockage sécurisé des programmations indisponible. Rouvrez cet écran avant de réessayer."
        />
      ) : null}
      {error === null ? null : <ContentState state="error" message={error} />}
      {notice === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {notice}
        </Text>
      )}
      <ActionButton
        accessibilityHint="Programme le virement aux date, heure et fréquence choisies"
        disabled={
          loading ||
          refreshing ||
          creationStorage !== "ready" ||
          (pendingCreation === null && wallet === null)
        }
        onPress={() => void submit()}
      >
        {loading
          ? "Vérification…"
          : pendingCreation === null
            ? "Programmer"
            : closurePending
              ? "Clôturer le suivi local"
              : "Reprendre la programmation"}
      </ActionButton>
    </ScrollView>
  );
}

function dateKey(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${String(year)}-${month}-${day}`;
}

const f = visual.foundations;
const styles = StyleSheet.create({
  container: { backgroundColor: f.canvas, flexGrow: 1, gap: spacing.md, padding: spacing.md },
  upcomingRow: {
    alignItems: "center",
    borderBottomColor: f.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 52,
    paddingVertical: spacing.xs,
  },
  upcomingCopy: { flex: 1, gap: 2 },
  upcomingChevron: { color: visual.spaces.transfers.accent, fontSize: 24 },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body },
  card: {
    gap: spacing.xs,
  },
  input: {
    backgroundColor: f.surface,
    borderColor: f.border,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.text,
    padding: spacing.md,
  },
  frequencies: { gap: spacing.xs },
  intro: { gap: spacing.sm },
  composerHeader: { gap: spacing.xs, marginTop: spacing.sm },
  calendarPanel: { gap: spacing.md },
  calendarHeader: { alignItems: "baseline", flexDirection: "row", justifyContent: "space-between" },
  calendarTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  calendarMonth: {
    color: colors.textMuted,
    fontSize: typography.caption,
    textTransform: "capitalize",
  },
  dayRail: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  dayCell: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 2,
    minWidth: 48,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
  },
  dayCellSelected: { backgroundColor: scheduledTheme.glow, borderColor: scheduledTheme.accent },
  dayName: { color: colors.textMuted, fontSize: 10, fontWeight: "700", textTransform: "uppercase" },
  dayNumber: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  dayTextSelected: { color: scheduledTheme.accent },
  timeInput: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    color: colors.text,
    minHeight: 46,
    paddingHorizontal: spacing.md,
  },
});
