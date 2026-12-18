import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';

// A full localStorage must not turn a successful server save into "저장에 실패".
const source = fs.readFileSync('src/components/SunoApiSettingsPanel.tsx', 'utf8');

test('API settings panel writes browser storage only through quota-safe helpers', () => {
  const raw = source.match(/localStorage\.(setItem|removeItem)\(/g) || [];
  // Exactly the two calls inside the helpers themselves.
  assert.equal(raw.length, 2);
  assert.match(source, /function safeStorageSet\(key: string, value: string\) \{\n  try \{ localStorage\.setItem\(key, value\); \} catch/);
  assert.match(source, /function safeStorageRemove\(key: string\) \{\n  try \{ localStorage\.removeItem\(key\); \} catch/);
});

test('helpers swallow QuotaExceededError', () => {
  const store = { setItem() { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }, removeItem() { throw new Error('denied'); } };
  const body = source.slice(source.indexOf('function safeStorageSet'), source.indexOf('function scopedStorageKey'));
  const run = new Function('localStorage', body.replace(/: string/g, '') + '\nsafeStorageSet("k","v"); safeStorageRemove("k"); return true;');
  assert.equal(run(store), true);
});
