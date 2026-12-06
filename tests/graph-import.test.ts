import test from 'node:test';
import assert from 'node:assert/strict';
import { parseGraphImport } from '../src/lib/graph-import.ts';

test('inspects a graph-state JSON file with bounds and slider definitions', () => {
  const result = parseGraphImport(JSON.stringify({
    version: 10,
    expressions: {
      list: [
        { id: '1', type: 'expression', color: '#c74440', latex: 'f=1', hidden: false },
        { id: '2', type: 'expression', latex: 'y=sin(x+f)' },
      ],
    },
    graph: { viewport: { xmin: 0, xmax: 1920, ymin: 0, ymax: 1080 } },
  }), 'drawing.json');
  assert.equal(result.format, 'graph-json');
  assert.equal(result.expressions.length, 2);
  assert.deepEqual(result.viewport, { xmin: 0, xmax: 1920, ymin: 0, ymax: 1080 });
  assert.deepEqual(result.sliders, ['f']);
});

test('imports one formula per line and ignores comments', () => {
  const result = parseGraphImport('# exported formulas\nx=1\ny=x+2\n\n// note', 'formulas.txt');
  assert.equal(result.format, 'plain-text');
  assert.deepEqual(result.expressions.map((expression) => expression.latex), ['x=1', 'y=x+2']);
});

test('rejects empty and formula-free imports', () => {
  assert.throws(() => parseGraphImport('   ', 'empty.txt'), /empty/);
  assert.throws(() => parseGraphImport('{"hello":"world"}', 'unknown.json'), /No graph formulas/);
});
