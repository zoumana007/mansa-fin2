import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { randomUUID } from "expo-crypto";
import { useReducedMotion } from "@mansa/mobile-ui";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  createClientTontineDraft,
  listClientTontines,
  TontineRequestError,
  type ClientTontineSummary,
  type CreateClientTontineDraftInput,
} from "../api/tontines";
import { getWalletContext, formatMinorAmount, type ClientWalletContext } from "../api/wallet";
import { majorAmountToMinor } from "../api/transfers";
import {
  TontineButton,
  TontineFact,
  TontineHeader,
  TontineSection,
  tontineColors,
  tontineStyles as styles,
} from "../components/TontinePrimitives";
import { useTontineAction } from "../hooks/useTontineAction";
import {
  buildTontineDraft,
  initialTontineCreationForm,
  tontineCreationIssues,
  tontineDeathContributions,
  tontineDeathPolicies,
  tontineFrequencies,
  tontineRotations,
  tontineTypes,
  verifyTontineDraftResponse,
  type TontineCreationForm,
} from "../services/tontine-creation";

const steps = [
  "Votre groupe",
  "Cotisation",
  "Calendrier",
  "Participation",
  "Protection",
  "Récapitulatif",
] as const;
export function TontineCreationScreen({
  session,
  connectionState,
  onBack,
  onCreated,
}: ClientRuntime & {
  session: ClientSession;
  onBack: () => void;
  onCreated: (group: ClientTontineSummary) => void;
}) {
  const [form, setForm] = useState(initialTontineCreationForm);
  const [step, setStep] = useState(0);
  const [wallet, setWallet] = useState<ClientWalletContext | null>(null);
  const [contextError, setContextError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [frozen, setFrozen] = useState<CreateClientTontineDraftInput | null>(null);
  const key = useRef<string | null>(null);
  const online = connectionState === "online";
  const action = useTontineAction(
    `${session.accessToken}:${session.payerWalletId}:tontine-create`,
    online,
  );
  const locked = action.busy || frozen !== null;
  useEffect(() => {
    if (!online) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setContextError("");
    void getWalletContext(session)
      .then((context) => {
        if (context.id !== session.payerWalletId || context.status !== "ACTIVE")
          throw new Error("Wallet unavailable");
        if (!cancelled) setWallet(context);
      })
      .catch(() => {
        if (!cancelled)
          setContextError(
            "Impossible de vérifier votre portefeuille. Réessayez avant de créer la tontine.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, online, revision]);
  const change = <K extends keyof TontineCreationForm>(name: K, value: TontineCreationForm[K]) => {
    if (locked) return;
    setFieldError("");
    setForm((current) => ({
      ...current,
      [name]: value,
      reviewed: name === "reviewed" ? Boolean(value) : false,
    }));
  };
  const next = () => {
    const issue = tontineCreationIssues(form).find((item) => item.step === step);
    if (issue !== undefined) {
      setFieldError(issue.message);
      return;
    }
    if (
      step === 1 &&
      wallet !== null &&
      majorAmountToMinor(form.amount, wallet.currencyCode) === null
    ) {
      setFieldError("Le montant doit être positif et respecter la précision de la devise.");
      return;
    }
    setFieldError("");
    setStep((current) => current + 1);
  };
  const create = () => {
    if (wallet === null || !online || loading || contextError !== "") return;
    let input = frozen;
    if (input === null) {
      try {
        key.current ??= `tontine-create-${randomUUID()}`;
        input = buildTontineDraft(form, wallet, key.current);
      } catch (error) {
        setFieldError(error instanceof Error ? error.message : "Vérifiez les règles du groupe.");
        return;
      }
    }
    const submission = input;
    void action.run(
      async () => {
        setFrozen(submission);
        let created;
        try {
          created = await createClientTontineDraft(session, submission);
        } catch (error) {
          if (error instanceof TontineRequestError && [400, 422].includes(error.status)) {
            setFrozen(null);
            key.current = null;
          }
          throw error;
        }
        verifyTontineDraftResponse(created);
        const groups = await listClientTontines(session);
        const group = groups.find((item) => item.publicReference === created.publicReference);
        if (group === undefined) throw new Error("Draft synchronization unavailable");
        return group;
      },
      onCreated,
      "Brouillon créé. Les membres devront accepter ses règles avant le démarrage.",
    );
  };
  const amount = wallet === null ? null : majorAmountToMinor(form.amount, wallet.currencyCode);
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <TontineHeader title="Créer une tontine" onBack={onBack} />
      <ScrollView
        key={step}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Text accessibilityLiveRegion="polite" style={styles.subtitle}>
          Étape {String(step + 1)} sur {String(steps.length)}
        </Text>
        <Text accessibilityRole="header" style={styles.title}>
          {steps[step]}
        </Text>
        {loading ? (
          <ActivityIndicator
            accessibilityLabel="Vérification du portefeuille"
            color={tontineColors.accent}
          />
        ) : null}
        {contextError ? (
          <>
            <Text accessibilityRole="alert" style={styles.error}>
              {contextError}
            </Text>
            <TontineButton
              secondary
              disabled={!online || action.busy}
              onPress={() => {
                setRevision((value) => value + 1);
              }}
            >
              Réessayer
            </TontineButton>
          </>
        ) : null}
        {!online ? (
          <Text style={styles.subtitle}>
            Vous pouvez préparer les règles hors ligne. La création exige une connexion.
          </Text>
        ) : null}
        {wallet !== null ? (
          <Text style={styles.subtitle}>
            {wallet.countryCode} · {wallet.currencyCode} · Portefeuille connecté. Aucune conversion
            implicite.
          </Text>
        ) : null}
        {step === 0 ? (
          <>
            <Field
              label="Nom de la tontine"
              value={form.name}
              onChange={(value) => {
                change("name", value);
              }}
              disabled={locked}
              maxLength={120}
            />
            <Field
              label="Description (facultative)"
              value={form.description}
              onChange={(value) => {
                change("description", value);
              }}
              disabled={locked}
              maxLength={1000}
              multiline
            />
            <Choices
              title="Type de tontine"
              options={tontineTypes}
              value={form.type}
              onChange={(value) => {
                change("type", value);
              }}
              disabled={locked}
            />
            <Text style={styles.subtitle}>
              Le type doit rester autorisé dans votre pays. Le groupe est privé, sur invitation.
            </Text>
            <Field
              label="Nombre minimum de membres"
              value={form.minimum}
              onChange={(value) => {
                change("minimum", value);
              }}
              disabled={locked}
              numeric
            />
            <Field
              label="Nombre de membres visé"
              value={form.target}
              onChange={(value) => {
                change("target", value);
              }}
              disabled={locked}
              numeric
            />
            <Field
              label="Nombre maximum de membres"
              value={form.maximum}
              onChange={(value) => {
                change("maximum", value);
              }}
              disabled={locked}
              numeric
            />
          </>
        ) : null}
        {step === 1 ? (
          <>
            <Field
              label={`Cotisation par part${wallet === null ? "" : ` (${wallet.currencyCode})`}`}
              value={form.amount}
              onChange={(value) => {
                change("amount", value);
              }}
              disabled={locked}
              decimal
              maxLength={32}
            />
            <Choices
              title="Fréquence"
              options={tontineFrequencies}
              value={form.frequency}
              onChange={(value) => {
                change("frequency", value);
              }}
              disabled={locked}
            />
            <Text style={styles.subtitle}>
              La cotisation de chaque membre dépendra de ses parts et des pourcentages partagés. Les
              frais viennent du moteur tarifaire et seront présentés avant tout débit.
            </Text>
          </>
        ) : null}
        {step === 2 ? (
          <>
            <TontineDateControl
              form={form}
              disabled={locked}
              onDate={(value) => {
                change("startDate", value);
              }}
              onTime={(value) => {
                change("dueTime", value);
              }}
            />
            <Text style={styles.subtitle}>
              La date et l’heure d’échéance sont définies en UTC pour tous les membres. Le
              calendrier final sera généré par le serveur à l’activation.
            </Text>
            <Field
              label="Délai de grâce (minutes)"
              value={form.graceMinutes}
              onChange={(value) => {
                change("graceMinutes", value);
              }}
              disabled={locked}
              numeric
            />
            <Choices
              title="Ordre de passage"
              options={tontineRotations}
              value={form.rotation}
              onChange={(value) => {
                change("rotation", value);
              }}
              disabled={locked}
            />
            <Text style={styles.subtitle}>
              Les votes et l’ordre sont définis avant le démarrage. Une part active correspond à un
              tour.
            </Text>
          </>
        ) : null}
        {step === 3 ? (
          <>
            <Toggle
              label="Autoriser plusieurs parts individuelles"
              value={form.multipleParts}
              onChange={(value) => {
                change("multipleParts", value);
              }}
              disabled={locked}
            />
            <Toggle
              label="Autoriser des parts partagées"
              value={form.sharedParts}
              onChange={(value) => {
                change("sharedParts", value);
              }}
              disabled={locked}
            />
            <Field
              label="Maximum de parts par membre"
              value={form.maxParts}
              onChange={(value) => {
                change("maxParts", value);
              }}
              disabled={locked}
              numeric
            />
            <Text style={styles.subtitle}>
              Une part partagée peut réunir deux ou trois membres. Les allocations doivent totaliser
              100 % et chaque titulaire doit consentir. Le plafond concerne aussi les parts
              partagées.
            </Text>
          </>
        ) : null}
        {step === 4 ? (
          <>
            <Choices
              title="En cas de décès"
              options={tontineDeathPolicies}
              value={form.deathPolicy}
              onChange={(value) => {
                change("deathPolicy", value as TontineCreationForm["deathPolicy"]);
              }}
              disabled={locked}
            />
            <Choices
              title="Cotisations restant dues"
              options={tontineDeathContributions}
              value={form.deathContribution}
              onChange={(value) => {
                change("deathContribution", value as TontineCreationForm["deathContribution"]);
              }}
              disabled={locked}
            />
            <Toggle
              label="Exiger un bénéficiaire désigné"
              value={form.requireBeneficiary}
              onChange={(value) => {
                change("requireBeneficiary", value);
              }}
              disabled={locked}
            />
            <Text style={styles.subtitle}>
              Ces règles ne transfèrent aucun fonds automatiquement : signalement, preuves et revue
              conformité restent nécessaires.
            </Text>
            <TontineSection title="Décisions du groupe">
              <Toggle
                label="Exiger une acceptation unanime"
                value={form.unanimous}
                onChange={(value) => {
                  change("unanimous", value);
                }}
                disabled={locked}
              />
              <Toggle
                label="Permettre au créateur de proposer des changements"
                value={form.creatorMayPropose}
                onChange={(value) => {
                  change("creatorMayPropose", value);
                }}
                disabled={locked}
              />
              <Text style={styles.subtitle}>
                Les changements importants exigent toujours l’approbation des membres. Le créateur
                ne peut pas les imposer seul.
              </Text>
            </TontineSection>
          </>
        ) : null}
        {step === 5 ? (
          <>
            <TontineFact label="Nom" value={form.name.trim()} />
            {form.description.trim() ? (
              <TontineFact label="Description" value={form.description.trim()} />
            ) : null}
            <TontineFact label="Type" value={choiceLabel(tontineTypes, form.type)} />
            <TontineFact
              label="Membres : minimum / objectif / maximum"
              value={`${form.minimum} / ${form.target} / ${form.maximum}`}
            />
            <TontineFact
              label="Cotisation par part"
              value={
                amount === null || wallet === null
                  ? "À vérifier"
                  : formatMinorAmount(amount, wallet.currencyCode)
              }
            />
            <TontineFact
              label="Fréquence"
              value={choiceLabel(tontineFrequencies, form.frequency)}
            />
            <TontineFact
              label="Première échéance (UTC)"
              value={`${form.startDate} · ${form.dueTime}`}
            />
            <TontineFact label="Délai de grâce" value={`${form.graceMinutes} minutes`} />
            <TontineFact label="Ordre" value={choiceLabel(tontineRotations, form.rotation)} />
            <TontineFact
              label="Parts individuelles multiples / partagées"
              value={`${form.multipleParts ? "Oui" : "Non"} / ${form.sharedParts ? "Oui" : "Non"}`}
            />
            <TontineFact label="Plafond de parts par membre" value={form.maxParts} />
            <TontineFact
              label="Décès"
              value={choiceLabel(tontineDeathPolicies, form.deathPolicy)}
            />
            <TontineFact
              label="Cotisations après décès"
              value={choiceLabel(tontineDeathContributions, form.deathContribution)}
            />
            <TontineFact
              label="Bénéficiaire désigné obligatoire"
              value={form.requireBeneficiary ? "Oui" : "Non"}
            />
            <TontineFact label="Acceptation unanime" value={form.unanimous ? "Oui" : "Non"} />
            <TontineFact
              label="Le créateur peut proposer des changements"
              value={form.creatorMayPropose ? "Oui" : "Non"}
            />
            <TontineFact label="Version initiale des règles du groupe" value="group-rules-v1" />
            <Text style={styles.subtitle}>
              Le nombre de tours, le montant brut et la durée définitifs dépendront des parts
              actives. Aucun montant collecté ni frais nul n’est supposé ici. Les tarifs et
              conditions de démarrage seront vérifiés avant activation. Cette action crée uniquement
              un brouillon : aucune cotisation n’est débitée, aucun calendrier n’est activé et aucun
              consentement membre n’est enregistré.
            </Text>
            <Toggle
              label="J’ai vérifié les règles de ce brouillon"
              value={form.reviewed}
              onChange={(value) => {
                change("reviewed", value);
              }}
              disabled={locked}
            />
          </>
        ) : null}
        {fieldError || action.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {fieldError || action.error}
          </Text>
        ) : null}
        {frozen !== null ? (
          <Text accessibilityLiveRegion="polite" style={styles.subtitle}>
            La demande garde ses règles et sa clé. Réessayer synchronise le même brouillon ; ne
            lancez pas une autre création après une réponse incertaine.
          </Text>
        ) : null}
        <View style={styles.actions}>
          {step > 0 ? (
            <TontineButton
              secondary
              disabled={locked}
              onPress={() => {
                setFieldError("");
                setStep((current) => current - 1);
              }}
            >
              Précédent
            </TontineButton>
          ) : null}
          {step < steps.length - 1 ? (
            <TontineButton
              disabled={loading || locked || wallet === null || contextError !== ""}
              onPress={next}
            >
              Continuer
            </TontineButton>
          ) : (
            <TontineButton
              disabled={
                !online ||
                loading ||
                action.busy ||
                wallet === null ||
                contextError !== "" ||
                !form.reviewed
              }
              onPress={create}
            >
              {frozen === null ? "Créer le brouillon" : "Réessayer la même demande"}
            </TontineButton>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  value,
  onChange,
  disabled,
  maxLength = 12,
  multiline = false,
  numeric = false,
  decimal = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  maxLength?: number;
  multiline?: boolean;
  numeric?: boolean;
  decimal?: boolean;
}) {
  return (
    <View style={local.field}>
      <Text style={styles.subtitle}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        editable={!disabled}
        maxLength={maxLength}
        multiline={multiline}
        keyboardType={decimal ? "decimal-pad" : numeric ? "number-pad" : "default"}
        autoCorrect={!numeric && !decimal}
        style={[local.input, multiline && { minHeight: 90 }]}
        placeholderTextColor={tontineColors.muted}
      />
    </View>
  );
}
function Choices({
  title,
  options,
  value,
  onChange,
  disabled,
}: {
  title: string;
  options: readonly (readonly [string, string])[];
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <TontineSection title={title}>
      {options.map(([key, label]) => (
        <View key={key}>
          <TontineButton
            secondary={key !== value}
            disabled={disabled}
            onPress={() => {
              onChange(key);
            }}
          >{`${key === value ? "✓ " : ""}${label}`}</TontineButton>
        </View>
      ))}
    </TontineSection>
  );
}
function Toggle({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  return (
    <View style={local.toggle}>
      <Text style={[styles.subtitle, { flex: 1 }]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        accessibilityState={{ checked: value, disabled }}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ false: tontineColors.border, true: tontineColors.accent }}
      />
    </View>
  );
}
function choiceLabel(options: readonly (readonly [string, string])[], value: string) {
  return options.find(([key]) => key === value)?.[1] ?? "À vérifier";
}

function TontineDateControl({
  form,
  disabled,
  onDate,
  onTime,
}: {
  form: TontineCreationForm;
  disabled: boolean;
  onDate: (value: string) => void;
  onTime: (value: string) => void;
}) {
  const [mode, setMode] = useState<"date" | "time" | null>(null);
  const reducedMotion = useReducedMotion();
  const base =
    form.startDate === ""
      ? new Date(Date.now() + 86_400_000)
      : new Date(`${form.startDate}T12:00:00Z`);
  const selected =
    mode === "time"
      ? new Date(2027, 0, 1, Number(form.dueTime.slice(0, 2)), Number(form.dueTime.slice(3, 5)))
      : new Date(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), 12);
  const change = (date: Date | undefined) => {
    if (date === undefined) return;
    if (mode === "time")
      onTime(
        `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`,
      );
    else
      onDate(
        `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
      );
    if (Platform.OS !== "ios") setMode(null);
  };
  const picker =
    mode === null ? null : (
      <DateTimePicker
        value={selected}
        mode={mode}
        display={Platform.OS === "ios" ? "spinner" : "default"}
        themeVariant="dark"
        onDismiss={() => {
          setMode(null);
        }}
        onValueChange={(_event, date) => {
          change(date);
        }}
      />
    );
  return (
    <TontineSection title="Première échéance">
      <TontineButton
        secondary
        disabled={disabled}
        onPress={() => {
          setMode("date");
        }}
      >
        {form.startDate === ""
          ? "Choisir la date"
          : new Date(`${form.startDate}T12:00:00Z`).toLocaleDateString("fr-FR", {
              dateStyle: "long",
              timeZone: "UTC",
            })}
      </TontineButton>
      <TontineButton
        secondary
        disabled={disabled}
        onPress={() => {
          setMode("time");
        }}
      >{`${form.dueTime} UTC · Modifier l’heure`}</TontineButton>
      {Platform.OS === "ios" ? (
        <Modal
          visible={mode !== null}
          animationType={reducedMotion ? "none" : "fade"}
          onRequestClose={() => {
            setMode(null);
          }}
        >
          <View style={[styles.screen, { justifyContent: "center", padding: 20, gap: 20 }]}>
            <Text style={styles.heading}>
              {mode === "date" ? "Date de première échéance" : "Heure d’échéance (UTC)"}
            </Text>
            {picker}
            <TontineButton
              onPress={() => {
                change(selected);
                setMode(null);
              }}
            >
              Valider
            </TontineButton>
          </View>
        </Modal>
      ) : (
        picker
      )}
    </TontineSection>
  );
}
const local = StyleSheet.create({
  field: { gap: 8 },
  input: {
    backgroundColor: tontineColors.surface,
    borderColor: tontineColors.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: tontineColors.text,
    fontSize: 16,
  },
  toggle: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
});
