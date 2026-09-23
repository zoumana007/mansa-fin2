import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { DimensionValue } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { getClientCapability, type ClientCapabilityDecision } from "../api/capabilities";
import { CLIENT_CAPABILITY_KEYS } from "../api/capability-keys";
import {
  calculateClientProjectPlan,
  calculateClientProjectPurchasePlan,
  createClientProject,
  createClientProjectChecklistItem,
  createClientProjectDeadline,
  createClientProjectReminder,
  dismissClientProjectReminder,
  getClientProjectChecklist,
  getClientProjectDeadlines,
  getClientProjectHistory,
  getClientProjectReminders,
  listClientProjects,
  updateClientProjectChecklistItem,
  updateClientProjectDeadline,
  type ClientProject,
  type ClientProjectChecklistItem,
  type ClientProjectDeadline,
  type ClientProjectHistoryEntry,
  type ClientProjectPlan,
  type ClientProjectPurchasePlan,
  type ClientProjectReminder,
  updateClientProjectStatus,
} from "../api/projects";
import { getWalletContext } from "../api/wallet";
import { majorAmountToMinor } from "../api/transfers";
import { ActionButton } from "../components/ActionButton";
import { formatMinorAmount } from "../api/wallet";
import { ContentState } from "../components/ContentState";
import { DateField } from "../components/DateField";
import { FinanceActionSheet } from "../components/FinanceActionSheet";
import { colors, radius, spacing, typography } from "../theme/tokens";

const statusLabels: Record<ClientProject["status"], string> = {
  DRAFT: "Brouillon",
  ACTIVE: "Actif",
  PAUSED: "En pause",
  COMPLETED: "Terminé",
  CANCELLED: "Annulé",
  ARCHIVED: "Archivé",
};

function projectActions(
  status: ClientProject["status"],
): { label: string; status: ClientProject["status"] }[] {
  if (status === "DRAFT")
    return [
      { label: "Activer", status: "ACTIVE" },
      { label: "Abandonner", status: "CANCELLED" },
      { label: "Archiver", status: "ARCHIVED" },
    ];
  if (status === "ACTIVE")
    return [
      { label: "Mettre en pause", status: "PAUSED" },
      { label: "Terminer", status: "COMPLETED" },
      { label: "Abandonner", status: "CANCELLED" },
    ];
  if (status === "PAUSED")
    return [
      { label: "Reprendre", status: "ACTIVE" },
      { label: "Abandonner", status: "CANCELLED" },
      { label: "Archiver", status: "ARCHIVED" },
    ];
  if (status === "COMPLETED" || status === "CANCELLED")
    return [{ label: "Archiver", status: "ARCHIVED" }];
  return [];
}

function historyLabel(entry: ClientProjectHistoryEntry): string {
  if (entry.fromStatus !== null || entry.toStatus !== null)
    return `${entry.fromStatus ?? "—"} → ${entry.toStatus ?? "—"}`;
  const labels: Record<string, string> = {
    "project.checklist_item.completed": "Étape terminée",
    "project.checklist_item.created": "Étape ajoutée",
    "project.checklist_item.reopened": "Étape rouverte",
    "project.deadline.cancelled": "Échéance annulée",
    "project.deadline.completed": "Échéance terminée",
    "project.deadline.created": "Échéance ajoutée",
    "project.reminder.created": "Rappel ajouté",
    "project.reminder.dismissed": "Rappel désactivé",
  };
  return labels[entry.action] ?? "Mise à jour du projet";
}

export function ProjectsScreen({ connectionState, session }: ClientRuntime) {
  const [projects, setProjects] = useState<ClientProject[] | null>(null);
  const [capability, setCapability] = useState<ClientCapabilityDecision | null>(null);
  const [checklistCapability, setChecklistCapability] = useState<ClientCapabilityDecision | null>(
    null,
  );
  const [purchasePlannerCapability, setPurchasePlannerCapability] =
    useState<ClientCapabilityDecision | null>(null);
  const [deadlinesCapability, setDeadlinesCapability] = useState<ClientCapabilityDecision | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [creationSheetOpen, setCreationSheetOpen] = useState(false);
  const [titleInput, setTitleInput] = useState("");
  const [categoryInput, setCategoryInput] = useState("");
  const [targetInput, setTargetInput] = useState("");
  const [currentInput, setCurrentInput] = useState("0");
  const [dateInput, setDateInput] = useState("");
  const [priorityInput, setPriorityInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [plan, setPlan] = useState<ClientProjectPlan | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [purchasePlan, setPurchasePlan] = useState<ClientProjectPurchasePlan | null>(null);
  const [purchasePlanLoading, setPurchasePlanLoading] = useState(false);
  const [updatingProjectId, setUpdatingProjectId] = useState<string | null>(null);
  const [historyByProjectId, setHistoryByProjectId] = useState<
    Record<string, ClientProjectHistoryEntry[]>
  >({});
  const [historyLoadingId, setHistoryLoadingId] = useState<string | null>(null);
  const [remindersByProjectId, setRemindersByProjectId] = useState<
    Record<string, ClientProjectReminder[]>
  >({});
  const [reminderTitle, setReminderTitle] = useState("");
  const [reminderDate, setReminderDate] = useState("");
  const [reminderLoadingId, setReminderLoadingId] = useState<string | null>(null);
  const [checklistByProjectId, setChecklistByProjectId] = useState<
    Record<string, ClientProjectChecklistItem[]>
  >({});
  const [checklistTitle, setChecklistTitle] = useState("");
  const [checklistLoadingId, setChecklistLoadingId] = useState<string | null>(null);
  const [deadlinesByProjectId, setDeadlinesByProjectId] = useState<
    Record<string, ClientProjectDeadline[]>
  >({});
  const [deadlineTitle, setDeadlineTitle] = useState("");
  const [deadlineAmount, setDeadlineAmount] = useState("");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [deadlineReminderDate, setDeadlineReminderDate] = useState("");
  const [deadlineLoadingId, setDeadlineLoadingId] = useState<string | null>(null);
  const openCreation = () => {
    if (dateInput.trim() === "") {
      const target = new Date();
      target.setMonth(target.getMonth() + 3);
      setDateInput(target.toISOString());
    }
    setError(null);
    setCreationSheetOpen(true);
  };
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      const decision = await getClientCapability(session, CLIENT_CAPABILITY_KEYS.projects);
      setCapability(decision);
      if (!decision.visible || !decision.allowed) return;
      const [secondaryCapabilities, projectList] = await Promise.all([
        Promise.allSettled([
          getClientCapability(session, CLIENT_CAPABILITY_KEYS.projectChecklist),
          getClientCapability(session, CLIENT_CAPABILITY_KEYS.purchasePlanner),
          getClientCapability(session, CLIENT_CAPABILITY_KEYS.projectDeadlines),
        ]),
        listClientProjects(session),
      ]);
      setChecklistCapability(
        secondaryCapabilities[0].status === "fulfilled" ? secondaryCapabilities[0].value : null,
      );
      setPurchasePlannerCapability(
        secondaryCapabilities[1].status === "fulfilled" ? secondaryCapabilities[1].value : null,
      );
      setDeadlinesCapability(
        secondaryCapabilities[2].status === "fulfilled" ? secondaryCapabilities[2].value : null,
      );
      setProjects(projectList);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Projets indisponibles.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);
  const create = async () => {
    const targetDate = new Date(dateInput);
    const priority = priorityInput.trim() === "" ? undefined : Number(priorityInput);
    if (
      session === null ||
      titleInput.trim() === "" ||
      categoryInput.trim() === "" ||
      dateInput.trim() === "" ||
      Number.isNaN(targetDate.getTime()) ||
      targetDate <= new Date() ||
      (priority !== undefined && (!Number.isInteger(priority) || priority < 1 || priority > 5))
    ) {
      setError("Renseignez un titre, une catégorie, un montant et une date cible future valide.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const wallet = await getWalletContext(session);
      const targetAmount = majorAmountToMinor(targetInput, wallet.currencyCode);
      if (targetAmount === null) {
        setError("Saisissez un montant cible valide dans la devise de votre wallet.");
        return;
      }
      await createClientProject(session, {
        title: titleInput,
        category: categoryInput,
        targetAmount,
        currencyCode: wallet.currencyCode,
        countryCode: wallet.countryCode,
        targetDate: targetDate.toISOString(),
        ...(priority === undefined ? {} : { priority }),
        ...(notesInput.trim() === "" ? {} : { notes: notesInput }),
      });
      setTitleInput("");
      setCategoryInput("");
      setTargetInput("");
      setDateInput("");
      setPriorityInput("");
      setNotesInput("");
      setCreationSheetOpen(false);
      await load();
    } catch (caught) {
      setError(describeProjectError(caught));
    } finally {
      setCreating(false);
    }
  };
  const calculate = async () => {
    if (session === null || dateInput.trim() === "") {
      setError("Renseignez l’épargne actuelle, le montant cible et une date.");
      return;
    }
    setPlanLoading(true);
    setError(null);
    try {
      const wallet = await getWalletContext(session);
      const targetAmount = majorAmountToMinor(targetInput, wallet.currencyCode);
      const currentAmount =
        currentInput.trim() === "" ? "0" : majorAmountToMinor(currentInput, wallet.currencyCode);
      if (targetAmount === null || (currentAmount === null && currentInput.trim() !== "")) {
        setError("Saisissez des montants valides dans la devise de votre wallet.");
        return;
      }
      setPlan(
        await calculateClientProjectPlan(session, {
          targetAmount,
          currentAmount: currentAmount ?? "0",
          targetDate: dateInput,
          countryCode: wallet.countryCode,
        }),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Calcul impossible.");
    } finally {
      setPlanLoading(false);
    }
  };
  const calculatePurchasePlan = async () => {
    if (session === null || dateInput.trim() === "") {
      setError("Renseignez un montant cible et une date future.");
      return;
    }
    setPurchasePlanLoading(true);
    setError(null);
    try {
      const wallet = await getWalletContext(session);
      const targetAmount = majorAmountToMinor(targetInput, wallet.currencyCode);
      if (targetAmount === null) {
        setError("Saisissez un montant cible valide dans la devise de votre wallet.");
        return;
      }
      setPurchasePlan(
        await calculateClientProjectPurchasePlan(session, {
          walletId: session.payerWalletId,
          targetAmount,
          targetDate: dateInput,
        }),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Planificateur indisponible.");
    } finally {
      setPurchasePlanLoading(false);
    }
  };
  const updateStatus = async (project: ClientProject, status: ClientProject["status"]) => {
    if (session === null) return;
    setUpdatingProjectId(project.id);
    setError(null);
    try {
      await updateClientProjectStatus(session, project.id, status);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Modification du projet impossible.");
    } finally {
      setUpdatingProjectId(null);
    }
  };
  const showHistory = async (projectId: string) => {
    if (session === null) return;
    if (historyByProjectId[projectId] !== undefined) {
      setHistoryByProjectId((current) =>
        Object.fromEntries(Object.entries(current).filter(([key]) => key !== projectId)),
      );
      return;
    }
    setHistoryLoadingId(projectId);
    try {
      const history = await getClientProjectHistory(session, projectId);
      setHistoryByProjectId((current) => ({ ...current, [projectId]: history }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Historique indisponible.");
    } finally {
      setHistoryLoadingId(null);
    }
  };
  const loadReminders = async (projectId: string) => {
    if (session === null) return;
    setReminderLoadingId(projectId);
    try {
      const reminders = await getClientProjectReminders(session, projectId);
      setRemindersByProjectId((current) => ({ ...current, [projectId]: reminders }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Rappels indisponibles.");
    } finally {
      setReminderLoadingId(null);
    }
  };
  const createReminder = async (projectId: string) => {
    if (
      session === null ||
      reminderTitle.trim() === "" ||
      Number.isNaN(new Date(reminderDate).getTime()) ||
      new Date(reminderDate) <= new Date()
    ) {
      setError("Renseignez un rappel et une date future valide.");
      return;
    }
    setReminderLoadingId(projectId);
    try {
      await createClientProjectReminder(session, projectId, {
        title: reminderTitle,
        scheduledAt: new Date(reminderDate).toISOString(),
      });
      setReminderTitle("");
      setReminderDate("");
      await loadReminders(projectId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création du rappel impossible.");
    } finally {
      setReminderLoadingId(null);
    }
  };
  const dismissReminder = async (projectId: string, reminderId: string) => {
    if (session === null) return;
    setReminderLoadingId(projectId);
    try {
      await dismissClientProjectReminder(session, projectId, reminderId);
      await loadReminders(projectId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Mise à jour du rappel impossible.");
    } finally {
      setReminderLoadingId(null);
    }
  };
  const loadChecklist = async (projectId: string) => {
    if (session === null) return;
    if (checklistByProjectId[projectId] !== undefined) {
      setChecklistByProjectId((current) =>
        Object.fromEntries(Object.entries(current).filter(([key]) => key !== projectId)),
      );
      return;
    }
    setChecklistLoadingId(projectId);
    try {
      const checklist = await getClientProjectChecklist(session, projectId);
      setChecklistByProjectId((current) => ({ ...current, [projectId]: checklist }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Checklist indisponible.");
    } finally {
      setChecklistLoadingId(null);
    }
  };
  const createChecklistItem = async (projectId: string) => {
    if (session === null || checklistTitle.trim() === "") {
      setError("Renseignez une étape à préparer.");
      return;
    }
    setChecklistLoadingId(projectId);
    try {
      await createClientProjectChecklistItem(session, projectId, checklistTitle);
      const checklist = await getClientProjectChecklist(session, projectId);
      setChecklistTitle("");
      setChecklistByProjectId((current) => ({ ...current, [projectId]: checklist }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Ajout à la checklist impossible.");
    } finally {
      setChecklistLoadingId(null);
    }
  };
  const toggleChecklistItem = async (projectId: string, item: ClientProjectChecklistItem) => {
    if (session === null) return;
    setChecklistLoadingId(projectId);
    try {
      await updateClientProjectChecklistItem(
        session,
        projectId,
        item.id,
        item.completedAt === null,
      );
      const checklist = await getClientProjectChecklist(session, projectId);
      setChecklistByProjectId((current) => ({ ...current, [projectId]: checklist }));
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Mise à jour de la checklist impossible.",
      );
    } finally {
      setChecklistLoadingId(null);
    }
  };
  const loadDeadlines = async (projectId: string) => {
    if (session === null) return;
    setDeadlineLoadingId(projectId);
    try {
      const deadlines = await getClientProjectDeadlines(session, projectId);
      setDeadlinesByProjectId((current) => ({ ...current, [projectId]: deadlines }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Échéances indisponibles.");
    } finally {
      setDeadlineLoadingId(null);
    }
  };
  const createDeadline = async (project: ClientProject) => {
    const reminderAt =
      deadlineReminderDate.trim() === "" ? undefined : new Date(deadlineReminderDate);
    if (
      session === null ||
      deadlineTitle.trim() === "" ||
      Number.isNaN(new Date(deadlineDate).getTime()) ||
      new Date(deadlineDate) <= new Date() ||
      (reminderAt !== undefined &&
        (Number.isNaN(reminderAt.getTime()) || reminderAt >= new Date(deadlineDate)))
    ) {
      setError("Renseignez une échéance future et, si besoin, un rappel antérieur.");
      return;
    }
    setDeadlineLoadingId(project.id);
    try {
      const plannedAmount = majorAmountToMinor(deadlineAmount, project.currencyCode);
      if (plannedAmount === null) {
        setError("Saisissez un montant d’échéance valide.");
        return;
      }
      await createClientProjectDeadline(session, project.id, {
        title: deadlineTitle,
        plannedAmount,
        currencyCode: project.currencyCode,
        scheduledAt: new Date(deadlineDate).toISOString(),
        ...(reminderAt === undefined ? {} : { reminderAt: reminderAt.toISOString() }),
      });
      setDeadlineTitle("");
      setDeadlineAmount("");
      setDeadlineDate("");
      setDeadlineReminderDate("");
      await loadDeadlines(project.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création de l’échéance impossible.");
    } finally {
      setDeadlineLoadingId(null);
    }
  };
  const updateDeadline = async (
    projectId: string,
    deadlineId: string,
    status: "COMPLETED" | "CANCELLED",
  ) => {
    if (session === null) return;
    setDeadlineLoadingId(projectId);
    try {
      await updateClientProjectDeadline(session, projectId, deadlineId, status);
      await loadDeadlines(projectId);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Mise à jour de l’échéance impossible.");
    } finally {
      setDeadlineLoadingId(null);
    }
  };
  useEffect(() => {
    void load();
  }, [load]);

  if (session === null)
    return <ContentState message="Connectez-vous pour accéder à vos projets." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState
        message="Les projets nécessitent une connexion pour rester à jour."
        state="empty"
      />
    );
  if (loading && capability === null)
    return <ContentState message="Chargement de vos projets…" state="loading" />;
  if (capability !== null && !capability.visible)
    return (
      <ContentState
        message="Cette fonctionnalité n’est pas proposée pour votre compte."
        state="empty"
      />
    );
  if (capability !== null && capability.mode === "MAINTENANCE")
    return <ContentState message="Les projets sont temporairement en maintenance." state="empty" />;
  if (capability !== null && !capability.allowed)
    return <ContentState message="Les projets sont actuellement indisponibles." state="empty" />;
  if (error !== null && projects === null) return <ContentState message={error} state="error" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Mes projets
      </Text>
      <Text style={styles.subtitle}>Planifiez une dépense sans promesse de crédit.</Text>
      <View style={styles.hero}>
        <View>
          <Text style={styles.heroLabel}>Objectifs en cours</Text>
          <Text style={styles.heroValue}>
            {projects?.length ?? 0} projet{(projects?.length ?? 0) > 1 ? "s" : ""}
          </Text>
        </View>
        <ActionButton accessibilityHint="Ouvre la création d’un projet" onPress={openCreation}>
          Nouveau projet
        </ActionButton>
      </View>
      <FinanceActionSheet
        onClose={() => {
          setCreationSheetOpen(false);
        }}
        title="Nouveau projet"
        visible={creationSheetOpen}
      >
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          showsVerticalScrollIndicator={false}
        >
          {error === null ? null : <Text style={styles.error}>{error}</Text>}
          <TextInput
            accessibilityLabel="Titre du projet"
            onChangeText={setTitleInput}
            placeholder="Titre du projet"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={titleInput}
          />
          <TextInput
            accessibilityLabel="Catégorie du projet"
            onChangeText={setCategoryInput}
            placeholder="Catégorie (moto, études…)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={categoryInput}
          />
          <TextInput
            accessibilityLabel="Montant cible du projet"
            keyboardType="numeric"
            onChangeText={setTargetInput}
            placeholder="Montant cible (ex. 25 000,50)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={targetInput}
          />
          <TextInput
            accessibilityLabel="Épargne actuelle du projet"
            keyboardType="numeric"
            onChangeText={setCurrentInput}
            placeholder="Épargne actuelle (facultatif)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={currentInput}
          />
          <DateField
            accessibilityLabel="Date cible du projet"
            minimumDate={new Date()}
            onChange={setDateInput}
            value={dateInput}
          />
          <TextInput
            accessibilityLabel="Priorité du projet"
            keyboardType="numeric"
            onChangeText={setPriorityInput}
            placeholder="Priorité facultative : 1 à 5"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={priorityInput}
          />
          <TextInput
            accessibilityLabel="Notes du projet"
            multiline
            onChangeText={setNotesInput}
            placeholder="Notes facultatives"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={notesInput}
          />
          <ActionButton
            accessibilityHint="Crée un projet d’épargne indicatif"
            disabled={creating}
            onPress={() => void create()}
          >
            {creating ? "Création…" : "Créer un projet"}
          </ActionButton>
          <ActionButton
            accessibilityHint="Calcule un effort d’épargne indicatif"
            disabled={planLoading}
            onPress={() => void calculate()}
            variant="secondary"
          >
            {planLoading ? "Calcul…" : "Calculer mon effort"}
          </ActionButton>
          {purchasePlannerCapability !== null &&
          purchasePlannerCapability.visible &&
          purchasePlannerCapability.allowed ? (
            <ActionButton
              accessibilityHint="Compare les fonds disponibles avec votre objectif"
              disabled={purchasePlanLoading}
              onPress={() => void calculatePurchasePlan()}
              variant="secondary"
            >
              {purchasePlanLoading ? "Comparaison…" : "Comparer avec mes fonds disponibles"}
            </ActionButton>
          ) : null}
        </ScrollView>
      </FinanceActionSheet>
      {plan === null ? null : (
        <View style={styles.plan}>
          <Text style={styles.planTitle}>Plan indicatif</Text>
          <Text style={styles.planText}>
            À épargner : {plan.weeklyAmount} par semaine ou {plan.monthlyAmount} par mois
          </Text>
          <Text style={styles.planText}>
            Progression : {plan.progressPercent}% · durée : {plan.estimatedDurationDays} jours
          </Text>
          <Text style={styles.disclaimer}>
            Ce calcul est une aide à la planification et ne constitue ni une offre ni une garantie
            de crédit.
          </Text>
        </View>
      )}
      {purchasePlan === null ? null : (
        <View style={styles.plan}>
          <Text style={styles.planTitle}>Comparaison indicative</Text>
          <Text style={styles.planText}>
            {purchasePlan.canBuyNow
              ? "Vos fonds disponibles couvrent actuellement cet objectif."
              : `Il resterait ${purchasePlan.savingsPlan.remaining} à épargner.`}
          </Text>
          <Text style={styles.planText}>
            Effort estimé : {purchasePlan.savingsPlan.monthlyAmount} par mois.
          </Text>
          <Text style={styles.disclaimer}>
            Cette comparaison ne réserve aucun fonds et ne constitue ni une offre ni une garantie de
            crédit.
          </Text>
        </View>
      )}
      {projects?.length === 0 ? (
        <ContentState
          message="Aucun projet pour le moment. Créez un objectif depuis l’espace Projets."
          state="empty"
        />
      ) : (
        projects?.map((project) => {
          const actions = projectActions(project.status);
          const progressPercent = Math.min(
            100,
            Number((BigInt(project.currentAmount) * 100n) / BigInt(project.targetAmount)),
          );
          const reminders = remindersByProjectId[project.id];
          const checklist = checklistByProjectId[project.id];
          const deadlines = deadlinesByProjectId[project.id];
          return (
            <View
              accessibilityLabel={`Projet ${project.title}`}
              key={project.id}
              style={styles.card}
            >
              <View style={styles.row}>
                <Text style={styles.cardTitle}>{project.title}</Text>
                <View style={styles.statusPill}>
                  <Text style={styles.status}>{statusLabels[project.status]}</Text>
                </View>
              </View>
              <Text style={styles.category}>
                {project.category}
                {project.priority === null ? "" : ` · Priorité ${String(project.priority)}/5`}
              </Text>
              {project.notes === null ? null : <Text style={styles.notes}>{project.notes}</Text>}
              <Text style={styles.amount}>
                {formatMinorAmount(project.currentAmount, project.currencyCode)}
              </Text>
              <View style={styles.progressMeta}>
                <Text style={styles.category}>
                  sur {formatMinorAmount(project.targetAmount, project.currencyCode)}
                </Text>
                <Text style={styles.percent}>{progressPercent}%</Text>
              </View>
              <View accessibilityLabel="Progression du projet" style={styles.progressTrack}>
                <View
                  style={[
                    styles.progress,
                    {
                      width: `${String(progressPercent)}%` as DimensionValue,
                    },
                  ]}
                />
              </View>
              {project.targetDate === null ? null : (
                <Text style={styles.date}>
                  Échéance ·{" "}
                  {new Intl.DateTimeFormat("fr-FR", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  }).format(new Date(project.targetDate))}
                </Text>
              )}
              {actions.map((action) => (
                <ActionButton
                  accessibilityHint={`${action.label} le projet`}
                  disabled={updatingProjectId === project.id}
                  key={action.status}
                  onPress={() => void updateStatus(project, action.status)}
                  variant="secondary"
                >
                  {updatingProjectId === project.id ? "Mise à jour…" : action.label}
                </ActionButton>
              ))}
              <ActionButton
                accessibilityHint="Affiche les changements de statut du projet"
                disabled={historyLoadingId === project.id}
                onPress={() => void showHistory(project.id)}
                variant="secondary"
              >
                {historyLoadingId === project.id
                  ? "Chargement…"
                  : historyByProjectId[project.id] === undefined
                    ? "Voir l’historique"
                    : "Masquer l’historique"}
              </ActionButton>
              {historyByProjectId[project.id]?.map((entry) => (
                <Text key={`${entry.action}-${entry.createdAt}`} style={styles.history}>
                  {new Date(entry.createdAt).toLocaleDateString()} · {historyLabel(entry)}
                </Text>
              ))}
              <ActionButton
                accessibilityHint="Charge les rappels du projet"
                disabled={reminderLoadingId === project.id}
                onPress={() => void loadReminders(project.id)}
                variant="secondary"
              >
                {reminderLoadingId === project.id ? "Chargement…" : "Gérer les rappels"}
              </ActionButton>
              {reminders === undefined ? null : (
                <View style={styles.reminders}>
                  <TextInput
                    accessibilityLabel="Titre du rappel"
                    onChangeText={setReminderTitle}
                    placeholder="Titre du rappel"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    value={reminderTitle}
                  />
                  <DateField
                    accessibilityLabel="Date du rappel"
                    minimumDate={new Date()}
                    onChange={setReminderDate}
                    value={reminderDate}
                  />
                  <ActionButton
                    accessibilityHint="Ajoute un rappel au projet"
                    disabled={reminderLoadingId === project.id}
                    onPress={() => void createReminder(project.id)}
                    variant="secondary"
                  >
                    Ajouter un rappel
                  </ActionButton>
                  {reminders.map((reminder) => (
                    <View key={reminder.id} style={styles.reminder}>
                      <Text style={styles.history}>
                        {reminder.title} · {new Date(reminder.scheduledAt).toLocaleDateString()}
                      </Text>
                      {reminder.status === "DISMISSED" ? null : (
                        <ActionButton
                          accessibilityHint="Désactive ce rappel"
                          disabled={reminderLoadingId === project.id}
                          onPress={() => void dismissReminder(project.id, reminder.id)}
                          variant="secondary"
                        >
                          Désactiver
                        </ActionButton>
                      )}
                    </View>
                  ))}
                </View>
              )}
              {deadlinesCapability !== null &&
              deadlinesCapability.visible &&
              deadlinesCapability.allowed ? (
                <>
                  <ActionButton
                    accessibilityHint="Affiche les dépenses futures du projet"
                    disabled={deadlineLoadingId === project.id}
                    onPress={() => void loadDeadlines(project.id)}
                    variant="secondary"
                  >
                    {deadlineLoadingId === project.id ? "Chargement…" : "Gérer les échéances"}
                  </ActionButton>
                  {deadlines === undefined ? null : (
                    <View style={styles.deadlines}>
                      <TextInput
                        accessibilityLabel="Titre de l’échéance"
                        onChangeText={setDeadlineTitle}
                        placeholder="Ex. frais de dossier"
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                        value={deadlineTitle}
                      />
                      <TextInput
                        accessibilityLabel="Montant de l’échéance"
                        keyboardType="numeric"
                        onChangeText={setDeadlineAmount}
                        placeholder="Montant (ex. 25 000,50)"
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                        value={deadlineAmount}
                      />
                      <DateField
                        accessibilityLabel="Date de l’échéance"
                        minimumDate={new Date()}
                        onChange={setDeadlineDate}
                        value={deadlineDate}
                      />
                      <DateField
                        accessibilityLabel="Rappel de l’échéance"
                        minimumDate={new Date()}
                        onChange={setDeadlineReminderDate}
                        value={deadlineReminderDate}
                      />
                      <ActionButton
                        accessibilityHint="Ajoute une dépense future au projet"
                        disabled={deadlineLoadingId === project.id}
                        onPress={() => void createDeadline(project)}
                        variant="secondary"
                      >
                        Ajouter une échéance
                      </ActionButton>
                      {deadlines.map((deadline) => (
                        <View key={deadline.id} style={styles.reminder}>
                          <Text style={styles.history}>
                            {deadline.title} ·{" "}
                            {formatMinorAmount(deadline.plannedAmount, deadline.currencyCode)} ·{" "}
                            {new Date(deadline.scheduledAt).toLocaleDateString()}
                          </Text>
                          {deadline.reminderAt === null ? null : (
                            <Text style={styles.history}>
                              Rappel : {new Date(deadline.reminderAt).toLocaleDateString()}
                            </Text>
                          )}
                          {deadline.status !== "PLANNED" ? (
                            <Text style={styles.history}>
                              {deadline.status === "COMPLETED" ? "Terminée" : "Annulée"}
                            </Text>
                          ) : (
                            <>
                              <ActionButton
                                accessibilityHint="Marque cette échéance comme terminée"
                                disabled={deadlineLoadingId === project.id}
                                onPress={() =>
                                  void updateDeadline(project.id, deadline.id, "COMPLETED")
                                }
                                variant="secondary"
                              >
                                Terminer
                              </ActionButton>
                              <ActionButton
                                accessibilityHint="Annule cette échéance"
                                disabled={deadlineLoadingId === project.id}
                                onPress={() =>
                                  void updateDeadline(project.id, deadline.id, "CANCELLED")
                                }
                                variant="secondary"
                              >
                                Annuler
                              </ActionButton>
                            </>
                          )}
                        </View>
                      ))}
                    </View>
                  )}
                </>
              ) : null}
              {checklistCapability !== null &&
              checklistCapability.visible &&
              checklistCapability.allowed ? (
                <>
                  <ActionButton
                    accessibilityHint="Affiche les étapes de préparation du projet"
                    disabled={checklistLoadingId === project.id}
                    onPress={() => void loadChecklist(project.id)}
                    variant="secondary"
                  >
                    {checklistLoadingId === project.id
                      ? "Chargement…"
                      : checklist === undefined
                        ? "Préparer mon projet"
                        : "Masquer la checklist"}
                  </ActionButton>
                  {checklist === undefined ? null : (
                    <View style={styles.checklist}>
                      <TextInput
                        accessibilityLabel="Nouvelle étape du projet"
                        onChangeText={setChecklistTitle}
                        placeholder="Ex. comparer les offres"
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                        value={checklistTitle}
                      />
                      <ActionButton
                        accessibilityHint="Ajoute une étape au projet"
                        disabled={checklistLoadingId === project.id}
                        onPress={() => void createChecklistItem(project.id)}
                        variant="secondary"
                      >
                        Ajouter une étape
                      </ActionButton>
                      {checklist.map((item) => (
                        <View key={item.id} style={styles.reminder}>
                          <Text style={styles.history}>
                            {item.completedAt === null ? "○" : "✓"} {item.title}
                          </Text>
                          <ActionButton
                            accessibilityHint="Marque cette étape comme réalisée ou à faire"
                            disabled={checklistLoadingId === project.id}
                            onPress={() => void toggleChecklistItem(project.id, item)}
                            variant="secondary"
                          >
                            {item.completedAt === null ? "Terminer" : "Rouvrir"}
                          </ActionButton>
                        </View>
                      ))}
                    </View>
                  )}
                </>
              ) : null}
            </View>
          );
        })
      )}
      {error === null ? null : (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </ScrollView>
  );
}

function describeProjectError(caught: unknown) {
  const message = caught instanceof Error ? caught.message : "";
  if (message.toLowerCase().includes("capability"))
    return "La création de projets est désactivée. Activez « Projets » et les nouvelles opérations dans Mansa Control.";
  return message || "Création du projet impossible.";
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: typography.body },
  card: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md,
  },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  cardTitle: { color: colors.text, flex: 1, fontSize: typography.body, fontWeight: "700" },
  statusPill: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  status: { color: colors.primary, fontSize: typography.caption, fontWeight: "800" },
  category: { color: colors.textMuted, fontSize: typography.caption },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  progressMeta: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  percent: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  date: { color: colors.textMuted, fontSize: typography.caption },
  notes: { color: colors.text, fontSize: typography.caption },
  history: { color: colors.textMuted, fontSize: typography.caption },
  reminders: { gap: spacing.sm },
  checklist: { gap: spacing.sm },
  deadlines: { gap: spacing.sm },
  reminder: { gap: spacing.xs },
  error: { color: colors.danger, fontSize: typography.caption },
  form: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  hero: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
    padding: spacing.md,
  },
  heroLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  heroValue: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  sheetContent: { gap: spacing.md, paddingBottom: spacing.md },
  input: {
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.sm,
  },
  plan: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.md,
  },
  planTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  planText: { color: colors.text, fontSize: typography.caption },
  disclaimer: { color: colors.textMuted, fontSize: typography.caption },
  progressTrack: {
    backgroundColor: colors.border,
    borderRadius: radius.sm,
    height: 8,
    overflow: "hidden",
  },
  progress: { backgroundColor: colors.primary, borderRadius: radius.sm, height: "100%" },
});
