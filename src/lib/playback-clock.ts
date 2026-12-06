export function playbackFrameIndex(startFrame: number, elapsedMs: number, fps: number, frameCount: number): number {
  const count = Number.isFinite(frameCount) ? Math.floor(frameCount) : 0;
  if (count < 1) return 0;

  const start = Number.isFinite(startFrame) ? Math.trunc(startFrame) : 0;
  const elapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const rate = Number.isFinite(fps) ? Math.max(0, fps) : 0;
  const advanced = Math.floor((elapsed * rate) / 1000);
  return ((start + advanced) % count + count) % count;
}
