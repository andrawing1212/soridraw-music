import { mayRetainHiddenPlayback } from './sunoFeatureGates';
import { dragMini, fitsIntegratedToolbar } from './sunoLayout';
import { Link, useLocation } from 'react-router-dom';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type TouchEvent } from 'react';
import { useFeatureAccess } from '../../hooks/useFeatureAccess';
import { playbackTarget } from '../../lib/exploreSunoPlayback';
import { resolveSunoShare } from '../../services/sunoShareResolveService';
import FeatureTestBadge from '../common/FeatureTestBadge';
import './exploreSunoPlayer.css';

// 공식 embed 재생에 필요한 권한만. same-origin 은 suno.com 자신의 출처(저장소·쿠키)이며 앱 출처가 아니다.
// 뺀 것: 앱 창 이동(top-navigation)·다운로드·모달·폼 전송.
const SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';

function PublicSongMenuLink({request, close}: {request: Omit<SunoRequest, 'trigger'>; close:()=>void}) {
  const location = useLocation();
  if (!request.author?.uid) return null;
  const destination = location.pathname === '/explore' ? location.pathname + location.search
    : '/explore?profile=' + encodeURIComponent(request.author.uid);
  return <Link to={destination} state={{sunoMoreTrack:request.id}} onClick={close}>곡 더보기</Link>;
}

export type SunoRequest = {
  trigger: HTMLButtonElement;
  id: string;
  title: string;
  selected: string;
  coverUrl?: string | null;
  primary?: string | null;
  author?: { uid: string; name: string; avatarUrl?: string | null };
};

export function ExploreSunoPlayer({ request, close }: { request: SunoRequest; close: () => void }) {
  // 이 패널은 flag 가 열린 곳에서만 그려진다. 배지 판정용이며 비관리자에게는 추가 읽기·확인 요청이 없다.
  const access = useFeatureAccess('explore.sunoEmbedPlayback', { parentAllowed: true });
  if (!access.allowed) return null;
  return <SunoEmbedPlayer legacy request={request} close={close}
    badge={<FeatureTestBadge featureKey="explore.sunoEmbedPlayback" access={access} />} />;
}

type PlayerProps = {
  request: Omit<SunoRequest, 'trigger'>;
  close: () => void;
  badge?: ReactNode;
  legacy?: boolean;
  canRetainMini?: boolean;
  railClosed?: boolean;
  mini?: boolean;
  setMini?: (mini: boolean) => void;
};

// The host owns its page gate, selected song access and account lifecycle.
export function SunoEmbedPlayer(props: PlayerProps) {
  const { id, selected, primary } = props.request;
  return (
    <aside className={props.legacy ? "explore-suno-legacy" : "explore-suno"} aria-label="Suno 플레이어"
      onKeyDown={event => { if (event.key === 'Escape') props.close(); }}>
      <SelectedSunoSong key={JSON.stringify([id, selected, primary])} {...props} />
    </aside>
  );
}

function SelectedSunoSong({ request, close, badge, legacy, mini, setMini, railClosed = false, canRetainMini = false }: PlayerProps) {
  const [localMini, setLocalMini] = useState(false);
  const requestedMini = mini ?? localMini;
  const setCollapsed = setMini ?? setLocalMini;
  const origin = useRef<{id:number;x:number;y:number} | null>(null);
  // Set when a press became a drag: the click it may still produce is dropped.
  const swallowClick = useRef(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const known = playbackTarget(request.selected, request.primary);
  const short = known && !known.frame ? known.original : null;
  // A song already looked up in this session mounts its iframe on the first render.
  const [resolved, setResolved] = useState<string | null | undefined>(
    () => (short && resolveSunoShare.peek?.(short)) || undefined);
  useEffect(() => {
    if (!short) return;
    const cached = resolveSunoShare.peek?.(short);
    if (cached) { setResolved(cached); return; }
    // Selecting the same song again after a failure looks it up once more.
    // An address that already resolved is never replaced.
    setResolved(current => current || undefined);
    const controller = new AbortController();
    // The resolver bounds its own waits, so the lookup always settles.
    void resolveSunoShare(short, controller.signal).then(frame => {
      if (!controller.signal.aborted) setResolved(current => current || frame);
    });
    return () => controller.abort();
  }, [short, request]);
  const target = known && resolved ? { ...known, frame: resolved } : known;
  // Looking up a short link shows the card alone, with a note only once it takes long.
  const resolving = !!short && resolved === undefined;
  const canCollapse = !legacy && canRetainMini && !!target?.frame && !failed;
  // A new request always starts with the official player open. Only an explicit
  // collapse makes it small; a closed desktop rail never does it on its own.
  const collapsed = legacy ? requestedMini : canCollapse && requestedMini;
  // A frame load only says a document arrived, never that playback is ready.
  // This instance is keyed by song, so an earlier song's frame cannot set it.
  const [loaded, setLoaded] = useState(false);
  const framed = !!target?.frame && !failed;
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    setStalled(false);
    if (loaded || (legacy && framed)) return;
    const timer = setTimeout(() => setStalled(true), framed ? 15000 : 8000);
    return () => clearTimeout(timer);
  }, [legacy, loaded, framed, request]);
  // Nothing can be played: the card stays, with its controls inert.
  const unavailable = !!target && !framed && !resolving;
  const moreButton = useRef<HTMLButtonElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  // The frame fades in over the placeholder and takes no input until it does.
  // Its paint state is unknowable cross-origin: it may be usable while load waits
  // on slow resources, so show it after 1s at the latest.
  const [revealed, setRevealed] = useState(false);
  const [settled, setSettled] = useState(false);
  const shown = loaded || revealed;
  useEffect(() => {
    if (legacy || !framed) return;
    const timer = setTimeout(() => setRevealed(true), 1000);
    return () => clearTimeout(timer);
  }, [legacy, framed]);
  // Keep the placeholder under the frame until the fade is over.
  useEffect(() => {
    if (!loaded) return;
    const timer = setTimeout(() => setSettled(true), 180);
    return () => clearTimeout(timer);
  }, [loaded]);
  // Title and width only, so the toolbar does not move when the address resolves.
  useLayoutEffect(() => {
    const player = toolbar.current?.parentElement;
    if (!player) return;
    const fit = () => { player.toggleAttribute('data-integrated',
      !collapsed && fitsIntegratedToolbar(player.clientWidth, request.title, canCollapse)); };
    fit();
    const size = new ResizeObserver(fit);
    size.observe(player);
    return () => { size.disconnect(); player.removeAttribute('data-integrated'); };
  }, [collapsed, canCollapse, request.title]);
  useEffect(() => { if (railClosed) setMoreOpen(false); }, [railClosed]);
  // A page change during a short-link lookup has no frame to hide yet.
  const awaitingFrame = canRetainMini && resolving;
  // Revocation/error expands synchronously via the derived value, then clears
  // the stored request. A subsequently enabled flag never auto-collapses.
  useEffect(() => {
    if (!legacy && requestedMini && !canCollapse && !awaitingFrame) setCollapsed(false);
  }, [legacy, requestedMini, canCollapse, awaitingFrame, setCollapsed]);
  const changeMini = (next: boolean) => {
    if (!canCollapse) return;
    setMoreOpen(false);
    setCollapsed(next);
  };
  // A tap is left to the button's own click, so the layout cannot change before
  // that click is delivered and hand it to the page behind. Drags act on release:
  // the mouse only on the handle, touch and pen also on the rest of the app-owned
  // toolbar (implicit capture) and the grab strip. Nothing covers the frame.
  const gesture = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      swallowClick.current = false;
      origin.current = null;
      const from = e.target as Element;
      const handle = from.closest<HTMLButtonElement>('.suno-handle');
      if (!canCollapse || from.closest('.suno-more-menu')) return;
      if (!handle && (collapsed || e.pointerType === 'mouse')) return;
      if (e.pointerType === 'mouse') handle!.setPointerCapture(e.pointerId);
      origin.current = {id:e.pointerId,x:e.clientX,y:e.clientY};
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      const start = origin.current;
      if (!start || start.id !== e.pointerId) return;
      origin.current = null;
      const dx = e.clientX-start.x, dy = e.clientY-start.y;
      if (Math.hypot(dx,dy) < 8) return;
      swallowClick.current = true;
      const next = dragMini(collapsed,dx,dy);
      if (next !== collapsed) changeMini(next);
    },
    onPointerCancel: () => { origin.current = null; },
    onLostPointerCapture: () => { origin.current = null; },
    onTouchEnd: (e: TouchEvent) => { if (swallowClick.current) e.preventDefault(); },
    // detail 0 is a keyboard or scripted click, never the end of a drag.
    onClickCapture: (e: MouseEvent) => {
      if (!swallowClick.current || e.detail === 0) return;
      swallowClick.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
  if (legacy) return <>
    <div className="suno-legacy-actions">
      {badge}
      {target && <a aria-label="원본 열기" title="원본 열기" href={target.original} target="_blank" rel="noopener noreferrer">↗</a>}
      {target?.frame && !failed && <button type="button" aria-expanded={!collapsed}
        aria-label={collapsed ? '펼치기' : '접기 (재생 종료)'}
        className={collapsed ? undefined : 'suno-collapse-copy'}
        onClick={()=>setCollapsed(!collapsed)}>{collapsed ? '⌃' : <><span>접기</span><span>재생 종료</span></>}</button>}
      <button type="button" aria-label="닫기" onClick={close}>×</button>
    </div>
    {target?.frame && !failed ? (!collapsed || mayRetainHiddenPlayback(false)) && <div>
      <iframe title={request.title+' · Suno'} sandbox={SANDBOX} src={target.frame} referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>
    </div> : (!resolving || stalled) && <p role="status">원본을 열어 주세요.</p>}
  </>;
  return (
    <>
      {collapsed && <button type="button" className="suno-thumb"
        aria-label={request.title+' · 플레이어 펼치기'} onClick={()=>changeMini(false)}>
        {/* Marks the selected (active) song only: the embed reports no play or pause state. */}
        <span className="suno-art" aria-hidden="true">
          {request.coverUrl && <img alt="" referrerPolicy="no-referrer" src={request.coverUrl}/>}
          <span className="suno-ring"/>
          <span className="suno-eq"><i/><i/><i/><i/></span>
        </span>
        <strong><span>{request.title}</span></strong>
      </button>}
      {!collapsed && target && request.coverUrl && <img className="suno-cover" alt="" referrerPolicy="no-referrer" src={request.coverUrl}/>}
      {!collapsed && canCollapse && <div className="suno-grab" aria-hidden="true" {...gesture}/>}
      <div ref={toolbar} className="suno-toolbar" data-mini={collapsed} data-requires-rail={!collapsed} {...gesture} onKeyDown={e=>{
        if (moreOpen && e.key==='Escape') {
          e.stopPropagation(); e.preventDefault(); setMoreOpen(false); moreButton.current?.focus();
        }
      }}>
        <div className="suno-badge">{badge}</div>
        {!collapsed && request.author?.uid && <Link className="suno-author" draggable={false} to={'/explore?profile='+encodeURIComponent(request.author.uid)}
          aria-label={request.author.name+' 마이뮤즈'} title={request.author.name}>
          {request.author.avatarUrl && <img src={request.author.avatarUrl} referrerPolicy="no-referrer" alt=""/>}
          <span>{request.author.name}</span>
        </Link>}
        {canCollapse && <button type="button" className="suno-handle" aria-expanded={!collapsed}
          aria-label={collapsed ? '플레이어 펼치기' : '플레이어 접기'}
          onClick={() => changeMini(!collapsed)}>
          <span aria-hidden="true" className="suno-chevron"/>
        </button>}
        {target && <div className="suno-more">
          <button ref={moreButton} type="button" aria-label="더보기" aria-expanded={moreOpen} onClick={()=>setMoreOpen(!moreOpen)}>···</button>
          {moreOpen && <div className="suno-more-menu">
            {request.author && <PublicSongMenuLink request={request} close={()=>setMoreOpen(false)}/>}
            <a href={target.original} target="_blank" rel="noopener noreferrer">Suno에서 열기</a>
          </div>}
        </div>}
        <button type="button" className="suno-close" aria-label="닫기" onClick={close}>×</button>
      </div>
      {/* Drawn under the official frame and never takes input: an inert picture
          of the player until the frame's document arrives. */}
      {!collapsed && target && (!framed || !settled) && <div className="suno-loading" data-note={unavailable || stalled || undefined}>
        <span className="suno-loading-art" aria-hidden="true">
          {request.coverUrl && <img alt="" referrerPolicy="no-referrer" src={request.coverUrl}/>}
        </span>
        <strong>{request.title}</strong>
        <span className="suno-loading-controls" aria-hidden="true"><i/><i/></span>
        {(unavailable || stalled) && <span className="suno-loading-note" role="status">원본을 열어 주세요.</span>}
      </div>}
      {target?.frame && !failed ? (
        <div key="official-suno-frame" className="suno-frame" hidden={collapsed}>
          <iframe className={shown ? 'suno-ready' : undefined} inert={!shown} title={request.title + ' · Suno'} sandbox={SANDBOX} src={target.frame} referrerPolicy="no-referrer"
            onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
        </div>
      ) : !target && <p role="status">지원하지 않는 Suno 링크입니다.</p>}
    </>
  );
}
