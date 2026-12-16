import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/pages/ExplorePage.tsx', import.meta.url), 'utf8');
const start = source.indexOf('  const openExplorePublicationSettings = (track: ExploreTrack) => {');
const end = source.indexOf('  const toggleExplorePublicationSetting', start);
assert.ok(start >= 0 && end > start);
const { outputText } = ts.transpileModule(source.slice(start, end), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
});
function fixture() {
  const user = { uid: 'A' }, auth = { currentUser: user };
  const publicationSettingsOpenRef = { current: 0 };
  const reads = [], opened = [], local = new Map();
  const deps = {
    user, auth, publicationSettingsOpenRef, publicationSettingsBusy: false,
    setPublicationPrivateConfirm() {}, closeMoreSheet() {},
    safeText: (v) => typeof v === 'string' ? v : '',
    readExplorePublicationSourceFromLocal: (_uid, id) => local.get(id) || null,
    getExplorePublicationSunoLinks: () => [],
    resolveExplorePublicationMainIndex: () => 0,
    setPublicationSettings: (value) => opened.push(value),
    db: {}, doc: (_db, ...parts) => parts,
    getDoc: (path) => new Promise((resolve, reject) => reads.push({ path, resolve, reject })),
    console: { warn() {} },
  };
  const open = new Function(...Object.keys(deps), outputText + '\nreturn openExplorePublicationSettings;')(...Object.values(deps));
  const click = (id, ownerUid = 'A', sourceType = 'music_note') => open({ id, ownerUid, sourceType, sourceId: id });
  const resolve = (index, id, uid = 'A') => reads[index].resolve({ exists: () => true, id, data: () => ({ uid, title: id }) });
  return { auth, publicationSettingsOpenRef, reads, opened, local, click, resolve };
}
const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
test('normal exact source keeps the existing modal payload and one read', async () => {
  const f = fixture(); f.click('one'); f.resolve(0, 'one'); await flush();
  assert.deepEqual(f.reads[0].path, ['favorites', 'one']);
  assert.equal(f.reads.length, 1);
  assert.equal(f.opened[0].track.id, 'one');
  assert.equal(f.opened[0].sourceSong.id, 'one');
  assert.equal(f.opened[0].sourceId, 'one');
});
test('older lookup resolving after newer cannot reopen the wrong track', async () => {
  const f = fixture(); f.click('old'); f.click('new');
  f.resolve(1, 'new'); await flush(); f.resolve(0, 'old'); await flush();
  assert.deepEqual(f.opened.map(x => x.track.id), ['new']);
});
test('older lookup resolving while latest lookup is pending is ignored', async () => {
  const f = fixture(); f.click('old'); f.click('new');
  f.resolve(0, 'old'); await flush(); assert.deepEqual(f.opened, []);
  f.resolve(1, 'new'); await flush(); assert.deepEqual(f.opened.map(x => x.track.id), ['new']);
});
test('local hit supersedes old remote lookup without another read', async () => {
  const f = fixture(); f.click('old'); f.local.set('new', { id: 'new' }); f.click('new');
  f.resolve(0, 'old'); await flush();
  assert.equal(f.reads.length, 1);
  assert.deepEqual(f.opened.map(x => x.track.id), ['new']);
});
test('stale read failure cannot show fallback; current failure still can', async () => {
  const f = fixture(); f.click('old'); f.click('new');
  f.reads[0].reject(Error('unavailable')); await flush(); assert.deepEqual(f.opened, []);
  f.reads[1].reject(Error('unavailable')); await flush();
  assert.equal(f.opened[0].track.id, 'new');
  assert.equal(f.opened[0].sourceSong, null);
  assert.equal(f.reads.length, 2);
});
test('account change during lookup and stale account at click cannot publish modal', async () => {
  const f = fixture(); f.click('old'); f.auth.currentUser = { uid: 'B' };
  f.resolve(0, 'old'); await flush(); f.click('stale'); await flush();
  assert.deepEqual(f.opened, []); assert.equal(f.reads.length, 1);
});
test('profile/account cleanup, unmount and modal close invalidate pending lookup', async () => {
  assert.ok(source.includes('useLayoutEffect(() => () => { publicationSettingsOpenRef.current += 1; }, [user?.uid, profileUid]);'));
  assert.ok(source.includes('publicationSettingsOpenRef.current += 1;\n        setPublicationSettings(null);'));
  const f = fixture(); f.click('old'); f.publicationSettingsOpenRef.current += 1;
  f.resolve(0, 'old'); await flush(); assert.deepEqual(f.opened, []);
});
test('non-owner cannot read; non-note local public settings remain no-read', () => {
  const f = fixture(); f.click('other', 'B'); f.click('public', 'A', 'library');
  assert.equal(f.reads.length, 0); assert.deepEqual(f.opened.map(x => x.track.id), ['public']);
});
