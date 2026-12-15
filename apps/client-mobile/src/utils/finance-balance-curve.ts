import type { WalletHistoryEntry } from "../api/wallet";
import { assertExactProjection } from "../api/wallet-exact";

type Observation = Pick<
  WalletHistoryEntry,
  "accountingBalanceAfter" | "exactAccountingBalanceAfter" | "createdAt" | "currencyCode"
>;

/** Project only server-confirmed balances; no inference from transfer amounts or future points. */
export function financeBalanceCurve(history: readonly Observation[], currency: string) {
  const balances = new Map<number, bigint | null>();
  for (const entry of history) {
    const date = Date.parse(entry.createdAt);
    const value = entry.accountingBalanceAfter;
    if (
      entry.currencyCode !== currency ||
      !Number.isFinite(date) ||
      value === undefined ||
      !/^-?\d{1,80}$/.test(value)
    )
      continue;
    const atoms = entry.exactAccountingBalanceAfter
      ? assertExactProjection(value, entry.exactAccountingBalanceAfter)
      : BigInt(value) * 10000n;
    const previous = balances.get(date);
    balances.set(date, previous === undefined || previous === atoms ? atoms : null);
  }
  const series = [...balances.entries()]
    .flatMap(([time, atoms]) => (atoms === null ? [] : [{ time, atoms }]))
    .sort((a, b) => a.time - b.time);
  const first = series[0];
  const last = series.at(-1);
  if (!first || !last || first.time === last.time) return null;
  const { min, max } = series.reduce(
    (range, point) => ({
      min: point.atoms < range.min ? point.atoms : range.min,
      max: point.atoms > range.max ? point.atoms : range.max,
    }),
    { min: first.atoms, max: first.atoms },
  );
  const points = series.map((point) => ({
    x: 8 + Math.round((304 * (point.time - first.time)) / (last.time - first.time)),
    y: max === min ? 54 : 12 + Number(((max - point.atoms) * 82n) / (max - min)),
  }));
  const [start, ...rest] = points;
  const endpoint = points.at(-1);
  if (!start || !endpoint) return null;
  let d = `M${String(start.x)},${String(start.y)}`;
  let previous = start;
  for (const point of rest) {
    const midpoint = String((previous.x + point.x) / 2);
    d += ` C${midpoint},${String(previous.y)} ${midpoint},${String(point.y)} ${String(point.x)},${String(point.y)}`;
    previous = point;
  }
  return {
    d,
    area: `${d} L${String(endpoint.x)},108 L${String(start.x)},108 Z`,
    first: first.time,
    last: last.time,
    endpoint,
  };
}
