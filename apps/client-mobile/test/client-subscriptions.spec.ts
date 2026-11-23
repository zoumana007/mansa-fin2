import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";

import {
  archiveClientSubscription,
  createClientSubscription,
  listClientSubscriptions,
  listAllClientSubscriptionPages,
  SubscriptionAccessError,
  listSubscriptionPriceChanges,
  linkClientSubscriptionTransaction,
  updateClientSubscriptionStatus,
  type ClientSubscription,
} from "../src/api/client-subscriptions.js";
import type { ClientSession } from "../src/api/client-session.js";
import { createSubscriptionWithRecovery } from "../src/services/subscription-creation.js";
import { forecastNextSubscriptionMonth } from "../src/utils/subscription-forecast.js";
import type { ClientSubscriptionCandidate } from "../src/api/transaction-categories.js";
import { subscriptionCandidateDraft } from "../src/utils/subscription-candidate-draft.js";
import {
  renderSubscriptionCsv,
  shareSubscriptionCsvWithDevice,
} from "../src/services/subscription-export.js";
import {
  activeSubscriptionReminders,
  subscriptionCalendarDates,
  subscriptionDateInput,
  upcomingSubscriptionDates,
} from "../src/utils/subscription-dates.js";
import {
  estimateSubscriptionCategoryCosts,
  estimateSubscriptionCosts,
  evaluateSubscriptionBudgets,
  subscriptionSearchKey,
} from "../src/utils/subscription-costs.js";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};
const subscription: ClientSubscription = {
  id: "subscription-a",
  displayName: "Musique",
  currencyCode: "XOF",
  amount: "2500",
  frequency: "MONTHLY",
  customFrequencyDays: null,
  nextBillingAt: null,
  status: "ACTIVE",
  isEssential: false,
  note: null,
  createdAt: "2027-01-01T00:00:00.000Z",
  updatedAt: "2027-01-01T00:00:00.000Z",
};

void test("Projected calendar preserves the billing day after a shorter month", () => {
  const calendar = subscriptionCalendarDates(
    [
      { ...subscription, nextBillingAt: "2028-01-31T00:00:00.000Z" },
      {
        ...subscription,
        id: "paused",
        status: "PAUSED",
        nextBillingAt: "2028-02-15T00:00:00.000Z",
      },
    ],
    new Date(2028, 0, 31, 15),
    90,
  );
  assert.deepEqual(
    calendar.map(({ day, estimated }) => [new Date(day).toISOString().slice(0, 10), estimated]),
    [
      ["2028-01-31", false],
      ["2028-02-29", true],
      ["2028-03-31", true],
      ["2028-04-30", true],
    ],
  );
});

void test("Next month forecast counts exact charges per currency and respects trial dates", () => {
  const forecast = forecastNextSubscriptionMonth(
    [
      { ...subscription, amount: "9007199254740993", nextBillingAt: "2028-01-31T00:00:00.000Z" },
      {
        ...subscription,
        amount: "500",
        nextBillingAt: "2028-02-01T00:00:00.000Z",
        trialEndsAt: "2028-02-15T00:00:00.000Z",
        frequency: "CUSTOM_DAYS",
        customFrequencyDays: 7,
      },
      {
        ...subscription,
        amount: "2000",
        currencyCode: "EUR",
        frequency: "ANNUAL",
        nextBillingAt: "2027-02-28T00:00:00.000Z",
      },
      { ...subscription, status: "PAUSED", nextBillingAt: "2028-02-01T00:00:00.000Z" },
      subscription,
    ],
    new Date(2028, 0, 31),
  );
  assert.equal(forecast.start, Date.UTC(2028, 1, 1));
  assert.equal(forecast.missingDates, 1);
  assert.deepEqual(forecast.totals, [
    { currencyCode: "EUR", amount: "2000", occurrences: 1 },
    { currencyCode: "XOF", amount: "9007199254742493", occurrences: 4 },
  ]);
});

void test("Paged subscriptions include every record beyond the previous mobile limit", async () => {
  const entries = Array.from({ length: 205 }, (_, index) => ({
    ...subscription,
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  }));
  let calls = 0;
  const fetcher: typeof fetch = () => {
    const start = calls++ * 100;
    const items = entries.slice(start, start + 100);
    return Promise.resolve(
      new Response(
        JSON.stringify({
          items,
          nextCursor: start + 100 < entries.length ? items.at(-1)?.id : null,
        }),
      ),
    );
  };
  assert.equal((await listAllClientSubscriptionPages(session, fetcher)).length, 205);
  assert.equal(calls, 3);
});

void test("Subscription reads time out even when the transport ignores cancellation", async () => {
  const blocked: typeof fetch = () => new Promise(() => undefined);
  await assert.rejects(listClientSubscriptions(session, blocked, 10), /trop de temps/);
});

void test("Subscription reads distinguish access denial from a transient refresh failure", async () => {
  const denied: typeof fetch = () => Promise.resolve(new Response(null, { status: 403 }));
  await assert.rejects(listClientSubscriptions(session, denied), SubscriptionAccessError);
});

void test("Subscription creation reuses a stored request key after a lost response", async () => {
  const saved = new Map<string, string>();
  const key = "00000000-0000-4000-8000-000000000001";
  const input = {
    displayName: "Musique",
    currencyCode: "XOF",
    amount: "2500",
    frequency: "MONTHLY",
    note: "Note privée",
  } as const;
  const store = () => ({
    read: (name: string) => Promise.resolve(saved.get(name) ?? null),
    write: (name: string, value: string) => {
      saved.set(name, value);
      return Promise.resolve();
    },
    remove: (name: string) => {
      saved.delete(name);
      return Promise.resolve();
    },
    digest: (value: string) => Promise.resolve(createHash("sha256").update(value).digest("hex")),
    newKey: () => key,
  });
  await assert.rejects(
    createSubscriptionWithRecovery(session, input, store(), () => {
      assert.deepEqual([...saved.values()], [key]);
      return Promise.reject(new Error("Connection lost"));
    }),
  );
  assert.ok(!JSON.stringify([...saved]).includes("Note privée"));
  const restored = {
    ...store(),
    newKey: () => {
      throw new Error("Must reuse the persisted request key");
    },
  };
  const received = await createSubscriptionWithRecovery(session, input, restored, (_url, init) => {
    const body = init?.body;
    assert.ok(typeof body === "string");
    assert.match(body, /"requestKey":"00000000-0000-4000-8000-000000000001"/);
    return Promise.resolve(new Response(JSON.stringify(subscription)));
  });
  assert.equal(received.id, subscription.id);
  assert.equal(saved.size, 0);
});

void test("Budget alerts use the exact monthly estimate before display rounding", () => {
  const active = { currencyCode: "XOF", monthlyLimit: "1", warningPercent: 90, enabled: true };
  const checks = evaluateSubscriptionBudgets(
    [{ ...subscription, amount: "11", frequency: "ANNUAL" }],
    [active, { ...active, currencyCode: "EUR" }, { ...active, enabled: false }],
  );
  assert.deepEqual(
    checks.map(({ status, monthlyAmount }) => [status, monthlyAmount]),
    [
      ["WARNING", "1"],
      ["WITHIN", "0"],
      ["DISABLED", "1"],
    ],
  );
  assert.equal(
    evaluateSubscriptionBudgets([{ ...subscription, amount: "1" }], [active])[0]?.status,
    "LIMIT",
  );
});

void test("Subscription CSV preserves money digits, escapes cells and leaves private notes out", () => {
  const csv = renderSubscriptionCsv([
    {
      ...subscription,
      displayName: ' =HYPERLINK("exemple")',
      category: "Éducation, livres",
      amount: "9007199254740993",
      note: "Note privée à exclure",
    },
  ]);
  assert.ok(csv.startsWith("\uFEFFNom,Catégorie,Devise,Montant en unités mineures"));
  assert.ok(
    csv.includes(`"' =HYPERLINK(""exemple"")","Éducation, livres","XOF","9007199254740993"`),
  );
  assert.ok(!csv.includes("Note privée à exclure"));
  assert.ok(!csv.includes(subscription.id));
});

void test("Subscription export removes its temporary file when native sharing fails", async () => {
  let disposed = false;
  await assert.rejects(
    shareSubscriptionCsvWithDevice([subscription], () => true, {
      available: () => Promise.resolve(true),
      create: (_contents, name) => {
        assert.equal(name, "mansa-abonnements.csv");
        return Promise.resolve({
          uri: "file:///cache/mansa-abonnements.csv",
          dispose: () => {
            disposed = true;
            return Promise.resolve();
          },
        });
      },
      share: () => Promise.reject(new Error("Partage interrompu")),
    }),
    /Partage interrompu/,
  );
  assert.equal(disposed, true);
});

void test("A detection prefills exact amounts and an optional estimated date", () => {
  const candidate: ClientSubscriptionCandidate = {
    merchantId: "merchant-a",
    merchantName: " Musique ",
    currencyCode: "EUR",
    amount: "9007199254740993",
    lastChargedAt: "2027-01-15T00:00:00.000Z",
    nextExpectedAt: "2027-02-15T00:00:00.000Z",
    observations: 3,
    cadence: "MONTHLY",
    confidence: "MEDIUM",
    decision: null,
  };
  assert.deepEqual(subscriptionCandidateDraft(candidate), {
    displayName: "Musique",
    currencyCode: "EUR",
    amount: "90071992547409,93",
    nextBillingAt: "2027-02-15",
  });
  assert.equal(
    subscriptionCandidateDraft({ ...candidate, currencyCode: "XOF", amount: "2500" }).amount,
    "2500",
  );
  assert.equal(
    subscriptionCandidateDraft({ ...candidate, nextExpectedAt: "2027-02-30" }).nextBillingAt,
    "",
  );
  assert.throws(() => subscriptionCandidateDraft({ ...candidate, amount: "0" }));
});

void test("Category totals combine equivalent labels and stay separate by currency", () => {
  const result = estimateSubscriptionCategoryCosts([
    { ...subscription, category: "Éducation" },
    { ...subscription, category: "education", amount: "1000" },
    { ...subscription, category: "Éducation", currencyCode: "EUR", amount: "200" },
    { ...subscription, category: "Transport", amount: "500" },
    { ...subscription, category: "Transport", amount: "9000", status: "PAUSED" },
  ]);
  assert.equal(subscriptionSearchKey(" ÉDUCATION "), "education");
  assert.deepEqual(result.get("XOF"), [
    { category: "Éducation", monthlyAmount: "3500", annualAmount: "42000" },
    { category: "Transport", monthlyAmount: "500", annualAmount: "6000" },
  ]);
  assert.deepEqual(result.get("EUR"), [
    { category: "Éducation", monthlyAmount: "200", annualAmount: "2400" },
  ]);
});

void test("In-app reminders obey each subscription's lead time and opt-out", () => {
  const today = new Date(2027, 1, 1, 18);
  const date = "2027-02-04T00:00:00.000Z";
  const items: ClientSubscription[] = [
    { ...subscription, id: "trial", trialEndsAt: date, reminderLeadDays: 3 },
    { ...subscription, id: "too-early", nextBillingAt: date, reminderLeadDays: 1 },
    { ...subscription, id: "off", nextBillingAt: date, reminderLeadDays: null },
    { ...subscription, id: "paused", nextBillingAt: date, reminderLeadDays: 7, status: "PAUSED" },
    {
      ...subscription,
      id: "same-day",
      nextBillingAt: "2027-02-01T00:00:00.000Z",
      reminderLeadDays: 0,
    },
    { ...subscription, id: "past", nextBillingAt: "2027-01-31T00:00:00.000Z", reminderLeadDays: 7 },
  ];
  assert.deepEqual(
    activeSubscriptionReminders(items, today).map(({ item, kind }) => [item.id, kind]),
    [
      ["same-day", "billing"],
      ["trial", "trial"],
    ],
  );
});

void test("A trial ending and billing on the same day appear as two separate events", () => {
  const date = "2027-02-02T00:00:00.000Z";
  const upcoming = upcomingSubscriptionDates(
    [{ ...subscription, nextBillingAt: date, trialEndsAt: date }],
    new Date(2027, 1, 1, 18),
  );
  assert.deepEqual(
    upcoming.map(({ kind }) => kind),
    ["trial", "billing"],
  );
  assert.equal(subscriptionDateInput("2027-02-30"), undefined);
  assert.equal(subscriptionDateInput("2028-02-29"), "2028-02-29T00:00:00.000Z");
  assert.equal(subscriptionDateInput(""), null);
});

void test("Normalized costs aggregate exact fractions by currency before display rounding", () => {
  const custom: ClientSubscription = {
    ...subscription,
    amount: "1",
    frequency: "CUSTOM_DAYS",
    customFrequencyDays: 2,
  };
  assert.deepEqual(
    estimateSubscriptionCosts([
      custom,
      { ...custom, id: "other-custom" },
      { ...subscription, status: "PAUSED" },
      { ...subscription, currencyCode: "EUR", amount: "9007199254740993", frequency: "ANNUAL" },
    ]),
    [
      { currencyCode: "EUR", monthlyAmount: "750599937895083", annualAmount: "9007199254740993" },
      { currencyCode: "XOF", monthlyAmount: "30", annualAmount: "365" },
    ],
  );
});

void test("Thirty and ninety day horizons include their boundary date", () => {
  const items = [
    { ...subscription, id: "day-30", nextBillingAt: "2027-01-31T00:00:00.000Z" },
    { ...subscription, id: "day-90", nextBillingAt: "2027-04-01T00:00:00.000Z" },
    { ...subscription, id: "day-91", nextBillingAt: "2027-04-02T00:00:00.000Z" },
  ];
  const today = new Date(2027, 0, 1, 18);
  assert.deepEqual(
    upcomingSubscriptionDates(items, today, 30).map(({ item }) => item.id),
    ["day-30"],
  );
  assert.deepEqual(
    upcomingSubscriptionDates(items, today, 90).map(({ item }) => item.id),
    ["day-30", "day-90"],
  );
});

void test("Upcoming dates include today and the seventh day, sorted and excluding paused entries", () => {
  const items: ClientSubscription[] = [
    { ...subscription, id: "last", nextBillingAt: "2027-02-08T00:00:00.000Z" },
    { ...subscription, id: "past", nextBillingAt: "2027-01-31T00:00:00.000Z" },
    { ...subscription, id: "next", nextBillingAt: "2027-02-09T00:00:00.000Z" },
    { ...subscription, id: "paused", nextBillingAt: "2027-02-02T00:00:00.000Z", status: "PAUSED" },
    { ...subscription, id: "today", nextBillingAt: "2027-02-01T00:00:00.000Z" },
  ];
  assert.deepEqual(
    upcomingSubscriptionDates(items, new Date(2027, 1, 1, 18)).map(({ item }) => item.id),
    ["today", "last"],
  );
});

void test("Price history preserves exact values and rejects a response for another subscription", async () => {
  const change = {
    subscriptionId: "subscription-a",
    id: "change-a",
    previousAmount: "9007199254740993",
    previousCurrency: "XOF",
    amount: "1500",
    currencyCode: "EUR",
    changedAt: "2027-02-02T00:00:00.000Z",
  };
  const fetcher: typeof fetch = () => Promise.resolve(new Response(JSON.stringify([change])));
  const [entry] = await listSubscriptionPriceChanges(session, "subscription-a", fetcher);
  assert.ok(entry);
  assert.equal(entry.previousAmount, change.previousAmount);
  assert.equal(entry.currencyCode, "EUR");
  await assert.rejects(listSubscriptionPriceChanges(session, "subscription-b", fetcher));
});

void test("personal subscription API uses authenticated private routes", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  let firstAuthorization: string | undefined;
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push(init === undefined ? { url } : { url, init });
    if (
      requests.length === 1 &&
      init?.headers !== undefined &&
      !(init.headers instanceof Headers)
    ) {
      firstAuthorization = (init.headers as Record<string, string>).authorization;
    }
    return Promise.resolve(
      new Response(JSON.stringify(init?.method === "GET" ? [subscription] : subscription)),
    );
  }) as typeof fetch;

  assert.deepEqual(await listClientSubscriptions(session, fetcher), [subscription]);
  await createClientSubscription(
    session,
    {
      displayName: "Musique",
      currencyCode: "XOF",
      amount: "2500",
      frequency: "MONTHLY",
      requestKey: "00000000-0000-4000-8000-000000000001",
    },
    fetcher,
  );
  await archiveClientSubscription(session, "subscription-a", fetcher);
  await updateClientSubscriptionStatus(session, "subscription-a", "PAUSED", fetcher);
  await linkClientSubscriptionTransaction(session, "subscription-a", "transaction-a", fetcher);

  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/client-subscriptions");
  assert.equal(requests[1]?.init?.method, "POST");
  const body = requests[1].init.body;
  assert.ok(typeof body === "string");
  assert.match(body, /"requestKey":"00000000-0000-4000-8000-000000000001"/);
  assert.equal(
    requests[2]?.url,
    "https://api.mansa.test/v1/client-subscriptions/subscription-a/archive",
  );
  assert.equal(
    requests[3]?.url,
    "https://api.mansa.test/v1/client-subscriptions/subscription-a/status",
  );
  assert.equal(firstAuthorization, "Bearer access-token");
  assert.equal(
    requests[4]?.url,
    "https://api.mansa.test/v1/client-subscriptions/subscription-a/transactions/transaction-a",
  );
});
