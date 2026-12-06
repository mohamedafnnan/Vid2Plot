import test from 'node:test';
import assert from 'node:assert/strict';
import { playbackFrameIndex } from '../src/lib/playback-clock.ts';

test('playback clock advances at the clip frame rate', () => {
  assert.equal(playbackFrameIndex(0, 0, 8, 40), 0);
  assert.equal(playbackFrameIndex(0, 124, 8, 40), 0);
  assert.equal(playbackFrameIndex(0, 125, 8, 40), 1);
  assert.equal(playbackFrameIndex(12, 500, 8, 40), 16);
});

test('playback clock catches up after a slow render and wraps the clip', () => {
  assert.equal(playbackFrameIndex(3, 1000, 8, 40), 11);
  assert.equal(playbackFrameIndex(35, 1000, 8, 40), 3);
});

test('playback clock handles invalid inputs safely', () => {
  assert.equal(playbackFrameIndex(0, 0, 8, 0), 0);
  assert.equal(playbackFrameIndex(Number.NaN, Number.NaN, Number.NaN, 10), 0);
});
