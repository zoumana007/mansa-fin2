import type { ClientSession } from "../api/client-session";
import {
  getClientTontine,
  getClientTontineContributionSchedule,
  getClientTontinePayoutHistory,
  quoteClientTontineContribution,
  initiateClientTontineContribution,
  settleClientTontineContribution,
  executeClientTontinePayout,
  type ClientTontineContributionScheduleItem,
  type ClientTontineContributionQuote,
  type ClientTontinePayout,
} from "../api/tontines";
import { contributionAction, verifyTontineConfirmation } from "./tontine-journey";
import { assertTontinePayout, currentTontinePayouts } from "./tontine-payout-history";

const api = {
  detail: getClientTontine,
  schedule: getClientTontineContributionSchedule,
  quote: quoteClientTontineContribution,
  initiate: initiateClientTontineContribution,
  settle: settleClientTontineContribution,
  payouts: getClientTontinePayoutHistory,
  execute: executeClientTontinePayout,
};
type FinancialApi = typeof api;
function changed(): never {
  throw new Error("Les informations ont changé. Actualisez et vérifiez avant de confirmer.");
}
function amount(value: string) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) return changed();
  return BigInt(value);
}
function contributionSnapshot(record: ClientTontineContributionScheduleItem) {
  return JSON.stringify([
    record.publicReference,
    record.status,
    record.amountBase,
    record.feeAmount,
    record.taxAmount,
    record.amountDue,
    record.sourceWalletId,
    record.dueAt,
    record.round.roundNumber,
  ]);
}
function quoteSnapshot(quote: ClientTontineContributionQuote) {
  return JSON.stringify([
    quote.contributionReference,
    quote.sourceWalletId,
    quote.currencyCode,
    quote.dueAt,
    quote.amountBase,
    quote.feeAmount,
    quote.taxAmount,
    quote.totalAmount,
  ]);
}

export async function loadTontineContributionContext(
  session: ClientSession,
  reference: string,
  contributionReference: string,
  client: FinancialApi = api,
) {
  const [group, rows] = await Promise.all([
    client.detail(session, reference),
    client.schedule(session, reference),
  ]);
  if (group.publicReference !== reference) return changed();
  const matches = rows.filter((item) => item.publicReference === contributionReference);
  const record = matches[0];
  if (matches.length !== 1 || record === undefined) return changed();
  let quote: ClientTontineContributionQuote | null = null;
  if (contributionAction(record.status, group.status, true) === "quote") {
    quote = await client.quote(session, contributionReference, session.payerWalletId);
    const contract: {
      paymentMethod: unknown;
      requiresExplicitConfirmation: unknown;
      feeBreakdownAvailable: unknown;
    } = quote;
    if (
      quote.contributionReference !== contributionReference ||
      quote.sourceWalletId !== session.payerWalletId ||
      quote.currencyCode !== group.currencyCode ||
      quote.dueAt !== record.dueAt ||
      quote.amountBase !== record.amountBase ||
      amount(quote.totalAmount) !==
        amount(quote.amountBase) + amount(quote.feeAmount) + amount(quote.taxAmount) ||
      contract.paymentMethod !== "MANSA_INTERNAL_TRANSFER" ||
      contract.requiresExplicitConfirmation !== true ||
      contract.feeBreakdownAvailable !== true
    )
      return changed();
  }
  return { group, record, quote };
}
export type TontineContributionContext = Awaited<ReturnType<typeof loadTontineContributionContext>>;

export async function prepareTontineContribution(
  session: ClientSession,
  reference: string,
  expected: TontineContributionContext,
  idempotencyKey: string,
  client: FinancialApi = api,
) {
  const current = await loadTontineContributionContext(
    session,
    reference,
    expected.record.publicReference,
    client,
  );
  if (
    current.quote === null ||
    expected.quote === null ||
    contributionSnapshot(current.record) !== contributionSnapshot(expected.record) ||
    quoteSnapshot(current.quote) !== quoteSnapshot(expected.quote)
  )
    return changed();
  await client.initiate(session, current.record.publicReference, {
    sourceWalletId: session.payerWalletId,
    idempotencyKey,
  });
  const prepared = await loadTontineContributionContext(
    session,
    reference,
    current.record.publicReference,
    client,
  );
  if (
    prepared.group.status !== "ACTIVE" ||
    prepared.record.status !== "INITIATED" ||
    prepared.record.sourceWalletId !== session.payerWalletId
  )
    return changed();
  // The persisted preparation is displayed again before any debit is authorized.
  return prepared;
}

export async function confirmTontineContribution(
  session: ClientSession,
  reference: string,
  expected: TontineContributionContext,
  client: FinancialApi = api,
) {
  const current = await loadTontineContributionContext(
    session,
    reference,
    expected.record.publicReference,
    client,
  );
  if (
    current.group.status !== "ACTIVE" ||
    current.group.currencyCode !== expected.group.currencyCode ||
    current.record.status !== "INITIATED" ||
    !current.record.sourceWalletId ||
    contributionSnapshot(current.record) !== contributionSnapshot(expected.record) ||
    amount(current.record.amountDue) !==
      amount(current.record.amountBase) +
        amount(current.record.feeAmount) +
        amount(current.record.taxAmount)
  )
    return changed();
  const result = await client.settle(session, current.record.publicReference);
  verifyTontineConfirmation(result, current.record.publicReference, "CONFIRMED");
  if (result.amountDue !== current.record.amountDue) return changed();
  return result;
}

function payoutSnapshot(payout: ClientTontinePayout) {
  assertTontinePayout(payout);
  return JSON.stringify([
    payout.publicReference,
    payout.roundNumber,
    payout.status,
    payout.amounts.gross,
    payout.amounts.fee,
    payout.amounts.tax,
    payout.amounts.net,
    payout.amounts.allocations,
  ]);
}
export async function confirmTontineDistribution(
  session: ClientSession,
  reference: string,
  expected: ClientTontinePayout,
  currencyCode: string,
  client: FinancialApi = api,
) {
  const [group, rows] = await Promise.all([
    client.detail(session, reference),
    client.payouts(session, reference),
  ]);
  assertTontinePayout(expected);
  const matches = currentTontinePayouts(rows).filter(
    (item) => item.roundNumber === expected.roundNumber,
  );
  const current = matches[0];
  if (
    group.publicReference !== reference ||
    group.status !== "ACTIVE" ||
    group.currencyCode !== currencyCode ||
    matches.length !== 1 ||
    current?.status !== "APPROVED" ||
    current.paidAt !== null ||
    current.ledgerTransactionId !== null ||
    expected.paidAt !== null ||
    expected.ledgerTransactionId !== null ||
    payoutSnapshot(current) !== payoutSnapshot(expected)
  )
    return changed();
  const result = await client.execute(session, reference, expected.roundNumber);
  verifyTontineConfirmation(result, expected.publicReference, "PAID");
  return result;
}
