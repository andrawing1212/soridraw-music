// #1603 고객지원 3단계(1:1 문의) 공개 스위치와 고정값.
// 문의 보관·삭제 정책과 개인정보 안내 문구가 확정되기 전에는 false 로 둔다(디렉터 지시).
// 꺼져 있으면 화면은 '준비 중'만 보이고, 관리자 문의 화면·메뉴·알림 표시도 빌드에서 빠진다.
const SUPPORT_INQUIRY_SWITCH = false;

/** 확정된 개인정보 안내 문구를 넣는 자리. 비어 있으면 스위치를 켜도 문의는 열리지 않는다. */
export const SUPPORT_INQUIRY_PRIVACY_NOTICE = '';

export const SUPPORT_INQUIRY_ENABLED: boolean = SUPPORT_INQUIRY_SWITCH && SUPPORT_INQUIRY_PRIVACY_NOTICE.trim() !== '';

// 아래 값은 firestore.rules 의 support_inquiries 규칙과 같아야 한다.
export const SUPPORT_INQUIRY_TITLE_MAX = 80;
export const SUPPORT_INQUIRY_BODY_MAX = 2000;
export const SUPPORT_INQUIRY_ANSWER_MAX = 2000;
export const SUPPORT_INQUIRY_DAILY_SLOTS = 3;
export const SUPPORT_INQUIRY_MAX_IMAGES = 2;
export const SUPPORT_INQUIRY_PAGE_SIZE = 20;

export const SUPPORT_IMAGE_MAX_EDGE = 1600;
/** 클라이언트 상한(Rules 는 409,600 까지 허용). */
export const SUPPORT_IMAGE_MAX_BYTES = 300 * 1024;
export const SUPPORT_IMAGE_SOURCE_MAX_BYTES = 10 * 1024 * 1024;
export const SUPPORT_IMAGE_SOURCE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
