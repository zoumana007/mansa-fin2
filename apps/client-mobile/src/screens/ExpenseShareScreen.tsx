import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { formatRequestDuration } from "../api/request-expiry-policy";
import { useRequestExpiryPolicy } from "../hooks/useRequestExpiryPolicy";
import {
  createExpenseShare,
  createExpenseGroup,
  findExpenseShareForSource,
  getOwnedExpenseShare,
  listExpenseGroups,
  listExpenseShares,
  majorAmountToMinor,
  remindExpenseShareParticipant,
  sendExpenseShareParticipantRequest,
  transitionExpenseShare,
  type ExpenseShare,
  type ExpenseGroup,
} from "../api/transfers";
import { formatMinorAmount, formatWalletAmount, getWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";
import type { WalletHistoryEntry } from "../api/wallet";
import { GlassPanel } from "@mansa/mobile-ui";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import {
  filterExpenseShares,
  expenseCollectionStatus,
  summarizeExpenseShare,
  type ExpenseShareFilter,
} from "../api/expense-share-summary";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import {
  closeExpenseShareCreation,
  loadExpenseShareCreation,
  newExpenseShareRequestKey,
  submitExpenseShareCreation,
  verifyExpenseShareCreation,
  type ExpenseShareCreation,
} from "../services/expense-share-creation";
import { findMansaPhoneContacts } from "../utils/mansa-phone-contacts";
import type { MansaPhoneContact } from "../api/profile";
import {
  buildExpenseSharePlan,
  expenseShareSourceAmount,
  isExpenseGuestName,
  normalizeExpenseParticipant,
} from "../api/expense-share-plan";

interface DraftParticipant {
  reference: string;
  amount: string;
  externalGuest?: boolean;
}
const shareStatus: Record<string, string> = {
  OPEN: "Ouvert",
  CLOSED: "Clôturé",
  CANCELLED: "Annulé",
};
const collectionLabels: Record<ReturnType<typeof expenseCollectionStatus>, string> = {
  PAID: "Réglée dans Mansa",
  PARTIALLY_PAID: "Partiellement réglée dans Mansa",
  REQUESTED: "Demandes envoyées",
  NOT_COLLECTED: "Aucun règlement confirmé",
  CLOSED_UNPAID: "Clôturée sans règlement confirmé",
  EXPIRED: "Demandes expirées",
  CANCELLED: "Collecte annulée",
  UNKNOWN: "État du règlement à vérifier",
};
const participantStatus: Record<string, string> = {
  PENDING: "En attente",
  PAID: "Payé",
  CANCELLED: "Annulé",
  DECLINED: "Refusé",
  EXPIRED: "Expiré",
};
const historyFilters = [
  ["all", "Tous"],
  ["open", "Ouverts"],
  ["finished", "Terminés"],
] as const;
const splitModes = [
  { id: "CUSTOM", label: "Montants" },
  { id: "EQUAL", label: "Parts égales" },
  { id: "PERCENTAGE", label: "Pourcentages" },
] as const;

type Props = ClientRuntime & {
  onSourceShared?: () => void;
  sourceEntry: WalletHistoryEntry | null;
  initialGroupReference?: string | null;
  groupRequestKey?: number;
  onReturnFromGroupExpense?: () => void;
  trackedExpenseReference?: string | null;
};

export function ExpenseShareScreen(props: Props) {
  const { session } = props;
  return (
    <ExpenseShareJourney
      key={JSON.stringify([
        session?.apiBaseUrl,
        session?.payerWalletId,
        props.sourceEntry?.transaction.id,
        props.trackedExpenseReference,
      ])}
      {...props}
    />
  );
}

function ExpenseShareJourney({
  session,
  connectionState,
  onSourceShared,
  sourceEntry,
  initialGroupReference,
  groupRequestKey,
  onReturnFromGroupExpense,
  trackedExpenseReference = null,
}: Props) {
  const [policyRevision, setPolicyRevision] = useState(0);
  const expiryPolicy = useRequestExpiryPolicy({ session, connectionState }, true, policyRevision);
  const reminderPolicy = expiryPolicy?.reminderPolicy;
  const [items, setItems] = useState<ExpenseShare[]>([]);
  const [historyFilter, setHistoryFilter] = useState<ExpenseShareFilter>("all");
  const [historySearch, setHistorySearch] = useState("");
  const [historyState, setHistoryState] = useState<"loading" | "ready" | "error">("loading");
  const [groups, setGroups] = useState<ExpenseGroup[]>([]);
  const [selectedGroupReference, setSelectedGroupReference] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [total, setTotal] = useState("");
  const [participants, setParticipants] = useState<DraftParticipant[]>([]);
  const [participantReference, setParticipantReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [sourceState, setSourceState] = useState<"checking" | "available" | "existing" | "error">(
    "checking",
  );
  const sourceId = sourceEntry?.transaction.id;
  const [pendingShare, setPendingShare] = useState<ExpenseShareCreation | null>(null);
  const [shareClosedOnServer, setShareClosedOnServer] = useState(false);
  const [journalState, setJournalState] = useState<"loading" | "ready" | "error">("loading");
  const apiBaseUrl = session?.apiBaseUrl;
  const payerWalletId = session?.payerWalletId;
  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined || trackedExpenseReference !== null)
      return;
    let active = true;
    void loadExpenseShareCreation({ apiBaseUrl, payerWalletId })
      .then((pending) => {
        if (!active) return;
        setPendingShare(pending);
        setJournalState("ready");
      })
      .catch(() => {
        if (active) setJournalState("error");
      });
    return () => {
      active = false;
    };
  }, [apiBaseUrl, payerWalletId, trackedExpenseReference]);
  const [notice, setNotice] = useState<string | null>(null);
  const [walletCurrency, setWalletCurrency] = useState("XOF");
  const currency = sourceEntry?.currencyCode ?? walletCurrency;
  const [mansaContacts, setMansaContacts] = useState<MansaPhoneContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const busy = useRef(false);
  const appliedGroupRequest = useRef<string | null>(null);
  const [listRequests] = useState(createDocumentRequestGate);
  const [splitMode, setSplitMode] = useState<"CUSTOM" | "EQUAL" | "PERCENTAGE">("CUSTOM");
  const conversationGroupReference =
    onReturnFromGroupExpense === undefined ? null : (initialGroupReference ?? null);
  const conversationGroup =
    conversationGroupReference === null
      ? null
      : (groups.find((group) => group.publicReference === conversationGroupReference) ?? null);
  const conversationGroupUnavailable =
    conversationGroupReference !== null && conversationGroup === null;
  const effectiveGroupReference = conversationGroupReference ?? selectedGroupReference;
  const load = useCallback(async () => {
    if (!session || connectionState !== "online") return;
    const current = listRequests.begin("list");
    setHistoryState("loading");
    setListError(null);
    if (trackedExpenseReference !== null) {
      try {
        const share = await getOwnedExpenseShare(session, trackedExpenseReference);
        if (!current()) return;
        setItems([share]);
        setHistoryState("ready");
      } catch {
        if (!current()) return;
        setItems([]);
        setHistoryState("error");
        setListError("Ce partage n’a pas pu être vérifié. Réessayez d’actualiser.");
      }
      return;
    }
    if (sourceId !== undefined) setSourceState("checking");
    const [shares, expenseGroups, wallet, linked] = await Promise.allSettled([
      listExpenseShares(session),
      listExpenseGroups(session),
      withDocumentRequestDeadline((signal) =>
        getWalletContext(session, (input, init) => fetch(input, { ...init, signal })),
      ),
      sourceId === undefined ? Promise.resolve(null) : findExpenseShareForSource(session, sourceId),
    ]);
    if (!current()) return;
    setHistoryState(shares.status === "fulfilled" ? "ready" : "error");
    if (linked.status === "rejected") setSourceState("error");
    else {
      const share = linked.value;
      setSourceState(share === null ? "available" : "existing");
      if (share !== null)
        setItems((previous) => [
          share,
          ...(shares.status === "fulfilled" ? shares.value : previous).filter(
            (item) => item.publicReference !== share.publicReference,
          ),
        ]);
      else if (shares.status === "fulfilled") setItems(shares.value);
    }
    if (linked.status === "rejected" && shares.status === "fulfilled") setItems(shares.value);
    if (expenseGroups.status === "fulfilled") setGroups(expenseGroups.value);
    if (wallet.status === "fulfilled") setWalletCurrency(wallet.value.currencyCode);
    if (
      shares.status === "rejected" ||
      expenseGroups.status === "rejected" ||
      wallet.status === "rejected"
    )
      setListError("Une partie des partages est indisponible. Réessayez d’actualiser.");
  }, [connectionState, listRequests, session, sourceId, trackedExpenseReference]);
  useEffect(() => {
    void load();
    return () => {
      listRequests.invalidate();
    };
  }, [listRequests, load]);
  useEffect(() => {
    if (initialGroupReference == null) {
      appliedGroupRequest.current = null;
      return;
    }
    const key = JSON.stringify([initialGroupReference, groupRequestKey]);
    if (appliedGroupRequest.current === key) return;
    const group = groups.find((item) => item.publicReference === initialGroupReference);
    if (group === undefined) return;
    appliedGroupRequest.current = key;
    const members = group.members
      .flatMap((member) => (member.mansaIdentifier === null ? [] : [member.mansaIdentifier]))
      .map((reference) => ({ reference, amount: "" }));
    setSelectedGroupReference(group.publicReference);
    setParticipants(members);
    setError(
      members.length === 0
        ? "Ce groupe ne contient pas encore de contact Mansa exploitable."
        : null,
    );
  }, [groups, initialGroupReference, groupRequestKey]);
  if (!session || connectionState !== "online")
    return (
      <View style={styles.container}>
        {onReturnFromGroupExpense === undefined ? null : (
          <ActionButton
            accessibilityHint="Retourne à la discussion d’origine"
            variant="secondary"
            onPress={onReturnFromGroupExpense}
          >
            Retour à la discussion
          </ActionButton>
        )}
        <ContentState state="empty" message="Connectez-vous pour consulter vos partages." />
      </View>
    );
  const buildPlan = () =>
    buildExpenseSharePlan(
      sourceEntry === null
        ? (majorAmountToMinor(total, currency) ?? "")
        : expenseShareSourceAmount(sourceEntry),
      currency,
      splitMode,
      participants,
    );
  let preview: ReturnType<typeof buildExpenseSharePlan> | null = null;
  try {
    preview = buildPlan();
  } catch {
    // Incomplete drafts are not payable; detailed validation is shown on submit.
  }
  const previewTotal = preview?.participants.reduce((sum, part) => sum + BigInt(part.amount), 0n);
  const submit = async (verifyOnly = false) => {
    if (
      busy.current ||
      historyState === "loading" ||
      (sourceId !== undefined && sourceState !== "available")
    )
      return;
    if (sourceId === undefined && journalState !== "ready") return;
    busy.current = true;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      if (sourceId === undefined && pendingShare !== null && shareClosedOnServer) {
        await closeExpenseShareCreation(session, pendingShare);
        setPendingShare(null);
        setShareClosedOnServer(false);
        setNotice("Suivi local clôturé. Aucun partage n’a été renvoyé.");
        return;
      }
      let share: ExpenseShare;
      if (sourceId === undefined && pendingShare !== null) {
        const outcome = verifyOnly
          ? await verifyExpenseShareCreation(session)
          : await submitExpenseShareCreation(session, pendingShare);
        if (outcome === null) {
          setNotice("Partage pas encore retrouvé. Aucun renvoi n’a été effectué.");
          return;
        }
        share = outcome.result;
        setPendingShare(outcome.closed ? null : pendingShare);
        setShareClosedOnServer(!outcome.closed);
      } else {
        if (conversationGroupUnavailable)
          throw new Error("Le groupe de cette discussion n’a pas pu être vérifié.");
        const plan = buildPlan();
        const totalAmount =
          sourceEntry === null
            ? majorAmountToMinor(total, currency)
            : expenseShareSourceAmount(sourceEntry);
        if (totalAmount === null) throw new Error("Indiquez un total positif valide.");
        const wallet = await getWalletContext(session);
        if (sourceEntry === null && currency !== wallet.currencyCode) {
          setWalletCurrency(wallet.currencyCode);
          throw new Error(
            "La devise du portefeuille a changé. Vérifiez les montants avant de confirmer.",
          );
        }
        const command = {
          totalAmount,
          currencyCode: currency,
          countryCode: wallet.countryCode,
          environment: wallet.environment,
          ...(sourceEntry === null ? {} : { sourceTransactionId: sourceEntry.transaction.id }),
          ...(effectiveGroupReference === null
            ? {}
            : { expenseGroupReference: effectiveGroupReference }),
          participants: plan.participants,
        };
        if (sourceId === undefined) {
          const original = { ...command, clientRequestKey: newExpenseShareRequestKey() };
          const outcome = await submitExpenseShareCreation(session, original);
          share = outcome.result;
          setPendingShare(outcome.closed ? null : original);
          setShareClosedOnServer(!outcome.closed);
        } else share = await createExpenseShare(session, command);
      }
      listRequests.invalidate("list");
      setItems((current) => [
        share,
        ...current.filter((item) => item.publicReference !== share.publicReference),
      ]);
      setNotice("Partage confirmé par Mansa.");
      setTotal("");
      setParticipants([]);
      setSelectedGroupReference(conversationGroupReference);
      if (sourceEntry !== null) {
        setSourceState("existing");
        onSourceShared?.();
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Création impossible.");
      if (sourceId !== undefined) await load();
      else {
        try {
          setPendingShare(await loadExpenseShareCreation(session));
        } catch {
          setJournalState("error");
        }
      }
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };
  const changeMode = (mode: "CUSTOM" | "EQUAL" | "PERCENTAGE") => {
    if (mode === splitMode) return;
    setSplitMode(mode);
    setParticipants((previous) => previous.map((item) => ({ ...item, amount: "" })));
    setError(null);
  };
  const manageShare = async (operation: () => Promise<unknown>, confirmation?: string) => {
    if (busy.current || historyState !== "ready") return;
    busy.current = true;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await operation();
      setNotice(confirmation ?? null);
      await load();
    } catch {
      setError("Mansa n’a pas confirmé cette action. Actualisez le partage avant de réessayer.");
      await load();
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };
  const finishShare = (share: ExpenseShare, action: "close" | "cancel") => {
    const closing = action === "close";
    Alert.alert(
      closing ? "Clôturer ce partage ?" : "Annuler ce partage ?",
      "Les demandes encore actives seront annulées. Les montants déjà payés ne sont pas remboursés.",
      [
        { text: "Revenir", style: "cancel" },
        {
          text: closing ? "Clôturer" : "Annuler le partage",
          style: "destructive",
          onPress: () => {
            void manageShare(
              async () => {
                const confirmed = await transitionExpenseShare(
                  session,
                  share.publicReference,
                  action,
                );
                listRequests.invalidate("list");
                setItems((current) =>
                  current.map((item) =>
                    item.publicReference === confirmed.publicReference ? confirmed : item,
                  ),
                );
              },
              closing ? "Partage clôturé." : "Partage annulé.",
            );
          },
        },
      ],
    );
  };
  const visibleShares =
    trackedExpenseReference === null
      ? filterExpenseShares(items, historyFilter, historySearch, sourceId)
      : items.filter((item) => item.publicReference === trackedExpenseReference);
  const selectGroup = (group: ExpenseGroup) => {
    const members = group.members
      .flatMap((member) => (member.mansaIdentifier === null ? [] : [member.mansaIdentifier]))
      .map((reference) => ({ reference, amount: "" }));
    setSelectedGroupReference(group.publicReference);
    setParticipants(members);
    setError(
      members.length === 0
        ? "Ce groupe ne contient pas encore de contact Mansa exploitable."
        : null,
    );
  };
  const saveCurrentGroup = async () => {
    if (busy.current || historyState === "loading") return;
    const name = groupName.trim();
    const handles = participants
      .filter((participant) => participant.externalGuest !== true)
      .map((participant) => normalizeExpenseParticipant(participant.reference))
      .filter(Boolean);
    if (name === "" || handles.length === 0) {
      setError("Nommez le groupe et ajoutez au moins un contact Mansa.");
      return;
    }
    if (new Set(handles).size !== handles.length) {
      setError("Chaque membre du groupe doit apparaître une seule fois.");
      return;
    }
    busy.current = true;
    setSubmitting(true);
    try {
      const wallet = await getWalletContext(session);
      const group = await createExpenseGroup(session, {
        name,
        countryCode: wallet.countryCode,
        environment: wallet.environment,
        memberHandles: handles,
      });
      listRequests.invalidate("list");
      setGroups((current) => [
        group,
        ...current.filter((item) => item.publicReference !== group.publicReference),
      ]);
      setSelectedGroupReference(group.publicReference);
      setGroupName("");
      setError(null);
      setNotice(`Groupe « ${group.name} » enregistré et sélectionné.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création du groupe impossible.");
    } finally {
      busy.current = false;
      setSubmitting(false);
    }
  };
  const addParticipant = (externalGuest: boolean) => {
    const reference = normalizeExpenseParticipant(participantReference);
    if (
      externalGuest
        ? !isExpenseGuestName(reference)
        : reference.length === 0 || reference.length > 100
    ) {
      setError(
        externalGuest
          ? "Indiquez un prénom ou un surnom pour l’invité."
          : "Saisissez un identifiant de participant valide.",
      );
      return;
    }
    if (
      participants.some(
        (participant) => normalizeExpenseParticipant(participant.reference) === reference,
      )
    ) {
      setError("Ce participant est déjà ajouté.");
      return;
    }
    setParticipants((current) => [
      ...current,
      {
        reference,
        amount: "",
        ...(externalGuest ? { externalGuest: true } : {}),
      },
    ]);
    setParticipantReference("");
    setError(null);
  };
  const renderCreationForm = () => (
    <>
      {conversationGroupReference === null ? null : (
        <GlassPanel>
          <Text style={styles.sourceLabel}>Discussion de groupe</Text>
          <Text style={styles.body}>{conversationGroup?.name ?? "Groupe à vérifier"}</Text>
          <Text style={styles.body}>La dépense confirmée sera visible dans cette discussion.</Text>
        </GlassPanel>
      )}
      {conversationGroupReference !== null ? null : (
        <GlassPanel>
          <View style={styles.sourceSummary}>
            <Text style={styles.sourceLabel}>Groupes Mansa</Text>
            <Text style={styles.body}>
              Réutilisez un cercle de dépenses pour un voyage, une famille ou une colocation.
            </Text>
            <View style={styles.modeRow}>
              {groups.map((group) => (
                <ActionButton
                  key={group.publicReference}
                  accessibilityHint={`Utilise le groupe ${group.name}`}
                  disabled={submitting}
                  onPress={() => {
                    selectGroup(group);
                  }}
                  variant="secondary"
                >
                  {selectedGroupReference === group.publicReference
                    ? `✓ ${group.name}`
                    : group.name}
                </ActionButton>
              ))}
            </View>
            <TextInput
              accessibilityLabel="Nom du groupe de dépense"
              editable={!submitting}
              onChangeText={setGroupName}
              placeholder="Nommer ce groupe"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              value={groupName}
            />
            <ActionButton
              accessibilityHint="Enregistre les participants actuels comme groupe Mansa"
              disabled={submitting || historyState === "loading"}
              onPress={() => void saveCurrentGroup()}
              variant="secondary"
            >
              Enregistrer le groupe actuel
            </ActionButton>
          </View>
        </GlassPanel>
      )}
      {sourceEntry === null ? null : (
        <GlassPanel>
          <View style={styles.sourceSummary}>
            <Text style={styles.sourceLabel}>Dépense sélectionnée</Text>
            <Text style={styles.sourceTitle}>
              {sourceEntry.transaction.description || sourceEntry.label}
            </Text>
            <Text style={styles.sourceAmount}>
              {formatWalletAmount(
                sourceEntry.amount,
                sourceEntry.currencyCode,
                sourceEntry.exactAmount,
              )}
            </Text>
            <Text style={styles.body}>
              Le montant et la devise sont verrouillés pour cette dépense.
            </Text>
          </View>
        </GlassPanel>
      )}
      {sourceEntry === null ? (
        <TextInput
          accessibilityLabel="Montant total"
          editable={!submitting}
          keyboardType="decimal-pad"
          onChangeText={setTotal}
          placeholder={`Total en ${currency}`}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={total}
        />
      ) : null}
      <Text accessibilityRole="header" style={styles.sourceTitle}>
        Répartition
      </Text>
      <View style={styles.modeSelector}>
        {splitModes.map((mode) => (
          <Pressable
            key={mode.id}
            accessibilityRole="button"
            accessibilityState={{ selected: splitMode === mode.id, disabled: submitting }}
            disabled={submitting}
            onPress={() => {
              changeMode(mode.id);
            }}
            style={[styles.modeOption, splitMode === mode.id ? styles.modeSelected : null]}
          >
            <Text style={splitMode === mode.id ? styles.sourceTitle : styles.body}>
              {mode.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.participantComposer}>
        <TextInput
          accessibilityLabel="Identifiant Mansa ou surnom de l’invité"
          editable={!submitting}
          onChangeText={setParticipantReference}
          placeholder="Identifiant Mansa ou surnom"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={participantReference}
        />
        <ActionButton
          accessibilityHint="Ajoute ce contact Mansa au partage"
          disabled={submitting}
          onPress={() => {
            addParticipant(false);
          }}
          variant="secondary"
        >
          Ajouter un contact Mansa
        </ActionButton>
        <ActionButton
          accessibilityHint="Calcule une part pour un invité, sans compte ni demande de paiement Mansa"
          disabled={submitting}
          onPress={() => {
            addParticipant(true);
          }}
          variant="secondary"
        >
          Ajouter un invité externe
        </ActionButton>
      </View>
      {participants.map((participant) => {
        const calculated = preview?.participants.find(
          (item) => item.participantRef === normalizeExpenseParticipant(participant.reference),
        );
        return (
          <View key={participant.reference} style={styles.participantItem}>
            <View style={styles.participantRow}>
              <Text style={styles.sourceTitle}>
                {participant.reference}
                {participant.externalGuest === true ? " · invité" : ""}
              </Text>
              {splitMode === "EQUAL" ? (
                <Text style={styles.body}>
                  {calculated === undefined
                    ? "Part calculée automatiquement"
                    : formatMinorAmount(calculated.amount, currency)}
                </Text>
              ) : (
                <View style={styles.amountColumn}>
                  <TextInput
                    accessibilityLabel={`Part de ${participant.reference}`}
                    editable={!submitting}
                    keyboardType="decimal-pad"
                    onChangeText={(amount) => {
                      setParticipants((current) =>
                        current.map((value) =>
                          value.reference === participant.reference ? { ...value, amount } : value,
                        ),
                      );
                    }}
                    placeholder={splitMode === "PERCENTAGE" ? "%" : `Montant ${currency}`}
                    placeholderTextColor={colors.textMuted}
                    style={styles.participantAmount}
                    value={participant.amount}
                  />
                  {splitMode === "PERCENTAGE" && calculated !== undefined ? (
                    <Text style={styles.body}>
                      {formatMinorAmount(calculated.amount, currency)}
                    </Text>
                  ) : null}
                </View>
              )}
              <ActionButton
                accessibilityHint={`Retire ${participant.reference} du partage`}
                disabled={submitting}
                onPress={() => {
                  setParticipants((current) =>
                    current.filter((value) => value.reference !== participant.reference),
                  );
                }}
                variant="secondary"
              >
                Retirer
              </ActionButton>
            </View>
          </View>
        );
      })}
      {preview === null || previewTotal === undefined ? null : (
        <View style={styles.preview}>
          <View style={styles.contactRow}>
            <Text style={styles.body}>Total de la dépense</Text>
            <Text style={styles.sourceTitle}>
              {formatMinorAmount((previewTotal + BigInt(preview.remainder)).toString(), currency)}
            </Text>
          </View>
          <View style={styles.contactRow}>
            <Text style={styles.body}>À demander aux participants</Text>
            <Text style={styles.sourceTitle}>
              {formatMinorAmount(previewTotal.toString(), currency)}
            </Text>
          </View>
          <View style={styles.contactRow}>
            <Text style={styles.sourceTitle}>Reste à votre charge</Text>
            <Text style={styles.sourceTitle}>{formatMinorAmount(preview.remainder, currency)}</Text>
          </View>
          <Text style={styles.body}>Aucune demande n’est créée pour votre part.</Text>
        </View>
      )}
      <ActionButton
        accessibilityHint="Demande l’autorisation puis affiche les contacts déjà sur Mansa"
        disabled={loadingContacts || submitting}
        onPress={() => {
          void (async () => {
            setLoadingContacts(true);
            setError(null);
            try {
              const contacts = await findMansaPhoneContacts(session);
              setMansaContacts(contacts);
              if (contacts.length === 0) setError("Aucun contact Mansa n’a été trouvé.");
            } catch (caught) {
              setError(
                caught instanceof Error ? caught.message : "Recherche des contacts impossible.",
              );
            } finally {
              setLoadingContacts(false);
            }
          })();
        }}
        variant="secondary"
      >
        {loadingContacts ? "Recherche des contacts…" : "Ajouter des contacts Mansa"}
      </ActionButton>
      {mansaContacts.map((contact) => (
        <GlassPanel key={contact.mansaIdentifier}>
          <View style={styles.contactRow}>
            <View style={styles.contactCopy}>
              <Text style={styles.sourceTitle}>
                {contact.firstName} {contact.lastNameMasked}
              </Text>
              <Text style={styles.body}>Sur Mansa · {contact.mansaIdentifier}</Text>
            </View>
            <ActionButton
              accessibilityHint={`Ajoute ${contact.firstName} au partage`}
              disabled={submitting}
              onPress={() => {
                setParticipants((current) =>
                  current.some((participant) => participant.reference === contact.mansaIdentifier)
                    ? current
                    : [...current, { reference: contact.mansaIdentifier, amount: "" }],
                );
              }}
              variant="secondary"
            >
              Ajouter
            </ActionButton>
          </View>
        </GlassPanel>
      ))}
      {sourceId === undefined && pendingShare !== null ? (
        <GlassPanel>
          <ContentState
            state="empty"
            message={
              shareClosedOnServer
                ? "Partage confirmé. Clôturez son suivi sur ce téléphone sans le renvoyer."
                : "Un partage attend confirmation. La reprise conserve les participants et les montants d’origine."
            }
          />
          <Text style={styles.body}>
            Total d’origine :{" "}
            {formatMinorAmount(pendingShare.totalAmount, pendingShare.currencyCode)}
          </Text>
          {pendingShare.participants.map((part) => (
            <Text key={part.participantRef} style={styles.body}>
              {part.participantRef} · {formatMinorAmount(part.amount, pendingShare.currencyCode)}
            </Text>
          ))}
          {shareClosedOnServer ? null : (
            <ActionButton
              accessibilityHint="Consulte Mansa sans créer ni renvoyer le partage"
              disabled={submitting || historyState === "loading" || journalState !== "ready"}
              onPress={() => void submit(true)}
              variant="secondary"
            >
              Vérifier sans renvoyer
            </ActionButton>
          )}
        </GlassPanel>
      ) : null}
      {sourceId === undefined && journalState === "error" ? (
        <ContentState
          state="error"
          message="Le suivi sécurisé est indisponible. Rouvrez l’écran avant de créer un partage."
        />
      ) : null}
      {sourceId === undefined || sourceState === "available" ? null : (
        <ContentState
          state={
            sourceState === "error" ? "error" : sourceState === "checking" ? "loading" : "empty"
          }
          message={
            sourceState === "existing"
              ? "Un partage existe déjà pour cette transaction. Retrouvez ses participants dans le suivi ci-dessous."
              : sourceState === "error"
                ? "Le partage de cette transaction n’a pas pu être vérifié. Actualisez avant de créer."
                : "Recherche du partage déjà lié à cette transaction…"
          }
        />
      )}
    </>
  );
  return (
    <ScrollView
      contentContainerStyle={styles.container}
      indicatorStyle="white"
      keyboardShouldPersistTaps="handled"
    >
      <Text accessibilityRole="header" style={styles.title}>
        {trackedExpenseReference === null ? "Partager une dépense" : "Suivre ce partage"}
      </Text>
      {onReturnFromGroupExpense === undefined ? null : (
        <ActionButton
          accessibilityHint="Retourne à la discussion d’origine"
          disabled={submitting}
          onPress={onReturnFromGroupExpense}
          variant="secondary"
        >
          {trackedExpenseReference === null ? "Retour au groupe" : "Retour à la discussion"}
        </ActionButton>
      )}
      {trackedExpenseReference === null ? renderCreationForm() : null}
      {error ? <ContentState state="error" message={error} /> : null}
      {listError === null ? null : <ContentState state="error" message={listError} />}
      <ActionButton
        accessibilityHint="Relit les groupes et les partages sans modifier votre saisie"
        disabled={submitting || historyState === "loading"}
        onPress={() => {
          setPolicyRevision((current) => current + 1);
          void load();
        }}
        variant="secondary"
      >
        {trackedExpenseReference === null
          ? "Actualiser les groupes et partages"
          : "Actualiser ce partage"}
      </ActionButton>
      {notice === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {notice}
        </Text>
      )}
      {trackedExpenseReference !== null || pendingShare !== null ? null : (
        <Text style={styles.body}>
          {expiryPolicy === null
            ? "Mansa indiquera l’échéance des demandes après la création."
            : `Durée actuelle des demandes Mansa : ${formatRequestDuration(expiryPolicy.shareDays)}. Les invités externes ne reçoivent pas de demande Mansa.`}
        </Text>
      )}
      {trackedExpenseReference !== null ? null : (
        <ActionButton
          accessibilityHint="Crée le partage de dépense"
          disabled={
            submitting ||
            historyState === "loading" ||
            (pendingShare === null && conversationGroupUnavailable) ||
            (sourceId === undefined ? journalState !== "ready" : sourceState !== "available")
          }
          onPress={() => void submit()}
        >
          {submitting
            ? "Vérification…"
            : sourceId !== undefined || pendingShare === null
              ? "Créer le partage"
              : shareClosedOnServer
                ? "Clôturer le suivi local"
                : "Reprendre le partage d’origine"}
        </ActionButton>
      )}
      {trackedExpenseReference === null ? (
        <Text accessibilityRole="header" style={styles.sectionTitle}>
          Suivi des partages
        </Text>
      ) : null}
      {trackedExpenseReference !== null ? null : (
        <>
          <TextInput
            accessibilityLabel="Rechercher un partage par référence ou participant"
            autoCapitalize="none"
            autoCorrect={false}
            onChangeText={setHistorySearch}
            placeholder="Référence ou participant"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={historySearch}
          />
          <View accessibilityRole="tablist" style={styles.modeRow}>
            {historyFilters.map(([value, label]) => (
              <Pressable
                key={value}
                accessibilityRole="tab"
                accessibilityState={{ selected: historyFilter === value }}
                onPress={() => {
                  setHistoryFilter(value);
                }}
                style={[styles.modeOption, historyFilter === value ? styles.modeSelected : null]}
              >
                <Text style={styles.body}>{historyFilter === value ? `✓ ${label}` : label}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      {visibleShares.length > 0 || historyState !== "ready" ? null : (
        <ContentState
          state="empty"
          message={
            items.length === 0
              ? "Aucun partage enregistré."
              : "Aucun partage ne correspond à ces filtres."
          }
        />
      )}
      {visibleShares.map((item) => {
        const summary = summarizeExpenseShare(item);
        const lines = [
          ["Déjà payé", summary.paid],
          ["Demandes en attente", summary.awaitingPayment],
          ["Parts sans demande", summary.unsent],
          ["Parts d’invités sans encaissement Mansa", summary.guestOutstanding],
          ["Parts sans demande active", summary.inactive],
          ["Part d’origine à votre charge", summary.creatorAmount],
        ] as const;
        return (
          <View key={item.publicReference} style={styles.shareSection}>
            <Text accessibilityRole="header" style={styles.sourceAmount}>
              {formatMinorAmount(item.totalAmount, item.currencyCode)}
            </Text>
            <Text style={styles.body}>
              {shareStatus[item.status] ?? item.status} · {item.publicReference}
            </Text>
            <Text style={styles.sourceTitle}>
              {collectionLabels[expenseCollectionStatus(item)]}
            </Text>
            {item.collectionExpiresAt != null &&
            item.participants.some((participant) => typeof participant.userId === "string") ? (
              <Text style={styles.body}>
                Échéance Mansa :{" "}
                {new Date(item.collectionExpiresAt).toLocaleString("fr-FR", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </Text>
            ) : null}
            {lines
              .filter(([, amount]) => amount > 0n)
              .map(([label, amount]) => (
                <Text key={label} style={styles.body}>
                  {label} : {formatMinorAmount(amount.toString(), item.currencyCode)}
                </Text>
              ))}
            {item.participants.map((participant) => (
              <View key={participant.id} style={styles.trackedParticipant}>
                <Text style={styles.body}>
                  {participant.participantRef} ·{" "}
                  {formatMinorAmount(participant.amount, item.currencyCode)} ·{" "}
                  {participant.userId === null && participant.status === "PENDING"
                    ? "Invité externe · aucun paiement Mansa demandé"
                    : participant.status === "PENDING" &&
                        participant.paymentRequestPublicReference == null
                      ? "Aucune demande envoyée"
                      : (participantStatus[participant.status] ?? participant.status)}
                </Text>
                {participant.userId === null &&
                participant.status === "PENDING" &&
                item.status === "OPEN" ? (
                  <ActionButton
                    accessibilityHint="Partage uniquement le montant de cet invité, sans lien de paiement"
                    variant="secondary"
                    disabled={submitting}
                    onPress={() => {
                      void Share.share({
                        message: `Ta part de la dépense : ${formatMinorAmount(participant.amount, item.currencyCode)}. Ce message est informatif : aucun paiement n’a été lancé par Mansa.`,
                      }).catch(() => {
                        setError("Impossible de partager le montant.");
                      });
                    }}
                  >
                    Partager le montant de {participant.participantRef}
                  </ActionButton>
                ) : null}
                {typeof participant.userId === "string" &&
                participant.status === "PENDING" &&
                participant.paymentRequestPublicReference == null &&
                item.status === "OPEN" ? (
                  <ActionButton
                    accessibilityHint="Envoie une demande de paiement, sans débiter le participant"
                    variant="secondary"
                    disabled={submitting || historyState !== "ready"}
                    onPress={() =>
                      void manageShare(async () => {
                        const confirmed = await sendExpenseShareParticipantRequest(
                          session,
                          item.publicReference,
                          participant.id,
                        );
                        listRequests.invalidate("list");
                        setItems((current) =>
                          current.map((share) =>
                            share.publicReference === item.publicReference
                              ? {
                                  ...share,
                                  participants: share.participants.map((member) =>
                                    member.id === confirmed.id
                                      ? { ...member, ...confirmed }
                                      : member,
                                  ),
                                }
                              : share,
                          ),
                        );
                      }, `Demande enregistrée pour ${participant.participantRef}.`)
                    }
                  >
                    Envoyer la demande à {participant.participantRef}
                  </ActionButton>
                ) : null}
              </View>
            ))}
            {item.status === "OPEN"
              ? item.participants
                  .filter(
                    (participant) =>
                      participant.status === "PENDING" &&
                      participant.paymentRequestPublicReference != null,
                  )
                  .map((participant) => {
                    const nextReminderAt =
                      reminderPolicy !== undefined && participant.lastRemindedAt !== null
                        ? Date.parse(participant.lastRemindedAt) +
                          reminderPolicy.cooldownHours * 3_600_000
                        : null;
                    const blocked =
                      reminderPolicy === undefined
                        ? "Règles de rappel non confirmées. Actualisez le partage."
                        : reminderPolicy.limit === 0
                          ? "Rappels désactivés"
                          : participant.reminderCount >= reminderPolicy.limit
                            ? "Plafond de rappels atteint"
                            : nextReminderAt !== null && nextReminderAt > Date.now()
                              ? `Prochain rappel à partir du ${new Date(nextReminderAt).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })}`
                              : null;
                    if (blocked !== null)
                      return (
                        <Text key={`remind-${participant.id}`} style={styles.body}>
                          {participant.participantRef} · {blocked}
                        </Text>
                      );
                    return (
                      <ActionButton
                        key={`remind-${participant.id}`}
                        accessibilityHint="Envoie une relance bornée au participant"
                        disabled={submitting || historyState !== "ready"}
                        onPress={() =>
                          void manageShare(async () => {
                            const confirmed = await remindExpenseShareParticipant(
                              session,
                              item.publicReference,
                              participant.id,
                            );
                            listRequests.invalidate("list");
                            setItems((current) =>
                              current.map((share) =>
                                share.publicReference === item.publicReference
                                  ? {
                                      ...share,
                                      participants: share.participants.map((member) =>
                                        member.id === confirmed.id
                                          ? { ...member, ...confirmed }
                                          : member,
                                      ),
                                    }
                                  : share,
                              ),
                            );
                          }, `Relance enregistrée pour ${participant.participantRef}.`)
                        }
                        variant="secondary"
                      >
                        Relancer {participant.participantRef}
                      </ActionButton>
                    );
                  })
              : null}
            {item.status === "OPEN" ? (
              <>
                <ActionButton
                  accessibilityHint="Clôture le partage"
                  disabled={submitting || historyState !== "ready"}
                  onPress={() => {
                    finishShare(item, "close");
                  }}
                >
                  Clôturer
                </ActionButton>
                <ActionButton
                  accessibilityHint="Annule le partage"
                  disabled={submitting || historyState !== "ready"}
                  onPress={() => {
                    finishShare(item, "cancel");
                  }}
                  variant="secondary"
                >
                  Annuler
                </ActionButton>
              </>
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
}
const f = visual.foundations;
const styles = StyleSheet.create({
  container: { backgroundColor: f.canvas, flexGrow: 1, gap: spacing.md, padding: spacing.md },
  sectionTitle: { color: f.textPrimary, fontSize: typography.heading, fontWeight: "800" },
  shareSection: {
    borderTopColor: f.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  trackedParticipant: {
    borderTopColor: f.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    paddingTop: spacing.sm,
  },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body },
  sourceSummary: { gap: spacing.xs },
  sourceLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  sourceTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  sourceAmount: {
    color: f.textPrimary,
    fontSize: typography.heading,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
  },
  contactRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  contactCopy: { flex: 1, gap: spacing.xs },
  modeRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  modeSelector: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radius.lg,
    borderColor: colors.border,
    borderWidth: 1,
  },
  modeOption: {
    flexGrow: 1,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  modeSelected: { backgroundColor: f.raisedSurface },
  participantItem: {
    borderBottomColor: colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: spacing.sm,
  },
  amountColumn: { flex: 1, minWidth: 96, gap: spacing.xs },
  preview: {
    backgroundColor: f.surface,
    gap: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  participantComposer: { gap: spacing.sm },
  participantRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  participantAmount: {
    backgroundColor: f.surface,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.text,
    minWidth: 96,
    padding: spacing.sm,
  },
  input: {
    backgroundColor: f.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    padding: spacing.md,
  },
});
