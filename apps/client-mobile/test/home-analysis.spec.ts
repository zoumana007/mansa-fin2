import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  getClientHomeAnalysis,
  getClientHomeSpendingCountries,
  parseHomeAnalysis,
} from "../src/api/transaction-categories";
import { worldCountries } from "../src/maps/world-countries";
import {
  listHomeAnalysisCurrencies,
  resolveHomeAnalysisCurrencies,
  selectHomeAnalysisCurrency,
} from "../src/utils/home-analysis";

test("returning from a mapped payment restores the country and map viewport", () => {
  const analysis = readFileSync(
    new URL("../src/screens/HomeAnalysisScreen.tsx", import.meta.url),
    "utf8",
  );
  const navigation = readFileSync(
    new URL("../src/navigation/MainNavigation.tsx", import.meta.url),
    "utf8",
  );
  assert.match(analysis, /onOpenActivity\?\.\(entry\.entryId, \{/);
  assert.match(analysis, /zoom: nativeZoom\.current/);
  assert.match(analysis, /offset: nativeOffset\.current/);
  assert.match(analysis, /useState\(initialMap\?\.zoom \?\? 1\)/);
  assert.match(analysis, /contentOffset=\{initialOffset\}/);
  assert.match(navigation, /initialMap=\{activityAnalysisMap\}/);
  assert.match(navigation, /openActivity\(entryId\);\s*setActivityAnalysisMap\(map\);/);
});

const payload = {
  previousStart: "2026-12-31T12:00:00.000Z",
  currentStart: "2027-01-30T12:00:00.000Z",
  end: "2027-03-01T12:00:00.000Z",
  categories: [
    { category: "Transport", currencyCode: "XOF", amount: "1" },
    { category: "Achats", currencyCode: "XOF", amount: "9007199254740999" },
    { category: "Achats", currencyCode: "EUR", amount: "500000000000000000" },
  ],
  comparison: [
    {
      currencyCode: "XOF",
      currentAmount: "9007199254741000",
      previousAmount: "10",
      differenceAmount: "9007199254740990",
      averageDailyAmount: "300239975158033",
    },
  ],
  merchants: [
    { merchantId: "a", merchantName: "A", currencyCode: "XOF", amount: "900" },
    { merchantId: "b", merchantName: "B", currencyCode: "XOF", amount: "15000" },
    { merchantId: "a", merchantName: "A", currencyCode: "EUR", amount: "800" },
  ],
};
void test("home analysis respects the private amount setting on charts, insights and the map", () => {
  const source = readFileSync(
    new URL("../src/screens/HomeAnalysisScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /\[balanceVisible, setBalanceVisible\] = useState\(false\)/);
  assert.match(source, /displayAmount\(comparison\.currentAmount, comparison\.currencyCode\)/);
  assert.match(source, /!balanceVisible \? null : \([\s\S]*styles\.track/);
  assert.match(source, /balanceVisible=\{balanceVisible\}/);
  assert.match(
    source,
    /balanceVisible\s*\? formatMinorAmount\(entry\.amount, entry\.currencyCode\)\s*: "Montant masqué"/,
  );
});
void test("world map uses a local basemap and only accepts exact, grouped country amounts", async () => {
  assert.ok(worldCountries.length > 170);
  assert.ok(worldCountries.some(({ code, path }) => code === "ML" && path.startsWith("M")));
  assert.ok(worldCountries.some(({ code, path }) => code === "FR" && path.startsWith("M")));
  const session = {
    apiBaseUrl: "https://api.mansa.test",
    payerWalletId: "wallet",
    accessToken: "token",
  };
  const valid = { countryCode: "ML", currencyCode: "XOF", amount: "9007199254740993", count: 1 };
  const actual = await getClientHomeSpendingCountries(session, (url, init) => {
    assert.equal(url, "https://api.mansa.test/v1/transaction-categories/summary/home/countries");
    assert.ok(init);
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer token");
    assert.equal(init.cache, "no-store");
    return Promise.resolve(Response.json([{ ...valid, latitude: 0, address: "ignore" }]));
  });
  assert.deepEqual(actual, [valid]);
  await assert.rejects(
    getClientHomeSpendingCountries(session, () => Promise.resolve(Response.json([valid, valid]))),
  );
  await assert.rejects(
    getClientHomeSpendingCountries(session, () =>
      Promise.resolve(Response.json([{ ...valid, amount: 1 }])),
    ),
  );
});

void test("home analysis uses a private, authenticated route with an exact validated period", async () => {
  const result = await getClientHomeAnalysis(
    { apiBaseUrl: "https://api.mansa.test", payerWalletId: "wallet", accessToken: "token" },
    (url, init) => {
      assert.equal(url, "https://api.mansa.test/v1/transaction-categories/summary/home");
      assert.ok(init);
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer token");
      assert.equal(init.cache, "no-store");
      assert.equal(init.redirect, "error");
      return Promise.resolve(Response.json(payload));
    },
  );
  assert.deepEqual(result, payload);
  assert.throws(() => parseHomeAnalysis({ ...payload, end: "2027-03-02T12:00:00.000Z" }));
  assert.throws(() =>
    parseHomeAnalysis({
      ...payload,
      categories: [{ category: "Achats", currencyCode: "XOF", amount: 900 }],
    }),
  );
  assert.throws(() =>
    parseHomeAnalysis({
      ...payload,
      comparison: [{ ...payload.comparison[0], differenceAmount: "0" }],
    }),
  );
});

void test("currency selection never compares units across currencies or converts exact amounts to Number", () => {
  const analysis = parseHomeAnalysis(payload);
  assert.deepEqual(listHomeAnalysisCurrencies(analysis), ["EUR", "XOF"]);
  const xof = selectHomeAnalysisCurrency(analysis, "XOF");
  assert.deepEqual(
    xof.categories.map(({ amount, shareBasisPoints }) => [amount, shareBasisPoints]),
    [
      ["9007199254740999", 9999],
      ["1", 0],
    ],
  );
  assert.deepEqual(
    xof.merchants.map(({ amount }) => amount),
    ["15000", "900"],
  );
  const eur = selectHomeAnalysisCurrency(analysis, "EUR");
  assert.deepEqual(
    eur.categories.map(({ shareBasisPoints }) => shareBasisPoints),
    [10000],
  );
  assert.equal(eur.comparison, undefined);
});

void test("map and insights retain independent currencies when the main analysis is unavailable", () => {
  const map = [{ currencyCode: "XOF" }, { currencyCode: "EUR" }];
  const observations = [{ currencyCode: "USD" }, { currencyCode: "EUR" }];
  assert.deepEqual(resolveHomeAnalysisCurrencies(null, "USD", map, observations), {
    currencies: ["EUR", "USD", "XOF"],
    currency: "USD",
  });
  assert.deepEqual(resolveHomeAnalysisCurrencies(null, "USD", map), {
    currencies: ["EUR", "XOF"],
    currency: "EUR",
  });
  assert.equal(
    resolveHomeAnalysisCurrencies(parseHomeAnalysis(payload), null, observations).currency,
    "EUR",
  );
});

void test("home analysis never sends credentials to a remote HTTP endpoint", async () => {
  const session = {
    apiBaseUrl: "http://remote.test",
    payerWalletId: "wallet",
    accessToken: "token",
  };
  const fetcher: typeof fetch = () => assert.fail("Untrusted origin must not receive a request");
  await assert.rejects(getClientHomeAnalysis(session, fetcher), /Destination/);
  await assert.rejects(getClientHomeSpendingCountries(session, fetcher), /Destination/);
});
