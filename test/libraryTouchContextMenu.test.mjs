import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const page = readFileSync(new URL('../src/pages/SunoLibraryPage.tsx', import.meta.url), 'utf8');
const start = page.indexOf('  const suppressLibraryTouchContextMenu =');
assert.notEqual(start, -1);
const end = page.indexOf('\n  };', start);
assert.notEqual(end, -1);
const js = ts.transpileModule(page.slice(start, end + 5) + '\nresult = suppressLibraryTouchContextMenu;', {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

function invoke(nativeEvent, { recentTouch = false, entered = true, pending = false } = {}) {
  const ref = current => ({ current });
  let selectionCount = 0;
  const noop = () => {};
  const ctx = {
    result: null, Date: { now: () => 10000 },
    libraryLastTouchAtRef: ref(recentTouch ? 9900 : 0),
    libraryLongPressTriggeredRef: ref(entered),
    librarySuppressNextCardClickRef: ref(entered),
    libraryLongPressTimerRef: ref(pending ? 1 : null),
    librarySuppressNextCardClickKeyRef: ref(null),
    multiSelectMode: entered,
    enterMultiSelectWith: () => { selectionCount++; },
    clearLibraryLongPressTimer: noop, setActiveMenuState: noop,
    setActivePlaylistItemMenu: noop, setPlaylistItemContextMenuPosition: noop, setBulkMenuState: noop,
  };
  runInNewContext(js, ctx);
  return [ctx.result({ nativeEvent }, { key: 'track' }), selectionCount];
}
test('stale mouse drag guards do not block desktop context menus', () => {
  assert.deepEqual(invoke({ pointerType: 'mouse' }), [false, 0]);
  assert.deepEqual(invoke({}), [false, 0]);
  assert.deepEqual(invoke({ sourceCapabilities: { firesTouchEvents: false } }, { recentTouch: true }), [false, 0]);
});
test('touch contextmenu is suppressed and early long press selects once', () => {
  assert.deepEqual(invoke({ pointerType: 'touch' }), [true, 0]);
  assert.deepEqual(invoke({}, { recentTouch: true }), [true, 0]);
  assert.deepEqual(invoke({ pointerType: 'touch' }, { entered: false, pending: true }), [true, 1]);
});
