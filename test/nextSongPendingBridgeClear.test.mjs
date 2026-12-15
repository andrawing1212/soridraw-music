import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = readFileSync(new URL('../src/lib/nextSongPendingBridge.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const SESSION = 'pendingAppliedKeywords';
const BACKUP = 'pendingAppliedKeywordsBackup';

const makeStorage = () => {
  const rows = new Map();
  return {
    getItem: key => rows.has(key) ? rows.get(key) : null,
    setItem: (key, value) => { rows.set(key, String(value)); },
    removeItem: key => { rows.delete(key); },
  };
};
const setup = () => {
  const session = makeStorage();
  const backup = makeStorage();
  const exports = {};
  runInNewContext(compiled, { exports, window: { sessionStorage: session, localStorage: backup } });
  return { bridge: exports, session, backup };
};

test('consuming the exact recipe clears only matching handoff keys', () => {
  const { bridge, session, backup } = setup();
  bridge.stageNextSongKeywords('recipe-A');
  backup.setItem('unrelated', 'untouched');
  bridge.clearNextSongKeywords('recipe-A');
  assert.equal(session.getItem(SESSION), null);
  assert.equal(backup.getItem(BACKUP), null);
  assert.equal(bridge.readNextSongKeywords(), null);
  assert.equal(backup.getItem('unrelated'), 'untouched');
});

test('old tab cleanup does not delete another tab newer backup', () => {
  const { bridge, session, backup } = setup();
  bridge.stageNextSongKeywords('recipe-A');
  backup.setItem(BACKUP, 'recipe-B');
  bridge.clearNextSongKeywords('recipe-A');
  assert.equal(session.getItem(SESSION), null);
  assert.equal(backup.getItem(BACKUP), 'recipe-B');
  assert.equal(bridge.readNextSongKeywords(), 'recipe-B');
});

test('older consumer does not erase a different session recipe', () => {
  const { bridge, session, backup } = setup();
  bridge.stageNextSongKeywords('recipe-A');
  session.setItem(SESSION, 'recipe-B');
  bridge.clearNextSongKeywords('recipe-A');
  assert.equal(session.getItem(SESSION), 'recipe-B');
  assert.equal(backup.getItem(BACKUP), null);
  assert.equal(bridge.readNextSongKeywords(), 'recipe-B');
});

test('a later click in this tab survives an earlier consumer', () => {
  const { bridge, session, backup } = setup();
  bridge.stageNextSongKeywords('recipe-A');
  bridge.stageNextSongKeywords('recipe-B');
  bridge.clearNextSongKeywords('recipe-A');
  assert.equal(bridge.readNextSongKeywords(), 'recipe-B');
  assert.equal(session.getItem(SESSION), 'recipe-B');
  assert.equal(backup.getItem(BACKUP), 'recipe-B');
});

test('storage errors do not block memory-only clear', () => {
  const exports = {};
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  runInNewContext(compiled, { exports, window: { sessionStorage: blocked, localStorage: blocked } });
  const bridge = exports;
  bridge.stageNextSongKeywords('recipe-A');
  assert.equal(bridge.readNextSongKeywords(), 'recipe-A');
  assert.doesNotThrow(() => bridge.clearNextSongKeywords('recipe-A'));
  assert.equal(bridge.readNextSongKeywords(), null);
});
