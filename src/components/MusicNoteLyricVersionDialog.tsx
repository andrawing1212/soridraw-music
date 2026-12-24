import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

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

