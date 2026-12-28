import { defaultMini } from './sunoLayout';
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

export const NOTE_PLAYER_FLAG = 'explore.sunoEmbedPlayback';
export const NOTE_PLAYER_REGISTRY = FEATURE_DEFINITIONS.map(entry =>
  entry.key === NOTE_PLAYER_FLAG ? { ...entry, parent: 'page.musicNote' } : entry
);

type Gates = { uid: string | null; explore: boolean; note: boolean };
export default function SunoDock(gates: Gates) {
  const session = useSunoSession();
  return session && <ActiveDock session={session} gates={gates} />;
}

function ActiveDock({ session, gates }: { session: Session; gates: Gates }) {
  const note = session.source === 'note';
  const registry = note ? NOTE_PLAYER_REGISTRY : FEATURE_DEFINITIONS;
  const access = useFeatureAccess(NOTE_PLAYER_FLAG, { parentAllowed: gates[session.source], registry });
  const allowed = session.uid === gates.uid && access.allowed && !access.loading && (!note || !!session.uid);
  const { audioRef } = useGlobalPlayer();
  const { pathname } = useLocation();
  const host = useRef<HTMLDivElement>(null);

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

  const [mini, setMini] = useState(() => defaultMini(innerWidth, pathname));
  useLayoutEffect(() => {
    const desktop = matchMedia('(min-width: 1100px)');
    const reset = () => setMini(defaultMini(innerWidth, pathname));
    reset();
    desktop.addEventListener('change', reset);
    return () => desktop.removeEventListener('change', reset);
  }, [pathname, session]);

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
    const size = new ResizeObserver(measure);
    function bind() {
      const next = ['.soridraw-studio-dashboard-panel','#soridraw-studio-result-pane',
        'body > .soridraw-studio-splitter','#soridraw-studio-builder-pane','.soridraw-studio-main',
        'body > .soridraw-studio-action-bar--tracking[data-soridraw-placement="floating"]',
        'body > .soridraw-studio-action-collapsed[data-soridraw-placement="floating"]',
        'body > .soridraw-studio-action-bar--tracking .soridraw-studio-action-panel']
        .map(selector => document.querySelector<HTMLElement>(selector));
      if (next.every((node,i) => nodes[i] === node)) return;
      for (const control of nodes.slice(5,7)) control?.removeAttribute('data-suno-lift');
      size.disconnect();
      nodes = next;
      for (const node of nodes) if (node) size.observe(node);
      measure();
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
      size.disconnect();
      observer.disconnect();
      window.removeEventListener('resize',measure);
    };
  }, [pathname, allowed, mini]);

  if (!allowed) return null;
  return createPortal(
    <div ref={host} className="suno-dock" data-mini={mini} data-selection-keep="true"
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}>
      <SunoEmbedPlayer request={session} mini={mini} setMini={setMini} close={() => {
        stopSession(session);
        if (session.source === 'explore' && session.trigger.isConnected) session.trigger.focus({ preventScroll: true });
      }} badge={<FeatureTestBadge featureKey={NOTE_PLAYER_FLAG} access={access} registry={registry} />} />
    </div>, document.body);
}
