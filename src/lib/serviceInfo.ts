// #1603 공통 푸터의 서비스 운영 정보: 모델·검증·공개본 파서. 순수 함수만 두어 서버 R/W 0.
// 실제 사업자 정보와 정책 원문은 디렉터 확인 전까지 넣지 않는다. 빈 값은 화면에서 '확인 중'으로 보인다.

export const SERVICE_INFO_SCHEMA = 1;
export const SERVICE_INFO_UNCONFIRMED = '확인 중';
export const SERVICE_SUPPORT_PATH = '/support';

export const BUSINESS_FIELDS = [
  { key: 'companyName', label: '상호', max: 100 },
  { key: 'representative', label: '대표자', max: 100 },
  { key: 'businessNumber', label: '사업자등록번호', max: 40 },
  { key: 'mailOrderNumber', label: '통신판매업 신고번호', max: 60 },
  { key: 'address', label: '주소', max: 200 },
  { key: 'phone', label: '전화', max: 40 },
  { key: 'email', label: '이메일', max: 120 },
  { key: 'hostingProvider', label: '호스팅 제공자', max: 100 },
] as const;

export const POLICY_LINK_FIELDS = [
  { key: 'termsUrl', label: '이용약관' },
  { key: 'privacyUrl', label: '개인정보처리방침' },
  { key: 'refundUrl', label: '결제 및 환불 정책' },
] as const;

export type ServiceInfoTextKey = (typeof BUSINESS_FIELDS)[number]['key'] | 'copyright';
export type ServiceInfoLinkKey = (typeof POLICY_LINK_FIELDS)[number]['key'] | 'businessVerifyUrl';
export type ServiceInfo = Record<ServiceInfoTextKey | ServiceInfoLinkKey, string>;
export type ServiceInfoPublicDoc = { schema: typeof SERVICE_INFO_SCHEMA; revision: number; info: ServiceInfo };

const COPYRIGHT_MAX = 200;
const LINK_MAX = 500;

const TEXT_FIELDS: ReadonlyArray<{ key: ServiceInfoTextKey; label: string; max: number }> = [
  ...BUSINESS_FIELDS,
  { key: 'copyright', label: '저작권 표시', max: COPYRIGHT_MAX },
];
const LINK_FIELDS: ReadonlyArray<{ key: ServiceInfoLinkKey; label: string }> = [
  ...POLICY_LINK_FIELDS,
  { key: 'businessVerifyUrl', label: '사업자정보 확인 링크' },
];

export const DEFAULT_SERVICE_INFO: Readonly<ServiceInfo> = Object.freeze({
  companyName: '',
  representative: '',
  businessNumber: '',
  mailOrderNumber: '',
  address: '',
  phone: '',
  email: '',
  hostingProvider: '',
  businessVerifyUrl: '',
  termsUrl: '',
  privacyUrl: '',
  refundUrl: '',
  // 기존 공통 footer 문구를 그대로 쓴다.
  copyright: "© 2026 SORIDRAW's Studio. All rights reserved.",
});

// 공개 값에 섞이면 안 되는 형태: API 키·토큰·개인키·주민등록번호. 실수 방지용이며 완전한 탐지는 아니다.
const SECRET_PATTERN = /sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|-----BEGIN|Bearer\s+[A-Za-z0-9._-]{16,}|(?<!\d)\d{6}-[1-8]\d{6}(?!\d)/;
const SECRET_QUERY_KEY = /token|secret|password|passwd|api[-_]?key|access[-_]?key|auth|signature/i;
const CONTROL_CHARS = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/;

/** http/https 절대 주소만 통과시킨다. 계정 정보·비밀 값이 든 주소는 거절한다. 통과하지 못하면 ''. */
export function safeExternalUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > LINK_MAX || /[\s\\]/.test(trimmed) || CONTROL_CHARS.test(trimmed)) return '';
  if (!/^https?:\/\//i.test(trimmed) || SECRET_PATTERN.test(trimmed)) return '';
  try {
    const url = new URL(trimmed);
    if (url.username || url.password || !url.hostname) return '';
    if ([...url.searchParams.keys()].some((key) => SECRET_QUERY_KEY.test(key))) return '';
    return url.href;
  } catch {
    return '';
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 저장·게시를 막아야 하는 항목. 빈 칸은 '확인 중'으로 게시할 수 있으므로 문제가 아니다. */
export function findServiceInfoProblems(info: Record<string, unknown>): string[] {
  const problems: string[] = [];
  for (const { key, label, max } of TEXT_FIELDS) {
    const value = info[key] ?? '';
    if (typeof value !== 'string') problems.push(`${label}: 글자만 입력할 수 있습니다.`);
    else if (value.trim().length > max) problems.push(`${label}: ${max}자를 넘을 수 없습니다.`);
    else if (CONTROL_CHARS.test(value.trim())) problems.push(`${label}: 줄바꿈이나 보이지 않는 문자는 넣을 수 없습니다.`);
    else if (SECRET_PATTERN.test(value)) problems.push(`${label}: 비밀 키나 주민등록번호로 보이는 값은 넣을 수 없습니다.`);
  }
  for (const { key, label } of LINK_FIELDS) {
    const value = info[key] ?? '';
    if (value !== '' && !safeExternalUrl(value)) problems.push(`${label}: http 또는 https 주소만 넣을 수 있습니다.`);
  }
  return problems;
}

/** 정해 둔 필드만 골라 새 객체를 만든다. 그 밖의 필드(내부 메모 등)는 공개본에 남지 않는다. */
function pickServiceInfo(raw: Record<string, unknown>): ServiceInfo {
  const info: ServiceInfo = { ...DEFAULT_SERVICE_INFO };
  for (const { key } of TEXT_FIELDS) info[key] = String(raw[key] ?? '').trim();
  for (const { key } of LINK_FIELDS) info[key] = safeExternalUrl(raw[key]);
  info.copyright ||= DEFAULT_SERVICE_INFO.copyright;
  return info;
}

export function buildServiceInfoPublicDoc(draft: Record<string, unknown>, revision: number): ServiceInfoPublicDoc {
  const [problem] = findServiceInfoProblems(draft);
  if (problem) throw new Error(problem);
  return { schema: SERVICE_INFO_SCHEMA, revision, info: pickServiceInfo(draft) };
}

/**
 * 공개본(객체 또는 JSON 문자열)을 읽는다. 형식이 다르거나 한 항목이라도 검증에 실패하면 문서 전체를 버리고
 * null 을 돌려준다. 호출부는 마지막 정상값이나 DEFAULT_SERVICE_INFO 를 계속 쓴다.
 */
export function parseServiceInfoPublicDoc(data: unknown): ServiceInfoPublicDoc | null {
  let doc = data;
  if (typeof doc === 'string') {
    try {
      doc = JSON.parse(doc);
    } catch {
      return null;
    }
  }
  if (!isRecord(doc) || doc.schema !== SERVICE_INFO_SCHEMA || !isRecord(doc.info)) return null;
  if (!Number.isInteger(doc.revision) || (doc.revision as number) < 0) return null;
  if (findServiceInfoProblems(doc.info).length > 0) return null;
  return { schema: SERVICE_INFO_SCHEMA, revision: doc.revision as number, info: pickServiceInfo(doc.info) };
}

/** 사업자 정보나 정책 링크 중 비어 있는 항목이 있는가. */
export function hasUnconfirmedServiceInfo(info: ServiceInfo): boolean {
  return [...BUSINESS_FIELDS, ...LINK_FIELDS].some(({ key }) => !info[key]);
}
