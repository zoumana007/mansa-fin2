export function tabPositionDuringDrag(start: number, displacement: number, width: number, count: number) {
  const max = Math.max(0, count - 1);
  const next = width > 0 && Number.isFinite(displacement) ? start + displacement / width : start;
  return Math.max(0, Math.min(max, next));
}
