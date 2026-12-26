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
  buildFeatureTree,
  canSelectState,
  diffFeatureFlagDraft,
  FEATURE_DISPLAY,
  getFeatureAudience,
  getFeatureLocation,
  getRestoreUi,
  getUnknownRemoteKeys,
  getUnverifiedNote,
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
  // 'admin' 선공개는 호환 확인된 새 버전만 고를 수 있다.
  const verified = { 'studio.editor': { name: '편집기', legacyVerified: true } };
  const preview = buildFeatureFlagPublishPreview(snapshot, { 'studio.editor': 'admin' }, registry, verified);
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
    const { selected, enabled } = getVersionChoiceUi({ state, canChoose, choice, legacyVerified: true });
    return [selected, enabled];
  };
  assert.deepEqual(ui('off', true, 'new'), ['legacy', false]);
  assert.deepEqual(ui('admin', true, undefined), ['legacy', true]);
  assert.deepEqual(ui('admin', true, 'new'), ['new', true]);
  assert.deepEqual(ui('admin', false, 'new'), ['legacy', false]);
  for (const state of ['member', 'public']) {
    assert.deepEqual(ui(state, true, 'legacy'), ['new', false]);
    assert.match(getVersionChoiceUi({ state, canChoose: true, choice: 'legacy', legacyVerified: true }).note, /^공개 이후에는 전원 신규 버전/);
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
      const { selected } = getVersionChoiceUi({ state, canChoose: true, choice, legacyVerified: true });
      assert.equal(result.usesNewVersion, selected === 'new', `${state}/${choice}`);
    }
  }
});

test('서버 호출 0: 패널·헬퍼는 Firebase·네트워크를 가져오지 않는다', () => {
  for (const file of [
    'src/lib/featureFlagAdmin.ts',
    'src/components/admin/FeatureFlagPanel.tsx',
    'src/components/admin/featureFlag/shared.tsx',
    'src/components/admin/featureFlag/UpdateTab.tsx',
    'src/components/admin/featureFlag/ReleaseTab.tsx',
  ]) {
    const source = readFileSync(path.join(root, file), 'utf8');
    const imports = [...source.matchAll(/from '([^']+)'/g)].map((match) => match[1]);
    assert.deepEqual(imports.filter((name) => /firebase|firestore|remote-config|versionSignal/i.test(name)), [], file);
    assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|sendBeacon|httpsCallable|WebSocket|setInterval/, file);
  }
});

test('등록된 모든 항목에 관리자 화면 이름이 있다(등록 누락 방지)', () => {
  assert.deepEqual(FEATURE_DEFINITIONS.filter((item) => !FEATURE_DISPLAY[item.key]).map((item) => item.key), []);
});

test('목록 구성: 페이지 → 개별 기능, 소속 없는 항목도 빠뜨리지 않음, 코드에 없는 수신 키는 분리', () => {
  const list = [...registry, feature('studio.tool.sub', 'studio.tool'), feature('lost.tool', 'page.none')];
  const { pages, orphans } = buildFeatureTree(buildFeatureFlagRows(snapshot, list));
  assert.deepEqual(pages.map((node) => [node.row.definition.key, node.children.map((child) => child.row.definition.key)]),
    [['page.studio', ['studio.tool', 'studio.editor']]]);
  assert.equal(pages[0].children[0].children[0].row.definition.key, 'studio.tool.sub');
  assert.deepEqual(orphans.map((row) => row.definition.key), ['lost.tool']);
  assert.equal(getFeatureLocation(list[3], list), '스튜디오 › 이름 미등록 항목 (tool)');
  assert.deepEqual(getUnknownRemoteKeys(snapshot, list), ['future.key']);
});

test('부모·상단 메뉴 AND: 실제 대상과 차단 이유', () => {
  const tool = registry[1];
  const of = (states, menuModes) => getFeatureAudience({ definition: tool, states, menuModes, registry });
  assert.deepEqual(of({ 'studio.tool': 'public' }), { audience: 'public', blockedBy: null });
  assert.deepEqual(of({ 'studio.tool': 'public', 'page.studio': 'off' }), { audience: 'off', blockedBy: "상위 '스튜디오' 비공개" });
  assert.deepEqual(of({ 'studio.tool': 'public', 'page.studio': 'member' }), { audience: 'member', blockedBy: "상위 '스튜디오' 회원 공개" });
  assert.deepEqual(of({ 'studio.tool': 'member' }, { 'page.studio': 'hidden' }), { audience: 'admin', blockedBy: "상단 메뉴 '스튜디오' 숨김" });
  assert.deepEqual(of({ 'studio.tool': 'off' }, { 'page.studio': 'admin' }), { audience: 'off', blockedBy: null });
});

test('일반/관리자 · 기존/신규 · 미등록 · 부모 차단 판정', () => {
  const general = { signedIn: true, authReady: true, isAdminVerified: false, uid: 'u' };
  const admin = { ...general, isAdminVerified: true, uid: 'a' };
  const run = (key, user, flags, versionChoices) => evaluateFeatureAccess({
    key, user, registry, versionChoices, parentAllowed: true, snapshot: { v: 1, rev: 1, flags },
  });
  assert.equal(run('studio.tool', general, { 'studio.tool': 'admin' }).allowed, false);
  assert.equal(run('studio.tool', admin, { 'studio.tool': 'admin' }).allowed, true);
  assert.equal(run('studio.editor', general, { 'studio.editor': 'admin' }, { 'studio.editor': 'new' }).usesNewVersion, false);
  assert.equal(run('studio.editor', admin, { 'studio.editor': 'admin' }, { 'studio.editor': 'new' }).usesNewVersion, true);
  assert.equal(run('studio.none', admin, {}).allowed, false);
  assert.equal(run('studio.tool', admin, { 'studio.tool': 'public', 'page.studio': 'off' }).allowed, false);
});

test('복구·공개 내리기: 호환 확인된 새 버전만, 새 기능은 복구 없음', () => {
  const [, tool, editor] = registry;
  assert.equal(getRestoreUi(tool, true).supported, false);
  assert.equal(getRestoreUi(editor, false).supported, false);
  assert.equal(getRestoreUi(editor, true).supported, true);
  const can = (definition, current, next, legacyVerified = false) => canSelectState({ definition, current, next, legacyVerified });
  assert.equal(can(editor, 'public', 'off'), false);
  assert.equal(can(editor, 'member', 'admin'), false);
  assert.equal(can(editor, 'member', 'public'), true);
  assert.equal(can(editor, 'public', 'member'), false);
  assert.equal(can(editor, 'public', 'member', true), true);
  assert.equal(can(editor, 'off', 'admin'), false);
  assert.equal(can(editor, 'off', 'admin', true), true);
  assert.equal(can(editor, 'off', 'member'), true);
  assert.equal(can(editor, 'admin', 'off'), true);
  assert.ok(getUnverifiedNote(editor, false));
  assert.equal(getUnverifiedNote(editor, true), null);
  assert.equal(getUnverifiedNote(tool, false), null);
  assert.equal(can(editor, 'public', 'off', true), true);
  assert.equal(can(tool, 'public', 'off'), true);
  const { enabled } = getVersionChoiceUi({ state: 'admin', canChoose: true, choice: undefined, legacyVerified: false });
  assert.equal(enabled, false);
});
