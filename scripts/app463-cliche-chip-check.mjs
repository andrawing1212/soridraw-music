// APP463 개인 클리셰 chip 편집 로직 mock 검사 (서버·저장소·실계정 접근 없음).
// 실행: node scripts/app463-cliche-chip-check.mjs  (node_modules의 esbuild 필요)
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'app463-'));
const out = join(dir, 'mod.mjs');
await build({ entryPoints: ['src/lib/personalClicheEdit.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent' });
const m = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });
const { addClicheTermsFromText: add, describeClicheAddResult: describe, reconcileClicheSnapshot: sync, parsePersonalClicheTerms: parse, samePersonalCliche: same } = m;

let n = 0;
const ok = (name, fn) => { fn(); n += 1; console.log(`PASS ${name}`); };
const D = (h = [], s = []) => ({ hardBanTerms: h, softBanTerms: s });

ok('다중 붙여넣기: 쉼표', () => assert.deepEqual(add('a, b ,c', []).next, ['a', 'b', 'c']));
ok('다중 붙여넣기: 줄바꿈(CRLF 포함)', () => assert.deepEqual(add('a\r\nb\nc', []).next, ['a', 'b', 'c']));
ok('다중 붙여넣기: 혼합 + 공백 정리', () => assert.deepEqual(add('  너라는   우주 ,별빛\n\n 비,, ', []).next, ['너라는 우주', '별빛', '비']));
ok('중복 제거(대소문자 무시)·안내', () => {
  const r = add('Rain, rain, 비', ['RAIN']);
  assert.deepEqual(r.next, ['RAIN', '비']);
  assert.deepEqual(r.duplicates, ['Rain', 'rain']);
  assert.match(describe(r), /이미 있어 건너뜀/);
});
ok('32자 초과 거부·안내(조용히 버리지 않음)', () => {
  const long = 'x'.repeat(33);
  const r = add(`${long}, ok, ${'y'.repeat(32)}`, []);
  assert.deepEqual(r.tooLong, [long]);
  assert.equal(r.next.length, 2);
  assert.match(describe(r), /32자를 넘어/);
});
ok('80개 초과 거부·안내', () => {
  const base = Array.from({ length: 78 }, (_, i) => `t${i}`);
  const r = add('n1,n2,n3,n4', base);
  assert.equal(r.next.length, 80);
  assert.deepEqual(r.overLimit, ['n3', 'n4']);
  assert.match(describe(r), /최대 80개/);
});
ok('80개 roundtrip 보존(정규화 후 동일)', () => {
  const r = add(Array.from({ length: 80 }, (_, i) => `단어${i}`).join(','), []);
  assert.equal(r.next.length, 80);
  assert.deepEqual(parse(r.next), r.next);
  assert.ok(same(D(r.next, r.next), D(parse(r.next), parse(r.next))));
});
ok('경계 32자 허용 / 거부 항목 없으면 안내 빈 문자열', () => {
  const r = add('z'.repeat(32), []);
  assert.equal(r.next.length, 1);
  assert.equal(describe(r), '');
});

const base = { uid: 'u1', saved: D(['a'], ['b']), draft: D(['a'], ['b']), hasPendingInput: false, remoteConflict: false };
ok('스냅샷 갱신: 편집 없으면 draft도 최신 반영', () => {
  const o = sync(base, 'u1', D(['a', 'c'], ['b']));
  assert.deepEqual(o.draft, D(['a', 'c'], ['b']));
  assert.equal(o.remoteConflict, false);
});
ok('스냅샷 갱신: dirty draft 보호 + 충돌 표시', () => {
  const o = sync({ ...base, draft: D(['a', 'x'], ['b']) }, 'u1', D(['a', 'c'], ['b']));
  assert.equal(o.draftReplaced, false);
  assert.deepEqual(o.saved, D(['a', 'c'], ['b']));
  assert.equal(o.remoteConflict, true);
});
ok('스냅샷 갱신: 입력창 텍스트만 있어도 draft 보호', () => {
  const o = sync({ ...base, hasPendingInput: true }, 'u1', D(['q'], ['b']));
  assert.equal(o.draftReplaced, false);
});
ok('스냅샷 갱신: 저장 echo는 충돌 아님', () => {
  const o = sync({ ...base, draft: D(['a', 'x'], ['b']) }, 'u1', D(['a', 'x'], ['b']));
  assert.equal(o.remoteConflict, false);
});
ok('uid 변경: 타 계정 draft·입력 초기화', () => {
  const o = sync({ ...base, draft: D(['a', 'secret'], ['b']), hasPendingInput: true, remoteConflict: true }, 'u2', D(['z'], []));
  assert.deepEqual(o.draft, D(['z'], []));
  assert.deepEqual(o.saved, D(['z'], []));
  assert.equal(o.reset, true);
  assert.equal(o.remoteConflict, false);
});
ok('로그아웃: 전부 초기화', () => {
  const o = sync({ ...base, draft: D(['x'], []) }, null, D());
  assert.equal(o.reset, true);
  assert.deepEqual(o.draft, D());
});
ok('저장 실패 모사: 갱신 없이 draft·saved 그대로(스냅샷 변화 없음)', () => {
  const st = { ...base, draft: D(['a', 'x'], ['b']) };
  const o = sync(st, 'u1', D(['a'], ['b']));
  assert.deepEqual(o.draft, st.draft);
  assert.deepEqual(o.saved, st.saved);
  assert.equal(o.remoteConflict, false);
});
console.log(`\n${n}건 PASS`);
