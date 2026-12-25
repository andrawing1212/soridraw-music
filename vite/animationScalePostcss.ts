import type { AtRule, Declaration, Plugin, Rule } from 'postcss';

/**
 * 빌드 때 모든 CSS(소스 CSS + Tailwind 생성 CSS)의 전환·애니메이션 시간값에 배율 변수를 한 번 곱한다.
 *   transition: opacity 120ms ease  →  transition: opacity calc(120ms*var(--sd-anim-animator,1)) ease
 * 변수가 없으면 1이므로 계산값은 기존과 같다. 변수 값은 src/lib/animationScale.ts만 바꾼다.
 *
 * 제외: 0초, 무한 반복(로딩·재생·상태 표시), prefers-reduced-motion: reduce 규칙, 드래그/분할 손잡이 규칙.
 * 무한 반복의 지연·길이를 따로 선언할 때는 같은 규칙 안에 둔다(다른 규칙에 있으면 여기서 알 수 없다).
 * JSX 인라인 style과 <style> 문자열은 이 단계를 거치지 않으므로 소스에서 직접 변수를 곱한다.
 */
type Category = 'popup' | 'screen' | 'animator';

const PROPERTIES = /^(transition|animation)(-duration|-delay)?$/;
const TIME = /(?<![\w.#-])(\d*\.?\d+)(ms|s)(?![\w-])/g;
const EXCLUDED_SELECTOR = /drag|splitter/;

// 기본은 animator. 떠 있는 표면(popup)과 화면 구성 전환(screen)만 선택자로 지정한다.
const CATEGORY_BY_SELECTOR: Array<[RegExp, Category]> = [
  [/view-transition/, 'screen'],
  [/\.soridraw-studio-main(?![\w-])/, 'screen'],
  [/\.soridraw-page-title-description/, 'popup'],
];

const wrap = (value: string, category: Category) => `calc(${value}*var(--sd-anim-${category},1))`;

/** 최상위 구분자로만 나눈다(괄호 안의 쉼표·공백은 유지). */
const splitTopLevel = (value: string, separator: RegExp) => {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '(') depth += 1;
    if (char === ')') depth -= 1;
    if (depth === 0 && separator.test(char)) {
      parts.push(current);
      current = '';
    } else current += char;
  }
  return [...parts, current];
};

const isZero = (token: string) => /^0*\.?0*(ms|s)$/.test(token);
const hasTime = (token: string) => { TIME.lastIndex = 0; return TIME.test(token); };

const scaleToken = (token: string, category: Category, longhand: boolean) => {
  const trimmed = token.trim();
  if (!trimmed || isZero(trimmed)) return trimmed;
  // 축약형에서는 시간 토큰(리터럴 또는 시간이 든 calc)만, 개별 속성에서는 var()까지 시간값이다.
  const isTime = longhand
    ? hasTime(trimmed) || trimmed.startsWith('var(') || trimmed.startsWith('calc(')
    : /^(\d*\.?\d+)(ms|s)$/.test(trimmed) || (trimmed.startsWith('calc(') && hasTime(trimmed));
  return isTime ? wrap(trimmed, category) : trimmed;
};

export function scaleAnimationValue(prop: string, value: string, category: Category): string {
  if (value.includes('--sd-anim-')) return value;
  const longhand = /-(duration|delay)$/.test(prop);
  return splitTopLevel(value, /,/).map((item) => {
    if (!longhand && /(^|\s)infinite(\s|$)/.test(item)) return item.trim();
    return splitTopLevel(item.trim(), /\s/).filter(Boolean).map((token) => scaleToken(token, category, longhand)).join(' ');
  }).join(', ');
}

const isInsideReducedMotion = (decl: Declaration) => {
  for (let node = decl.parent; node && node.type !== 'root'; node = node.parent as typeof node) {
    if (node.type !== 'atrule') continue;
    const params = (node as AtRule).params.replace(/\s+/g, '');
    if (params.includes('prefers-reduced-motion:reduce') || params.includes('prefers-reduced-motion)')) return true;
  }
  return false;
};

/** 무한 반복 애니메이션의 시간값인지: 같은 규칙에 따로 선언한 animation-delay/-duration까지 포함한다. */
const isInfiniteAnimation = (decl: Declaration) => {
  if (!decl.prop.startsWith('animation')) return false;
  return Boolean(decl.parent?.some((node) => node.type === 'decl' && /(^|[\s,])infinite([\s,]|$)/.test(node.value) && (
    node.prop === 'animation-iteration-count'
    // 축약형 자신은 항목별로 판단한다(scaleAnimationValue).
    || (node.prop === 'animation' && decl.prop !== 'animation')
  )));
};

/** 중첩 규칙(Tailwind variant 등)까지 포함해 선택자를 모은다. */
const selectorOf = (decl: Declaration) => {
  let selector = '';
  for (let node = decl.parent; node && node.type !== 'root'; node = node.parent as typeof node) {
    if (node.type === 'rule') selector = `${(node as Rule).selector} ${selector}`;
  }
  return selector;
};

export const resolveAnimationCategory = (selector: string): Category | null => {
  if (EXCLUDED_SELECTOR.test(selector)) return null;
  return CATEGORY_BY_SELECTOR.find(([pattern]) => pattern.test(selector))?.[1] ?? 'animator';
};

export default function animationScalePostcss(): Plugin {
  return {
    postcssPlugin: 'soridraw-animation-scale',
    OnceExit(root) {
      root.walkDecls(PROPERTIES, (decl) => {
        if (isInsideReducedMotion(decl) || isInfiniteAnimation(decl)) return;
        const category = resolveAnimationCategory(selectorOf(decl));
        if (!category) return;
        const next = scaleAnimationValue(decl.prop, decl.value, category);
        if (next !== decl.value) decl.value = next;
      });
    },
  };
}
