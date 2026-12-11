import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync('src/lib/colorLocalRecovery.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
const fixture = (entries = [], blocked = false) => {
  const data = new Map(entries);
  const writes = [], events = [];
  const exports = {};
  runInNewContext(code, {
    exports,
    localStorage: {
      getItem: key => { if (blocked) throw Error('blocked'); return data.get(key) ?? null; },
      setItem: (key, value) => { writes.push(key); data.set(key, value); },
    },
    window: { dispatchEvent: event => events.push(event) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
  });
  return { apply: exports.applyInspectedColorsToDevice, data, writes, events };
};

for (const base of ['soridraw.favoriteColorTags', 'soridraw.library.workspaceColorTags']) {
  test(base + ' refuses to copy or mask unowned legacy map', () => {
    const legacy = JSON.stringify({ foreign: 'red', a: 'gray' });
    const f = fixture([[base, legacy]]);
    assert.equal(f.apply('owner', base, { a: 'blue', b: 'green' }), 0);
    assert.equal(f.data.get(base), legacy);
    assert.equal(f.data.has(base + '.owner'), false);
    assert.equal(f.writes.length, 0);
    assert.equal(f.events.length, 0);
  });
  test(base + ' merges only the known scoped map and preserves explicit reset', () => {
    const legacy = JSON.stringify({ foreign: 'red' });
    const other = JSON.stringify({ x: 'purple' });
    const f = fixture([[base, legacy], [base + '.owner', '{"a":"gray"}'], [base + '.other', other]]);
    assert.equal(f.apply('owner', base, { a: 'blue', b: 'green', bad: 'invalid' }), 1);
    assert.deepEqual(JSON.parse(f.data.get(base + '.owner')), { a: 'gray', b: 'green' });
    assert.equal(f.data.get(base), legacy);
    assert.equal(f.data.get(base + '.other'), other);
    assert.deepEqual(f.writes, [base + '.owner']);
    assert.equal(f.events[0].detail.uid, 'owner');
  });
  test(base + ' may initialize a clean scoped map without a legacy map', () => {
    const f = fixture();
    assert.equal(f.apply('owner', base, { b: 'green' }), 1);
    assert.deepEqual(JSON.parse(f.data.get(base + '.owner')), { b: 'green' });
  });
  for (const invalid of ['', '{', 'null', '[]', '"abc"']) {
    test(base + ' preserves invalid scoped bytes: ' + JSON.stringify(invalid), () => {
      const f = fixture([[base + '.owner', invalid]]);
      assert.equal(f.apply('owner', base, { b: 'green' }), 0);
      assert.equal(f.data.get(base + '.owner'), invalid);
      assert.equal(f.writes.length, 0);
      assert.equal(f.events.length, 0);
    });
  }
  test(base + ' no-op keeps the existing value without write/event', () => {
    const f = fixture([[base + '.owner', '{"b":"green"}']]);
    assert.equal(f.apply('owner', base, { b: 'blue' }), 0);
    assert.equal(f.writes.length, 0);
    assert.equal(f.events.length, 0);
  });
  test(base + ' unreadable storage fails closed', () => {
    const f = fixture([], true);
    assert.equal(f.apply('owner', base, { b: 'green' }), 0);
    assert.equal(f.writes.length, 0);
    assert.equal(f.events.length, 0);
  });
}
