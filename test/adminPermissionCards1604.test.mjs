// #1604 관리자 권한 카드 표시 분리·마스터 전용 패널 이동. 실행: npx tsx --test test/adminPermissionCards1604.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  ADMIN_PERMISSION_CARDS,
  ADMIN_PERMISSION_DEFINITIONS,
  EMPTY_ADMIN_PERMISSIONS,
  FULL_ADMIN_PERMISSIONS,
  getFirstAccessibleAdminPath,
  hasAdminPermission,
  normalizeAdminPermissions,
} from '../src/constants/adminPermissions.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const admin = (adminPermissions) => ({ role: 'admin', staffRole: 'admin', adminPermissions });

test('표시 목록만 Suno API 를 숨기고, 정규화·진입 판정 목록은 그대로다', () => {
  assert.deepEqual(ADMIN_PERMISSION_CARDS.map((card) => card.key), ['userManagement', 'appSettings', 'geminiAudit']);
  assert.deepEqual(
    ADMIN_PERMISSION_DEFINITIONS.map((item) => item.key),
    ['userManagement', 'sunoApiManagement', 'appSettings', 'geminiAudit'],
  );
});

test('권한 매트릭스: 숨김 권한만·부분·없음·기존 관리자·마스터', () => {
  const sunoOnly = normalizeAdminPermissions(admin({ sunoApiManagement: true }));
  assert.deepEqual(sunoOnly, { ...EMPTY_ADMIN_PERMISSIONS, sunoApiManagement: true });
  assert.equal(getFirstAccessibleAdminPath('admin', sunoOnly), '/admin/suno-api');

  const partial = admin({ appSettings: true });
  assert.equal(hasAdminPermission(partial, 'appSettings'), true);
  assert.equal(hasAdminPermission(partial, 'userManagement'), false);
  assert.equal(getFirstAccessibleAdminPath('admin', normalizeAdminPermissions(partial)), '/admin/app-settings');

  assert.equal(getFirstAccessibleAdminPath('admin', normalizeAdminPermissions(admin({}))), '/');
  assert.deepEqual(normalizeAdminPermissions({ role: 'admin' }), FULL_ADMIN_PERMISSIONS);
  assert.deepEqual(normalizeAdminPermissions({ staffRole: 'master' }), FULL_ADMIN_PERMISSIONS);
  assert.equal(getFirstAccessibleAdminPath('master', EMPTY_ADMIN_PERMISSIONS), '/admin/master');
});

test('보이는 카드를 모두 토글해도 저장 값의 숨김 키는 보존된다', () => {
  for (const hidden of [true, false]) {
    const draft = normalizeAdminPermissions(admin({ sunoApiManagement: hidden, appSettings: true }));
    for (const { key } of ADMIN_PERMISSION_CARDS) draft[key] = !draft[key];
    assert.equal(draft.sunoApiManagement, hidden);
  }
});

test('마스터 권한 화면에는 권한 기능만, 두 패널은 앱 설정의 마스터 전용 그룹에만 있다', () => {
  const master = read('src/pages/MasterPermissionsPage.tsx');
  assert.doesNotMatch(master, /Stage416LikeBatchMasterPanel|MasterSplitFramePanel/);
  assert.match(master, /ADMIN_PERMISSION_CARDS\.map/);

  const group = read('src/components/MasterOperationsSettingsGroup.tsx');
  assert.match(group, /if \(!isMaster\) return null;/);
  for (const panel of ['<Stage416LikeBatchMasterPanel />', '<MasterSplitFramePanel />']) {
    assert.equal(group.split(panel).length - 1, 1);
  }
  const settings = read('src/pages/AdminAppSettingsPage.tsx');
  assert.equal(settings.split('<MasterOperationsSettingsGroup />').length - 1, 1);
  assert.match(settings, /\{operationsVisited\.current && <MasterOperationsSettingsGroup \/>\}/);
});

test('앱 설정 하위 세 경로는 모두 appSettings 권한으로 보호된다', () => {
  const app = read('src/App.tsx');
  const layout = read('src/components/AdminPageLayout.tsx');
  for (const route of ['app-settings', 'updates', 'operations']) {
    assert.ok(app.includes(`<Route path="/admin/${route}" element={canAccessAdminPage('appSettings') ?`), route);
    assert.ok(app.includes(`<Route path="/admin/${route}" element={<Navigate to="/" replace />} />`), route);
    assert.match(layout, new RegExp(`path: '/admin/${route}', label: '[^']+', permission: 'appSettings'`));
  }
  assert.doesNotMatch(layout, /label: '업데이트 관리', icon/);
});
