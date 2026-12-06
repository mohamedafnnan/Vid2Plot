import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGraphLink } from '../src/lib/graph-links.ts';

test('accepts an HTTPS compatible graphing calculator share link', () => {
  assert.equal(
    parseGraphLink(' https://www.desmos.com/calculator/abc123?lang=en '),
    'https://www.desmos.com/calculator/abc123?lang=en',
  );
});

test('accepts the canonical Graph host', () => {
  assert.equal(parseGraphLink('https://desmos.com/calculator/abc123'), 'https://desmos.com/calculator/abc123');
});

test('rejects non-HTTPS, non-Graph, and non-graph links', () => {
  assert.equal(parseGraphLink('http://www.desmos.com/calculator/abc123'), null);
  assert.equal(parseGraphLink('https://example.com/calculator/abc123'), null);
  assert.equal(parseGraphLink('https://www.desmos.com/geometry/abc123'), null);
  assert.equal(parseGraphLink('https://www.desmos.com.evil.example/calculator/abc123'), null);
});
