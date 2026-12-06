import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const page = readFileSync(new URL('../src/pages/SunoLibraryPage.tsx', import.meta.url), 'utf8');
const source = ts.createSourceFile('SunoLibraryPage.tsx', page, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);

function loadHandler(name, bindings) {
  let initializer;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(source) === name) {
      initializer = node.initializer;
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(initializer, name);
  const { outputText } = ts.transpileModule(`return (${initializer.getText(source)});`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  });
  return new Function(...Object.keys(bindings), outputText)(...Object.values(bindings));
}

const destinations = [{ id: 'folder-a' }, { id: 'folder-b' }];
const track = { group: { shareId: 'public-track' }, item: {}, audioUrl: 'https://example.test/track', idx: 0 };

test('one public visibility check serves both folders, and a duplicate is not a failure', async () => {
  const written = [];
  let visibilityChecks = 0;
  const save = loadHandler('handleSavePlaylist', {
    user: { uid: 'owner' },
    getPlaylistSaveIsShared: () => true,
    ensureSharedItemIsPublic: async () => { visibilityChecks += 1; return true; },
    resolveCreatorSnapshot: () => ({}),
    resolveSunoAppliedKeywords: () => null,
    getTitle: () => 'Track',
    getImageUrl: () => null,
    getDuration: () => null,
    addPlaylistItem: async (uid, id, item) => {
      assert.equal(uid, 'owner');
      assert.equal(item.sourceId, 'public-track');
      written.push(id);
      if (id === 'folder-b') throw new Error('DUPLICATE');
    },
  });

  assert.deepEqual(await save(track.group, track.item, track.audioUrl, track.idx, destinations), {
    saved: 1,
    failedIds: [],
  });
  assert.deepEqual(written, ['folder-a', 'folder-b']);
  assert.equal(visibilityChecks, 1);
});

test('repeated confirmation is ignored and a partial failure keeps only failed folders selected', async () => {
  const writes = [];
  const selection = [];
  const busy = [];
  let dismissals = 0;
  const save = loadHandler('savePlaylistPickerTargets', {
    playlistSavePicker: { playlists: destinations, targets: [track] },
    playlistSaveTargetIds: ['folder-a', 'folder-b'],
    playlistSaveBusyRef: { current: false },
    setPlaylistSaveBusy: (value) => busy.push(value),
    setPlaylistSaveTargetIds: (ids) => selection.push(ids),
    handleSavePlaylist: async (_group, _item, _url, _idx, folders) => {
      writes.push(folders.map(({ id }) => id));
      return { saved: 1, failedIds: ['folder-b'] };
    },
    dismissPlaylistSavePicker: () => { dismissals += 1; },
    showToast: () => {},
  });

  await Promise.all([save(), save()]);
  assert.deepEqual(writes, [['folder-a', 'folder-b']]);
  assert.deepEqual(selection, [['folder-b']]);
  assert.deepEqual(busy, [true, false]);
  assert.equal(dismissals, 0);
});

test('creating a folder selects the destination and leaves the song write for confirmation', async () => {
  let nextPicker;
  let nextIds = ['folder-a'];
  const create = loadHandler('commitCreateAndSavePlaylist', {
    user: { uid: 'owner' },
    playlistSavePicker: { isShared: false, targets: [track], playlists: destinations },
    playlistSaveBusyRef: { current: false },
    playlistSaveCreateTitle: 'New folder',
    createPlaylist: async () => 'folder-new',
    setPlaylistSaveBusy: () => {},
    setPlaylistSavePicker: (value) => { nextPicker = value; },
    setPlaylistSaveTargetIds: (patch) => { nextIds = patch(nextIds); },
    setPlaylistSaveCreateTitle: () => {},
    showToast: assert.fail,
  });

  await create();
  assert.deepEqual(nextPicker.targets, [track]);
  assert.equal(nextPicker.playlists.at(-1).title, 'New folder');
  assert.deepEqual(nextIds, ['folder-a', 'folder-new']);
});
