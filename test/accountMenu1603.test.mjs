// #1603 프로필 펼침 메뉴 공통 정의: 항목·순서·권한별 표시. 실행: npx tsx --test test/accountMenu1603.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ACCOUNT_SUPPORT_ENTRY, getAccountMenuEntries } from '../src/components/account/accountMenu.ts';
import { isGuestAccessiblePath } from '../src/lib/guestAccess.ts';

const access = { signedIn: true, isAdmin: false, canMyPage: true, canExplore: true };
const items = (overrides = {}) => getAccountMenuEntries({ ...access, ...overrides }).filter((id) => id !== 'divider');

test('일반·관리자·비로그인 항목과 순서', () => {
  assert.deepEqual(items(), ['my-page', 'my-muse', 'settings', 'design-mode', 'support', 'logout']);
  assert.deepEqual(items({ isAdmin: true }), ['admin', 'my-page', 'my-muse', 'settings', 'design-mode', 'support', 'logout']);
  assert.deepEqual(items({ signedIn: false, isAdmin: true }), ['design-mode', 'support']);
});

test('기존 접근 권한 유지', () => {
  assert.deepEqual(items({ canExplore: false }), ['my-page', 'settings', 'design-mode', 'support', 'logout']);
  assert.deepEqual(items({ canMyPage: false }), ['design-mode', 'support', 'logout']);
});

test('구분선은 맨 앞·연속으로 나오지 않는다', () => {
  for (const signedIn of [true, false]) for (const canMyPage of [true, false]) {
    const list = getAccountMenuEntries({ ...access, signedIn, canMyPage });
    assert.notEqual(list[0], 'divider');
    list.forEach((id, i) => assert.ok(!(id === 'divider' && list[i + 1] === 'divider')));
  }
});

test('세 위치가 같은 컴포넌트를 쓰고 항목을 직접 그리지 않는다', () => {
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  const rail = fs.readFileSync('src/components/studio/StudioLeftRail.tsx', 'utf8');
  assert.equal(app.split('<AccountMenuItems').length - 1, 2);
  assert.equal(rail.split('<AccountMenuItems').length - 1, 1);
  for (const source of [app, rail]) assert.doesNotMatch(source, /soridraw-account-menu-(row|mode|logout)/);
});

test('고객지원 메뉴는 비로그인도 볼 수 있는 /support 로 이동한다', () => {
  assert.equal(ACCOUNT_SUPPORT_ENTRY.path, '/support');
  assert.equal(isGuestAccessiblePath(ACCOUNT_SUPPORT_ENTRY.path), true);
  const menu = fs.readFileSync('src/components/account/AccountMenuItems.tsx', 'utf8');
  assert.match(menu, /navigate\(ACCOUNT_SUPPORT_ENTRY\.path\)/);
  assert.doesNotMatch(menu, /준비중|아직 열리지/);
  assert.match(fs.readFileSync('src/App.tsx', 'utf8'), /path=\{ACCOUNT_SUPPORT_ENTRY\.path\}/);
});
