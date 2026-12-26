// #1603 문의 첨부 보기. 버튼을 눌렀을 때만 읽고, image/webp <img> 로만 그린다(원본 새 창 열기 없음).
import React, { useEffect, useRef, useState } from 'react';
import { loadInquiryAttachments } from '../../services/supportInquiryService';

export default function InquiryAttachments({ inquiryId, count, className }: { inquiryId: string; count: number; className: string }) {
  const [urls, setUrls] = useState<string[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const createdRef = useRef<string[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      createdRef.current.forEach((url) => URL.revokeObjectURL(url));
      createdRef.current = [];
    };
  }, []);

  if (count < 1) return null;

  const open = async () => {
    setState('loading');
    try {
      const blobs = await loadInquiryAttachments(inquiryId, count);
      if (!mountedRef.current) return;
      createdRef.current = blobs.map((blob) => URL.createObjectURL(blob));
      setUrls(createdRef.current);
      setState('idle');
    } catch (error) {
      console.error('Support attachment load failed:', error);
      if (mountedRef.current) setState('error');
    }
  };

  if (urls) {
    return (
      <div className="flex flex-col gap-2">
        {urls.length === 0 && <p className="text-xs font-bold text-[var(--text-secondary)]">첨부를 찾지 못했습니다.</p>}
        {urls.map((url, index) => (
          <React.Fragment key={url}>
            <img src={url} alt={`첨부 스크린샷 ${index + 1}`} className="max-h-[70vh] w-auto max-w-full self-start rounded-xl border border-[var(--border-color)]" />
          </React.Fragment>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={className} disabled={state === 'loading'} onClick={() => void open()}>
        {state === 'loading' ? '불러오는 중…' : `첨부 ${count}장 보기`}
      </button>
      {state === 'error' && <span role="alert" className="text-xs font-bold text-red-400">첨부를 불러오지 못했습니다.</span>}
    </div>
  );
}
