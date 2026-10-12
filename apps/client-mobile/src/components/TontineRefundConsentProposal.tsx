import { useState } from "react";
import { Platform, Text, TextInput } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import type { ClientSession } from "../api/client-session";
import { formatMinorAmount } from "../api/wallet";
import { useTontineAction } from "../hooks/useTontineAction";
import {
  previewTontineRefundConsent,
  proposeTontineRefundConsent,
  type TontineGovernanceContext,
} from "../services/tontine-governance";
import {
  TontineButton,
  TontineFact,
  TontineSection,
  tontineStyles as styles,
  tontineColors,
} from "./TontinePrimitives";

export function TontineRefundConsentProposal({
  session,
  reference,
  enabled,
  onSubmitted,
}: {
  session: ClientSession;
  reference: string;
  enabled: boolean;
  onSubmitted: (context: TontineGovernanceContext) => void;
}) {
  const action = useTontineAction(`${session.accessToken}:${reference}:refund-proposal`, enabled);
  const [instruction, setInstruction] = useState("");
  const [preview, setPreview] = useState<Awaited<
    ReturnType<typeof previewTontineRefundConsent>
  > | null>(null);
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  const [picker, setPicker] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const safe = enabled && !action.busy && !uncertain;
  return (
    <TontineSection title="Proposer un remboursement au groupe">
      <Text style={styles.subtitle}>
        Utilisez la référence du dossier approuvé par conformité et fraude dans Mansa Control. Ce
        parcours demande le consentement du groupe, sans libérer les fonds.
      </Text>
      <TextInput
        accessibilityLabel="Référence de l’instruction approuvée"
        value={instruction}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={50}
        editable={safe && preview === null}
        onChangeText={setInstruction}
        style={{
          color: tontineColors.text,
          borderColor: tontineColors.border,
          borderWidth: 1,
          borderRadius: 12,
          padding: 12,
        }}
      />
      {action.error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {action.error}
        </Text>
      ) : null}
      {action.notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {action.notice}
        </Text>
      ) : null}
      {preview === null ? (
        <TontineButton
          disabled={!safe || !/^tnrf_[a-f0-9]{32}$/.test(instruction)}
          onPress={() => {
            void action.run(
              () => previewTontineRefundConsent(session, reference, instruction),
              setPreview,
              "Dossier vérifié.",
            );
          }}
        >
          Vérifier le dossier
        </TontineButton>
      ) : (
        <>
          <TontineFact
            label="Principal"
            value={formatMinorAmount(preview.amount, preview.currencyCode)}
          />
          <TontineFact label="Tour d’origine" value={String(preview.sourceRoundNumber)} />
          <TontineFact label="Motif" value={preview.reason} />
          <TontineFact label="Cotisation" value={preview.contributionReference} />
          <TontineButton
            secondary
            disabled={!safe}
            onPress={() => {
              setPicker(true);
              setConfirmed(false);
            }}
          >
            {expiresAt === null ? "Choisir la fin du vote" : expiresAt.toLocaleString("fr-FR")}
          </TontineButton>
          {picker ? (
            <DateTimePicker
              value={expiresAt ?? new Date(Date.now() + 86400000)}
              minimumDate={new Date()}
              mode={Platform.OS === "ios" ? "datetime" : "date"}
              display={Platform.OS === "ios" ? "spinner" : "default"}
              themeVariant="dark"
              onValueChange={(_event, date) => {
                setExpiresAt(date);
                setConfirmed(false);
                if (Platform.OS !== "ios") setPicker(false);
              }}
              onDismiss={() => {
                setPicker(false);
              }}
            />
          ) : null}
          {picker && Platform.OS === "ios" ? (
            <TontineButton
              secondary
              disabled={!safe}
              onPress={() => {
                setPicker(false);
              }}
            >
              Valider la date
            </TontineButton>
          ) : null}
          {confirmed ? (
            <>
              <Text style={styles.subtitle}>
                Confirmez la soumission de ce montant et de ce motif au vote unanime du groupe.
                Aucun paiement ne sera exécuté.
              </Text>
              <TontineButton
                disabled={!safe || expiresAt === null}
                onPress={() => {
                  if (expiresAt === null) return;
                  setUncertain(true);
                  void action.run(
                    () =>
                      proposeTontineRefundConsent(
                        session,
                        reference,
                        preview,
                        expiresAt.toISOString(),
                      ),
                    (context) => {
                      setUncertain(false);
                      setPreview(null);
                      setInstruction("");
                      setConfirmed(false);
                      setExpiresAt(null);
                      onSubmitted(context);
                    },
                    "Proposition enregistrée.",
                  );
                }}
              >
                Soumettre au groupe
              </TontineButton>
            </>
          ) : (
            <TontineButton
              disabled={!safe || expiresAt === null || expiresAt.getTime() <= Date.now()}
              onPress={() => {
                setConfirmed(true);
              }}
            >
              Revoir avant de soumettre
            </TontineButton>
          )}
          {!uncertain ? (
            <TontineButton
              secondary
              disabled={!safe}
              onPress={() => {
                setPreview(null);
                setConfirmed(false);
                setExpiresAt(null);
                setPicker(false);
              }}
            >
              Changer de dossier
            </TontineButton>
          ) : (
            <Text style={styles.subtitle}>
              Actualisez les décisions pour vérifier le résultat. Ne répétez pas l’envoi si la
              réponse est incertaine.
            </Text>
          )}
        </>
      )}
    </TontineSection>
  );
}
