import {
  ActionButton,
  colors,
  ContentState,
  formatMinorAmount,
  radius,
  spacing,
  typography,
} from "@mansa/mobile-ui";
import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";
import {
  createMerchantOrderFulfillmentProof,
  decideMerchantOrderReturn,
  listMerchantOrderReturns,
  listMerchantOrders,
  nextMerchantOrderLineStatus,
  nextMerchantOrderStatus,
  receiveMerchantOrderReturn,
  requiredMerchantOrderProof,
  reserveMerchantOrderStock,
  transitionMerchantOrderLine,
  transitionMerchantOrder,
} from "../api/merchant-orders";
import type {
  MerchantOrder,
  MerchantOrderLine,
  MerchantOrderReturn,
  MerchantOrderReturnStatus,
  MerchantOrderStatus,
} from "../api/merchant-orders";

const statusLabels: Record<MerchantOrderStatus, string> = {
  DRAFT: "Brouillon",
  PENDING_CONFIRMATION: "À confirmer",
  CONFIRMED: "Confirmée",
  ACCEPTED: "Acceptée",
  IN_PREPARATION: "En préparation",
  READY: "Prête",
  FULFILLED: "Remise",
  IN_DELIVERY: "En livraison",
  DELIVERED: "Livrée",
  COMPLETED: "Terminée",
  CANCELLED: "Annulée",
  REJECTED: "Refusée",
  EXPIRED: "Expirée",
  RETURN_REQUESTED: "Retour demandé",
  PARTIALLY_RETURNED: "Retour partiel",
  RETURNED: "Retournée",
  CLOSED: "Clôturée",
};

const actionLabels: Partial<Record<MerchantOrderStatus, string>> = {
  DRAFT: "Envoyer pour confirmation",
  PENDING_CONFIRMATION: "Confirmer",
  CONFIRMED: "Accepter",
  ACCEPTED: "Commencer la préparation",
  IN_PREPARATION: "Marquer comme prête",
  READY: "Lancer le fulfillment",
  FULFILLED: "Terminer",
  IN_DELIVERY: "Marquer comme livrée",
  DELIVERED: "Terminer",
};

const lineStatusLabels: Record<MerchantOrderLine["preparationStatus"], string> = {
  PENDING: "À préparer",
  IN_PREPARATION: "En préparation",
  READY: "Prête",
  FULFILLED: "Remise",
  CANCELLED: "Annulée",
};

const returnStatusLabels: Record<MerchantOrderReturnStatus, string> = {
  REQUESTED: "À examiner",
  APPROVED: "Approuvé",
  PARTIALLY_RECEIVED: "Réception partielle",
  RECEIVED: "Reçu",
  REJECTED: "Refusé",
  CANCELLED: "Annulé",
  CLOSED: "Clôturé",
};

export function ProMerchantOrdersScreen({ connectionState, session }: AgentRuntime) {
  const [orders, setOrders] = useState<MerchantOrder[]>([]);
  const [returns, setReturns] = useState<MerchantOrderReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [workingOrderId, setWorkingOrderId] = useState<string | null>(null);
  const [proofReferences, setProofReferences] = useState<Record<string, string>>({});
  const [returnProofReferences, setReturnProofReferences] = useState<Record<string, string>>({});
  const [returnQuantities, setReturnQuantities] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const merchant = session.merchant;

  const load = useCallback(async () => {
    if (connectionState !== "online" || merchant === undefined) return;
    setLoading(true);
    setError(null);
    try {
      const [nextOrders, nextReturns] = await Promise.all([
        listMerchantOrders(session),
        listMerchantOrderReturns(session),
      ]);
      setOrders(nextOrders);
      setReturns(nextReturns);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Commandes indisponibles.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, merchant, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const transition = async (order: MerchantOrder) => {
    const targetStatus = nextMerchantOrderStatus(order.status, order.fulfillmentMode);
    if (targetStatus === null) return;
    setWorkingOrderId(order.id);
    setError(null);
    try {
      await transitionMerchantOrder(
        session,
        order,
        targetStatus,
        `order-transition-${randomUUID()}`,
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Transition impossible.");
    } finally {
      setWorkingOrderId(null);
    }
  };

  const reserveStock = async (order: MerchantOrder) => {
    setWorkingOrderId(order.id);
    setError(null);
    try {
      await reserveMerchantOrderStock(session, order, `order-reservation-${randomUUID()}`);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Réservation de stock impossible.");
    } finally {
      setWorkingOrderId(null);
    }
  };

  const transitionLine = async (order: MerchantOrder, line: MerchantOrderLine) => {
    const targetStatus = nextMerchantOrderLineStatus(line.preparationStatus);
    if (targetStatus === null) return;
    const operationId = `${order.id}:${line.id}`;
    setWorkingOrderId(operationId);
    setError(null);
    try {
      await transitionMerchantOrderLine(
        session,
        order.id,
        line,
        targetStatus,
        `order-line-${randomUUID()}`,
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Préparation de ligne impossible.");
    } finally {
      setWorkingOrderId(null);
    }
  };

  const recordProof = async (order: MerchantOrder) => {
    const kind = requiredMerchantOrderProof(order.status, order.fulfillmentMode);
    const evidenceReference = proofReferences[order.id]?.trim() ?? "";
    if (kind === null || evidenceReference.length < 4) {
      setError("Saisissez le code ou la référence de preuve remis par le client ou le partenaire.");
      return;
    }
    setWorkingOrderId(order.id);
    setError(null);
    try {
      await createMerchantOrderFulfillmentProof(
        session,
        order,
        { kind, method: "OTP", evidenceReference },
        `order-proof-${randomUUID()}`,
      );
      setProofReferences((current) => ({ ...current, [order.id]: "" }));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Enregistrement de preuve impossible.");
    } finally {
      setWorkingOrderId(null);
    }
  };

  const decideReturn = async (
    request: MerchantOrderReturn,
    targetStatus: "APPROVED" | "REJECTED",
  ) => {
    const operationId = `return:${request.id}`;
    setWorkingOrderId(operationId);
    setError(null);
    try {
      await decideMerchantOrderReturn(
        session,
        request,
        targetStatus,
        `return-decision-${randomUUID()}`,
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Décision de retour impossible.");
    } finally {
      setWorkingOrderId(null);
    }
  };

  const confirmReturnDecision = (
    request: MerchantOrderReturn,
    targetStatus: "APPROVED" | "REJECTED",
  ) => {
    Alert.alert(
      targetStatus === "APPROVED" ? "Approuver le retour ?" : "Refuser le retour ?",
      `Commande ${request.order.publicReference}. Cette décision sera auditée.`,
      [
        { style: "cancel", text: "Annuler" },
        {
          onPress: () => void decideReturn(request, targetStatus),
          style: targetStatus === "REJECTED" ? "destructive" : "default",
          text: targetStatus === "APPROVED" ? "Approuver" : "Refuser",
        },
      ],
    );
  };

  const receiveReturn = async (
    request: MerchantOrderReturn,
    lines: { returnLineId: string; quantity: string }[],
    proofReference: string,
  ) => {
    const operationId = `return:${request.id}`;
    setWorkingOrderId(operationId);
    setError(null);
    try {
      await receiveMerchantOrderReturn(
        session,
        request,
        lines,
        proofReference,
        `return-receipt-${randomUUID()}`,
      );
      setReturnProofReferences((current) => ({ ...current, [request.id]: "" }));
      setReturnQuantities((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([key]) => !key.startsWith(`${request.id}:`)),
        ),
      );
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Réception du retour impossible.");
    } finally {
      setWorkingOrderId(null);
    }
  };

  const confirmReturnReceipt = (request: MerchantOrderReturn) => {
    const proofReference = returnProofReferences[request.id]?.trim() ?? "";
    if (proofReference.length < 4) {
      setError("Saisissez une référence de preuve de réception d’au moins 4 caractères.");
      return;
    }
    const lines: { returnLineId: string; quantity: string }[] = [];
    for (const line of request.lines) {
      const value = returnQuantities[`${request.id}:${line.id}`]?.trim() ?? "";
      if (value === "") continue;
      if (!/^[1-9][0-9]*$/.test(value)) {
        setError("Chaque quantité reçue doit être un entier strictement positif.");
        return;
      }
      const remaining = BigInt(line.requestedQuantity) - BigInt(line.receivedQuantity);
      if (BigInt(value) > remaining) {
        setError("Une quantité reçue dépasse la quantité restante autorisée.");
        return;
      }
      lines.push({ returnLineId: line.id, quantity: value });
    }
    if (lines.length === 0) {
      setError("Saisissez au moins une quantité reçue.");
      return;
    }
    Alert.alert(
      "Confirmer la réception ?",
      "Les quantités et la preuve seront enregistrées dans l’historique d’audit.",
      [
        { style: "cancel", text: "Annuler" },
        {
          onPress: () => void receiveReturn(request, lines, proofReference),
          text: "Confirmer",
        },
      ],
    );
  };

  if (connectionState !== "online")
    return <ContentState message="Les commandes exigent une connexion active." state="empty" />;
  if (merchant?.status !== "ACTIVE" || merchant.kybStatus !== "APPROVED")
    return <ContentState message="Un commerce actif avec KYB approuvé est requis." state="error" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Commandes
      </Text>
      <Text style={styles.body}>
        Préparez et remettez les commandes de {merchant.tradeName}. Le paiement reste un cycle
        séparé.
      </Text>
      <ActionButton
        accessibilityHint="Recharge les commandes du commerce depuis le serveur"
        disabled={loading || workingOrderId !== null}
        onPress={() => void load()}
        variant="secondary"
      >
        {loading ? "Actualisation…" : "Actualiser"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        Retours
      </Text>
      {returns.length === 0 ? (
        <Text style={styles.meta}>Aucune demande de retour.</Text>
      ) : (
        returns.map((request) => {
          const operationId = `return:${request.id}`;
          return (
            <View key={request.id} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.reference}>{request.order.publicReference}</Text>
                <Text style={styles.status}>{returnStatusLabels[request.status]}</Text>
              </View>
              <Text style={styles.meta}>{request.publicReference}</Text>
              <Text style={styles.lineName}>
                {request.reasonDetails ?? request.reasonCode} · {request.lines.length} ligne(s)
              </Text>
              {request.status !== "REQUESTED" ? null : (
                <View style={styles.actions}>
                  <ActionButton
                    accessibilityHint="Approuve cette demande de retour après confirmation"
                    disabled={workingOrderId !== null}
                    onPress={() => {
                      confirmReturnDecision(request, "APPROVED");
                    }}
                  >
                    {workingOrderId === operationId ? "Traitement…" : "Approuver"}
                  </ActionButton>
                  <ActionButton
                    accessibilityHint="Refuse cette demande de retour après confirmation"
                    disabled={workingOrderId !== null}
                    onPress={() => {
                      confirmReturnDecision(request, "REJECTED");
                    }}
                    variant="secondary"
                  >
                    Refuser
                  </ActionButton>
                </View>
              )}
              {!["APPROVED", "PARTIALLY_RECEIVED"].includes(request.status) ? null : (
                <View style={styles.proof}>
                  {request.lines.map((line, index) => {
                    const remaining =
                      BigInt(line.requestedQuantity) - BigInt(line.receivedQuantity);
                    const quantityKey = `${request.id}:${line.id}`;
                    return (
                      <View key={line.id} style={styles.line}>
                        <Text style={styles.lineName}>Article {index + 1}</Text>
                        <Text style={styles.meta}>
                          Reçu {line.receivedQuantity} / {line.requestedQuantity} · reste{" "}
                          {remaining.toString()}
                        </Text>
                        {remaining === 0n ? null : (
                          <TextInput
                            accessibilityLabel={`Quantité reçue pour la ligne ${String(index + 1)}`}
                            keyboardType="number-pad"
                            onChangeText={(value) => {
                              setReturnQuantities((current) => ({
                                ...current,
                                [quantityKey]: value,
                              }));
                            }}
                            placeholder={`Maximum ${remaining.toString()}`}
                            placeholderTextColor={colors.textMuted}
                            style={styles.input}
                            value={returnQuantities[quantityKey] ?? ""}
                          />
                        )}
                      </View>
                    );
                  })}
                  <TextInput
                    accessibilityLabel="Référence de preuve de réception"
                    autoCapitalize="characters"
                    onChangeText={(value) => {
                      setReturnProofReferences((current) => ({ ...current, [request.id]: value }));
                    }}
                    placeholder="Bon, code ou référence"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    value={returnProofReferences[request.id] ?? ""}
                  />
                  <ActionButton
                    accessibilityHint="Enregistre les quantités retournées dans le stock de quarantaine"
                    disabled={workingOrderId !== null}
                    onPress={() => {
                      confirmReturnReceipt(request);
                    }}
                  >
                    {workingOrderId === operationId
                      ? "Enregistrement…"
                      : "Enregistrer la réception"}
                  </ActionButton>
                </View>
              )}
            </View>
          );
        })
      )}
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        Commandes à traiter
      </Text>
      {loading && orders.length === 0 ? (
        <ContentState message="Chargement des commandes…" state="loading" />
      ) : orders.length === 0 ? (
        <ContentState message="Aucune commande à traiter." state="empty" />
      ) : (
        orders.map((order) => {
          const targetStatus = nextMerchantOrderStatus(order.status, order.fulfillmentMode);
          const requiredProof = requiredMerchantOrderProof(order.status, order.fulfillmentMode);
          const hasRequiredProof =
            requiredProof === null ||
            order.fulfillmentProofs.some(({ kind }) => kind === requiredProof);
          const canReserve =
            order.locationId !== null &&
            ["CONFIRMED", "ACCEPTED"].includes(order.status) &&
            order.stockReservation?.status !== "ACTIVE" &&
            order.stockReservation?.status !== "CONSUMED";
          const disabled = workingOrderId !== null;
          return (
            <View key={order.id} style={styles.card}>
              <View style={styles.row}>
                <Text style={styles.amount}>
                  {formatMinorAmount(order.totalAmount, order.currencyCode)}
                </Text>
                <Text style={styles.status}>{statusLabels[order.status]}</Text>
              </View>
              <Text style={styles.reference}>{order.publicReference}</Text>
              {order.lines.map((line) => {
                const nextLineStatus = nextMerchantOrderLineStatus(line.preparationStatus);
                const operationId = `${order.id}:${line.id}`;
                return (
                  <View key={line.id} style={styles.line}>
                    <View style={styles.row}>
                      <Text style={styles.lineName}>
                        {line.quantity} × {line.nameSnapshot}
                      </Text>
                      <Text style={styles.meta}>{lineStatusLabels[line.preparationStatus]}</Text>
                    </View>
                    {order.status !== "IN_PREPARATION" || nextLineStatus === null ? null : (
                      <ActionButton
                        accessibilityHint={`Fait passer cette ligne au statut ${lineStatusLabels[nextLineStatus]}`}
                        disabled={disabled}
                        onPress={() => void transitionLine(order, line)}
                        variant="secondary"
                      >
                        {workingOrderId === operationId
                          ? "Traitement…"
                          : nextLineStatus === "IN_PREPARATION"
                            ? "Commencer cette ligne"
                            : "Marquer cette ligne prête"}
                      </ActionButton>
                    )}
                  </View>
                );
              })}
              <Text style={styles.meta}>Paiement : {order.paymentStatus}</Text>
              <Text style={styles.meta}>Fulfillment : {order.fulfillmentStatus}</Text>
              {order.stockReservation === null ? null : (
                <Text style={styles.meta}>Stock : {order.stockReservation.status}</Text>
              )}
              {requiredProof === null || hasRequiredProof ? null : (
                <View style={styles.proof}>
                  <Text style={styles.lineName}>
                    {requiredProof === "PICKUP_HANDOFF"
                      ? "Preuve de remise au client"
                      : "Preuve de livraison"}
                  </Text>
                  <TextInput
                    accessibilityLabel="Code ou référence de preuve"
                    autoCapitalize="characters"
                    onChangeText={(value) => {
                      setProofReferences((current) => ({ ...current, [order.id]: value }));
                    }}
                    placeholder="Code ou référence"
                    placeholderTextColor={colors.textMuted}
                    style={styles.input}
                    value={proofReferences[order.id] ?? ""}
                  />
                  <ActionButton
                    accessibilityHint="Enregistre une preuve hachée et auditée pour cette commande"
                    disabled={disabled}
                    onPress={() => void recordProof(order)}
                    variant="secondary"
                  >
                    {workingOrderId === order.id ? "Enregistrement…" : "Valider la preuve"}
                  </ActionButton>
                </View>
              )}
              {canReserve ? (
                <ActionButton
                  accessibilityHint="Réserve le stock de cette commande pendant une heure"
                  disabled={disabled}
                  onPress={() => void reserveStock(order)}
                  variant="secondary"
                >
                  Réserver le stock
                </ActionButton>
              ) : null}
              {targetStatus === null || !hasRequiredProof ? null : (
                <ActionButton
                  accessibilityHint={`Fait passer cette commande au statut ${statusLabels[targetStatus]}`}
                  disabled={disabled}
                  onPress={() => void transition(order)}
                >
                  {workingOrderId === order.id
                    ? "Traitement…"
                    : (actionLabels[order.status] ?? "Continuer")}
                </ActionButton>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xl },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  status: { color: colors.primary, fontSize: typography.caption, fontWeight: "800" },
  reference: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  meta: { color: colors.textMuted, fontSize: typography.caption },
  line: {
    borderTopColor: colors.border,
    borderTopWidth: 1,
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  lineName: { color: colors.text, flex: 1, fontSize: typography.body },
  proof: { gap: spacing.sm },
  actions: { gap: spacing.sm },
  input: {
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    fontSize: typography.body,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
});
