import { splitEqual } from "../utils/transaction-splitting";
import { majorAmountToMinor } from "./transfers";
import type { WalletHistoryEntry } from "./wallet";
import { assertExactProjection } from "./wallet-exact";

export function normalizeExpenseParticipant(reference: string) {
  return reference.trim().replace(/^@/, "").toLowerCase();
}
export function isExpenseGuestName(reference: string) {
  return /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .’'_-]{0,59}$/u.test(reference);
}

export function expenseShareSourceAmount(entry: WalletHistoryEntry): string {
  if (entry.direction !== "DEBIT" || entry.transaction.postedAt === null)
    throw new Error("Seule une dépense comptabilisée peut être partagée.");
  if (
    (entry.fractionalAtoms ?? 0) !== 0 ||
    (entry.exactAmount !== undefined &&
      assertExactProjection(entry.amount, entry.exactAmount) % 10000n !== 0n)
  )
    throw new Error(
      "Cette dépense comporte une fraction d’unité qui ne peut pas être partagée sans arrondi.",
    );
  return entry.amount;
}

export function buildExpenseSharePlan(
  totalMinor: string,
  currency: string,
  mode: "CUSTOM" | "EQUAL" | "PERCENTAGE",
  draft: readonly { reference: string; amount: string; externalGuest?: boolean }[],
) {
  if (!/^[1-9]\d*$/.test(totalMinor)) throw new Error("Indiquez un total positif valide.");
  if (draft.length === 0) throw new Error("Ajoutez au moins un participant.");
  const total = BigInt(totalMinor);
  const refs = draft.map(({ reference }) => normalizeExpenseParticipant(reference));
  if (refs.some((ref) => ref.length === 0 || ref.length > 100))
    throw new Error("Chaque participant doit avoir un identifiant valide.");
  if (new Set(refs).size !== refs.length)
    throw new Error("Un participant ne peut apparaître qu’une seule fois.");
  const equal =
    mode === "EQUAL"
      ? splitEqual(
          total,
          refs.map((id) => ({ id, displayName: id, isMansaUser: true })),
        ).allocations
      : [];
  let points = 0n;
  const allocations = draft.map(({ reference, amount: entered, externalGuest }, index) => {
    const participantRef = normalizeExpenseParticipant(reference);
    if (externalGuest === true && !isExpenseGuestName(participantRef))
      throw new Error("Indiquez un prénom ou un surnom pour l’invité.");
    const input = entered.trim();
    let amount: bigint;
    if (mode === "EQUAL") {
      amount = equal[index]?.amountMinor ?? 0n;
    } else if (mode === "PERCENTAGE") {
      if (!/^\d{1,3}(?:[,.]\d{1,2})?$/.test(input))
        throw new Error("Saisissez chaque pourcentage avec deux décimales au maximum.");
      const [whole = "0", decimal = ""] = input.split(/[,.]/);
      const sharePoints = BigInt(whole) * 100n + BigInt(decimal.padEnd(2, "0"));
      points += sharePoints;
      if (points > 10_000n) throw new Error("Les parts dépassent 100 %.");
      amount = (total * sharePoints) / 10_000n;
    } else {
      const minor = majorAmountToMinor(input, currency);
      if (minor === null) throw new Error("Indiquez une part valide pour chaque participant.");
      amount = BigInt(minor);
    }
    if (amount <= 0n) throw new Error("Chaque part doit atteindre au moins une unité minimale.");
    return { participantRef, amount, externalGuest };
  });
  const remainder = total - allocations.reduce((sum, part) => sum + part.amount, 0n);
  if (remainder < 0n) throw new Error("Les parts saisies dépassent le montant de la dépense.");
  return {
    participants: allocations.map(({ participantRef, amount, externalGuest }) => ({
      participantRef,
      amount: amount.toString(),
      ...(externalGuest === true ? { externalGuest: true } : {}),
    })),
    remainder: remainder.toString(),
  };
}
