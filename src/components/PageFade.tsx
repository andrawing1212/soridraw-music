import { useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { showPage } from '../lib/pageFade';

/**
 * 페이지 내용 바로 옆(지연 로딩이면 같은 Suspense 안)에 둔다. 아무것도 그리지 않으므로 DOM과 마운트 구조는 그대로다.
 * Suspense 안에 두면 로딩 표시가 아니라 실제 내용이 나타나는 시점에 페이드한다.
 */
export default function PageFade({ view = '' }: { view?: string }) {
  const { pathname } = useLocation();
  useLayoutEffect(() => { showPage({ pathname, view }); }, [pathname, view]);
  return null;
}
