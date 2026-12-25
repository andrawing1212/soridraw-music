import { useLayoutEffect, useRef, type DependencyList, type Dispatch, type RefObject, type SetStateAction } from 'react';

const defaultMeasureHeight = (el: HTMLElement) => el.scrollHeight || el.offsetHeight || 0;

/**
 * 부모(shell)가 flex로 자식을 늘리는(stretch) 카드 전용 측정 함수 — 현재는 보컬 카드 호출부만 사용한다.
 * 늘어난 상태의 scrollHeight는 "열린 높이"라서 그대로 저장하면 stretch가 풀린 뒤 stale 인라인 높이로 되살아난다.
 * 측정하는 동안에만 shell에 data-soridraw-vocal-natural-measure를 걸어(studioLayout.css가 stretch를 끄고 접힌 상태와
 * 같은 기하로 되돌림) 자연 높이를 읽고 즉시 제거한다(같은 동기 구간이라 페인트·전환 없음, 레이아웃·deps 변경 때만
 * 호출되며 프레임별 측정은 하지 않는다). stretch가 없으면(shell이 flex가 아니면) 기본 측정과 같다.
 */
export const measureStretchFreeHeight = (el: HTMLElement) => {
  const shell = el.parentElement;
  if (!shell || getComputedStyle(shell).display !== 'flex') return defaultMeasureHeight(el);
  shell.setAttribute('data-soridraw-vocal-natural-measure', 'true');
  const height = defaultMeasureHeight(el);
  shell.removeAttribute('data-soridraw-vocal-natural-measure');
  return height;
};

export function useStableContentHeight(
  contentRef: RefObject<HTMLElement>,
  setHeight: Dispatch<SetStateAction<number | string>>,
  deps: DependencyList,
  onHeightChange?: (height: number) => void,
  enabled = true,
  measureHeight: (el: HTMLElement) => number = defaultMeasureHeight,
) {
  useLayoutEffect(() => {
    if (!enabled) return;
    let frameId: number | null = null;
    let settleTimerId: number | null = null;
    let lastObservedWidth = -1;
    let lastMeasuredHeight: number | null = null;

    const measure = () => {
      frameId = null;
      const el = contentRef.current;
      if (!el) return;
      const nextHeight = measureHeight(el);
      if (nextHeight <= 0 || lastMeasuredHeight === nextHeight) return;
      lastMeasuredHeight = nextHeight;
      setHeight(nextHeight);
      onHeightChange?.(nextHeight);
    };

    const scheduleMeasure = () => {
      if (frameId !== null) return;
      frameId = requestAnimationFrame(measure);
    };

    const isContinuousResize = () => {
      const root = document.documentElement;
      return root.classList.contains('soridraw-split-dragging')
        || root.classList.contains('soridraw-lite-split-dragging')
        || root.classList.contains('soridraw-window-resizing');
    };

    const scheduleSettledMeasure = () => {
      if (isContinuousResize()) return;
      if (settleTimerId !== null) window.clearTimeout(settleTimerId);
      settleTimerId = window.setTimeout(() => {
        settleTimerId = null;
        scheduleMeasure();
      }, 90);
    };

    const handleContinuousResizeEnd = () => scheduleSettledMeasure();

    scheduleMeasure();
    scheduleSettledMeasure();

    const element = contentRef.current;
    const observer = element && typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver((entries) => {
          const width = entries[0]?.contentRect.width ?? lastObservedWidth;
          if (Math.abs(width - lastObservedWidth) < 0.5) return;
          lastObservedWidth = width;
          scheduleSettledMeasure();
        })
      : null;
    if (observer && element) observer.observe(element);
    window.addEventListener('soridraw-split-drag-end', handleContinuousResizeEnd as EventListener);
    window.addEventListener('soridraw-window-resize-end', handleContinuousResizeEnd as EventListener);

    return () => {
      observer?.disconnect();
      window.removeEventListener('soridraw-split-drag-end', handleContinuousResizeEnd as EventListener);
      window.removeEventListener('soridraw-window-resize-end', handleContinuousResizeEnd as EventListener);
      if (frameId !== null) cancelAnimationFrame(frameId);
      if (settleTimerId !== null) window.clearTimeout(settleTimerId);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, ...deps]);
}

export const resolveExpandedHeight = (
  preferredHeight: number | undefined,
  measuredHeight: number | string,
  fallbackHeight: number,
) => {
  if (typeof preferredHeight === 'number' && preferredHeight > 0) return preferredHeight;
  if (typeof measuredHeight === 'number' && measuredHeight > 0) return measuredHeight;
  return fallbackHeight;
};

/**
 * APP503 — 펼친 채로 remount(페이지 왕복)되는 카드의 첫 페인트 높이.
 * 아직 측정 전(측정값 0)이고 외부 지정 높이도 없으면 접힘 기본값(76/96px)이나 임의 초기값으로 시작하지 않고
 * 'none'(자연 높이)로 시작해, 접힌 높이에서 다시 펼쳐지는 잔상을 막는다.
 * none→px 전환은 보간되지 않으므로 첫 측정이 도착해도 시각 변화가 없다. 사용자가 직접 접고 펼치는 모션은 그대로.
 */
export const resolveExpandedMaxHeight = (
  preferredHeight: number | undefined,
  measuredHeight: number | string,
  fallbackHeight: number,
): number | 'none' => {
  const hasPreferred = typeof preferredHeight === 'number' && preferredHeight > 0;
  const hasMeasured = typeof measuredHeight === 'number' && measuredHeight > 0;
  if (!hasPreferred && !hasMeasured) return 'none';
  return resolveExpandedHeight(preferredHeight, measuredHeight, fallbackHeight);
};

/**
 * APP501 — 키워드 카드(장르/스타일/사운드/분위기/주제)의 "숨겨진 버튼" 표시.
 * 접힌 상태에서 본문(.soridraw-expand-content) 클립 영역 밖에 완전히 놓이는 자식에만
 * data-soridraw-kw-hidden="true"를 붙인다. 실제 opacity/visibility 전환은 CSS가 본문의
 * 높이 전환(.soridraw-keyword-expand-motion)과 같은 220ms로 처리한다(항상 보이는/일부 보이는 버튼은 불변).
 * 측정은 레이아웃·폭·항목 변경 때만 하며 프레임별 측정/React 상태 갱신은 없다.
 */
export function useHiddenKeywordMarker(
  contentRef: RefObject<HTMLElement>,
  isExpanded: boolean,
  deps: DependencyList,
) {
  const collapsedRef = useRef<number | null>(null);
  const expandedRef = useRef(isExpanded);
  expandedRef.current = isExpanded;
  useLayoutEffect(() => {
    const content = contentRef.current;
    const body = content?.parentElement;
    if (!content || !body) return;

    const resolveCollapsedHeight = () => {
      // 접힘 휴지 상태에서 실제 높이를 기록(환경별 min/max-height 오버라이드까지 반영).
      if (!expandedRef.current && body.getAnimations().length === 0) {
        collapsedRef.current = Math.round(body.getBoundingClientRect().height);
      }
      if (collapsedRef.current && collapsedRef.current > 0) return collapsedRef.current;
      // 펼친 채 마운트된 경우: 인라인 접힘 목표값(px 또는 CSS 변수)과 min-height로 보수적으로 추정.
      const computed = getComputedStyle(body);
      const inline = body.style.maxHeight;
      const target = inline.startsWith('var(')
        ? parseFloat(computed.getPropertyValue('--soridraw-expand-collapsed-height')) || 0
        : parseFloat(inline) || 0;
      return Math.max(target, parseFloat(computed.minHeight) || 0);
    };

    const mark = () => {
      const collapsed = resolveCollapsedHeight();
      if (!(collapsed > 0)) return;
      const contentTop = content.getBoundingClientRect().top;
      for (const child of Array.from(content.children) as HTMLElement[]) {
        const hidden = child.getBoundingClientRect().top - contentTop >= collapsed - 1;
        const next = hidden ? 'true' : null;
        if (child.getAttribute('data-soridraw-kw-hidden') !== next) {
          if (next) child.setAttribute('data-soridraw-kw-hidden', next);
          else child.removeAttribute('data-soridraw-kw-hidden');
        }
      }
    };

    mark();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => mark()) : null;
    observer?.observe(content);
    return () => observer?.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isExpanded, ...deps]);
}
