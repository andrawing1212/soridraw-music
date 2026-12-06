// #1582 C1/C4: admin-only manual diagnostics ported from PREVIEW.
// Proves: no page-entry server traffic, one exact read per explicit click,
// zero writes, UID-scoped local reads only, and storage audit is local-only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const read = (path) => readFileSync(path, 'utf8');
const load = (path) => {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(read(path), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText, { exports, TextEncoder });
  return exports;
};

// Recent exact count: same summaries as PREVIEW verify-520 (exact section).
const exact = load('src/lib/recentSongsExactCountDiagnostic.ts');
const local = exact.summarizeExactRecentLocal;
const server = exact.summarizeExactRecentServer;
const entries = new Map([
  ['soridraw_recent_songs_cache_uid-A', JSON.stringify({ history: [{ title: 'A' }, { title: 'B' }] })],
  ['soridraw_recent_songs_cache_backup_uid-A', JSON.stringify({ songs: [{ title: 'A' }, { title: 'C' }] })],
]);
const get = (key) => entries.get(key) ?? null;
assert.equal(local('uid-A', get).primary.count, 2);
assert.equal(local('uid-A', get).backup.count, 2);
assert.equal(local('uid-B', get).primary.status, 'missing', 'do not scan other UIDs');
assert.equal(local('uid-A', () => { throw Error('blocked'); }).primary.status, 'blocked');
assert.equal(local('uid-A', () => '{broken').primary.status, 'invalid');
assert.equal(server(false, undefined).exists, false);
assert.equal(server(true, { songs: [] }).songsField, 'array');
assert.equal(server(true, { songs: [{ title: 'A' }, { foo: 1 }] }).renderableCount, 1);
assert.equal(server(true, {}).songsField, 'missing');

// The keys/fields must match the cache main's App.tsx actually writes.
const app = read('src/App.tsx');
assert.match(app, /getRecentSongsCacheKey = \(uid: string\) => `soridraw_recent_songs_cache_\$\{uid\}`/);
assert.match(app, /getRecentSongsBackupKey = \(uid: string\) => `soridraw_recent_songs_cache_backup_\$\{uid\}`/);
assert.match(app, /JSON\.stringify\(\{ songs: existingHistory, backedUpAt: Date\.now\(\) \}\)/);

const component = read('src/components/RecentSongsExactCountDiagnostic.tsx');
assert.equal((component.match(/getDocFromServer\(/g) || []).length, 1, 'only one exact server read');
assert.match(component, /getDocFromServer\(doc\(db, 'user_recent_songs', uid\)\)/);
assert.match(component, /onClick=\{\(\) => void inspectOnce\(\)\}/);
assert.doesNotMatch(component, /\b(setDoc|updateDoc|deleteDoc|runTransaction|setItem|removeItem|clear)\s*\(/);
console.log('C1_RECENT_EXACT_COUNT_ONE_CLICK_READ_ONLY=PASS');

// Overlay: diagnostic stays unmounted until opened; storage audit is button-only.
const overlay = read('src/components/CacheDiagnosticsOverlayImpl.tsx');
assert.match(overlay, /\{manualRecentToolOpen \? \([\s\S]{0,400}<RecentSongsExactCountDiagnostic \/>/);
assert.match(overlay, /useState\(false\);\n\s*const panelRef/);
assert.match(overlay, /onClick=\{\(\) => \{ void inspectStorage504\(\); \}\}/);
assert.equal((overlay.match(/inspectBrowserStorageCapacity504\(/g) || []).length, 1, 'audit only from button handler');

const audit = read('src/lib/browserStorageCapacityAudit504.ts');
assert.doesNotMatch(audit, /\b(fetch|XMLHttpRequest|sendBeacon|setItem|removeItem|clear|persist)\s*\(/,
  'storage audit must not touch network or mutate storage');
assert.doesNotMatch(audit, /from ['"]firebase/);
console.log('C1_STORAGE_AUDIT_MANUAL_LOCAL_ONLY=PASS');
