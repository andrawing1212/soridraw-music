import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';
import {
  GENERATION_NUMBERS, describeLyricEntry, linkedEditLetters, lyricHiddenEntryLabel, lyricVersionLabel, lyricVersionParentLabel,
  type EditLetter, type GenerationNumber, type ParentNumber, type ResolvedLyricVersions, type VersionNodeKey,
} from '../lib/musicNoteLyricVersions1603';

// #1603 가사 버전 확인창 공통 틀: PC/태블릿은 문구 길이에 맞춰 충분히 넓게(좁은 고정폭 금지), 모바일은 화면 안전 여백을 두고 자연 줄바꿈.
export function NoteVersionDialogShell({ label, title, children, actions, onClose, busy }: { label: string; title: string; children: React.ReactNode; actions: React.ReactNode; onClose: () => void; busy?: boolean }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); if (!busy) onClose(); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [busy, onClose]);
  return createPortal(
    <div data-selection-keep="true" data-floating-menu="true"
      className="fixed inset-0 z-[530] flex items-center justify-center overflow-y-auto bg-black/45 p-4 backdrop-blur-sm"
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => { event.stopPropagation(); if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div className="soridraw-lyric-version-dialog relative w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] rounded-2xl bg-[#1a1a1a] p-5 text-white shadow-[0_24px_70px_rgba(0,0,0,0.78),0_0_30px_rgba(0,0,0,0.36)] md:w-max md:min-w-[26rem] md:max-w-[min(46rem,calc(100vw-4rem))] md:p-6"
        role="dialog" aria-modal="true" aria-label={label}
        onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
        <h3 className="mb-3 text-xl font-black tracking-tight text-white">{title}</h3>
        <div className="break-words text-sm font-medium leading-6 text-white/80">{children}</div>
        <div className="mt-5 flex flex-col gap-2 md:flex-row-reverse md:justify-start">{actions}</div>
      </div>
    </div>, document.body);
}
export const noteDialogPrimary = 'flex items-center justify-center gap-2 rounded-xl bg-[#75464B] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#86555B] disabled:opacity-50';
export const noteDialogSecondary = 'flex items-center justify-center rounded-xl bg-[#444447] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#555559] disabled:opacity-50';


// 정리 대상을 개수가 아니라 항목으로 나열한다(무엇이 지워지는지 사용자가 확인할 수 있어야 한다). 최초 원본·현재·표시 중인 버전은 대상이 아니다.
export function NoteCleanupTargets({ versions, ids, heading }: { versions: ResolvedLyricVersions; ids: string[]; heading: string }) {
  const rows = versions.hidden.filter((h) => ids.includes(h.entry.id));
  if (!rows.length) return null;
  return (
    <div className="mt-3 rounded-xl border border-white/10 bg-black/25 p-3" data-testid="note-cleanup-targets">
      <p className="mb-1 text-xs font-bold text-[#FFC1BC]">{heading} ({rows.length}개)</p>
      <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-white/75">
        {rows.map((h) => { const d = describeLyricEntry(h.entry); return (
          <li key={h.entry.id} className="break-words"><b className="text-white/90">{lyricHiddenEntryLabel(versions, h)}</b> · {d.when} · “{d.preview}”</li>
        ); })}
      </ul>
      <p className="mt-1 text-[11px] text-white/50">최초 원본과 현재 가사, 화면에 보이는 버전은 지워지지 않습니다. 삭제한 기록은 복구할 수 없습니다.</p>
    </div>
  );
}

// ── 생성/저장/삭제/정리 확인창(Music Note·Studio 공용). 상태·저장 로직은 호출한 쪽이 갖고, 이 컴포넌트는 문구와 단추만 그린다. ────────────
export type LyricRegenDialogBase = { label: string; free: GenerationNumber | null; choice: GenerationNumber | null; provisional: boolean };
export type LyricVersionDialogBase =
  | { kind: 'save'; parent: ParentNumber; letter: EditLetter; replace: boolean }
  | { kind: 'delete'; key: VersionNodeKey }
  | { kind: 'cleanup'; stage: 'pick' | 'confirm'; picked: string[]; reason?: string };
const DUP_HEADING = '함께 정리되는 중복 기록(같은 위치에서 확실히 대체된 이전 버전)';

export function LyricRegenerateDialog<R extends LyricRegenDialogBase>({ dialog, versions, busy, onChoose, onConfirm, onClose }: {
  dialog: R; versions: ResolvedLyricVersions | null; busy: boolean; onChoose: (n: GenerationNumber | null) => void; onConfirm: () => void; onClose: () => void;
}) {
  const choice = dialog.choice;
  const linked = versions && choice ? linkedEditLetters(versions, choice) : [];
  const cleanup = versions?.duplicateIds.length || 0;
  return (
    <NoteVersionDialogShell label="가사 추가생성 확인" title="가사 추가생성" busy={busy} onClose={onClose}
      actions={<>
        <button type="button" disabled={busy || (dialog.free === null && !choice)} onClick={onConfirm} className={noteDialogPrimary}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{dialog.free === null ? '교체하고 생성' : '추가생성'}
        </button>
        <button type="button" disabled={busy} onClick={onClose} className={noteDialogSecondary}>취소</button>
      </>}>
      <p className="mb-1 text-xs font-bold text-white/55">생성 대상</p>
      <p className="mb-3 text-base font-bold text-[#FFC1BC]">{dialog.label}</p>
      <p>{dialog.provisional ? '최초 원본이 확정되지 않아 현재 가사를 기준으로 만듭니다. 기존 가사는 모두 보존됩니다.' : '최초 원본은 보호되어 삭제·교체되지 않으며, 원본을 기준으로 새 가사를 만듭니다.'}</p>
      {dialog.free !== null ? (
        <p className="mt-2">추가 생성 <b className="text-[#FFC1BC]">{dialog.free}</b>번 빈 자리에 새 가사를 만듭니다. 확인하면 창이 닫히고 생성은 백그라운드로 계속됩니다.</p>
      ) : (
        <div className="mt-2">
          <p>추가 생성 1·2·3이 모두 찼습니다. 교체할 번호를 선택해주세요(원본은 교체할 수 없습니다).</p>
          <div className="mt-3 flex gap-2" role="group" aria-label="교체할 번호">
            {GENERATION_NUMBERS.map((n) => (
              <button key={n} type="button" aria-pressed={choice === n} disabled={busy}
                onClick={() => onChoose(choice === n ? null : n)}
                className={cn('h-10 w-10 rounded-full border text-sm font-black transition-colors', choice === n ? 'border-[#FF7A72] bg-[#FF7A72] text-[#101010]' : 'border-white/20 bg-white/5 text-white/85 hover:border-[#FF7A72]')}>{n}</button>
            ))}
          </div>
          {choice && <p className="mt-3 text-[#FFC1BC]">{choice}번을 새 가사로 교체합니다. {linked.length ? `${choice}번에 연결된 수정본 ${linked.join('·')}(${linked.length}개)도 함께 삭제됩니다.` : '연결된 수정본은 없습니다.'}</p>}
          <p className="mt-2 text-xs text-white/55">새 가사 생성에 성공한 뒤에만 교체되며, 실패하거나 취소하면 기존 가사는 그대로 남습니다.</p>
        </div>
      )}
      {cleanup > 0 && versions && <NoteCleanupTargets versions={versions} ids={versions.duplicateIds} heading={DUP_HEADING} />}
    </NoteVersionDialogShell>
  );
}

export function LyricVersionConfirmDialog<D extends LyricVersionDialogBase>({ dialog, versions, busy, onChange, onClose, onConfirmSave, onConfirmDelete, onConfirmCleanup }: {
  dialog: D; versions: ResolvedLyricVersions | null; busy: boolean; onChange: (next: D) => void; onClose: () => void;
  onConfirmSave: (dialog: Extract<D, { kind: 'save' }>) => void; onConfirmDelete: (dialog: Extract<D, { kind: 'delete' }>) => void; onConfirmCleanup: (dialog: Extract<D, { kind: 'cleanup' }>) => void;
}) {
  const view = versions;
  if (dialog.kind === 'cleanup') {
    const hidden = view?.hidden || [];
    const pickedRows = hidden.filter((h) => dialog.picked.includes(h.entry.id));
    const dupIds = hidden.filter((h) => h.kind === 'duplicate').map((h) => h.entry.id);
    const freed = pickedRows.reduce((sum, h) => sum + describeLyricEntry(h.entry).bytes, 0);
    const toggle = (id: string) => onChange({ ...dialog, picked: dialog.picked.includes(id) ? dialog.picked.filter((x) => x !== id) : [...dialog.picked, id] });
    if (dialog.stage === 'confirm' && view) {
      return (
        <NoteVersionDialogShell label="이전 기록 정리 확인" title="선택한 기록 삭제" busy={busy} onClose={onClose}
          actions={<>
            <button type="button" disabled={busy || !pickedRows.length} className={noteDialogPrimary} onClick={() => onConfirmCleanup(dialog as Extract<D, { kind: 'cleanup' }>)}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}삭제
            </button>
            <button type="button" disabled={busy} className={noteDialogSecondary} onClick={() => onChange({ ...dialog, stage: 'pick' })}>목록으로</button>
            <button type="button" disabled={busy} className={noteDialogSecondary} onClick={onClose}>취소</button>
          </>}>
          <p>아래 이전 기록 <b className="text-[#FFC1BC]">{pickedRows.length}개</b>를 삭제합니다(약 {Math.max(1, Math.round(freed / 1024))}KB 확보).</p>
          <NoteCleanupTargets versions={view} ids={dialog.picked} heading="삭제 대상" />
          <p className="mt-2 text-xs text-white/55">연결된 수정본 영향: 화면에 보이는 원본·추가 생성 1~3·수정본 A·B·C와 현재 가사는 바뀌지 않습니다. 삭제는 기존 가사 저장 1회로 처리되며 실패하면 아무것도 지워지지 않습니다.</p>
        </NoteVersionDialogShell>
      );
    }
    return (
      <NoteVersionDialogShell label="이전 기록 정리" title="이전 기록 정리" busy={busy} onClose={onClose}
        actions={<>
          <button type="button" disabled={busy || !pickedRows.length} className={noteDialogPrimary} onClick={() => onChange({ ...dialog, stage: 'confirm' })}>선택한 {pickedRows.length}개 삭제 확인</button>
          <button type="button" disabled={busy} className={noteDialogSecondary} onClick={onClose}>취소</button>
        </>}>
        {dialog.reason && <p className="mb-2 text-[#FFC1BC]">{dialog.reason}</p>}
        <p>보이지 않게 보존 중인 이전 기록입니다. 지울 기록을 직접 골라주세요. 최초 원본·현재 가사·화면에 보이는 버전은 목록에 없으며 삭제되지 않습니다.</p>
        <ul className="mt-3 max-h-60 space-y-1 overflow-y-auto" data-testid="note-cleanup-pick-list">
          {hidden.map((h) => { const d = describeLyricEntry(h.entry); const locked = h.kind === 'duplicate'; return (
            <li key={h.entry.id}>
              <label className={cn('flex cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-white/5', locked && 'opacity-80')}>
                <input type="checkbox" className="mt-0.5" checked={dialog.picked.includes(h.entry.id)} disabled={busy || locked} onChange={() => toggle(h.entry.id)} />
                <span className="break-words"><b className="text-white/90">{lyricHiddenEntryLabel(view!, h)}</b> · {d.when} · “{d.preview}”{locked ? ' (확실한 중복: 저장 때 함께 정리)' : ''}</span>
              </label>
            </li>
          ); })}
        </ul>
        <div className="mt-2 flex gap-3 text-xs">
          <button type="button" className="underline" disabled={busy} onClick={() => onChange({ ...dialog, picked: hidden.map((h) => h.entry.id) })}>모두 선택</button>
          <button type="button" className="underline" disabled={busy} onClick={() => onChange({ ...dialog, picked: dupIds })}>선택 해제</button>
        </div>
      </NoteVersionDialogShell>
    );
  }
  const cleanup = view?.duplicateIds.length || 0;
  if (dialog.kind === 'save') {
    const target = view ? `${lyricVersionParentLabel(view, dialog.parent)}의 ${dialog.letter}` : dialog.letter;
    return (
      <NoteVersionDialogShell label="수정본 저장 확인" title={dialog.replace ? '수정본 덮어쓰기' : '수정본 저장'} busy={busy} onClose={onClose}
        actions={<>
          <button type="button" disabled={busy} className={noteDialogPrimary} onClick={() => onConfirmSave(dialog as Extract<D, { kind: 'save' }>)}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}{dialog.replace ? '덮어쓰기' : '저장'}
          </button>
          <button type="button" disabled={busy} className={noteDialogSecondary} onClick={onClose}>취소</button>
        </>}>
        <p className="text-base font-bold text-[#FFC1BC]">{target}</p>
        <p className="mt-2">{dialog.replace ? '이미 저장된 수정본을 지금 수정한 내용으로 덮어씁니다. 덮어쓴 수정본은 복구할 수 없습니다.' : '비어 있는 자리에 새 수정본으로 저장합니다.'}</p>
        <p className="mt-2 text-xs text-white/55">원본과 추가 생성 가사는 바뀌지 않습니다. 취소하면 편집 내용이 그대로 유지됩니다.</p>
        {cleanup > 0 && view && <NoteCleanupTargets versions={view} ids={view.duplicateIds} heading={DUP_HEADING} />}
      </NoteVersionDialogShell>
    );
  }
  const key = dialog.key;
  const isGen = key[0] === 'g';
  const gen = Number(key[1]) as GenerationNumber;
  const linked = view && isGen ? linkedEditLetters(view, gen) : [];
  const name = view ? lyricVersionLabel(view, key) : key;
  return (
    <NoteVersionDialogShell label="가사 삭제 확인" title={isGen ? `추가 생성 ${gen} 삭제` : `수정본 ${name} 삭제`} busy={busy} onClose={onClose}
      actions={<>
        <button type="button" disabled={busy} className={noteDialogPrimary} onClick={() => onConfirmDelete(dialog as Extract<D, { kind: 'delete' }>)}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}삭제
        </button>
        <button type="button" disabled={busy} className={noteDialogSecondary} onClick={onClose}>취소</button>
      </>}>
      {isGen ? (
        <>
          <p>추가 생성 <b className="text-[#FFC1BC]">{gen}</b>번 가사를 삭제합니다.</p>
          <p className="mt-2">{linked.length ? `연결된 수정본 ${linked.map((x) => `${gen}-${x}`).join('·')}(${linked.length}개)도 함께 삭제됩니다.` : '연결된 수정본은 없습니다.'}</p>
          <p className="mt-2 text-xs text-white/55">최초 원본은 삭제되지 않으며, 다른 번호는 그대로 유지됩니다. 삭제한 가사는 복구할 수 없습니다.</p>
          {cleanup > 0 && view && <NoteCleanupTargets versions={view} ids={view.duplicateIds} heading={DUP_HEADING} />}
        </>
      ) : (
        <>
          <p>수정본 <b className="text-[#FFC1BC]">{name}</b>을 삭제합니다.</p>
          <p className="mt-2 text-xs text-white/55">원본과 추가 생성 가사는 바뀌지 않습니다. 삭제한 수정본은 복구할 수 없습니다.</p>
          {cleanup > 0 && view && <NoteCleanupTargets versions={view} ids={view.duplicateIds} heading={DUP_HEADING} />}
        </>
      )}
    </NoteVersionDialogShell>
  );
}
