// #1603 사진 동기화: 저장 직후 마이뮤즈 first-view 캐시가 새 아바타를 가지면, 캐시 HIT 렌더와 ExplorePage의 Auth photoURL 재동기화가 옛 사진으로 되돌리지 않는다(모의 재현).
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const out = await build({ entryPoints: ['src/services/exploreProfileAvatarPatch.ts'], bundle: true, write: false, format: 'esm', platform: 'node' });
const { applyOwnerAvatarToFirstView } = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);

const OLD = 'https://api/v1/profile-media/u1/avatar?v=1';
const NEW = 'https://api/v1/profile-media/u1/avatar?v=2';
const cache = () => ({ profile: { uid: 'u1', nickname: 'n', avatarUrl: OLD, handle: 'h' }, tracks: [{ id: 't1', ownerUid: 'u1', ownerAvatarUrl: OLD }, { id: 't2', ownerAvatarUrl: OLD }, { id: 't3', ownerUid: 'other', ownerAvatarUrl: 'x' }, { id: 't4' }] });

test('모의 재현: 패치 전 캐시 HIT은 옛 아바타를 돌려주고 그 값으로 Auth를 되돌린다', () => {
  const c = cache();
  let authPhoto = NEW; // 저장 직후 마이페이지가 Auth photoURL을 새 값으로 올림
  authPhoto = c.profile.avatarUrl; // ExplorePage 캐시 HIT 후 syncSoridrawProfileAvatarAuthority(user, profile.avatarUrl)
  assert.equal(authPhoto, OLD);
});

test('패치 후 캐시 HIT은 새 아바타 → Auth가 유지됨, 본인 곡 owner 아바타도 갱신, 타인 곡·무관 필드 불변', () => {
  const c = cache();
  const n = applyOwnerAvatarToFirstView(c, 'u1', NEW);
  assert.equal(n.profile.avatarUrl, NEW);
  assert.equal(n.profile.nickname, 'n');
  assert.equal(n.profile.handle, 'h');
  assert.equal(n.tracks[0].ownerAvatarUrl, NEW);
  assert.equal(n.tracks[1].ownerAvatarUrl, NEW);
  assert.equal(n.tracks[2].ownerAvatarUrl, 'x');
  assert.deepEqual(n.tracks[3], { id: 't4' });
  assert.equal(c.profile.avatarUrl, OLD); // 입력 불변
});

test('다른 uid·빈 URL이면 캐시를 바꾸지 않는다(동일 객체 반환)', () => {
  const c = cache();
  assert.equal(applyOwnerAvatarToFirstView(c, 'u2', NEW), c);
  assert.equal(applyOwnerAvatarToFirstView(c, 'u1', '  '), c);
});
