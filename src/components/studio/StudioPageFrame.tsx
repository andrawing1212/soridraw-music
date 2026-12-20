import React, { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useMediaQuery } from '../../lib/mediaQueryStore';
import { runStudioFoldTransition } from './studioFoldTransition';

const LEFT_RAIL_STORAGE_KEY = 'soridraw_studio_black_left_rail_collapsed_v1';
const RIGHT_RAIL_STORAGE_KEY = 'soridraw_studio_black_right_rail_collapsed_v1';

type RailViewport = 'mobile' | 'compact' | 'wide';

const getRailViewport = (): RailViewport => {
  if (typeof window === 'undefined') return 'wide';
  if (window.innerWidth < 1100) return 'mobile';
  if (window.innerWidth < 1600) return 'compact';
  return 'wide';
};

const readStoredRailState = (key: string, fallback: boolean) => {
  if (typeof window === 'undefined') return fallback;
  try {
    const stored = window.localStorage.getItem(key);
    return stored === null ? fallback : stored === 'true';
  } catch {
    return fallback;
  }
};

const readInitialLeftRailState = () => (
  getRailViewport() === 'compact'
    ? true
    : readStoredRailState(LEFT_RAIL_STORAGE_KEY, false)
);

const readInitialRightRailState = () => (
  getRailViewport() === 'compact'
    ? true
    : readStoredRailState(RIGHT_RAIL_STORAGE_KEY, false)
);

type StudioPageFrameProps = {
  workspaceView?: string;
  leftRail: ReactNode;
  rightRail: ReactNode;
  children: ReactNode;
  lockViewport?: boolean;
  compactMobileLayout?: boolean;
};

export default function StudioPageFrame({ workspaceView = 'create', leftRail, rightRail, children, lockViewport = true, compactMobileLayout = false }: StudioPageFrameProps) {
  const isMobileViewport = useMediaQuery('(max-width: 1099px)');
  const isWideViewport = useMediaQuery('(min-width: 1600px)', true);
  const railViewport: RailViewport = isMobileViewport ? 'mobile' : isWideViewport ? 'wide' : 'compact';
  // 646: compact mobile composition is a split-theme presentation choice, not
  // a generic viewport rule. Dark/light phone layouts keep their existing frame
  // behavior; only Studio Black explicitly opts into the single-page mobile shell.
  const isCompactWorkspace = compactMobileLayout && railViewport === 'mobile';
  const [isLeftRailCollapsed, setIsLeftRailCollapsed] = useState(readInitialLeftRailState);
  const [isRightRailCollapsed, setIsRightRailCollapsed] = useState(readInitialRightRailState);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const body = document.body;

    if (lockViewport) {
      root.classList.add('soridraw-studio-route-active');
      body.classList.add('soridraw-studio-route-active');
    }

    return () => {
      if (lockViewport) {
        root.classList.remove('soridraw-studio-route-active');
        body.classList.remove('soridraw-studio-route-active');
      }
      delete root.dataset.soridrawStudioWorkspaceView;
    };
  }, [lockViewport]);

  useLayoutEffect(() => {
    document.documentElement.dataset.soridrawStudioWorkspaceView = workspaceView;
  }, [workspaceView]);

  useLayoutEffect(() => {
    if (railViewport === 'compact') {
      // The rail geometry is part of the center workspace width. Commit the
      // compact rail state before paint so the builder never renders one frame
      // with the old 214px rail width and the new 64px center origin.
      setIsLeftRailCollapsed(true);
      setIsRightRailCollapsed(true);
      return;
    }

    if (railViewport === 'wide') {
      // Compact-session choices do not overwrite the user's PC preference.
      // Restore the wide-PC rail contract before paint for the same reason.
      setIsLeftRailCollapsed(readStoredRailState(LEFT_RAIL_STORAGE_KEY, false));
      setIsRightRailCollapsed(readStoredRailState(RIGHT_RAIL_STORAGE_KEY, false));
    }
  }, [railViewport]);

  useEffect(() => {
    if (railViewport !== 'wide') return;
    try {
      window.localStorage.setItem(LEFT_RAIL_STORAGE_KEY, String(isLeftRailCollapsed));
      window.localStorage.setItem(RIGHT_RAIL_STORAGE_KEY, String(isRightRailCollapsed));
    } catch {
      // Local storage is optional. The current session still keeps the state.
    }
  }, [isLeftRailCollapsed, isRightRailCollapsed, railViewport]);

  // APP468 (#1603): 문서 스크롤 분할 페이지의 footer는 프레임 바깥 형제라 레일 폭 변수를 상속받지 못한다.
  // 실제 표시 중인 양쪽 레일 폭(접힘/숨김/오른쪽 레일 없음 반영)을 documentElement 변수로 발행해
  // footer가 왼쪽 레일 오른쪽~오른쪽 레일 왼쪽의 중앙 폭에만 존재하게 한다. 상태 변경 시에만 1회 읽는다.
  const frameRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const clear = () => {
      root.style.removeProperty('--soridraw-footer-left-inset');
      root.style.removeProperty('--soridraw-footer-right-inset');
    };
    const frame = frameRef.current;
    if (lockViewport || isMobileViewport || isCompactWorkspace || !frame) {
      clear();
      return clear;
    }
    const left = frame.querySelector<HTMLElement>(':scope > .soridraw-studio-left-panel');
    const right = frame.querySelector<HTMLElement>(':scope > .soridraw-studio-dashboard-panel');
    const leftWidth = left && left.offsetWidth > 0 ? left.offsetWidth : 0;
    const rightWidth = right && right.offsetWidth > 0 ? right.offsetWidth : 0;
    root.style.setProperty('--soridraw-footer-left-inset', `${leftWidth}px`);
    root.style.setProperty('--soridraw-footer-right-inset', `${rightWidth}px`);
    return clear;
  }, [lockViewport, isMobileViewport, isCompactWorkspace, isLeftRailCollapsed, isRightRailCollapsed, railViewport, workspaceView]);

  useLayoutEffect(() => {
    // The grid columns have already changed in this commit. Notify the split
    // geometry owner synchronously, before paint, so its pixel builder width,
    // masthead and search coordinates are recalculated against the new center
    // width in the same frame. A deferred rAF here caused the visible
    // left/right overshoot when a rail was collapsed or expanded.
    window.dispatchEvent(new CustomEvent('soridraw-studio-frame-resize'));
  }, [isLeftRailCollapsed, isRightRailCollapsed]);

  return (
    <div
      ref={frameRef}
      className={`soridraw-studio-page-frame${isLeftRailCollapsed ? ' is-left-rail-collapsed' : ''}${isRightRailCollapsed ? ' is-right-rail-collapsed' : ''}${lockViewport ? '' : ' is-document-scroll'}`}
      data-rail-viewport={railViewport}
      data-workspace-view={workspaceView}
      data-compact-workspace={isCompactWorkspace ? 'true' : 'false'}
    >
      <div className="soridraw-studio-masthead-divider" aria-hidden="true" />
      {!isCompactWorkspace && leftRail}
      {!isCompactWorkspace && (
        <button
          type="button"
          className="soridraw-studio-left-rail-collapse-toggle"
          onClick={() => runStudioFoldTransition('rail', () => setIsLeftRailCollapsed((current) => !current))}
          aria-label={isLeftRailCollapsed ? '왼쪽 메뉴 펼치기' : '왼쪽 메뉴 접기'}
          title={isLeftRailCollapsed ? '왼쪽 메뉴 펼치기' : '왼쪽 메뉴 접기'}
          aria-expanded={!isLeftRailCollapsed}
        >
          <span className="soridraw-studio-panel-toggle-icon" aria-hidden="true" />
        </button>
      )}

      <div className="soridraw-studio-page-center">{children}</div>

      {!isCompactWorkspace && rightRail}
      {!isCompactWorkspace && (
        <button
          type="button"
          className="soridraw-studio-right-rail-collapse-toggle"
          onClick={() => runStudioFoldTransition('rail', () => setIsRightRailCollapsed((current) => !current))}
          aria-label={isRightRailCollapsed ? '오른쪽 메뉴 펼치기' : '오른쪽 메뉴 접기'}
          title={isRightRailCollapsed ? '오른쪽 메뉴 펼치기' : '오른쪽 메뉴 접기'}
          aria-expanded={!isRightRailCollapsed}
        >
          <span className="soridraw-studio-panel-toggle-icon is-right" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
