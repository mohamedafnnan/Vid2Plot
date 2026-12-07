import test from 'node:test';
import assert from 'node:assert/strict';
import { frameAdvanceStats } from '../src/lib/desmos-playback.ts';

test('frame advance accounting counts overdue frames without counting the displayed target', () => {
  assert.deepEqual(frameAdvanceStats(4, 7, 40), { distance: 3, skipped: 2 });
  assert.deepEqual(frameAdvanceStats(4, 5, 40), { distance: 1, skipped: 0 });
});

test('frame advance accounting wraps at the clip boundary', () => {
  assert.deepEqual(frameAdvanceStats(39, 2, 40), { distance: 3, skipped: 2 });
});

test('frame advance accounting handles invalid totals safely', () => {
  assert.deepEqual(frameAdvanceStats(Number.NaN, 2, 40), { distance: 0, skipped: 0 });
  assert.deepEqual(frameAdvanceStats(1, 2, 0), { distance: 0, skipped: 0 });
});
