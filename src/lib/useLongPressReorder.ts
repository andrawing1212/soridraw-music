import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

// Music Note 폴더 길게 누르기 이동(FavoritesPage)과 같은 규칙: 700ms 길게 누르면 이동 시작,
// 그 전 10px 이상 움직이면 취소(스크롤 우선), 마우스·터치 모두 window 리스너로 추적, 취소(pointercancel)는 원복,
// 이동 직후 클릭은 한 번 억제. 세로 목록용으로 일반화했을 뿐 저장·동기화와는 무관하다.
export const LONG_PRESS_REORDER_MS = 700;
const CANCEL_MOVE_PX = 10;

type Options<T extends string> = {
  order: readonly T[];
  enabled: boolean;
  onPreview: (next: T[]) => void; // 이동 중 실시간 배치
  onCommit: (next: T[]) => void;  // 이동 종료 시 바뀐 경우에만
};

type DragState<T extends string> = {
  id: T; pointerId: number; startX: number; startY: number; active: boolean; original: T[];
  cleanup?: () => void;
};

export function useLongPressReorder<T extends string>({ order, enabled, onPreview, onCommit }: Options<T>) {
  const orderRef = useRef(order); orderRef.current = order;
  const enabledRef = useRef(enabled); enabledRef.current = enabled;
  const previewRef = useRef(onPreview); previewRef.current = onPreview;
  const commitRef = useRef(onCommit); commitRef.current = onCommit;
  const itemRefs = useRef<Record<string, HTMLElement | null>>({});
  const timerRef = useRef<number | null>(null);
  const dragRef = useRef<DragState<T> | null>(null);
  const suppressClickRef = useRef<string | null>(null);
  const [draggingId, setDraggingId] = useState<T | null>(null);

  const reorderByPointer = useCallback((id: T, clientY: number) => {
    const current = orderRef.current;
    const index = current.indexOf(id);
    if (index < 0) return;
    const centers = current.map((key) => {
      const rect = itemRefs.current[key]?.getBoundingClientRect();
      return rect ? rect.top + rect.height / 2 : null;
    });
    let target = index;
    const next = centers[index + 1];
    const prev = centers[index - 1];
    const mine = centers[index];
    if (mine === null) return;
    if (next !== null && next !== undefined && clientY > mine + (next - mine) * 0.6) target = index + 1;
    else if (prev !== null && prev !== undefined && clientY < mine - (mine - prev) * 0.6) target = index - 1;
    if (target === index) return;
    const moved = [...current];
    const [item] = moved.splice(index, 1);
    moved.splice(target, 0, item);
    orderRef.current = moved;
    previewRef.current(moved);
  }, []);

  const finish = useCallback((cancelled: boolean) => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    const drag = dragRef.current;
    dragRef.current = null;
    drag?.cleanup?.();
    document.body.classList.remove('soridraw-folder-dragging');
    setDraggingId(null);
    if (!drag?.active) return;
    suppressClickRef.current = drag.id;
    window.setTimeout(() => { if (suppressClickRef.current === drag.id) suppressClickRef.current = null; }, 250);
    const final = orderRef.current;
    const changed = final.length !== drag.original.length || final.some((m, i) => m !== drag.original[i]);
    if (cancelled) { if (changed) { orderRef.current = drag.original; previewRef.current(drag.original); } return; }
    if (changed) commitRef.current([...final]);
  }, []);

  useEffect(() => () => finish(true), [finish]);
  useEffect(() => { if (!enabled) finish(true); }, [enabled, finish]);

  const onPointerDown = useCallback((id: T) => (event: ReactPointerEvent<HTMLElement>) => {
    if (!enabledRef.current) return;
    if (event.button !== undefined && event.button !== 0) return;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    const { pointerId, clientX: startX, clientY: startY } = event;
    const target = event.currentTarget;
    dragRef.current = { id, pointerId, startX, startY, active: false, original: [...orderRef.current] };
    timerRef.current = window.setTimeout(() => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== pointerId || drag.id !== id) return;
      drag.active = true;
      setDraggingId(id);
      document.body.classList.add('soridraw-folder-dragging');
      const onPointerMove = (e: PointerEvent) => {
        if (e.pointerId !== pointerId || e.pointerType === 'touch') return;
        e.preventDefault();
        reorderByPointer(id, e.clientY);
      };
      const onTouchMove = (e: TouchEvent) => {
        const touch = e.touches?.[0];
        if (!touch) return;
        e.preventDefault();
        reorderByPointer(id, touch.clientY);
      };
      const onPointerEnd = (e: PointerEvent) => { if (e.pointerId === pointerId) finish(e.type === 'pointercancel'); };
      const onTouchEnd = (e: TouchEvent) => finish(e.type === 'touchcancel');
      window.addEventListener('pointermove', onPointerMove, { passive: false });
      window.addEventListener('pointerup', onPointerEnd);
      window.addEventListener('pointercancel', onPointerEnd);
      window.addEventListener('touchmove', onTouchMove, { passive: false });
      window.addEventListener('touchend', onTouchEnd);
      window.addEventListener('touchcancel', onTouchEnd);
      drag.cleanup = () => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerEnd);
        window.removeEventListener('pointercancel', onPointerEnd);
        window.removeEventListener('touchmove', onTouchMove);
        window.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('touchcancel', onTouchEnd);
        try { target.releasePointerCapture?.(pointerId); } catch { /* ignore */ }
      };
      try { target.setPointerCapture(pointerId); } catch { /* older mobile browsers */ }
    }, LONG_PRESS_REORDER_MS);
  }, [finish, reorderByPointer]);

  // 길게 누르기 확정 전에 크게 움직이면 취소(페이지 스크롤 우선).
  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.active || drag.pointerId !== event.pointerId) return;
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > CANCEL_MOVE_PX) {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      dragRef.current = null;
    }
  }, []);

  const onPointerUp = useCallback(() => {
    if (dragRef.current && !dragRef.current.active) finish(false);
  }, [finish]);

  const getItemProps = (id: T) => ({
    ref: (el: HTMLElement | null) => { itemRefs.current[id] = el; },
    onPointerDown: onPointerDown(id),
    onPointerMove,
    onPointerUp,
    onPointerCancel: onPointerUp,
    onContextMenu: (e: { preventDefault: () => void }) => { if (dragRef.current?.active) e.preventDefault(); },
  });
  const shouldSuppressClick = (id: string) => suppressClickRef.current === id;
  return { getItemProps, draggingId, shouldSuppressClick };
}
