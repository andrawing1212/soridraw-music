import test from 'node:test';
import assert from 'node:assert/strict';
import { playbackTarget } from '../src/lib/exploreSunoPlayback.ts';
import { evaluateFeatureAccess, parseFeatureFlagPayload } from '../src/lib/featureAccess.ts';

const id = '00000000-1111-4222-8333-444444444444';
const original = 'https://suno.com/song/' + id;
const frame = 'https://suno.com/embed/' + id;
const short = 'https://suno.com/s/fixture_01';

test('정규 링크는 쿼리와 fragment 없이 공식 플레이어에 전달', () => {
  for (const link of [original, frame, original.replace('suno.', 'www.suno.')]) {
    assert.deepEqual(playbackTarget(link + '/?token=test#fragment'), { original, frame });
  }
});
test('단축 링크는 기존 기본 곡 주소만 사용하고 ID를 추측하지 않음', () => {
  assert.deepEqual(playbackTarget(short, original), { original, frame });
  assert.deepEqual(playbackTarget(short + '?q=x'), { original: short, frame: null });
  assert.equal(playbackTarget(original, original.replace('1111','9999')).frame, frame);
});
test('외부 도메인, 자격 정보, 비정상 경로는 링크와 iframe 모두 차단', () => {
  for (const link of ['http://suno.com/song/' + id, 'https://suno.com.example/song/' + id,
    'https://user@suno.com/song/' + id, 'https://suno.com:123/s/test', 'javascript:alert(1)',
    original + '/extra', short + '/../abc', 'https://suno.com/song/not-an-id', 'https://suno.com/s/%2f']) {
    assert.equal(playbackTarget(link, original), null);
  }
});
test('기본 OFF, 관리자 시험, 공개, 상위 메뉴와 페이지 차단, 전체 복구', () => {
  const key = 'explore.sunoEmbedPlayback';
  const guest = { signedIn: false, uid: null, authReady: true, isAdminVerified: false };
  const admin = { ...guest, uid: 'fixture', signedIn: true, isAdminVerified: true };
  const allowed = (flags, user, parentAllowed = true) => {
    const snapshot = parseFeatureFlagPayload(JSON.stringify({ v: 1, rev: 1, flags }));
    return evaluateFeatureAccess({ key, snapshot, user, parentAllowed }).allowed;
  };
  assert.equal(allowed({}, admin), false);
  assert.equal(allowed({ [key]: 'admin' }, guest), false);
  assert.equal(allowed({ [key]: 'admin' }, admin), true);
  assert.equal(allowed({ [key]: 'public' }, guest), true);
  assert.equal(allowed({ [key]: 'public', 'page.explore': 'off' }, admin), false);
  assert.equal(allowed({ [key]: 'public' }, guest, false), false);
  assert.equal(allowed({ [key]: 'off' }, admin), false);
});
