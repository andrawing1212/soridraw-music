import { footerViewportOcclusion, routeEntryMini, studioDockInsets, studioRailDockBounds } from './sunoLayout';
import { isSoridrawPhoneDevice } from '../../services/themePreferences';
import LegacySunoDock from './LegacySunoDock';
import { LEGACY_EMBED, NOTE_EMBED, RESPONSIVE_EMBED, HIDDEN_EMBED, mayRetainHiddenPlayback, NOTE_PLAYER_REGISTRY, useNotePlaybackAccess, useResponsivePlayback, resolveResponsiveSession } from './sunoFeatureGates';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useGlobalPlayer } from '../../contexts/GlobalPlayerContext';
import { useFeatureAccess } from '../../hooks/useFeatureAccess';
import { FEATURE_DEFINITIONS } from '../../constants/featureRegistry';
import { EXPLORE_PUBLICATION_SYNC_EVENT } from '../../services/userDomainSyncService';
import FeatureTestBadge from '../common/FeatureTestBadge';
import { SunoEmbedPlayer } from './ExploreSunoPlayer';
import { useSunoSession, stopSession, type Session } from './sunoSession';


type Gates = { uid: string | null; explore: boolean; note: boolean };
export default function SunoDock(gates: Gates) {
  const session = useSunoSession();
  return session && <ActiveDock session={session} gates={gates} />;
}

function ActiveDock({ session, gates }: { session: Session; gates: Gates }) {
  const note = session.source === 'note';
  const registry = note ? NOTE_PLAYER_REGISTRY : FEATURE_DEFINITIONS;
  const exploreAccess = useFeatureAccess(LEGACY_EMBED, {parentAllowed: !note && gates.explore});
  const noteAccess = useNotePlaybackAccess(note && gates.note);
  const access = note ? noteAccess : exploreAccess;
  const responsive = useResponsivePlayback(note, gates[session.source]);
  const layoutPin = useRef<{session:Session;responsive:boolean} | null>(null);
  layoutPin.current = resolveResponsiveSession(layoutPin.current,session,responsive.allowed && !responsive.loading);
  const allowed = session.uid === gates.uid && access.allowed && !access.loading && (!note || !!session.uid);
  const hiddenAccess = useFeatureAccess(HIDDEN_EMBED, {
    parentAllowed: allowed && layoutPin.current.responsive,
    registry,
  });
  const canRetainMini = mayRetainHiddenPlayback(hiddenAccess);
  const { audioRef } = useGlobalPlayer();
  useLayoutEffect(() => {
    if (!allowed) return stopSession(session);
    const audio = audioRef.current;
    audio?.pause();
    const stop = () => { if (!audio?.paused) stopSession(session); };
    const onPublication = (event: Event) => {
      const signal = (event as CustomEvent).detail;
      if (!note && signal?.status === 'private' && signal.trackId === session.id) stopSession(session);
    };
    audio?.addEventListener('play', stop);
    window.addEventListener(EXPLORE_PUBLICATION_SYNC_EVENT, onPublication);
    return () => {
      audio?.removeEventListener('play', stop);
      window.removeEventListener(EXPLORE_PUBLICATION_SYNC_EVENT, onPublication);
    };
  }, [allowed, session, audioRef, note]);

  if (!allowed) return null;
  const close = () => {
    stopSession(session);
    if (session.source === 'explore' && session.trigger.isConnected) session.trigger.focus({preventScroll:true});
  };
  const useNew = layoutPin.current.responsive;
  const badge = <>{<FeatureTestBadge featureKey={note ? NOTE_EMBED : LEGACY_EMBED} access={access} registry={registry}/>}
    {useNew && <FeatureTestBadge featureKey={RESPONSIVE_EMBED} access={responsive} registry={registry}/>}</>;
  return useNew
    ? <ResponsiveDock session={session} close={close} badge={badge} canRetainMini={canRetainMini}/>
    : <LegacySunoDock session={session} close={close} badge={badge}/>;
}

function ResponsiveDock({session,close,badge,canRetainMini}:{session:Session;close:()=>void;badge:React.ReactNode;canRetainMini:boolean}) {
  const {pathname}=useLocation();
  const [railClosed,setRailClosed]=useState(false);
  const [railNotice,setRailNotice]=useState(false);
  const host=useRef<HTMLDivElement>(null);
  // Collapse belongs to one request: a newly selected song starts open.
  const [miniSession,setMiniSession]=useState<Session|null>(null);
  const previousPath=useRef(pathname);
  // Phones: entering Explore expands, entering any other page collapses. Only with
  // the hidden-playback grant; without it the player stays visible. The same iframe
  // stays mounted and no playback command is sent.
  useLayoutEffect(() => {
    const next = routeEntryMini(previousPath.current, pathname);
    previousPath.current = pathname;
    if (next === null || !(isSoridrawPhoneDevice() || window.matchMedia('(max-width: 639px)').matches)) return;
    setMiniSession(next && canRetainMini ? session : null);
  }, [pathname]);
  // Keep the portal and iframe in place. Only measure the current route's hosts.
  useLayoutEffect(() => {
    const dock = host.current;
    if (!dock) return;
    let nodes: (HTMLElement | null)[] = [];
    let scrollFrame = 0;
    function measure() {
      const [rail, pane, divider, builder, main, bar, toggle] = nodes;
      const studio = pathname === '/studio';
      // Large-screen tablets keep the existing bottom dock, even if their
      // landscape viewport exceeds the desktop rail CSS breakpoint.
      const tabletLike = window.matchMedia('(pointer: coarse)').matches ||
        /iPad|Android|Tablet/i.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const desktopRail = studio && innerWidth >= 1100 && !tabletLike &&
        document.documentElement.getAttribute('data-soridraw-device') !== 'phone' &&
        document.documentElement.getAttribute('data-soridraw-theme') === 'studio-black';
      dock!.toggleAttribute('data-suno-rail', desktopRail);
      if (desktopRail) {
        // Use a measured width, not two insets relative to different scrollbar gutters.
        const viewport = document.documentElement.clientWidth;
        const rect = rail?.getBoundingClientRect();
        const bounds = studioRailDockBounds(
          rect && rect.width > 0 ? rect : {left:Math.max(0,viewport-292),right:viewport,top:0,bottom:innerHeight},
          viewport,innerHeight);
        dock!.toggleAttribute('data-suno-rail-thumb', bounds.thumbOnly);
        dock!.style.setProperty('--pane-left',bounds.left+'px');
        dock!.style.setProperty('--rail-card-width',bounds.width+'px');
        setRailClosed(bounds.thumbOnly);
        dock!.style.setProperty('--suno-rail-bottom',bounds.bottom+'px');
        for (const control of [bar,toggle]) control?.removeAttribute('data-suno-lift');
        document.body.style.removeProperty('--suno-builder-top');
        document.body.style.setProperty('--suno-measured-height',dock!.getBoundingClientRect().height+'px');
        return;
      }
      setRailClosed(false);
      dock!.removeAttribute('data-suno-rail-thumb');
      dock!.style.removeProperty('--suno-rail-bottom');
      const folded = pane?.getAttribute('aria-hidden') === 'true';
      const box = (folded ? builder : pane)?.getBoundingClientRect();
      const hit = divider?.getBoundingClientRect();
      const { left, right } = studio ? studioDockInsets(document.documentElement.clientWidth,
        folded ? null : pane?.getBoundingClientRect(), builder?.getBoundingClientRect(), hit,
        document.querySelector('.soridraw-studio-left-panel')?.getBoundingClientRect(),
        rail?.getBoundingClientRect()) : { left: 0, right: 0 };
      dock!.style.setProperty('--pane-left', left + 'px');
      dock!.style.setProperty('--pane-right', right + 'px');
      // Only lift floating controls that share horizontal space with this dock.
      // Measuring x only avoids feedback when the vertical offset changes.
      const edge = document.documentElement.clientWidth - right;
      for (const control of [bar, toggle]) {
        if (!control) continue;
        const rect = (control.querySelector('.soridraw-studio-action-panel') || control).getBoundingClientRect();
        control.toggleAttribute('data-suno-lift', studio && rect.width > 0 &&
          rect.right > left && rect.left < edge);
      }
      document.body.style.setProperty('--suno-builder-top', (studio && folded && box ? Math.max(0,box.top) : 0) + 'px');
      document.body.style.setProperty('--suno-measured-height',dock!.getBoundingClientRect().height+'px');
    }
    // Measure the unshifted anchor and portal scope, never the adjusted height.
    function fitOverlays() {
      const menu = nodes[8], scope = nodes[9], footer = nodes[10];
      if (!menu && !scope && !footer) return;
      const box = dock!.getBoundingClientRect();
      // The footer remains in normal document flow, with a measured scroll
      // reservation below it; only the area outside the available viewport is
      // clipped during scrolling. Its established z-index and hit tests above
      // the dock are unchanged. Never chase the footer with the player itself.
      if (footer) {
        const clip = dock!.hasAttribute('data-suno-rail') ? 0 : footerViewportOcclusion(footer.getBoundingClientRect(), box);
        if (clip > 0) {
          const value = clip + 'px';
          if (footer.style.getPropertyValue('--suno-footer-clip') !== value)
            footer.style.setProperty('--suno-footer-clip', value);
        } else footer.style.removeProperty('--suno-footer-clip');
      }
      const crosses = (rect: DOMRect) => rect.left < box.right && rect.right > box.left;
      if (scope) {
        const bounds = scope.getBoundingClientRect();
        const overlap = crosses(bounds) && bounds.top < box.bottom ? Math.max(0, bounds.bottom - box.top) : 0;
        scope.style.setProperty('--suno-overlap', overlap + 'px');
      }
      const anchor = menu?.offsetParent;
      if (!menu || !anchor) return;
      const origin = anchor.getBoundingClientRect();
      const top = origin.top + menu.offsetTop;
      const height = menu.scrollHeight + 2;
      const shift = '--suno-menu-shift', limit = '--suno-menu-limit';
      if (!crosses(menu.getBoundingClientRect()) || top + height <= box.top || top >= box.bottom) {
        menu.style.removeProperty(shift);
        menu.style.removeProperty(limit);
        return;
      }
      const pane = menu.closest('#soridraw-studio-result-pane')?.getBoundingClientRect();
      const floor = Math.min(box.top, pane?.bottom ?? innerHeight) - 8;
      const ceiling = Math.max(0, pane?.top ?? 0) + 8;
      const above = origin.top - 4 - ceiling;
      const below = floor - top;
      const flip = above > below;
      const room = Math.max(0, flip ? above : below);
      const start = flip ? origin.top - 4 - Math.min(height, room) : top;
      menu.style.setProperty(shift, (start - top) + 'px');
      menu.style.setProperty(limit, room + 'px');
    }
    function onScroll() {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => {
        scrollFrame = 0;
        fitOverlays();
      });
    }
    function measureAndFit() { measure(); fitOverlays(); }
    function releaseOverlays() {
      nodes[8]?.style.removeProperty('--suno-menu-shift');
      nodes[8]?.style.removeProperty('--suno-menu-limit');
      nodes[9]?.style.removeProperty('--suno-overlap');
      nodes[10]?.style.removeProperty('--suno-footer-clip');
      window.removeEventListener('scroll',onScroll,true);
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      scrollFrame = 0;
    }
    const size = new ResizeObserver(measureAndFit);
    function bind() {
      const next = ['.soridraw-studio-dashboard-panel','#soridraw-studio-result-pane',
        'body > .soridraw-studio-splitter','#soridraw-studio-builder-pane','.soridraw-studio-main',
        'body > .soridraw-studio-action-bar--tracking[data-soridraw-placement="floating"]',
        'body > .soridraw-studio-action-collapsed[data-soridraw-placement="floating"]',
        'body > .soridraw-studio-action-bar--tracking .soridraw-studio-action-panel',
        '.soridraw-musicnote-page-shell [data-more-menu-panel="true"]',
        '.soridraw-studio-center-modal-host .soridraw-detail-modal-portal-scope:has(.soridraw-musicnote-detail-panel)',
        '.soridraw-app-footer', '.soridraw-app-root']
        .map(selector => document.querySelector<HTMLElement>(selector));
      // Only observe document content height on routes with the footer.
      if (!next[10]) next[11] = null;
      if (next.every((node,i) => nodes[i] === node)) return;
      for (const control of nodes.slice(5,7)) control?.removeAttribute('data-suno-lift');
      releaseOverlays();
      size.disconnect();
      nodes = next;
      if (nodes[8] || nodes[10]) window.addEventListener('scroll',onScroll,{capture:true,passive:true});
      size.observe(dock!);
      for (const node of nodes) if (node) size.observe(node);
      measureAndFit();
    }
    // Preserve both the stored preference and the mounted frame. The temporary
    // width is CSS-only. Closing the rail while the player is open is an explicit
    // collapse when a compact grant exists; otherwise the rail has to stay open.
    let noticeTimer: number | undefined;
    function explainRail(event: MouseEvent) {
      if (!(event.target instanceof Element) ||
          !event.target.closest('.soridraw-studio-page-frame > .soridraw-studio-right-rail-collapse-toggle') ||
          !dock!.matches('[data-suno-rail]') ||
          !dock!.querySelector('[data-requires-rail="true"]')) return;
      const handle=dock!.querySelector<HTMLButtonElement>('.suno-handle');
      if (handle) {
        handle.click();
        // An open preference closes as usual. A temporarily widened rail is
        // already stored as closed, so the native toggle must not reopen it.
        if (!document.querySelector('.soridraw-studio-page-frame.is-right-rail-collapsed')) return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (handle) return;
      setRailNotice(true);
      window.clearTimeout(noticeTimer);
      noticeTimer=window.setTimeout(()=>setRailNotice(false),4000);
    }
    document.addEventListener('click',explainRail,true);
    bind();
    const observer = new MutationObserver(records => {
      bind();
      if (records.some(r => r.target === nodes[1] || r.target === nodes[0]?.parentElement)) measureAndFit();
    });
    observer.observe(document.body,{childList:true, subtree:true, attributes:true, attributeFilter:['aria-hidden','data-soridraw-placement']});
    window.addEventListener('resize',measureAndFit);
    window.addEventListener('soridraw-studio-frame-resize',measureAndFit);
    window.addEventListener('soridraw-theme-change',measureAndFit);
    return () => {
      document.body.style.removeProperty('--suno-builder-top');
      document.removeEventListener('click',explainRail,true);
      window.clearTimeout(noticeTimer);
      setRailNotice(false);
      document.body.style.removeProperty('--suno-measured-height');
      for (const control of nodes.slice(5,7)) control?.removeAttribute('data-suno-lift');
      releaseOverlays();
      size.disconnect();
      observer.disconnect();
      dock.removeAttribute('data-suno-rail');
      dock.removeAttribute('data-suno-rail-thumb');
      dock.style.removeProperty('--suno-rail-bottom');
      window.removeEventListener('resize',measureAndFit);
      window.removeEventListener('soridraw-studio-frame-resize',measureAndFit);
      window.removeEventListener('soridraw-theme-change',measureAndFit);
    };
  }, [pathname]);

  // Estimated official title width: how far left the creator may move.
  const titleWidth=Array.from(session.title).reduce((sum,char)=>sum+(char.codePointAt(0)! >= 0x1100 ? 15 : 10.5),0);
  return createPortal(
    <div ref={host} className="suno-dock" data-selection-keep="true"
      style={{'--suno-title-w':titleWidth+'px'} as React.CSSProperties}
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}>
      <SunoEmbedPlayer railClosed={railClosed} request={session} close={close} badge={badge} canRetainMini={canRetainMini}
        mini={miniSession===session} setMini={next => setMiniSession(next ? session : null)} />
      {railNotice && <div className="suno-rail-notice" role="status">재생을 유지하려면 오른쪽 메뉴를 열어 두세요. 플레이어를 닫으면 메뉴를 접을 수 있어요.</div>}
    </div>, document.body);
}
