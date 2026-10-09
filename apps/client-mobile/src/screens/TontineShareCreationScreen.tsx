import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TextInput, View } from "react-native";
import { randomUUID } from "expo-crypto";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  createClientTontineParticipationShare,
  getClientTontine,
  listClientTontineParticipationShares,
  TontineRequestError,
  type ClientTontineDetail,
  type ClientTontineParticipationShare,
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
import { prepareTontineShare, tontineShareCandidates } from "../services/tontine-share-creation";

type Proposal = ReturnType<typeof prepareTontineShare> & {
  currencyCode: string;
  idempotencyKey: string;
};

export function TontineShareCreationScreen({
  session,
  connectionState,
  reference,
  onBack,
}: ClientRuntime & { session: ClientSession; reference: string; onBack: () => void }) {
  const online = connectionState === "online";
  const action = useTontineAction(`${session.accessToken}:${reference}`, online);
  const [context, setContext] = useState<{
    detail: ClientTontineDetail;
    shares: ClientTontineParticipationShare[];
  } | null>(null);
  const [mode, setMode] = useState<"INDIVIDUAL" | "SHARED">("INDIVIDUAL");
  const [handles, setHandles] = useState<string[]>([]);
  const [percentages, setPercentages] = useState<string[]>([]);
  const [review, setReview] = useState<Proposal | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(online);
    setError("");
    setContext(null);
    if (online)
      void Promise.all([
        getClientTontine(session, reference),
        listClientTontineParticipationShares(session, reference),
      ])
        .then(([detail, shares]) => {
          if (!cancelled) {
            if (detail.publicReference !== reference) throw new Error("Group mismatch");
            setContext({ detail, shares });
          }
        })
        .catch(() => {
          if (!cancelled) setError("Impossible de vérifier les membres et les parts.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    return () => {
      cancelled = true;
    };
  }, [session, reference, online, revision]);
  const safe = online && !loading && error === "" && context !== null && !action.busy;
  const locked = review !== null;
  const select = (handle: string) => {
    const next = handles.includes(handle)
      ? handles.filter((value) => value !== handle)
      : mode === "INDIVIDUAL"
        ? [handle]
        : [...handles, handle].slice(0, 3);
    setHandles(next);
    setPercentages(next.map(() => ""));
    setValidation("");
  };
  return (
    <View style={styles.screen}>
      <TontineHeader
        title="Proposer une part"
        onBack={onBack}
        onRefresh={() => {
          setRevision((value) => value + 1);
        }}
        disabled={!online || loading || action.busy}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.subtitle}>
          Une part active donne droit à un tour. Chaque détenteur doit accepter sa part et les
          règles avant activation.
        </Text>
        {loading ? (
          <ActivityIndicator
            accessibilityLabel="Vérification des membres et des parts"
            color={tontineColors.accent}
          />
        ) : null}
        {!online ? (
          <Text style={styles.error}>Reconnectez-vous pour proposer une part.</Text>
        ) : null}
        {error || validation || action.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error || validation || action.error}
          </Text>
        ) : null}
        {review === null ? (
          <>
            <TontineSection title="Type de part">
              <TontineButton
                secondary
                disabled={!safe}
                onPress={() => {
                  setMode("INDIVIDUAL");
                  setHandles([]);
                  setPercentages([]);
                }}
              >
                Part individuelle
              </TontineButton>
              <TontineButton
                secondary
                disabled={!safe || context.detail.sharePolicy?.coOwnedPartsAllowed !== true}
                onPress={() => {
                  setMode("SHARED");
                  setHandles([]);
                  setPercentages([]);
                }}
              >
                Part partagée
              </TontineButton>
              <Text style={styles.subtitle}>
                {mode === "INDIVIDUAL"
                  ? "Un détenteur · 100 % de la part"
                  : "Deux ou trois codétenteurs · répartition libre totalisant 100 %"}
              </Text>
            </TontineSection>
            <TontineSection title="Détenteurs">
              {context === null
                ? null
                : tontineShareCandidates(context.detail).map((handle) => (
                    <TontineButton
                      key={handle}
                      secondary
                      disabled={!safe}
                      onPress={() => {
                        select(handle);
                      }}
                    >{`${handles.includes(handle) ? "✓ " : ""}@${handle}`}</TontineButton>
                  ))}
              {context !== null && tontineShareCandidates(context.detail).length === 0 ? (
                <Text style={styles.subtitle}>
                  Invitez d’abord des membres disposant d’un identifiant Mansa.
                </Text>
              ) : null}
            </TontineSection>
            {mode === "SHARED"
              ? handles.map((handle, index) => (
                  <View style={styles.row} key={handle}>
                    <Text style={styles.heading}>@{handle}</Text>
                    <TextInput
                      accessibilityLabel={`Pourcentage de @${handle}`}
                      keyboardType="decimal-pad"
                      value={percentages[index] ?? ""}
                      placeholder="Pourcentage"
                      placeholderTextColor={tontineColors.muted}
                      maxLength={6}
                      editable={safe && !locked}
                      onChangeText={(value) => {
                        setPercentages((current) =>
                          current.map((existing, position) =>
                            position === index ? value : existing,
                          ),
                        );
                        setValidation("");
                      }}
                      style={{
                        minHeight: 48,
                        padding: 14,
                        color: tontineColors.text,
                        backgroundColor: tontineColors.surface,
                        borderRadius: 12,
                      }}
                    />
                  </View>
                ))
              : null}
            <TontineButton
              disabled={!safe}
              onPress={() => {
                if (context === null) return;
                try {
                  const prepared = prepareTontineShare(
                    context.detail,
                    context.shares,
                    mode,
                    handles,
                    percentages,
                  );
                  setReview({
                    ...prepared,
                    currencyCode: context.detail.currencyCode,
                    idempotencyKey: `tontine-share-${randomUUID()}`,
                  });
                  setValidation("");
                } catch (cause) {
                  setValidation(
                    cause instanceof Error ? cause.message : "Vérifiez les informations.",
                  );
                }
              }}
            >
              Vérifier la part
            </TontineButton>
          </>
        ) : (
          <>
            <TontineSection title="Répartition de la cotisation par échéance">
              {review.input.holderHandles.map((handle, index) => (
                <TontineFact
                  key={handle}
                  label={`@${handle} · ${String((review.input.allocationBps[index] ?? 0) / 100)} %`}
                  value={formatMinorAmount(review.amounts[index] ?? "0", review.currencyCode)}
                />
              ))}
              <Text style={styles.subtitle}>
                Montants hors frais. Le même pourcentage définit la répartition du bénéfice de cette
                part. Les frais réels seront confirmés avant chaque opération financière.
              </Text>
            </TontineSection>
            {submitted ? (
              <Text style={styles.subtitle}>
                La demande reste figée. En cas d’erreur réseau, réessayez ici avec la même clé ; ne
                recréez pas une autre part avant de vérifier la liste des parts.
              </Text>
            ) : null}
            <TontineButton
              disabled={!safe}
              onPress={() => {
                setSubmitted(true);
                void action.run(
                  async () => {
                    try {
                      const result = await createClientTontineParticipationShare(
                        session,
                        reference,
                        { ...review.input, idempotencyKey: review.idempotencyKey },
                      );
                      if (
                        !/^tns_[a-zA-Z0-9_-]+$/.test(result.publicReference) ||
                        !Number.isInteger(result.shareNumber) ||
                        result.shareNumber < 1 ||
                        result.payoutMode !== review.input.payoutMode
                      )
                        throw new Error("Invalid share confirmation");
                      return { kind: "created" as const };
                    } catch (cause) {
                      if (cause instanceof TontineRequestError && [400, 422].includes(cause.status))
                        return { kind: "rejected" as const };
                      throw cause;
                    }
                  },
                  (result) => {
                    if (result.kind === "created") onBack();
                    else {
                      setReview(null);
                      setSubmitted(false);
                      setValidation(
                        "La proposition a été refusée. Actualisez et vérifiez les membres, les limites et les répartitions.",
                      );
                    }
                  },
                  "",
                );
              }}
            >
              {submitted ? "Réessayer la même proposition" : "Proposer cette part"}
            </TontineButton>
            <TontineButton
              secondary
              disabled={action.busy || submitted}
              onPress={() => {
                setReview(null);
              }}
            >
              Modifier la répartition
            </TontineButton>
          </>
        )}
      </ScrollView>
    </View>
  );
}
