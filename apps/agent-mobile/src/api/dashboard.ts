import type { AgentSession } from "./agent-session";

export interface AgentFloatPosition {
  id: string;
  currencyCode: string;
  status: string;
  availableAmount: string;
  reservedAmount: string;
}

export interface AgentActivity {
  id: string;
  kind: "DEPOSIT" | "WITHDRAWAL";
  publicReference: string;
  status: string;
  amount: string;
  feeAmount: string;
  currencyCode: string;
  description: string;
  createdAt: string;
}

export interface AgentDashboard {
  agentStatus: string;
  positions: AgentFloatPosition[];
  activity: AgentActivity[];
}

interface CashOperationPayload {
  id: string;
  publicReference: string;
  status: string;
  amount: string;
  feeAmount: string;
  currencyCode: string;
  description: string;
  createdAt: string;
}

interface TransactionsPayload {
  deposits: CashOperationPayload[];
  withdrawals: CashOperationPayload[];
}

type Fetcher = typeof fetch;

async function get<T>(session: AgentSession, path: string, fetcher: Fetcher): Promise<T> {
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    headers: { authorization: `Bearer ${session.accessToken}` },
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "Les données Agent sont indisponibles.";
    throw new Error(message);
  }
  return payload as T;
}

export async function getAgentDashboard(
  session: AgentSession,
  fetcher: Fetcher = fetch,
): Promise<AgentDashboard> {
  const [float, transactions] = await Promise.all([
    get<{ agentStatus: string; positions: AgentFloatPosition[] }>(
      session,
      "/v1/agent/float",
      fetcher,
    ),
    get<TransactionsPayload>(session, "/v1/agent/transactions", fetcher),
  ]);
  const activity = [
    ...transactions.deposits.map((operation) => toActivity(operation, "DEPOSIT")),
    ...transactions.withdrawals.map((operation) => toActivity(operation, "WITHDRAWAL")),
  ]
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
    .slice(0, 10);
  return { agentStatus: float.agentStatus, positions: float.positions, activity };
}

function toActivity(operation: CashOperationPayload, kind: AgentActivity["kind"]): AgentActivity {
  return {
    id: operation.id,
    kind,
    publicReference: operation.publicReference,
    status: operation.status,
    amount: operation.amount,
    feeAmount: operation.feeAmount,
    currencyCode: operation.currencyCode,
    description: operation.description,
    createdAt: operation.createdAt,
  };
}

export function agentStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    ACTIVE: "Actif",
    CLOSED: "Fermé",
    PENDING_APPROVAL: "En attente d’approbation",
    REJECTED: "Rejeté",
    SUSPENDED: "Suspendu",
  };
  return labels[status] ?? status;
}

export function cashOperationStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    CANCELLED: "Annulée",
    COMPLETED: "Terminée",
    CREATED: "Créée",
    FAILED: "Échouée",
    REVERSED: "Reversée",
  };
  return labels[status] ?? status;
}
