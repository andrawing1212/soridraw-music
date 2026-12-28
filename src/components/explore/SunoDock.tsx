import { useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useGlobalPlayer } from '../../contexts/GlobalPlayerContext';
import { useFeatureAccess, useFeatureVersionChoice } from '../../hooks/useFeatureAccess';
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
  const { canChoose } = useFeatureVersionChoice(NOTE_PLAYER_FLAG);
  const allowed = session.uid === gates.uid && access.allowed && !access.loading && (!note || canChoose);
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

  // Stay in one body portal. Only geometry changes when a lazy route or split pane mounts.
  useLayoutEffect(() => {
    if (!host.current) return;
    const dock = host.current;
    const footer = document.querySelector<HTMLElement>('.soridraw-app-footer');
    function avoidFooter() {
      const inset = footer ? Math.max(0, innerHeight - footer.getBoundingClientRect().top) : 0;
      dock.style.setProperty('--footer-inset', inset + 'px');
    }
    avoidFooter();
    let action: HTMLElement | null = null;
    let pane: HTMLElement | null = null;
    function measure() {
      const box = pane?.getBoundingClientRect();
      const split = box && box.width > 0 && pane?.getAttribute('aria-hidden') !== 'true';
      dock.style.setProperty('--pane-left', split ? Math.max(0, box.left) + 'px' : '0px');
      dock.style.setProperty('--pane-right', split ? Math.max(0, innerWidth - box.right) + 'px' : '0px');
      const bar = action?.getBoundingClientRect();
      const obstructs = bar && bar.height && bar.right > (split ? box.left : 0)
        && bar.left < (split ? box.right : innerWidth) && bar.bottom > innerHeight - 240;
      document.body.style.setProperty('--suno-action', obstructs ? Math.max(0, innerHeight - bar.top) + 'px' : '0px');
    }
    const size = new ResizeObserver(measure);
    const layout = new ResizeObserver(avoidFooter);
    layout.observe(document.body);
    if (footer) {
      layout.observe(footer);
      window.addEventListener('scroll', avoidFooter, { passive: true });
    }
    function bind() {
      const next = document.querySelector<HTMLElement>('#soridraw-studio-result-pane');
      const control = document.querySelector<HTMLElement>(
        'body > .soridraw-studio-action-collapsed, body > [data-soridraw-placement="floating"] .soridraw-studio-action-panel'
      );
      if (pane === next && action === control) return;
      action = control;
      size.disconnect();
      if (action) size.observe(action);
      pane = next;
      if (pane) {
        size.observe(pane);
        if (pane.parentElement) size.observe(pane.parentElement);
      }
      measure();
    }
    bind();
    measure();
    const observer = new MutationObserver(records => {
      if (records.some(record => record.target === pane && record.type === 'attributes')) measure();
      bind();
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-hidden', 'data-soridraw-placement'] });
    window.addEventListener('resize', measure);
    return () => {
      document.body.style.removeProperty('--suno-action');
      layout.disconnect();
      window.removeEventListener('scroll', avoidFooter);
      observer.disconnect();
      size.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [pathname, allowed]);

  if (!allowed) return null;
  return createPortal(
    <div ref={host} className="suno-dock" data-selection-keep="true"
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation(); }}>
      <SunoEmbedPlayer request={session} close={() => {
        stopSession(session);
        if (session.source === 'explore' && session.trigger.isConnected) session.trigger.focus({ preventScroll: true });
      }} badge={<FeatureTestBadge featureKey={NOTE_PLAYER_FLAG} access={access} registry={registry} />} />
    </div>, document.body);
}
