// #1603 Music Note 가사 플로팅 버전 도크. 화면 상태만 다룬다(Firestore·AI 호출 없음, hover/선택은 R0/W0).
// 배치(화면 좌→우): 3, 2, 1, 원본, 전광판(앵커). 앵커 아래에 선택 중인 생성본의 저장된 수정본 A/B/C 세로 버튼.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  EDIT_LETTERS, GENERATION_NUMBERS, lyricVersionLabel,
  type EditLetter, type GenerationNumber, type ParentNumber, type ResolvedLyricVersions, type VersionNodeKey,
} from '../lib/musicNoteLyricVersions1603';

export const LYRIC_DOCK_COLLAPSE_MS = 3000;
const TOUCH_DELETE_VISIBLE_MS = 3500;

export type LyricDockEditTarget = { parent: ParentNumber; letter: EditLetter | null };
type Props = {
  versions: ResolvedLyricVersions;
  viewKey: VersionNodeKey | null;
  disabled?: boolean;
  readOnly?: boolean;
  // 편집 중에는 저장 위치(A/B/C)만 고르고, 버전 전환·삭제는 막는다.
  edit?: LyricDockEditTarget | null;
  onSelectNode: (key: VersionNodeKey) => void;
  onPickLetter?: (letter: EditLetter) => void;
  onRequestDelete: (key: VersionNodeKey) => void;
  // 편집 중 저장 버튼을 눌렀는데 위치를 안 골랐을 때 펼쳐서 강조하기 위한 신호(값이 바뀔 때마다 1회).
  attentionSignal?: number;
};

const parentOfKey = (key: VersionNodeKey | null): ParentNumber => {
  if (!key || key === 'o') return 0;
  return Number(key[1]) as ParentNumber;
};

export function MusicNoteLyricVersionDock({ versions, viewKey, disabled, readOnly, edit, onSelectNode, onPickLetter, onRequestDelete, attentionSignal }: Props) {
  const [open, setOpen] = useState(false);
  const [deleteKey, setDeleteKey] = useState<VersionNodeKey | null>(null); // 터치로 선택한 뒤 잠시만 보이는 X
  const rootRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const anchorPointer = useRef('');
  const editing = Boolean(edit);

  const clearCloseTimer = useCallback(() => { if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; } }, []);
  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimer.current = setTimeout(() => { closeTimer.current = null; setOpen(false); }, LYRIC_DOCK_COLLAPSE_MS);
  }, [clearCloseTimer]);
  useEffect(() => () => { clearCloseTimer(); if (deleteTimer.current) clearTimeout(deleteTimer.current); }, [clearCloseTimer]);

  // 터치/바깥 탭/Escape 로 닫기. 마우스는 hover 영역을 벗어난 뒤 3초(재진입 시 취소).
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

  const showDeleteFor = (key: VersionNodeKey, pointerType: string) => {
    if (pointerType !== 'touch' && pointerType !== 'pen') return;
    setDeleteKey(key);
    if (deleteTimer.current) clearTimeout(deleteTimer.current);
    deleteTimer.current = setTimeout(() => setDeleteKey(null), TOUCH_DELETE_VISIBLE_MS);
  };

  const selectedParent = editing ? edit!.parent : parentOfKey(viewKey);
  const label = editing
    ? `${edit!.parent === 0 ? (versions.originStatus === 'unconfirmed' ? '현재' : '원본') : edit!.parent}-${edit!.letter ?? '?'}`
    : lyricVersionLabel(versions, viewKey);
  const items: Array<{ key: VersionNodeKey; text: string }> = [];
  for (const n of [...GENERATION_NUMBERS].reverse() as GenerationNumber[]) if (versions.gens[n]) items.push({ key: `g${n}` as VersionNodeKey, text: String(n) });
  const hasBase = Boolean(versions.base);
  const originText = versions.originStatus === 'unconfirmed' ? '현재' : '원본';
  const savedLetters = EDIT_LETTERS.filter(x => Boolean(versions.edits[selectedParent]?.[x]));
  const letters: EditLetter[] = editing ? [...EDIT_LETTERS] : savedLetters;
  const interactive = !disabled;
  // 순차 스프링: 앵커에 가까운 것부터 펼치고(보이는 순서 기준 delay), 접을 때는 먼 것부터 접힌다.
  const rowItems = [...items, ...(hasBase ? [{ key: 'o' as VersionNodeKey, text: originText }] : [])];
  const total = rowItems.length;

  const buttonProps = (key: VersionNodeKey, index: number, total: number, size: 'sm' | 'origin') => {
    const active = !editing && viewKey === key;
    const keyParent = key === 'o' ? 0 : Number(key[1]);
    const parentActive = !active && (editing || (viewKey !== null && viewKey[0] === 'e')) && keyParent === selectedParent;
    const order = open ? (total - 1 - index) : index; // 열림: 앵커 쪽(오른쪽, 마지막 index)이 먼저
    return {
      active, parentActive,
      className: [
        'soridraw-lyric-dock-btn', size === 'origin' ? 'soridraw-lyric-dock-origin' : 'soridraw-lyric-dock-num',
        active ? 'is-active' : '', parentActive ? 'is-parent' : '',
      ].filter(Boolean).join(' '),
      style: { ['--dock-i' as any]: order } as React.CSSProperties,
    };
  };

  return (
    <div ref={rootRef} className={'soridraw-lyric-dock' + (open ? ' is-open' : '') + (editing ? ' is-editing' : '')}
      data-open={open ? 'true' : 'false'}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') { clearCloseTimer(); if (interactive) setOpen(true); } }}
      onPointerLeave={(event) => { if (event.pointerType === 'mouse' && open) scheduleClose(); }}
      onFocus={() => clearCloseTimer()}
      onBlur={(event) => { if (open && !rootRef.current?.contains(event.relatedTarget as Node | null)) scheduleClose(); }}>
      <div className="soridraw-lyric-dock-row" role="group" aria-label="가사 버전">
        {rowItems.map((item, index) => {
          const isOrigin = item.key === 'o';
          const props = buttonProps(item.key, index, total, isOrigin ? 'origin' : 'sm');
          const deletable = !isOrigin && !editing && !readOnly;
          return (
            <div key={item.key} className={'soridraw-lyric-dock-cell' + (deleteKey === item.key ? ' show-delete' : '')} style={props.style} aria-hidden={open ? undefined : true}>
              <button type="button" tabIndex={open ? 0 : -1} disabled={!interactive || editing}
                aria-pressed={props.active} aria-label={isOrigin ? (versions.originStatus === 'unconfirmed' ? '현재 가사(임시 기준)' : '원본 가사') : `추가 생성 ${item.text}`}
                title={isOrigin && versions.originStatus === 'unconfirmed' ? '원본이 확정되지 않아 현재 가사를 임시 기준으로 사용합니다' : undefined}
                className={props.className}
                onPointerUp={(event) => { if (deletable) showDeleteFor(item.key, event.pointerType); }}
                onClick={() => onSelectNode(item.key)}>{item.text}</button>
              {deletable && (
                <button type="button" tabIndex={open ? 0 : -1} aria-label={`추가 생성 ${item.text} 삭제`} className="soridraw-lyric-dock-x"
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={(event) => { event.stopPropagation(); onRequestDelete(item.key); }}><X aria-hidden="true" /></button>
              )}
            </div>
          );
        })}
        <button type="button" data-dock-anchor aria-expanded={open} aria-label={`현재 가사 ${label}. 버전 선택 ${open ? '닫기' : '열기'}`}
          className={'soridraw-lyric-dock-anchor' + (editing && edit!.letter === null ? ' needs-letter' : '')}
          onPointerDown={(event) => { anchorPointer.current = event.pointerType; }}
          // 마우스는 hover 로 이미 열려 있으므로 클릭이 다시 닫지 않는다(터치·키보드는 토글).
          onClick={() => { const mouse = anchorPointer.current === 'mouse'; anchorPointer.current = ''; clearCloseTimer(); setOpen(v => (mouse ? true : !v)); }}>
          {label}
        </button>
      </div>
      {letters.length > 0 && (
        <div className="soridraw-lyric-dock-column" role="group" aria-label="수정본">
          {letters.map((letter, index) => {
            const saved = versions.edits[selectedParent]?.[letter];
            const key = `e${selectedParent}${letter}` as VersionNodeKey;
            const active = !editing && viewKey === key;
            const picked = editing && edit!.letter === letter;
            const state = picked ? 'is-picked' : active ? 'is-active' : saved ? 'is-saved' : 'is-empty';
            const deletable = !editing && !readOnly && Boolean(saved);
            return (
              <div key={letter} className={'soridraw-lyric-dock-cell' + (deleteKey === key ? ' show-delete' : '')} style={{ ['--dock-i' as any]: open ? index : letters.length - 1 - index } as React.CSSProperties}>
                <button type="button" tabIndex={open ? 0 : -1} disabled={!interactive}
                  aria-pressed={editing ? picked : active}
                  aria-label={editing ? `${letter}에 저장${saved ? ' (기존 수정본 있음)' : ' (빈 슬롯)'}` : `수정본 ${letter}`}
                  className={'soridraw-lyric-dock-btn soridraw-lyric-dock-letter ' + state}
                  onPointerUp={(event) => { if (deletable) showDeleteFor(key, event.pointerType); }}
                  onClick={() => { if (editing) onPickLetter?.(letter); else onSelectNode(key); }}>{letter}</button>
                {deletable && (
                  <button type="button" tabIndex={open ? 0 : -1} aria-label={`수정본 ${letter} 삭제`} className="soridraw-lyric-dock-x"
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => { event.stopPropagation(); onRequestDelete(key); }}><X aria-hidden="true" /></button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
