// #1603 Music Note 가사 미저장 편집 이탈 가드. 편집 중인 가사가 있을 때만 앱 내부 이동을 한 번 멈추고 확인한다.
// 모듈 전역 레지스트리라 FavoritesPage 가 편집 중일 때만 등록되고, 닫히면 해제된다(상태·리스너·읽기/쓰기 없음).
import { useCallback } from 'react';
import { useNavigate as useRouterNavigate, type NavigateOptions, type To } from 'react-router-dom';

type Guard = { isDirty: () => boolean; request: (proceed: () => void) => void };
let activeGuard: Guard | null = null;
let bypass = false;

const onClickCapture = (event: MouseEvent) => {
  if (!activeGuard || bypass || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
  if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
  let url: URL; try { url = new URL(anchor.href, window.location.href); } catch { return; }
  if (url.origin !== window.location.origin || (url.pathname === window.location.pathname && url.search === window.location.search)) return;
  if (!activeGuard.isDirty()) return;
  event.preventDefault(); event.stopImmediatePropagation();
  activeGuard.request(() => { bypass = true; try { anchor.click(); } finally { bypass = false; } });
};

export const registerMusicNoteLeaveGuard = (guard: Guard) => {
  activeGuard = guard;
  document.addEventListener('click', onClickCapture, true);
  return () => { if (activeGuard === guard) { activeGuard = null; document.removeEventListener('click', onClickCapture, true); } };
};
export const isMusicNoteLeaveGuarded = () => Boolean(activeGuard?.isDirty());
// 미저장 편집이 없으면 즉시 proceed 하고 true, 있으면 확인창을 띄우고 false(사용자가 닫기를 고르면 proceed 가 실행된다).
export const guardMusicNoteLeave = (proceed: () => void): boolean => {
  if (activeGuard && !bypass && activeGuard.isDirty()) { activeGuard.request(proceed); return false; }
  proceed();
  return true;
};

// react-router 의 useNavigate 와 같은 시그니처. 미저장 가사 편집 중에만 이동을 멈춘다.
export function useNavigate() {
  const navigate = useRouterNavigate();
  return useCallback(((to: To | number, options?: NavigateOptions) => {
    guardMusicNoteLeave(() => { if (typeof to === 'number') navigate(to); else navigate(to, options); });
  }) as ReturnType<typeof useRouterNavigate>, [navigate]);
}
