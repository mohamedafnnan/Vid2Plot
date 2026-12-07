export type FrameAdvanceStats = { distance: number; skipped: number };

/** Count the number of clip frames bypassed when a real-time clock jumps ahead. */
export function frameAdvanceStats(previous: number, next: number, total: number): FrameAdvanceStats {
  if (!Number.isFinite(previous) || !Number.isFinite(next) || !Number.isFinite(total) || total <= 0) {
    return { distance: 0, skipped: 0 };
  }
  const count = Math.max(1, Math.floor(total));
  const from = ((Math.floor(previous) % count) + count) % count;
  const to = ((Math.floor(next) % count) + count) % count;
  const distance = (to - from + count) % count;
  return { distance, skipped: Math.max(0, distance - 1) };
}
