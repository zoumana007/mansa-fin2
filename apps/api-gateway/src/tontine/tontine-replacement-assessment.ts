interface Contribution {
  publicReference: string;
  status: string;
  amountBase: bigint;
  amountDue: bigint;
  dueAt: Date;
  confirmedAt: Date | null;
  ledgerTransactionId: string | null;
  sourceWallet: { ledgerAccountId: string } | null;
}
interface Posting {
  id: string;
  status: string;
  type: string;
  businessReference: string | null;
  currencyCode: string;
  countryCode: string;
  environment: string;
  entries: {
    accountId: string;
    direction: string;
    amount: bigint;
    status: string;
    currencyCode: string;
  }[];
}
interface Context {
  collectionLedgerAccountId: string | null;
  currencyCode: string;
  countryCode: string;
  environment: string;
}

/** Read-only evidence check: it never authorizes reassignment or debt forgiveness. */
export function assessReplacementContributions(
  contributions: Contribution[],
  postings: Posting[],
  context: Context,
  now: Date,
) {
  const confirmed = contributions.filter((item) => item.status === "CONFIRMED");
  const unresolved = contributions.filter((item) => item.status !== "CONFIRMED");
  const usedIds = new Set<string>();
  const postingsById = new Map(postings.map((posting) => [posting.id, posting]));
  const verified = confirmed.filter((item) => {
    const id = item.ledgerTransactionId;
    if (id === null || usedIds.has(id)) return false;
    usedIds.add(id);
    const posting = postingsById.get(id);
    if (
      posting?.status !== "POSTED" ||
      posting.type !== "TONTINE_CONTRIBUTION" ||
      posting.businessReference !== item.publicReference ||
      posting.currencyCode !== context.currencyCode ||
      posting.countryCode !== context.countryCode ||
      posting.environment !== context.environment ||
      item.confirmedAt === null ||
      item.sourceWallet === null ||
      context.collectionLedgerAccountId === null ||
      item.amountBase <= 0n ||
      item.amountDue < item.amountBase
    )
      return false;
    if (
      posting.entries.length < 2 ||
      posting.entries.some(
        (entry) =>
          entry.status !== "POSTED" ||
          entry.currencyCode !== context.currencyCode ||
          entry.amount <= 0n ||
          (entry.direction !== "DEBIT" && entry.direction !== "CREDIT"),
      )
    )
      return false;
    const total = (direction: string, accountId?: string) =>
      posting.entries
        .filter(
          (entry) =>
            entry.direction === direction &&
            (accountId === undefined || entry.accountId === accountId),
        )
        .reduce((sum, entry) => sum + entry.amount, 0n);
    return (
      item.sourceWallet.ledgerAccountId !== context.collectionLedgerAccountId &&
      total("DEBIT") === item.amountDue &&
      total("DEBIT") === total("CREDIT") &&
      total("DEBIT", item.sourceWallet.ledgerAccountId) === item.amountDue &&
      total("CREDIT", item.sourceWallet.ledgerAccountId) === 0n &&
      total("DEBIT", context.collectionLedgerAccountId) === 0n &&
      total("CREDIT", context.collectionLedgerAccountId) === item.amountBase
    );
  });
  const sumDue = (items: Contribution[]) =>
    items.reduce((sum, item) => sum + item.amountDue, 0n).toString();
  return {
    confirmedContributionCount: confirmed.length,
    verifiedContributionCount: verified.length,
    confirmedContributionAmount: sumDue(confirmed),
    unresolvedContributionCount: unresolved.length,
    unresolvedContributionAmount: sumDue(unresolved),
    overdueContributionAmount: sumDue(unresolved.filter((item) => item.dueAt <= now)),
    futureContributionAmount: sumDue(unresolved.filter((item) => item.dueAt > now)),
    contributionsLedgerVerified: verified.length === confirmed.length,
    allContributionsConfirmed: contributions.length > 0 && unresolved.length === 0,
  };
}
