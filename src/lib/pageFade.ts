import { scaleAnimationMs } from './animationScale';

/**
 * 페이지 이동·탭 전환 페이드(1배 0.18초, easeOut — 기존 상세 화면 noteDetail과 같은 타이밍).
 *
 * - 이미 그려진 새 화면의 opacity만 Web Animations로 움직인다. DOM·key·레이아웃·스크롤을 바꾸지 않고 React 렌더도 일으키지 않는다.
 * - 이전 화면을 붙잡아 두지 않으므로 이동과 데이터 로딩은 기다리지 않는다.
 * - '화면 전환' 배율은 여기서 한 번만 곱한다(CSS 규칙이 아니라서 빌드 때 배율이 다시 붙지 않는다).
 */
export const PAGE_FADE_MS = 180;

const SPLITTER = '.soridraw-studio-splitter, .soridraw-lite-splitter';
const BUSY_CLASSES = ['soridraw-lite-split-dragging', 'soridraw-split-dragging', 'soridraw-window-resizing'];

/** 클래식·휴대폰 배치에서는 분할 틀이 display: contents라 opacity가 먹지 않는다. 실제 박스를 가진 자식으로 내려간다. */
const resolveBoxes = (element: Element): Element[] => {
  const { display } = getComputedStyle(element);
  if (display === 'none') return [];
  return display === 'contents' ? [...element.children].flatMap(resolveBoxes) : [element];
};

let stopRunning: (() => void) | null = null;

export function playPageFade(targets: Iterable<Element>): void {
  stopRunning?.();
  const duration = scaleAnimationMs(PAGE_FADE_MS, 'screen');
  if (duration <= 0 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  if (BUSY_CLASSES.some((name) => document.documentElement.classList.contains(name))) return;

  const animations = [...targets].flatMap(resolveBoxes).flatMap((target) => (
    typeof target.animate === 'function'
      ? [target.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: 'ease-out' })]
      : []
  ));
  if (animations.length === 0) return;

  // 분할바를 잡는 순간 페이드를 끝내 드래그와 겹치지 않게 한다. 리스너는 페이드 동안에만 둔다.
  const onPointerDown = (event: Event) => {
    if ((event.target as Element | null)?.closest?.(SPLITTER)) stop();
  };
  const stop = () => {
    if (stopRunning !== stop) return;
    stopRunning = null;
    window.removeEventListener('pointerdown', onPointerDown, true);
    for (const animation of animations) animation.cancel();
  };
  stopRunning = stop;
  window.addEventListener('pointerdown', onPointerDown, true);
  void Promise.all(animations.map((animation) => animation.finished)).then(stop, () => undefined);
}

export type PageView = { pathname: string; view: string };

const STUDIO_WORKSPACE = '.soridraw-studio-split-workspace, .soridraw-studio-compact-mobile-workspace';
/** 왼쪽·오른쪽 메뉴, 상단바, 플레이어는 그대로 두고 본문만 고른다. */
const PAGE_CONTENT = [
  STUDIO_WORKSPACE,
  '.soridraw-studio-page-center',
  '.soridraw-app-root > :is(main, .min-h-screen, .soridraw-responsive-content-page)',
];

const findPageContent = (previous: PageView, next: PageView): Element | null => {
  // 분할 화면에서 결과 쪽만 바뀌는 이동(최근 생성곡↔Music Note↔Library)은 왼쪽 빌더를 건드리지 않는다.
  if (previous.pathname === next.pathname && previous.view !== 'create' && next.view !== 'create') {
    const resultPane = document.querySelector('.soridraw-studio-split-workspace > .soridraw-studio-result-pane');
    if (resultPane) return resultPane;
  }
  for (const selector of PAGE_CONTENT) {
    const element = document.querySelector(selector);
    if (element) return element;
  }
  return null;
};

let current: PageView | null = null;

/**
 * 새 화면의 내용이 실제로 DOM에 올라온 직후(첫 그리기 전) 호출한다.
 * 첫 접속과 같은 화면의 재표시(다시 불러오기, Suspense 복귀)에는 재생하지 않는다.
 */
export function showPage(next: PageView): void {
  const previous = current;
  if (previous?.pathname === next.pathname && previous.view === next.view) return;
  current = next;
  if (!previous) return;
  const content = findPageContent(previous, next);
  if (content) playPageFade([content]);
}
