export type SpendingCategory =
  | "FOOD"
  | "TRANSPORT"
  | "HOUSING"
  | "SHOPPING"
  | "HEALTH"
  | "EDUCATION"
  | "BILLS"
  | "TRAVEL"
  | "FAMILY"
  | "GOVERNMENT"
  | "CASH"
  | "OTHER";

export interface CategorySplit {
  category: SpendingCategory;
  amount: number;
}

export type ExpenseSplitMode = "EQUAL" | "CUSTOM" | "PERCENTAGE";

export interface ExpenseParticipant {
  id: string;
  displayName: string;
  isMansaUser: boolean;
  amount?: number;
  percentage?: number;
}

export interface TransactionPreferences {
  category: SpendingCategory;
  note: string;
  tags: string[];
  favorite: boolean;
  includeInAnalytics: boolean;
  hiddenFromHome: boolean;
}

export function validateCategorySplit(totalAmount: number, splits: CategorySplit[]): boolean {
  if (!Number.isInteger(totalAmount) || totalAmount <= 0 || splits.length === 0) return false;
  if (splits.some((split) => !Number.isInteger(split.amount) || split.amount <= 0)) return false;
  return splits.reduce((sum, split) => sum + split.amount, 0) === totalAmount;
}

export function buildExpenseSplit(
  totalAmount: number,
  mode: ExpenseSplitMode,
  participants: ExpenseParticipant[],
): ExpenseParticipant[] {
  if (!Number.isInteger(totalAmount) || totalAmount <= 0) throw new Error("INVALID_TOTAL_AMOUNT");
  if (participants.length === 0) throw new Error("NO_PARTICIPANTS");

  if (mode === "EQUAL") {
    const base = Math.floor(totalAmount / participants.length);
    let remainder = totalAmount - base * participants.length;
    return participants.map((participant) => {
      const amount = base + (remainder > 0 ? 1 : 0);
      remainder = Math.max(0, remainder - 1);
      return { ...participant, amount };
    });
  }

  if (mode === "CUSTOM") {
    const normalized = participants.map((participant) => ({
      ...participant,
      amount: participant.amount ?? 0,
    }));
    const sum = normalized.reduce((acc, participant) => acc + (participant.amount ?? 0), 0);
    if (normalized.some((participant) => !Number.isInteger(participant.amount) || (participant.amount ?? 0) < 0)) {
      throw new Error("INVALID_CUSTOM_SPLIT");
    }
    if (sum !== totalAmount) throw new Error("CUSTOM_SPLIT_TOTAL_MISMATCH");
    return normalized;
  }

  const percentages = participants.map((participant) => participant.percentage ?? 0);
  if (percentages.some((percentage) => !Number.isFinite(percentage) || percentage < 0)) {
    throw new Error("INVALID_PERCENTAGE_SPLIT");
  }
  const percentageTotal = percentages.reduce((sum, percentage) => sum + percentage, 0);
  if (Math.abs(percentageTotal - 100) > 0.0001) throw new Error("PERCENTAGE_SPLIT_TOTAL_MISMATCH");

  let allocated = 0;
  return participants.map((participant, index) => {
    const amount =
      index === participants.length - 1
        ? totalAmount - allocated
        : Math.floor((totalAmount * (participant.percentage ?? 0)) / 100);
    allocated += amount;
    return { ...participant, amount };
  });
}

export function canCreateExternalSplitLink(participants: ExpenseParticipant[]): boolean {
  return participants.some((participant) => !participant.isMansaUser);
}

export function normalizeTags(tags: string[]): string[] {
  return [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))].slice(0, 10);
}

export function createDefaultTransactionPreferences(category: SpendingCategory = "OTHER"): TransactionPreferences {
  return {
    category,
    note: "",
    tags: [],
    favorite: false,
    includeInAnalytics: true,
    hiddenFromHome: false,
  };
}
