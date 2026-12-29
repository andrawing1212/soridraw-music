import { mayRetainHiddenPlayback } from './sunoFeatureGates';
import { dragMini } from './sunoLayout';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useFeatureAccess } from '../../hooks/useFeatureAccess';
import { playbackTarget } from '../../lib/exploreSunoPlayback';
import { resolveSunoShare } from '../../services/sunoShareResolveService';
import FeatureTestBadge from '../common/FeatureTestBadge';
import './exploreSunoPlayer.css';

// 공식 embed 재생에 필요한 권한만. same-origin 은 suno.com 자신의 출처(저장소·쿠키)이며 앱 출처가 아니다.
// 뺀 것: 앱 창 이동(top-navigation)·다운로드·모달·폼 전송.
const SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox';

export type SunoRequest = {
  trigger: HTMLButtonElement;
  id: string;
  title: string;
  selected: string;
  coverUrl?: string | null;
  primary?: string | null;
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

function SelectedSunoSong({ request, close, badge, legacy, mini, setMini }: PlayerProps) {
  const [localMini, setLocalMini] = useState(false);
  const collapsed = mini ?? localMini;
  const setCollapsed = setMini ?? setLocalMini;
  const origin = useRef<{id:number; x:number; y:number} | null>(null);
  const [failed, setFailed] = useState(false);
  const known = playbackTarget(request.selected, request.primary);
  const short = known && !known.frame ? known.original : null;
  const [resolved, setResolved] = useState<string | null | undefined>();
  useEffect(() => {
    if (!short) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      setResolved(null);
    }, 8000);
    void resolveSunoShare(short, controller.signal).then(frame => {
      clearTimeout(timer);
      if (!controller.signal.aborted) setResolved(frame);
    });
    return () => { clearTimeout(timer); controller.abort(); };
  }, [short]);
  const target = known && resolved ? { ...known, frame: resolved } : known;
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
    </div> : <p role="status">{short && resolved===undefined ? 'Suno 곡 주소를 확인하고 있습니다.' : '원본을 열어 주세요.'}</p>}
  </>;
  return (
    <>
      <button type="button" className="suno-thumb" hidden={!collapsed}
        aria-label={request.title + ' · 플레이어 펼치기 (재생 다시 시작)'} onClick={() => setCollapsed(false)}>
        {request.coverUrl ? <img alt="" referrerPolicy="no-referrer" src={request.coverUrl} /> : <span aria-hidden="true">♫</span>}
        <strong>{request.title}</strong>
      </button>
      <div className="suno-actions">
        <button type="button" className={collapsed ? "suno-handle" : "suno-handle suno-collapse-copy"} aria-expanded={!collapsed}
          aria-label={collapsed ? '플레이어 펼치기' : '플레이어 접기 (재생 종료)'}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            origin.current = {id:e.pointerId, x:e.clientX, y:e.clientY};
          }}
          onPointerCancel={() => { origin.current = null; }}
          onPointerUp={e => {
            const start = origin.current;
            if (!start || start.id !== e.pointerId) return;
            origin.current = null;
            const dx = e.clientX - start.x, dy = e.clientY - start.y;
            setCollapsed(Math.hypot(dx,dy) < 8 ? !collapsed : dragMini(collapsed,dx,dy));
          }}
          onClick={e => { if (e.detail === 0) setCollapsed(!collapsed); }}>
          {collapsed ? '⌃' : <><span>접기</span><span>재생 종료</span></>}
        </button>
        {target && <a aria-label="원본 열기" href={target.original} target="_blank" rel="noopener noreferrer">↗</a>}
        <button type="button" aria-label="닫기" onClick={close}>×</button>
      </div>
      <div className="suno-badge">{badge}</div>
      {target?.frame && !failed ? (
        (!collapsed || mayRetainHiddenPlayback(false)) && <div className="suno-frame">
          <iframe title={request.title + ' · Suno'} sandbox={SANDBOX} src={target.frame} referrerPolicy="no-referrer"
            onError={() => setFailed(true)} />
        </div>
      ) : <p hidden={collapsed} role="status">{failed ? '플레이어를 불러오지 못했습니다. 원본을 열어 주세요.'
        : short && resolved === undefined ? 'Suno 곡 주소를 확인하고 있습니다.'
        : target ? '이 단축 링크의 곡 ID를 확인할 수 없습니다. 원본을 열어 주세요.'
        : '지원하지 않는 Suno 링크입니다.'}</p>}
    </>
  );
}
