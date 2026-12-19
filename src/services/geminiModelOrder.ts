// Gemini 모델 배치 순서의 순수 로직(Firebase 의존 없음 — mock 단위 검사 가능).
// 저장 계약: 활성 모델의 우선순위는 기존 GeminiSelection.models(= fixedModels) 배열 순서로만 표현한다.
// 비활성 모델의 배치 위치는 기기 로컬 레이아웃(읽기 전용 힌트)이며 서버 스키마를 바꾸지 않는다.
import { GEMINI_MANUAL_MODEL_MAX, isGeminiGeneralModelAvailable } from './geminiModelAvailability';

// 초기 배치: 3.1 Lite → 3.5 Lite → 3.6 → 3.8 → 4 Hydrogen (3.8·4 Hydrogen은 geminiModelAvailability 규칙상 적용 불가).
export const GEMINI_MODEL_DISPLAY_ORDER = [
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.8-flash',
  'gemini-4-hydrogen',
] as const;

type Selection<M extends string> = { auto: boolean; models: M[] };

function normalizeLayout(layout?: readonly string[] | null): string[] {
  const seen = new Set<string>();
  const base: string[] = [];
  for (const id of [...(Array.isArray(layout) ? layout : []), ...GEMINI_MODEL_DISPLAY_ORDER]) {
    if ((GEMINI_MODEL_DISPLAY_ORDER as readonly string[]).includes(id) && !seen.has(id)) {
      seen.add(id);
      base.push(id);
    }
  }
  return base;
}

// 화면 배치 순서. 활성 모델이 차지한 칸에는 저장된 우선순위(selection.models)를 그대로 채운다.
// 따라서 예전 클릭 순서로 저장된 사용자의 우선순위도 마이그레이션 없이 그대로 읽힌다.
export function resolveGeminiModelOrder<M extends string>(selection: Selection<M>, layout?: readonly string[] | null): M[] {
  const base = normalizeLayout(layout);
  const active = selection.models.filter((m, i) => base.includes(m) && selection.models.indexOf(m) === i);
  const activeSet = new Set<string>(active);
  let next = 0;
  return base.map((id) => (activeSet.has(id) ? active[next++] : id)) as M[];
}

// 활성 모델 우선순위 = 배치 순서에서 활성 모델만 추린 것(클릭 순서와 무관).
export function geminiSelectionForOrder<M extends string>(selection: Selection<M>, order: readonly M[]): Selection<M> {
  if (selection.auto) return selection;
  const set = new Set<string>(selection.models);
  const models = order.filter((m) => set.has(m));
  const same = models.length === selection.models.length && models.every((m, i) => m === selection.models[i]);
  return same ? selection : { auto: false, models };
}

export function moveGeminiModelInOrder<M extends string>(order: readonly M[], from: number, to: number): M[] {
  if (from === to || from < 0 || to < 0 || from >= order.length || to >= order.length) return [...order];
  const next = [...order];
  const [moving] = next.splice(from, 1);
  next.splice(to, 0, moving);
  return next;
}

// 개별 토글. 자동 ON이면 조작 불가. 마지막 활성 모델을 해제하면 모든 모델을 해제하고 자동 ON으로 한 번에 전환한다.
export function toggleGeminiModelActive<M extends string>(
  selection: Selection<M>, order: readonly M[], model: M, fallbackModel: M,
): Selection<M> {
  if (selection.auto || !isGeminiGeneralModelAvailable(model)) return selection;
  const selected = selection.models.includes(model);
  if (selected && selection.models.length === 1) return { auto: true, models: [fallbackModel] };
  if (!selected && selection.models.length >= GEMINI_MANUAL_MODEL_MAX) return selection;
  const set = new Set<string>(selected ? selection.models.filter((m) => m !== model) : [...selection.models, model]);
  return { auto: false, models: order.filter((m) => set.has(m)) };
}
