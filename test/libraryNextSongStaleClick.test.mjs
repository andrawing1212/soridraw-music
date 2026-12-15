import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/pages/SunoLibraryPage.tsx', import.meta.url), 'utf8');
const start = source.indexOf('  const handleApplyNext = async (group: any, item: any) => {');
const end = source.indexOf('  const getPlaylistSaveIsShared', start);
assert.ok(start >= 0 && end > start);
const { outputText } = ts.transpileModule(source.slice(start, end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } });
function fixture({ signedIn = true, shared = false } = {}) {
  const account = { uid: 'A' };
  const auth = { currentUser: signedIn ? account : null };
  const libraryNextSongClickRef = { current: 0 };
  const reads = [], timers = [], staged = [], probes = [], routes = [], toasts = [];
  const cache = new Map();
  const deps = {
    user: auth.currentUser, auth, libraryNextSongClickRef, isSharedView: shared,
    resolveSunoAppliedKeywords: (item, group) => item?.appliedKeywords || group?.appliedKeywords,
    resolveMusicNoteNextSongRecipe: (song) => song.appliedKeywords || {},
    mergeMusicNoteNextSongClickRecipe455: (song, original) => original.appliedKeywords,
    db: {}, doc: (_db, ...parts) => parts,
    getDocFromServer: (path) => new Promise((resolve, reject) => reads.push({ path, resolve, reject })),
    libraryAppliedKeywordsSessionCache: cache,
    showToast: (message) => toasts.push(message),
    stageNextSongKeywords: (value) => staged.push(JSON.parse(value)),
    stageNextSongOriginalProbeSelection: (value) => probes.push(value),
    setTimeout: (callback, ms) => { assert.equal(ms, 700); timers.push(callback); },
    resolveNextSongApplyRoute: () => '/studio?view=library&applyPending=1',
    navigate: (route) => routes.push(route),
    console: { warn() {} }
  };
  const apply = new Function(...Object.keys(deps), outputText + '\nreturn handleApplyNext;')(...Object.values(deps));
  const click = (id, recipe = {}) => apply({ id, appliedKeywords: recipe }, { id, appliedKeywords: recipe });
  const ok = (index, id) => reads[index].resolve({ exists: () => true, data: () => ({ ownerUid: 'A', appliedKeywords: { id } }) });
  const fire = () => { while (timers.length) timers.shift()(); };
  return { auth, account, libraryNextSongClickRef, reads, timers, staged, probes, routes, toasts, cache, click, ok, fire };
}
test('normal exact read and delayed handoff retain route and probe', async () => {
  const f = fixture(); const p = f.click('one'); f.ok(0, 'one'); await p;
  assert.equal(f.reads.length, 1); assert.deepEqual(f.staged, []); f.fire();
  assert.deepEqual(f.staged, [{ id: 'one' }]); assert.equal(f.probes[0].trackId, 'one'); assert.equal(f.routes.length, 1);
});
test('out-of-order lookups only apply the latest explicit click', async () => {
  const f = fixture(); const a = f.click('old'); const b = f.click('new');
  f.ok(1, 'new'); await b; f.ok(0, 'old'); await a; f.fire();
  assert.deepEqual(f.staged, [{ id: 'new' }]); assert.equal(f.routes.length, 1); assert.equal(f.cache.has('A:old'), false);
});
test('prior timer is cancelled logically when a second click is pending', async () => {
  const f = fixture(); const a = f.click('old'); f.ok(0, 'old'); await a;
  const b = f.click('new'); f.fire(); assert.deepEqual(f.staged, []); assert.equal(f.routes.length, 0);
  f.ok(1, 'new'); await b; f.fire(); assert.deepEqual(f.staged, [{ id: 'new' }]);
});
test('account change during read blocks cache, recipe and navigation', async () => {
  const f = fixture(); const p = f.click('one'); f.auth.currentUser = { uid: 'B' }; f.ok(0, 'one'); await p; f.fire();
  assert.equal(f.cache.size, 0); assert.deepEqual(f.staged, []); assert.deepEqual(f.routes, []);
});
test('logout during toast delay blocks handoff and navigation', async () => {
  const f = fixture(); const p = f.click('one'); f.ok(0, 'one'); await p; f.auth.currentUser = null; f.fire();
  assert.deepEqual(f.staged, []); assert.deepEqual(f.probes, []); assert.deepEqual(f.routes, []);
});
test('stale transient failure does not issue another read', async () => {
  const f = fixture(); const p = f.click('old'); f.auth.currentUser = null; f.reads[0].reject({ code: 'unavailable' }); await p;
  assert.equal(f.reads.length, 1); assert.deepEqual(f.staged, []);
});
test('normal transient retry remains bounded to the original document', async () => {
  const f = fixture(); const p = f.click('one'); f.reads[0].reject({ code: 'unavailable' }); await Promise.resolve();
  assert.equal(f.reads.length, 2); assert.deepEqual(f.reads[0].path, f.reads[1].path);
  f.ok(1, 'one'); await p; f.fire(); assert.deepEqual(f.staged, [{ id: 'one' }]);
});
test('guest shared source retains no-read handoff', async () => {
  const f = fixture({ signedIn: false, shared: true }); await f.click('public', { id: 'public' }); f.fire();
  assert.equal(f.reads.length, 0); assert.deepEqual(f.staged, [{ id: 'public' }]); assert.equal(f.probes[0].uid, '');
});
test('unmount sequence invalidates pending handoff', async () => {
  assert.ok(source.includes('useLayoutEffect(() => () => { libraryNextSongClickRef.current += 1; }, []);'));
  const f = fixture(); const p = f.click('one'); f.ok(0, 'one'); await p;
  f.libraryNextSongClickRef.current++; f.fire(); assert.deepEqual(f.staged, []); assert.deepEqual(f.routes, []);
});
test('stale React user at click cannot read a different account', async () => {
  const f = fixture(); f.auth.currentUser = { uid: 'B' }; await f.click('old', { id: 'old' }); f.fire();
  assert.equal(f.reads.length, 0); assert.deepEqual(f.staged, []);
});
