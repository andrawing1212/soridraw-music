import assert from 'node:assert/strict';
import {
  appendGuestItemsById,
  getIdentityScopedDeviceKey,
  isGuestAccessiblePath,
  isLeavingSignedInIdentity,
} from '../src/lib/guestAccess';
import { resolveLyricDraftOnAccountChange, writeLyricDirectDraft } from '../src/lib/lyricDirectDraft';

for (const path of ['/', '/explore', '/studio', '/studio?view=library', '/history', '/suno-library', '/support', '/support?tab=inquiry']) {
  assert.equal(isGuestAccessiblePath(path), true, path);
}
for (const path of ['/my-page', '/lab', '/suno-api-settings', '/admin/users']) {
  assert.equal(isGuestAccessiblePath(path), false, path);
}

assert.equal(isLeavingSignedInIdentity(undefined, null), false, '첫 비로그인 판정');
assert.equal(isLeavingSignedInIdentity(null, 'a'), false, '비로그인 → 로그인은 초안 유지');
assert.equal(isLeavingSignedInIdentity('a', null), true, '로그아웃');
assert.equal(isLeavingSignedInIdentity('a', 'b'), true, '계정 전환');
assert.equal(isLeavingSignedInIdentity('a', 'a'), false);

assert.equal(getIdentityScopedDeviceKey('k', null), 'k_guest');
assert.equal(getIdentityScopedDeviceKey('k', 'a'), 'k');
assert.deepEqual(
  appendGuestItemsById([{ id: '1', v: 'account' }], [{ id: '1', v: 'guest' }, { id: '2', v: 'guest' }]),
  [{ id: '1', v: 'account' }, { id: '2', v: 'guest' }],
);

const store = new Map<string, string>();
const storage = {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => { store.set(key, value); },
  removeItem: (key: string) => { store.delete(key); },
};
writeLyricDirectDraft('b', 'B의 초안', storage);
assert.equal(resolveLyricDraftOnAccountChange({ previousUid: null, nextUid: 'a', currentDraft: '비로그인 초안', storage }), null, '비로그인 초안 유지');
assert.equal(resolveLyricDraftOnAccountChange({ previousUid: 'a', nextUid: null, currentDraft: 'A의 초안', storage })?.draft, '', '로그아웃 후 비움');
assert.equal(resolveLyricDraftOnAccountChange({ previousUid: 'a', nextUid: 'b', currentDraft: 'A의 초안', storage })?.draft, 'B의 초안', '계정 전환 혼입 없음');

console.log('SORIDRAW_1603_GUEST_ACCESS=PASS');
