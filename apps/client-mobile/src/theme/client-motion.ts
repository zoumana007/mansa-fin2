export const clientMotion = {
  space: { duration: 250, opacity: 0.92, offset: 0 },
  detail: { duration: 280, opacity: 0.9, offset: 8 },
  entry: { duration: 250, opacity: 0.92, offset: 6 },
  settled: { duration: 0, opacity: 1, offset: 0 },
} as const;

export type ClientMotionKind = Exclude<keyof typeof clientMotion, "settled">;

export function resolveClientMotion(
  kind: ClientMotionKind,
  reduced: boolean,
  routeChanged: boolean,
) {
  return reduced || !routeChanged ? clientMotion.settled : clientMotion[kind];
}
