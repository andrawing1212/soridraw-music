import { useEffect, useState, type ReactNode } from 'react';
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
  primary?: string | null;
};

export function ExploreSunoPlayer({ request, close }: { request: SunoRequest; close: () => void }) {
  // 이 패널은 flag 가 열린 곳에서만 그려진다. 배지 판정용이며 비관리자에게는 추가 읽기·확인 요청이 없다.
  const access = useFeatureAccess('explore.sunoEmbedPlayback', { parentAllowed: true });
  if (!access.allowed) return null;
  return <SunoEmbedPlayer request={request} close={close}
    badge={<FeatureTestBadge featureKey="explore.sunoEmbedPlayback" access={access} />} />;
}

type PlayerProps = {
  request: Omit<SunoRequest, 'trigger'>;
  close: () => void;
  badge?: ReactNode;
};

// The host owns its page gate, selected song access and account lifecycle.
export function SunoEmbedPlayer(props: PlayerProps) {
  const { id, selected, primary } = props.request;
  return <SelectedSunoSong key={JSON.stringify([id, selected, primary])} {...props} />;
}

function SelectedSunoSong({ request, close, badge }: PlayerProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setCollapsed(false); setFailed(false); }, [request]);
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
  return (
    <aside className="explore-suno" aria-label="Suno 플레이어"
      onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      {badge}
      <div className="explore-suno-heading">
        <strong title={request.title}>{request.title}</strong>
        {target && <a href={target.original} target="_blank" rel="noopener noreferrer">원본 열기 ↗</a>}
        {target?.frame && !failed && <button type="button" aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}>{collapsed ? '펼치기' : '접기'}</button>}
        <button type="button" onClick={close}>닫기</button>
      </div>
      {target?.frame && !failed ? (
        <div hidden={collapsed}>
          <iframe title={request.title + ' · Suno'} sandbox={SANDBOX} src={target.frame} referrerPolicy="no-referrer"
            onError={() => setFailed(true)} />
          <p>플레이어에서 재생을 눌러 주세요. 재생이 안 되면 원본을 열어 공개 상태를 확인해 주세요.</p>
        </div>
      ) : <p role="status">{failed ? '플레이어를 불러오지 못했습니다. 원본을 열어 주세요.'
        : short && resolved === undefined ? 'Suno 곡 주소를 확인하고 있습니다.'
        : target ? '이 단축 링크의 곡 ID를 확인할 수 없습니다. 원본을 열어 주세요.'
        : '지원하지 않는 Suno 링크입니다.'}</p>}
    </aside>
  );
}
