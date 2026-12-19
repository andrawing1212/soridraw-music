// #1603 3단계: 모델 배치 순서·자동 ON 비활성·마지막 모델 해제 원자 전환 mock 검사 (실제 API·Firebase 호출 없음).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  GEMINI_MODEL_DISPLAY_ORDER, geminiSelectionForOrder, moveGeminiModelInOrder, resolveGeminiModelOrder, toggleGeminiModelActive,
} from '../src/services/geminiModelOrder';

const L31 = 'gemini-3.1-flash-lite', L35 = 'gemini-3.5-flash-lite', F36 = 'gemini-3.6-flash', F38 = 'gemini-3.8-flash', H4 = 'gemini-4-hydrogen';
const DEFAULT = L35;
const order = [...GEMINI_MODEL_DISPLAY_ORDER] as string[];
type S = { auto: boolean; models: string[] };

// 1) 초기 배치
assert.deepEqual(order, [L31, L35, F36, F38, H4]);
assert.deepEqual(resolveGeminiModelOrder({ auto: true, models: [DEFAULT] }, null), order);

// 2) 자동 ON: 개별 토글 불가
const auto: S = { auto: true, models: [DEFAULT] };
assert.equal(toggleGeminiModelActive(auto, order, F36, DEFAULT), auto);
assert.equal(geminiSelectionForOrder(auto, [F36, L31, L35, F38, H4]), auto);

// 3) 클릭 순서와 무관하게 배치 순서로 우선순위 결정 (3.6 먼저 클릭 → 3.1 Lite 클릭해도 3.1이 앞)
let sel: S = { auto: false, models: [L35] };
sel = toggleGeminiModelActive(sel, order, F36, DEFAULT);
assert.deepEqual(sel.models, [L35, F36]);
sel = toggleGeminiModelActive(sel, order, L31, DEFAULT);
assert.deepEqual(sel.models, [L31, L35, F36]);
// 최대 3개, 적용 불가(3.8·4 Hydrogen) 활성화 불가
assert.equal(toggleGeminiModelActive(sel, order, F38, DEFAULT), sel);
assert.equal(toggleGeminiModelActive({ auto: false, models: [L35] }, order, H4, DEFAULT).models.length, 1);

// 4) 이동: 활성 우선순위가 배치 순서를 따름 (3.6을 맨 위로)
const moved = moveGeminiModelInOrder(order, 2, 0);
assert.deepEqual(moved, [F36, L31, L35, F38, H4]);
assert.deepEqual(geminiSelectionForOrder(sel, moved as any).models, [F36, L31, L35]);
// 레이아웃으로 복원 시 같은 우선순위
assert.deepEqual(resolveGeminiModelOrder({ auto: false, models: [F36, L31, L35] }, moved).slice(0, 3), [F36, L31, L35]);

// 5) 마지막 활성 모델 해제 → 자동 ON + 단일 상태 객체(원자적 전환)
const last: S = { auto: false, models: [F36] };
const off = toggleGeminiModelActive(last, order, F36, DEFAULT);
assert.equal(off.auto, true);
assert.deepEqual(off.models, [DEFAULT]);
// 활성 2개에서 하나 해제는 수동 유지
assert.deepEqual(toggleGeminiModelActive(sel, order, L35, DEFAULT), { auto: false, models: [L31, F36] });

// 6) 기존 사용자 저장 순서 읽기 호환: 예전 클릭 순서 [3.6, 3.5 Lite]가 그대로 우선순위
const legacy: S = { auto: false, models: [F36, L35] };
const legacyOrder = resolveGeminiModelOrder(legacy, null);
assert.deepEqual(legacyOrder.filter((m) => legacy.models.includes(m)), [F36, L35]);
assert.equal(geminiSelectionForOrder(legacy, legacyOrder as any), legacy);
// 손상/누락 레이아웃도 안전
assert.deepEqual(resolveGeminiModelOrder(legacy, ['bogus', L35] as any).sort(), [...order].sort());

// 7) 소스 계약: 안내 문구, 스키마(Firestore 필드) 불변, 폴더 이동과 같은 길게 누르기 시간
const my = fs.readFileSync('src/pages/MyPage.tsx', 'utf8');
assert.ok(my.includes('1번이 실패시 다음 모델이 이어받아 생성을 진행합니다.'));
const prefs = fs.readFileSync('src/services/geminiModelPreferences.ts', 'utf8');
for (const f of ['autoModelFallback', 'fixedModel', 'fixedModels']) assert.ok(prefs.includes(`generationPreferences.${f}`));
assert.ok(!/generationPreferences\.(modelOrder|geminiModelLayout)/.test(prefs));
const fav = fs.readFileSync('src/pages/FavoritesPage.tsx', 'utf8');
assert.ok(/FOLDER_REORDER_LONG_PRESS_MS = 700/.test(fav) && /LONG_PRESS_REORDER_MS = 700/.test(fs.readFileSync('src/lib/useLongPressReorder.ts', 'utf8')));
console.log('verify-1603-gemini-model-order: PASS');
