import type { ConversationExpense, ConversationTransfer } from "../api/payment-conversations";

export interface ConversationText {
  id: string;
  createdAt: string;
  text: string;
}

export function conversationTimeline(
  messages: readonly ConversationText[],
  expenses: readonly ConversationExpense[],
  transfers: readonly ConversationTransfer[] = [],
) {
  return [
    ...messages.map((message) => ({
      kind: "message" as const,
      id: message.id,
      createdAt: message.createdAt,
      message,
    })),
    ...expenses.map((expense) => ({
      kind: "expense" as const,
      id: expense.publicReference,
      createdAt: expense.createdAt,
      expense,
    })),
    ...transfers.map((transfer) => ({
      kind: "transfer" as const,
      id: transfer.publicReference,
      createdAt: transfer.createdAt,
      transfer,
    })),
  ].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
}
