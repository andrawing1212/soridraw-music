import { useEffect, useState } from 'react';
import { playbackTarget } from '../../lib/exploreSunoPlayback';
import './exploreSunoPlayer.css';

export type SunoRequest = {
  trigger: HTMLButtonElement;
  id: string;
  title: string;
  selected: string;
  primary?: string | null;
};

export function ExploreSunoPlayer({ request, close }: { request: SunoRequest; close: () => void }) {
  const [collapsed, setCollapsed] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setCollapsed(false); setFailed(false); }, [request]);
  const target = playbackTarget(request.selected, request.primary);
  return (
    <aside className="explore-suno" aria-label="Suno 플레이어"
      onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      <div className="explore-suno-heading">
        <strong title={request.title}>{request.title}</strong>
        {target && <a href={target.original} target="_blank" rel="noopener noreferrer">원본 열기 ↗</a>}
        {target?.frame && !failed && <button type="button" aria-expanded={!collapsed}
          onClick={() => setCollapsed(!collapsed)}>{collapsed ? '펼치기' : '접기'}</button>}
        <button type="button" onClick={close}>닫기</button>
      </div>
      {target?.frame && !failed ? (
        <div hidden={collapsed}>
          <iframe title={request.title + ' · Suno'} src={target.frame} referrerPolicy="no-referrer"
            onError={() => setFailed(true)} />
          <p>플레이어에서 재생을 눌러 주세요. 재생이 안 되면 원본을 열어 공개 상태를 확인해 주세요.</p>
        </div>
      ) : <p role="status">{failed ? '플레이어를 불러오지 못했습니다. 원본을 열어 주세요.'
        : target ? '이 단축 링크의 곡 ID를 확인할 수 없습니다. 원본을 열어 주세요.'
        : '지원하지 않는 Suno 링크입니다.'}</p>}
    </aside>
  );
}
