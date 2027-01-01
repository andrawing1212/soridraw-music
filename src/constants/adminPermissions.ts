import type { AdminPermissionKey, AdminPermissions, StaffRole, UserRole } from '../types';
import { SUPPORT_INQUIRY_ENABLED } from './supportInquiry';

export const ADMIN_PERMISSION_DEFINITIONS = [
  { key: 'userManagement', label: '회원 관리', description: '회원 정보, 접속 상태와 계정 관리', path: '/admin/users' },
  { key: 'sunoApiManagement', label: 'Suno API', description: 'Suno API 설정과 테스트', path: '/admin/suno-api' },
  { key: 'appSettings', label: '앱 설정', description: '메뉴 노출과 전체 앱 설정', path: '/admin/app-settings' },
  { key: 'geminiAudit', label: 'Gemini 호출', description: '이 기기의 Gemini 호출 감사 기록', path: '/admin/gemini-audit' },
] as const satisfies ReadonlyArray<{ key: AdminPermissionKey; label: string; description: string; path: string }>;

// #1604: Suno API 는 상단 탭과 권한 카드에서만 임시로 숨긴다. 라우트·페이지·저장값은 그대로이며 true 로 바꾸면 복원된다.
export const SUNO_API_ADMIN_UI_VISIBLE: boolean = false;

// 권한 카드 '표시용' 목록. 상단 메뉴 구조에 맞춘 이름·적용 범위만 담는다.
// 정규화·저장·진입 판정은 위 ADMIN_PERMISSION_DEFINITIONS 가 담당하므로 여기서 숨겨도 저장된 값은 보존된다.
const ADMIN_PERMISSION_CARD_LIST: ReadonlyArray<{ key: AdminPermissionKey; label: string; description: string }> = [
  {
    key: 'userManagement',
    label: '회원 관리',
    description: `회원 정보, 접속 상태와 계정 관리${SUPPORT_INQUIRY_ENABLED ? ' · 고객지원의 1:1 문의에도 적용' : ''}`,
  },
  { key: 'sunoApiManagement', label: 'Suno API', description: 'Suno API 설정과 테스트' },
  { key: 'appSettings', label: '앱 설정 (공용 권한)', description: '앱 설정(기본 설정 · 업데이트 관리 · 캐시 진단) · 고객지원(FAQ·공지) · Gemini 관리(곡 생성 진단)에 함께 적용. 좋아요 집계 주기·분할바는 마스터 전용' },
  { key: 'geminiAudit', label: 'Gemini 관리 · 호출 기록', description: '이 기기의 Gemini 호출 감사 기록. 곡 생성 진단은 앱 설정 권한을 따릅니다.' },
];

export const ADMIN_PERMISSION_CARDS = ADMIN_PERMISSION_CARD_LIST.filter(
  (card) => SUNO_API_ADMIN_UI_VISIBLE || card.key !== 'sunoApiManagement',
);

export const EMPTY_ADMIN_PERMISSIONS: AdminPermissions = {
  userManagement: false,
  vocalManagement: false,
  sectionTagManagement: false,
  sunoApiManagement: false,
  appSettings: false,
  geminiAudit: false,
};

export const FULL_ADMIN_PERMISSIONS: AdminPermissions = {
  userManagement: true,
  vocalManagement: true,
  sectionTagManagement: true,
  sunoApiManagement: true,
  appSettings: true,
  geminiAudit: true,
};

type AdminAccessSource = {
  role?: UserRole | string | null;
  staffRole?: StaffRole | string;
  adminPermissions?: Partial<AdminPermissions> | null;
};

export const normalizeStaffRole = (data: AdminAccessSource | null | undefined): StaffRole => {
  if (data?.staffRole === 'master') return 'master';
  if (data?.staffRole === 'admin') return 'admin';
  if (data?.role === 'admin' && !data?.staffRole) return 'admin';
  return null;
};

export const normalizeAdminPermissions = (data: AdminAccessSource | null | undefined): AdminPermissions => {
  const staffRole = normalizeStaffRole(data);
  if (staffRole === 'master') return { ...FULL_ADMIN_PERMISSIONS };
  if (data?.role === 'admin' && !data?.staffRole) return { ...FULL_ADMIN_PERMISSIONS };
  const raw = data?.adminPermissions || {};
  return ADMIN_PERMISSION_DEFINITIONS.reduce<AdminPermissions>((result, definition) => {
    result[definition.key] = raw[definition.key] === true;
    return result;
  }, { ...EMPTY_ADMIN_PERMISSIONS });
};

export const hasAdminPermission = (data: AdminAccessSource | null | undefined, permission: AdminPermissionKey) =>
  normalizeStaffRole(data) === 'master' || normalizeAdminPermissions(data)[permission] === true;

export const getFirstAccessibleAdminPath = (staffRole: StaffRole, permissions: AdminPermissions): string => {
  if (staffRole === 'master') return '/admin/master';
  return ADMIN_PERMISSION_DEFINITIONS.find((definition) => permissions[definition.key])?.path || '/';
};
