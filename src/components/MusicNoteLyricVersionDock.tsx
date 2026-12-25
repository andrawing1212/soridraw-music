// #1603 가사 플로팅 버전 도크(Music Note·Studio 공용). 화면 상태만 다룬다(Firestore·AI 호출 없음, hover/선택은 R0/W0).
// 배치(화면 좌→우): [본문 상단 왼쪽 끝: 추가생성] ········ 원본, 1, 2, 3, 전광판(앵커). 앵커 아래에 선택 중인 버전의 저장된 수정본 A/B/C 세로 버튼.
// 편집 중: 가로 원본/번호 숨김, 전광판 + A/B/C(빈 슬롯 포함) 항상 펼침.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import {
  EDIT_LETTERS, GENERATION_NUMBERS, formatLyricStamp, lyricVersionLabel,
  type EditLetter, type GenerationNumber, type ParentNumber, type ResolvedLyricVersions, type VersionNodeKey,
} from '../lib/musicNoteLyricVersions1603';
import { scaleAnimationMs } from '../lib/animationScale';

export const LYRIC_DOCK_COLLAPSE_MS = 3000;
const TOUCH_DELETE_VISIBLE_MS = 3500;
const NOTIFY_SHAKE_MS = 1500;

export type LyricDockEditTarget = { parent: ParentNumber; letter: EditLetter | null };
// 비동기 생성 완료 알림: token 이 바뀔 때마다 1회. 펼쳐 있으면 해당 번호 버튼, 접혀 있으면 전광판이 짧게 흔들린다.
export type LyricDockNotify = { token: number; key: VersionNodeKey };
type Props = {
  versions: ResolvedLyricVersions;
  viewKey: VersionNodeKey | null;
  disabled?: boolean;
  readOnly?: boolean;
  // 비동기 추가생성 진행 중: 버전 보기는 허용하고 삭제·추가생성만 막는다.
  busy?: boolean;
  // 편집 중에는 저장 위치(A/B/C)만 고르고, 버전 전환·삭제는 막는다.
  edit?: LyricDockEditTarget | null;
  onSelectNode: (key: VersionNodeKey) => void;
  onPickLetter?: (letter: EditLetter) => void;
  onRequestDelete: (key: VersionNodeKey) => void;
  // 본문 상단 왼쪽 끝 '추가생성' 텍스트 버튼. 없으면 표시하지 않는다.
  onRegenerate?: () => void;
  regenDisabled?: boolean;
  regenTitle?: string;
  // 이 카드의 추가생성이 백그라운드로 진행 중이면 버튼에 '생성 중'을 표시한다.
  regenRunning?: boolean;
  // 편집 중 저장 버튼을 눌렀는데 위치를 안 골랐을 때 펼쳐서 강조하기 위한 신호(값이 바뀔 때마다 1회).
  attentionSignal?: number;
  notify?: LyricDockNotify | null;
};

const parentOfKey = (key: VersionNodeKey | null): ParentNumber => {
  if (!key || key === 'o') return 0;
  return Number(key[1]) as ParentNumber;
};

export function MusicNoteLyricVersionDock({ versions, viewKey, disabled, readOnly, busy, edit, onSelectNode, onPickLetter, onRequestDelete, onRegenerate, regenDisabled, regenTitle, regenRunning, attentionSignal, notify }: Props) {
  const [open, setOpen] = useState(false);
  const [deleteKey, setDeleteKey] = useState<VersionNodeKey | null>(null); // 터치로 선택한 뒤 잠시만 보이는 X
  const [shake, setShake] = useState<{ target: VersionNodeKey | 'anchor'; n: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shakeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorPointer = useRef('');
  // 마우스로 전광판을 눌러 접은 직후에는 포인터가 남아 있어도 다시 열지 않는다(전광판을 벗어났다 다시 들어오면 허용).
  const suppressHoverOpen = useRef(false);
  const openRef = useRef(false);
  openRef.current = open;
  const seenNotify = useRef(notify?.token ?? 0);
  const editing = Boolean(edit);

  const clearCloseTimer = useCallback(() => { if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; } }, []);
  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimer.current = setTimeout(() => { closeTimer.current = null; setOpen(false); }, LYRIC_DOCK_COLLAPSE_MS);
  }, [clearCloseTimer]);
  useEffect(() => () => {
    clearCloseTimer();
    if (deleteTimer.current) clearTimeout(deleteTimer.current);
    if (shakeTimer.current) clearTimeout(shakeTimer.current);
  }, [clearCloseTimer]);

  // 터치/바깥 클릭/Escape 로 즉시 닫기. 마우스는 hover 영역을 벗어난 뒤 3초(재진입 시 취소).
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) { clearCloseTimer(); setOpen(false); }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && rootRef.current?.contains(document.activeElement)) { event.stopPropagation(); clearCloseTimer(); setOpen(false); (rootRef.current.querySelector('[data-dock-anchor]') as HTMLElement | null)?.focus(); }
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey, true); };
  }, [open, clearCloseTimer]);
  useEffect(() => { if (attentionSignal) { clearCloseTimer(); setOpen(true); } }, [attentionSignal, clearCloseTimer]);
  useEffect(() => { setDeleteKey(prev => (!editing && prev === viewKey ? prev : null)); }, [viewKey, editing]);
  // 편집 모드 진입/종료 시 가로 펼침 상태는 초기화한다(편집 중에는 가로 줄을 쓰지 않는다).
  useEffect(() => { clearCloseTimer(); setOpen(false); }, [editing, clearCloseTimer]);
  useEffect(() => {
    if (!notify || notify.token === seenNotify.current) return;
    seenNotify.current = notify.token;
    setShake({ target: openRef.current && !editing ? notify.key : 'anchor', n: notify.token });
    if (shakeTimer.current) clearTimeout(shakeTimer.current);
    // 흔들림(CSS)이 길어지는 배율에서는 끝날 때까지 유지하고, 짧아지는 배율에서도 강조 표시 시간은 줄이지 않는다.
    shakeTimer.current = setTimeout(() => setShake(null), Math.max(NOTIFY_SHAKE_MS, scaleAnimationMs(NOTIFY_SHAKE_MS, 'animator')));
  }, [notify, editing]);

  const showDeleteFor = (key: VersionNodeKey, pointerType: string) => {
    if (pointerType !== 'touch' && pointerType !== 'pen') return;
    setDeleteKey(key);
    if (deleteTimer.current) clearTimeout(deleteTimer.current);
    deleteTimer.current = setTimeout(() => setDeleteKey(null), TOUCH_DELETE_VISIBLE_MS);
  };

  // 표시 중인 노드(편집 중이면 편집 부모). 기록이 없거나 확정 전 임시 기준이면 키가 없어도 원본을 보고 있는 것이다.
  const effectiveKey: VersionNodeKey | null = viewKey ?? (versions.originStatus !== 'confirmed' && versions.base ? 'o' : null);
  const selectedParent = editing ? edit!.parent : parentOfKey(effectiveKey);
  const parentSelected = editing || effectiveKey !== null;
  const label = editing
    ? `${edit!.parent === 0 ? '원본' : edit!.parent}-${edit!.letter ?? '?'}`
    : lyricVersionLabel(versions, viewKey);
  const hasBase = Boolean(versions.base);
  // 왼쪽부터 원본, 1, 2, 3(오른쪽 끝이 전광판). 삭제된 번호는 비워 둔다.
  const rowItems: Array<{ key: VersionNodeKey; text: string }> = [];
  if (hasBase) rowItems.push({ key: 'o', text: '원본' });
  for (const n of GENERATION_NUMBERS as readonly GenerationNumber[]) if (versions.gens[n]) rowItems.push({ key: `g${n}` as VersionNodeKey, text: String(n) });
  const total = rowItems.length;
  const savedLetters = EDIT_LETTERS.filter(x => Boolean(versions.edits[selectedParent]?.[x]));
  const letters: EditLetter[] = editing ? [...EDIT_LETTERS] : savedLetters;
  const interactive = !disabled;
  const rowOpen = open && !editing;
  const columnOpen = open || editing;

  return (
    <div className="soridraw-lyric-dock-bar" data-lyric-dock-bar>
      {onRegenerate && (
        <button type="button" className={'soridraw-lyric-regen-btn' + (regenRunning ? ' is-busy' : '')} disabled={regenDisabled || busy || editing} title={regenTitle}
          aria-busy={regenRunning ? true : undefined} onClick={onRegenerate}>
          {regenRunning ? <><Loader2 aria-hidden="true" className="soridraw-lyric-regen-spin" />생성 중</> : '추가생성'}
        </button>
      )}
      <div ref={rootRef} className={'soridraw-lyric-dock' + (open ? ' is-open' : '') + (editing ? ' is-editing' : '')}
        data-open={open ? 'true' : 'false'}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') { clearCloseTimer(); if (interactive && !editing && !suppressHoverOpen.current) setOpen(true); } }}
        onPointerLeave={(event) => { if (event.pointerType !== 'mouse') return; suppressHoverOpen.current = false; if (open) scheduleClose(); }}
        onFocus={() => clearCloseTimer()}
        onBlur={(event) => { if (open && !rootRef.current?.contains(event.relatedTarget as Node | null)) scheduleClose(); }}>
        <div className={'soridraw-lyric-dock-row' + (rowOpen ? ' is-open' : '')} role="group" aria-label="가사 버전" data-dock-row>
          {!editing && rowItems.map((item, index) => {
            const isOrigin = item.key === 'o';
            const active = parentSelected && (isOrigin ? 0 : Number(item.key[1])) === selectedParent;
            const deletable = !isOrigin && !readOnly && !busy;
            // 열림: 전광판과 가까운 것부터 3→2→1→원본, 닫힘: 원본→1→2→3 (있는 버튼만; 지연 순번이 작을수록 먼저 움직인다).
            const order = rowOpen ? total - 1 - index : index;
            return (
              <div key={item.key} className={'soridraw-lyric-dock-cell' + (deleteKey === item.key ? ' show-delete' : '')} style={{ ['--dock-i' as any]: order } as React.CSSProperties} aria-hidden={rowOpen ? undefined : true}>
                <button type="button" tabIndex={rowOpen ? 0 : -1} disabled={!interactive}
                  aria-pressed={active} aria-label={isOrigin ? '원본 가사' : `추가 생성 ${item.text}`}
                  data-dock-key={item.key}
                  className={'soridraw-lyric-dock-btn' + (active ? ' is-active' : '') + (shake?.target === item.key ? ' is-shake' : '')}
                  onPointerUp={(event) => { if (deletable) showDeleteFor(item.key, event.pointerType); }}
                  onClick={() => onSelectNode(item.key)}>{item.text}</button>
                {deletable && (
                  <button type="button" tabIndex={rowOpen ? 0 : -1} aria-label={`추가 생성 ${item.text} 삭제`} className="soridraw-lyric-dock-x"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => { event.stopPropagation(); onRequestDelete(item.key); }}><X aria-hidden="true" /></button>
                )}
              </div>
            );
          })}
          <button type="button" data-dock-anchor aria-expanded={editing ? undefined : open} aria-label={`현재 가사 ${label}. ${editing ? '저장 위치 선택' : `버전 선택 ${open ? '닫기' : '열기'}`}`}
            className={'soridraw-lyric-dock-btn soridraw-lyric-dock-anchor' + (editing && edit!.letter === null ? ' needs-letter' : '') + (shake?.target === 'anchor' ? ' is-notify' : '')}
            onPointerDown={(event) => { anchorPointer.current = event.pointerType; }}
            // 마우스는 hover 로 열려 있다가 다시 누르면 즉시 접고, 포인터가 남아 있어도 전광판을 벗어났다 들어오기 전에는 다시 열지 않는다(터치·키보드는 토글).
            onClick={() => {
              const mouse = anchorPointer.current === 'mouse'; anchorPointer.current = '';
              if (editing) return;
              clearCloseTimer();
              if (open) { if (mouse) suppressHoverOpen.current = true; setOpen(false); }
              else setOpen(true);
            }}>
            {label}
          </button>
        </div>
        {letters.length > 0 && (
          <div key={editing ? 'edit' + selectedParent : 'view' + selectedParent} className={'soridraw-lyric-dock-column' + (columnOpen ? ' is-open' : '')} role="group" aria-label="수정본" data-dock-column>
            {letters.map((letter, index) => {
              const saved = versions.edits[selectedParent]?.[letter];
              const key = `e${selectedParent}${letter}` as VersionNodeKey;
              const active = !editing && effectiveKey === key;
              const picked = editing && edit!.letter === letter;
              const state = picked || active ? 'is-active' : saved ? 'is-saved' : 'is-empty';
              const deletable = !editing && !readOnly && !busy && Boolean(saved);
              return (
                <div key={letter} className={'soridraw-lyric-dock-cell' + (deleteKey === key ? ' show-delete' : '')} style={{ ['--dock-i' as any]: columnOpen ? index : letters.length - 1 - index } as React.CSSProperties} aria-hidden={columnOpen ? undefined : true}>
                  <button type="button" tabIndex={columnOpen ? 0 : -1} disabled={!interactive}
                    aria-pressed={editing ? picked : active}
                    aria-label={editing ? `${letter}에 저장${saved ? ' (기존 수정본 있음)' : ' (빈 슬롯)'}` : `수정본 ${letter}`}
                    data-dock-key={key}
                    className={'soridraw-lyric-dock-btn soridraw-lyric-dock-letter ' + state}
                    onPointerUp={(event) => { if (deletable) showDeleteFor(key, event.pointerType); }}
                    onClick={() => { if (editing) onPickLetter?.(letter); else onSelectNode(key); }}>{letter}</button>
                  {deletable && (
                    <button type="button" tabIndex={columnOpen ? 0 : -1} aria-label={`수정본 ${letter} 삭제`} className="soridraw-lyric-dock-x"
                      onPointerDown={(event) => event.stopPropagation()}
                      onClick={(event) => { event.stopPropagation(); onRequestDelete(key); }}><X aria-hidden="true" /></button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// 가사 본문 오른쪽 아래의 작은 '마지막 수정 시각'. 값이 없으면 아무것도 그리지 않는다(가짜 날짜 금지).
export function LyricVersionStamp({ at }: { at: number | null }) {
  if (!at) return null;
  return <div className="soridraw-lyric-stamp" data-lyric-stamp title="이 버전의 마지막 수정 시각">{formatLyricStamp(at)}</div>;
}
