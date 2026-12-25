/**
 * 애니메이션 배율(기기별 환경설정) — 저장·적용·계산을 한곳에서만 한다.
 *
 * - 저장: localStorage 한 키에 세 값을 한 번에 기록한다(원자적). 서버·계정 동기화 없음, 추가 R/W 0.
 * - CSS 연결: vite.config.ts의 PostCSS 플러그인(vite/animationScalePostcss.ts)이 CSS 시간값에
 *   calc(… * var(--sd-anim-…, 1))을 붙인다. 여기서는 그 변수만 바꾼다. 모두 1배면 변수를 두지 않아 기존과 같다.
 * - JS 연결: motion 요소는 lib/scaledMotion.tsx, CSS와 짝인 JS 타이머는 scaleAnimationMs()를 쓴다.
 *
 * 음악 재생, 로딩/진행 표시(무한 반복), 생성·API·저장·동기화·롱프레스·드래그·스크롤·업무 타이머에는 쓰지 않는다.
 */
export const ANIMATION_SCALE_STORAGE_KEY = 'soridraw.animationScale.v1';

export const ANIMATION_SCALE_VALUES = [0, 0.5, 1, 1.5, 2] as const;
export type AnimationScaleValue = (typeof ANIMATION_SCALE_VALUES)[number];
/** popup: 팝업창·메뉴·툴팁·토스트, screen: 화면 구성 전환, animator: 그 밖의 UI(카드 펼침, 버튼, 페이드). */
export type AnimationScaleCategory = 'popup' | 'screen' | 'animator';
export type AnimationScales = Readonly<Record<AnimationScaleCategory, AnimationScaleValue>>;

export const ANIMATION_SCALE_CATEGORIES: readonly AnimationScaleCategory[] = ['popup', 'screen', 'animator'];
export const DEFAULT_ANIMATION_SCALES: AnimationScales = Object.freeze({ popup: 1, screen: 1, animator: 1 });

export const ANIMATION_SCALE_CSS_VARS: Readonly<Record<AnimationScaleCategory, string>> = {
  popup: '--sd-anim-popup',
  screen: '--sd-anim-screen',
  animator: '--sd-anim-animator',
};

const isScaleValue = (value: unknown): value is AnimationScaleValue =>
  (ANIMATION_SCALE_VALUES as readonly unknown[]).includes(value);

/** 값이 없거나 손상됐으면 그 항목만 기본 1배로 본다. */
export function parseAnimationScales(raw: string | null): AnimationScales {
  if (!raw) return DEFAULT_ANIMATION_SCALES;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<AnimationScaleCategory, unknown>> | null;
    const pick = (category: AnimationScaleCategory) => {
      const value = parsed?.[category];
      return isScaleValue(value) ? value : 1;
    };
    return { popup: pick('popup'), screen: pick('screen'), animator: pick('animator') };
  } catch {
    return DEFAULT_ANIMATION_SCALES;
  }
}

export const sameAnimationScales = (a: AnimationScales, b: AnimationScales) =>
  ANIMATION_SCALE_CATEGORIES.every((category) => a[category] === b[category]);

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

let saved: AnimationScales = DEFAULT_ANIMATION_SCALES;
let effective: AnimationScales = DEFAULT_ANIMATION_SCALES;
let initialized = false;
let reducedMotion: MediaQueryList | null = null;
const listeners = new Set<() => void>();

/** OS '동작 줄이기'가 켜져 있으면 배율로 애니메이션을 기존보다 길게 만들지 않는다. */
const resolveEffective = (scales: AnimationScales): AnimationScales => {
  if (!reducedMotion?.matches) return scales;
  const limit = (value: AnimationScaleValue): AnimationScaleValue => (value > 1 ? 1 : value);
  return { popup: limit(scales.popup), screen: limit(scales.screen), animator: limit(scales.animator) };
};

/** 저장값을 반영하고 CSS 변수를 맞춘다. 저장값이나 적용값이 바뀐 경우에만 알린다. */
const apply = (nextSaved: AnimationScales = saved) => {
  const savedChanged = !sameAnimationScales(nextSaved, saved);
  if (savedChanged) saved = nextSaved;
  const next = resolveEffective(saved);
  const rootStyle = document.documentElement.style;
  for (const category of ANIMATION_SCALE_CATEGORIES) {
    if (next[category] === 1) rootStyle.removeProperty(ANIMATION_SCALE_CSS_VARS[category]);
    else rootStyle.setProperty(ANIMATION_SCALE_CSS_VARS[category], String(next[category]));
  }
  const effectiveChanged = !sameAnimationScales(next, effective);
  if (effectiveChanged) effective = next;
  if (!savedChanged && !effectiveChanged) return;
  for (const listener of [...listeners]) listener();
};

const readStored = (): AnimationScales => {
  try {
    return parseAnimationScales(window.localStorage.getItem(ANIMATION_SCALE_STORAGE_KEY));
  } catch {
    // 저장소를 읽을 수 없으면 마지막으로 알고 있는 값을 유지한다.
    return saved;
  }
};

/** 첫 렌더 전에 한 번 호출한다(main.tsx). 저장된 값을 읽어 적용하고 다른 탭의 저장을 따라간다. */
export function initAnimationScale(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  reducedMotion = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED_MOTION_QUERY) : null;
  reducedMotion?.addEventListener?.('change', () => apply());
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== ANIMATION_SCALE_STORAGE_KEY) return;
    apply(readStored());
  });
  apply(readStored());
}

/** 저장된 값(설정 화면 표시용). 바뀔 때만 새 객체다. OS 동작 줄이기로 제한되기 전의 값이다. */
export const getSavedAnimationScales = (): AnimationScales => saved;
/** 실제 적용 중인 값. 바뀔 때만 새 객체다(useSyncExternalStore 스냅샷). */
export const getEffectiveAnimationScales = (): AnimationScales => effective;

/** 저장값(다른 탭의 저장 포함) 또는 적용값이 바뀔 때 알린다. */
export function subscribeAnimationScales(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * 세 값을 한 번에 저장하고 즉시 적용한다. 저장이 확인되지 않으면 false를 돌려주고 기존 값을 그대로 둔다.
 * (setItem은 실패하면 기존 저장값을 바꾸지 않는다. 다른 저장 데이터·캐시는 건드리지 않는다.)
 */
export function saveAnimationScales(next: AnimationScales): boolean {
  if (typeof window === 'undefined') return false;
  const normalized = parseAnimationScales(JSON.stringify(next));
  const payload = JSON.stringify(normalized);
  try {
    window.localStorage.setItem(ANIMATION_SCALE_STORAGE_KEY, payload);
    if (window.localStorage.getItem(ANIMATION_SCALE_STORAGE_KEY) !== payload) return false;
  } catch {
    return false;
  }
  apply(normalized);
  return true;
}

/** CSS 전환과 짝인 JS 종료 타이머용. 업무 타이머에는 쓰지 않는다. */
export const scaleAnimationMs = (ms: number, category: AnimationScaleCategory): number =>
  ms * effective[category];
