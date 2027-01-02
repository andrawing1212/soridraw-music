// #1603 공통 서비스 푸터(후보, 아직 화면에 연결하지 않음). 일반 문서 흐름 하단에만 두며 고정·접기·숨김이 없다.
// - full: 홈·Explore·고객지원 등. 사업자 정보를 모두 펼쳐 보인다. 기존 .soridraw-app-footer 자리에 그대로 넣는다.
// - compact: Studio 등 작업 공간의 스크롤 끝. 정책 링크와 사업자정보 접근 경로만 둔다.
//   분할바 계산(StudioSplitWorkspace)이 .soridraw-app-footer 를 찾으므로 compact 에는 그 클래스를 붙이지 않는다.
import React from 'react';
import { Link } from 'react-router-dom';
import {
  BUSINESS_FIELDS,
  DEFAULT_SERVICE_INFO,
  POLICY_LINK_FIELDS,
  SERVICE_INFO_UNCONFIRMED,
  SERVICE_SUPPORT_PATH,
  hasUnconfirmedServiceInfo,
  type ServiceInfo,
} from '../../lib/serviceInfo';

export type ServiceFooterProps = {
  variant?: 'full' | 'compact';
  info?: ServiceInfo;
  /** compact 의 '사업자 정보' 링크가 여는 화면. 그 화면에는 full 푸터가 있어야 한다. */
  businessInfoPath?: string;
  className?: string;
};

const LINK = 'rounded underline-offset-4 hover:text-[var(--text-primary)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffbb22]';
const ROW = 'flex flex-wrap items-center justify-center gap-x-4 gap-y-0.5';
const BASE = 'w-full border-t border-[var(--border-color)] px-4 text-center text-[var(--text-secondary)] break-keep [overflow-wrap:anywhere]';
// 하단 안전영역 + (연결 단계에서 지정할) 플레이어 가림 여백. 변수가 없으면 0px 이다.
const BOTTOM = 'pb-[calc(env(safe-area-inset-bottom,0px)+var(--soridraw-footer-player-clearance,0px)+0.75rem)]';

function PolicyLinks({ info }: { info: ServiceInfo }) {
  return (
    <>
      {POLICY_LINK_FIELDS.map(({ key, label }) => (
        info[key] ? (
          <a
            key={key}
            href={info[key]}
            target="_blank"
            rel="noopener noreferrer"
            className={`${LINK} ${key === 'privacyUrl' ? 'font-bold text-[var(--text-primary)]' : ''}`}
          >
            {label}
          </a>
        ) : (
          <span key={key}>{label} ({SERVICE_INFO_UNCONFIRMED})</span>
        )
      ))}
      <Link to={SERVICE_SUPPORT_PATH} className={LINK}>고객지원</Link>
    </>
  );
}

export default function ServiceFooter({
  variant = 'full',
  info = DEFAULT_SERVICE_INFO,
  businessInfoPath = SERVICE_SUPPORT_PATH,
  className = '',
}: ServiceFooterProps) {
  if (variant === 'compact') {
    return (
      <footer
        aria-label="서비스 정보"
        data-soridraw-service-footer="compact"
        className={`soridraw-service-footer-compact ${BASE} ${BOTTOM} pt-3 text-xs leading-[18px] ${className}`}
      >
        <nav aria-label="정책 및 사업자 정보" className={ROW}>
          <PolicyLinks info={info} />
          <Link to={businessInfoPath} className={LINK}>사업자 정보</Link>
        </nav>
        <p className="mt-1">{info.copyright}</p>
      </footer>
    );
  }

  return (
    <footer
      aria-label="서비스 정보"
      data-soridraw-service-footer="full"
      className={`soridraw-app-footer soridraw-service-footer ${BASE} ${BOTTOM} pt-3 text-xs leading-[18px] ${className}`}
    >
      <div className="mx-auto max-w-5xl">
        <nav aria-label="정책" className={ROW}>
          <PolicyLinks info={info} />
        </nav>
        <dl className={`${ROW} mt-1`}>
          {BUSINESS_FIELDS.map(({ key, label }) => (
            <div key={key} className="flex min-w-0 max-w-full flex-wrap justify-center gap-x-1">
              <dt className="font-bold">{label}</dt>
              <dd>{info[key] || SERVICE_INFO_UNCONFIRMED}</dd>
            </div>
          ))}
          <div className="flex min-w-0 max-w-full flex-wrap justify-center gap-x-1">
            <dt className="sr-only">사업자정보 확인</dt>
            <dd>
              {info.businessVerifyUrl ? (
                <a href={info.businessVerifyUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
                  사업자정보 확인
                </a>
              ) : (
                <span>사업자정보 확인 ({SERVICE_INFO_UNCONFIRMED})</span>
              )}
            </dd>
          </div>
        </dl>
        <div className={`${ROW} mt-1`}>
          <p>{info.copyright}</p>
          {hasUnconfirmedServiceInfo(info) && (
            <p>'{SERVICE_INFO_UNCONFIRMED}'으로 표시된 항목은 아직 확정되지 않았습니다.</p>
          )}
        </div>
      </div>
    </footer>
  );
}
