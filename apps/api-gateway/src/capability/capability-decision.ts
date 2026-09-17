export type CapabilityMode =
  "DISABLED" | "ENABLED" | "MAINTENANCE" | "READ_ONLY" | "SERVICING_ONLY";
export type CapabilityClientPresentation =
  "STANDARD" | "COMING_SOON" | "UNAVAILABLE" | "CUSTOM_MESSAGE";

export interface CapabilityEvaluationContext {
  capabilityKey: string;
  countryCode?: string;
  environment?: string;
  partnerReference?: string;
  surface: string;
}

export interface CapabilityRuleCandidate {
  backendEnabled: boolean;
  configVersion: number;
  countryCode: string | null;
  effectiveFrom: Date | null;
  effectiveUntil: Date | null;
  environment: string | null;
  mode: CapabilityMode;
  newOperationsEnabled: boolean;
  partnerReference: string | null;
  priority: number;
  reasonCode: string;
  servicingEnabled: boolean;
  surface: string | null;
  visible: boolean;
  clientPresentation?: CapabilityClientPresentation;
  clientMessage?: string | null;
}

export interface CapabilityDefinitionCandidate {
  defaultBackendEnabled: boolean;
  defaultMode: CapabilityMode;
  defaultNewOperationsEnabled: boolean;
  defaultServicingEnabled: boolean;
  defaultVisible: boolean;
  defaultClientPresentation?: CapabilityClientPresentation;
  defaultClientMessage?: string | null;
  key: string;
  rules: CapabilityRuleCandidate[];
}

export interface CapabilityDecision {
  allowed: boolean;
  backendEnabled: boolean;
  configVersion: number | null;
  mode: CapabilityMode;
  newOperationsEnabled: boolean;
  reasonCode: string;
  servicingEnabled: boolean;
  visible: boolean;
  clientPresentation: CapabilityClientPresentation;
  clientMessage: string | null;
}

export function resolveCapabilityDecision(
  definition: CapabilityDefinitionCandidate | null,
  context: CapabilityEvaluationContext,
  now = new Date(),
): CapabilityDecision {
  if (definition === null) return denied("CONFIG_UNAVAILABLE");
  const rule = definition.rules
    .filter((candidate) => matches(candidate, context, now))
    .toSorted((left, right) => score(right) - score(left))[0];
  if (rule === undefined) {
    return decision({
      backendEnabled: definition.defaultBackendEnabled,
      configVersion: null,
      mode: definition.defaultMode,
      newOperationsEnabled: definition.defaultNewOperationsEnabled,
      reasonCode: "ADMIN_DISABLED",
      servicingEnabled: definition.defaultServicingEnabled,
      visible: definition.defaultVisible,
      clientPresentation: definition.defaultClientPresentation ?? "STANDARD",
      clientMessage: definition.defaultClientMessage ?? null,
    });
  }
  return decision(rule);
}

function matches(
  rule: CapabilityRuleCandidate,
  context: CapabilityEvaluationContext,
  now: Date,
): boolean {
  return (
    (rule.environment === null || rule.environment === context.environment) &&
    (rule.countryCode === null || rule.countryCode === context.countryCode) &&
    (rule.surface === null || rule.surface === context.surface) &&
    (rule.partnerReference === null || rule.partnerReference === context.partnerReference) &&
    (rule.effectiveFrom === null || rule.effectiveFrom <= now) &&
    (rule.effectiveUntil === null || rule.effectiveUntil > now)
  );
}

function score(rule: CapabilityRuleCandidate): number {
  return (
    rule.priority * 100 +
    Number(rule.environment !== null) * 10 +
    Number(rule.countryCode !== null) * 10 +
    Number(rule.surface !== null) * 10 +
    Number(rule.partnerReference !== null) * 10
  );
}

function denied(reasonCode: string): CapabilityDecision {
  return decision({
    backendEnabled: false,
    configVersion: null,
    mode: "DISABLED",
    newOperationsEnabled: false,
    reasonCode,
    servicingEnabled: false,
    visible: false,
    clientPresentation: "STANDARD",
    clientMessage: null,
  });
}

function decision(
  input: Omit<CapabilityDecision, "allowed" | "clientPresentation" | "clientMessage"> &
    Partial<Pick<CapabilityDecision, "clientPresentation" | "clientMessage">>,
): CapabilityDecision {
  const allowed = input.backendEnabled && input.mode !== "DISABLED" && input.mode !== "MAINTENANCE";
  return {
    ...input,
    allowed,
    clientPresentation: input.clientPresentation ?? "STANDARD",
    clientMessage: input.clientMessage ?? null,
  };
}
