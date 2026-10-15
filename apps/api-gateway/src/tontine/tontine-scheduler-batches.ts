/** Stable cursor, bounded memory; new records behind the cursor wait for the next run. */
export async function* tontineSchedulerBatches<T extends { id: string }>(
  read: (after: string | undefined) => Promise<T[]>,
) {
  let after: string | undefined;
  for (;;) {
    const rows = await read(after);
    yield rows;
    if (rows.length < 500) return;
    const next = rows.at(-1)?.id;
    if (next === undefined || next === after) return;
    after = next;
  }
}
