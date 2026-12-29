import { defaultMini } from './sunoLayout';
import LegacySunoDock from './LegacySunoDock';
import { LEGACY_EMBED, NOTE_EMBED, RESPONSIVE_EMBED, NOTE_PLAYER_REGISTRY, useNotePlaybackAccess, useResponsivePlayback, resolveResponsiveSession } from './sunoFeatureGates';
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
    ? <ResponsiveDock session={session} close={close} badge={badge}/>
    : <LegacySunoDock session={session} close={close} badge={badge}/>;
}

function ResponsiveDock({session,close,badge}:{session:Session;close:()=>void;badge:React.ReactNode}) {
  const {pathname}=useLocation();
  const host=useRef<HTMLDivElement>(null);
  // Automatic minimization would kill or hide active audio. Keep official controls
  // visible across routes; explicit collapse unloads the frame until reopened.
  const [mini,setMini]=useState(()=>defaultMini(innerWidth,pathname));
  useLayoutEffect(()=>{setMini(false)},[session]);
  // Keep the portal and iframe in place. Only measure the current route's hosts.
  useLayoutEffect(() => {
    const dock = host.current;
    if (!dock) return;
    let nodes: (HTMLElement | null)[] = [];
    function measure() {
      const [rail, pane, divider, builder, main, bar, toggle] = nodes;
      const side = rail?.getBoundingClientRect();
      const thumb = !!(mini && innerWidth >= 1100 && pathname !== '/explore' &&
        side && side.width >= 100 && side.right <= innerWidth && side.left >= 0 &&
        !rail?.closest('.is-right-rail-collapsed'));
      dock!.toggleAttribute('data-thumb',thumb);
      const studio = pathname === '/studio';
      const folded = pane?.getAttribute('aria-hidden') === 'true';
      const box = (folded ? builder : pane)?.getBoundingClientRect();
      const hit = divider?.getBoundingClientRect();
      const area = studio ? (box && box.width >= 288 ? box : main?.getBoundingClientRect()) : undefined;
      let left = area?.width ? Math.max(0, area.left) : 0;
      let right = area?.width ? Math.max(0, innerWidth - area.right) : 0;
      if (studio && !folded && hit?.width && hit.left < (area?.right ?? 0) && hit.right > left) left = hit.right;
      if (thumb && side) {
        left = side.left + (side.width - 48) / 2;
        right = document.documentElement.clientWidth - left - 48;
      }
      dock!.style.setProperty('--pane-left', left + 'px');
      dock!.style.setProperty('--pane-right', right + 'px');
      // Only lift floating controls that share horizontal space with this dock.
      // Measuring x only avoids feedback when the vertical offset changes.
      const edge = document.documentElement.clientWidth - right;
      for (const control of [bar, toggle]) {
        if (!control) continue;
        const rect = (control.querySelector('.soridraw-studio-action-panel') || control).getBoundingClientRect();
        control.toggleAttribute('data-suno-lift', studio && !thumb && rect.width > 0 &&
          rect.right > left && rect.left < edge);
      }
      document.body.style.setProperty('--suno-builder-top', (studio && folded && box ? Math.max(0,box.top) : 0) + 'px');
    }
    // Measure the unshifted anchor and portal scope, never the adjusted height.
    function fitOverlays() {
      const menu = nodes[8], scope = nodes[9];
      if (!menu && !scope) return;
      const box = dock!.getBoundingClientRect();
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
    function releaseOverlays() {
      nodes[8]?.style.removeProperty('--suno-menu-shift');
      nodes[8]?.style.removeProperty('--suno-menu-limit');
      nodes[9]?.style.removeProperty('--suno-overlap');
      window.removeEventListener('scroll',fitOverlays,true);
    }
    const size = new ResizeObserver(() => { measure(); fitOverlays(); });
    function bind() {
      const next = ['.soridraw-studio-dashboard-panel','#soridraw-studio-result-pane',
        'body > .soridraw-studio-splitter','#soridraw-studio-builder-pane','.soridraw-studio-main',
        'body > .soridraw-studio-action-bar--tracking[data-soridraw-placement="floating"]',
        'body > .soridraw-studio-action-collapsed[data-soridraw-placement="floating"]',
        'body > .soridraw-studio-action-bar--tracking .soridraw-studio-action-panel',
        '.soridraw-musicnote-page-shell [data-more-menu-panel="true"]',
        '.soridraw-studio-center-modal-host .soridraw-detail-modal-portal-scope:has(.soridraw-musicnote-detail-panel)']
        .map(selector => document.querySelector<HTMLElement>(selector));
      if (next.every((node,i) => nodes[i] === node)) return;
      for (const control of nodes.slice(5,7)) control?.removeAttribute('data-suno-lift');
      releaseOverlays();
      size.disconnect();
      nodes = next;
      if (nodes[8]) window.addEventListener('scroll',fitOverlays,true);
      if (nodes[8] || nodes[9]) size.observe(dock!);
      for (const node of nodes) if (node) size.observe(node);
      measure();
      fitOverlays();
    }
    bind();
    const observer = new MutationObserver(records => {
      bind();
      if (records.some(r => r.target === nodes[1] || r.target === nodes[0]?.parentElement)) measure();
    });
    observer.observe(document.body,{childList:true, subtree:true, attributes:true, attributeFilter:['aria-hidden','data-soridraw-placement']});
    window.addEventListener('resize',measure);
    return () => {
      document.body.style.removeProperty('--suno-builder-top');
      for (const control of nodes.slice(5,7)) control?.removeAttribute('data-suno-lift');
      releaseOverlays();
      size.disconnect();
      observer.disconnect();
      window.removeEventListener('resize',measure);
    };
  }, [pathname, mini]);

  return createPortal(
    <div ref={host} className="suno-dock" data-mini={mini} data-selection-keep="true"
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}>
      <SunoEmbedPlayer request={session} mini={mini} setMini={setMini} close={close} badge={badge} />
    </div>, document.body);
}
