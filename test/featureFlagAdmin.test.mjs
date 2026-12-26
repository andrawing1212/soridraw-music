// #1603 Feature Flag PR4: 관리자 화면 규칙. 실행: npx tsx --test test/featureFlagAdmin.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { FEATURE_DEFINITIONS, feature, page, version } from '../src/constants/featureRegistry.ts';
import { evaluateFeatureAccess, parseFeatureFlagPayload } from '../src/lib/featureAccess.ts';
import {
  buildFeatureFlagPublishPreview,
  buildFeatureFlagRows,
  diffFeatureFlagDraft,
  getVersionChoiceUi,
} from '../src/lib/featureFlagAdmin.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const registry = [page('page.studio'), feature('studio.tool', 'page.studio'), version('studio.editor', 'page.studio')];
const snapshot = parseFeatureFlagPayload({ v: 1, rev: 7, flags: { 'studio.tool': 'admin', 'future.key': 'public' } }, registry);

test('목록: 등록부 키만, 수신값·코드 기본값·현재 상태', () => {
  assert.deepEqual(
    buildFeatureFlagRows(snapshot, registry).map((row) => [row.definition.key, row.received, row.current]),
    [['page.studio', null, 'public'], ['studio.tool', 'admin', 'admin'], ['studio.editor', null, 'off']],
  );
  assert.equal(buildFeatureFlagRows(null).length, FEATURE_DEFINITIONS.length);
});

test('diff: 현재와 다른 등록 키만', () => {
  assert.deepEqual(
    diffFeatureFlagDraft(snapshot, {
      'page.studio': 'public', 'studio.tool': 'member', 'studio.editor': 'admin', 'nope.key': 'public',
    }, registry),
    [{ key: 'studio.tool', from: 'admin', to: 'member' }, { key: 'studio.editor', from: 'off', to: 'admin' }],
  );
});

test('복사 문자열: rev+1, 기존·모르는 키 보존, 고르지 않은 기본값 제외, 검증 통과', () => {
  const preview = buildFeatureFlagPublishPreview(snapshot, { 'studio.editor': 'admin' }, registry);
  assert.equal(preview.json, '{"v":1,"rev":8,"flags":{"studio.tool":"admin","future.key":"public","studio.editor":"admin"}}');
  assert.equal(preview.error, null);
  assert.equal(parseFeatureFlagPayload(preview.json, registry).rev, 8);
});

test('수신값 없음은 rev 1, 변경 없음은 문자열 없음', () => {
  assert.equal(
    buildFeatureFlagPublishPreview(null, { 'page.studio': 'off' }, registry).json,
    '{"v":1,"rev":1,"flags":{"page.studio":"off"}}',
  );
  assert.deepEqual(buildFeatureFlagPublishPreview(snapshot, { 'studio.tool': 'admin' }, registry), {
    changes: [], json: null, error: null,
  });
});

test('잘못된 상태·rev 는 복사 문자열을 만들지 않는다', () => {
  for (const [base, draft] of [
    [snapshot, { 'studio.tool': 'everyone' }],
    [{ v: 1, rev: Number.MAX_SAFE_INTEGER, flags: {} }, { 'studio.tool': 'admin' }],
  ]) {
    const preview = buildFeatureFlagPublishPreview(base, draft, registry);
    assert.equal(preview.json, null);
    assert.ok(preview.error);
  }
});

test('버전 선택 UI: off 기존 고정, admin 확인 관리자만 선택, 공개 후 신규 고정', () => {
  const ui = (state, canChoose, choice) => {
    const { selected, enabled } = getVersionChoiceUi({ state, canChoose, choice });
    return [selected, enabled];
  };
  assert.deepEqual(ui('off', true, 'new'), ['legacy', false]);
  assert.deepEqual(ui('admin', true, undefined), ['legacy', true]);
  assert.deepEqual(ui('admin', true, 'new'), ['new', true]);
  assert.deepEqual(ui('admin', false, 'new'), ['legacy', false]);
  for (const state of ['member', 'public']) {
    assert.deepEqual(ui(state, true, 'legacy'), ['new', false]);
    assert.match(getVersionChoiceUi({ state, canChoose: true, choice: 'legacy' }).note, /^공개 이후에는 전원 신규 버전/);
  }
});

test('버전 선택 UI 는 확인된 관리자의 실제 판정과 같다', () => {
  const user = { signedIn: true, authReady: true, isAdminVerified: true, uid: 'a' };
  for (const state of ['off', 'admin', 'member', 'public']) {
    for (const choice of [undefined, 'new', 'legacy']) {
      const result = evaluateFeatureAccess({
        key: 'studio.editor', registry, user, parentAllowed: true,
        snapshot: { v: 1, rev: 1, flags: { 'studio.editor': state } },
        versionChoices: choice ? { 'studio.editor': choice } : {},
      });
      const { selected } = getVersionChoiceUi({ state, canChoose: true, choice });
      assert.equal(result.usesNewVersion, selected === 'new', `${state}/${choice}`);
    }
  }
});

test('서버 호출 0: 패널·헬퍼는 Firebase·네트워크를 가져오지 않는다', () => {
  for (const file of ['src/lib/featureFlagAdmin.ts', 'src/components/admin/FeatureFlagPanel.tsx']) {
    const source = readFileSync(path.join(root, file), 'utf8');
    const imports = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1]);
    assert.deepEqual(imports.filter((name) => /firebase|firestore|remote-config|versionSignal/i.test(name)), [], file);
    assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|sendBeacon|httpsCallable|WebSocket|setInterval/, file);
  }
});
