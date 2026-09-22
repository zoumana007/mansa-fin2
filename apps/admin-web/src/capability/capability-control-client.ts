import type { ControlSession } from "../auth/control-session";

export type CapabilityClientPresentation =
  "STANDARD" | "COMING_SOON" | "UNAVAILABLE" | "CUSTOM_MESSAGE";

export interface ControlCapabilityDefinition {
  criticality: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  defaultBackendEnabled: boolean;
  defaultClientMessage: string | null;
  defaultClientPresentation: CapabilityClientPresentation;
  defaultMode: string;
  defaultVisible: boolean;
  description: string;
  domain: string;
  key: string;
  status: string;
}

export interface ControlCapabilityRule {
  capability: { key: string };
  clientMessage: string | null;
  clientPresentation: CapabilityClientPresentation;
  configVersion: number;
  createdAt: string;
  id: string;
  mode: string;
  status: "DRAFT" | "REVIEW" | "APPROVED" | "PUBLISHED" | "RETIRED";
  version: number;
  visible: boolean;
}

function can(session: ControlSession, permission: string) {
  return session.access.mfaVerified && session.access.permissions.has(permission);
}

export function canReadCapabilityConfiguration(session: ControlSession) {
  return can(session, "capability.definition.read");
}

export function canManageCapabilityRules(session: ControlSession) {
  return can(session, "capability.rule.create");
}

async function request<T>(session: ControlSession, path: string, init: RequestInit = {}) {
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/admin/capability-rules${path}`,
    {
      ...init,
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
    },
  );
  if (!response.ok) throw new Error("La configuration des capacités a échoué.");
  return (await response.json()) as T;
}

export function listControlCapabilityDefinitions(session: ControlSession) {
  return request<ControlCapabilityDefinition[]>(session, "/definitions");
}

export function listControlCapabilityRules(session: ControlSession, capabilityKey: string) {
  return request<ControlCapabilityRule[]>(
    session,
    `?capabilityKey=${encodeURIComponent(capabilityKey)}`,
  );
}

export function createControlCapabilityDraft(
  session: ControlSession,
  input: { capabilityKey: string; copyFromRuleId?: string; reason: string },
) {
  return request<ControlCapabilityRule>(session, "/drafts", {
    body: JSON.stringify(input),
    method: "POST",
  });
}

export function updateControlCapabilityPresentation(
  session: ControlSession,
  ruleId: string,
  input: {
    clientMessage?: string;
    clientPresentation: CapabilityClientPresentation;
    reason: string;
  },
) {
  return request<ControlCapabilityRule>(session, `/${encodeURIComponent(ruleId)}/presentation`, {
    body: JSON.stringify(input),
    method: "PATCH",
  });
}

export function transitionControlCapabilityRule(
  session: ControlSession,
  ruleId: string,
  action: "submit" | "approve" | "publish",
  reason: string,
) {
  return request<ControlCapabilityRule>(session, `/${encodeURIComponent(ruleId)}/${action}`, {
    body: JSON.stringify({ reason }),
    method: "POST",
  });
}
