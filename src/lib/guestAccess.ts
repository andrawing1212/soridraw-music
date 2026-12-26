// 비로그인 접근 정책(#1603). 화면 "진입"만 열고, 계정 데이터를 읽거나 쓰는 실행은 각 기능의 로그인 게이트가 계속 막는다.
// 서버 R/W 0: 순수 판정 함수만 둔다.

const GUEST_ACCESSIBLE_PATHS = ['/', '/explore', '/studio', '/history', '/suno-library', '/support'];

export function isGuestAccessiblePath(path: string): boolean {
  const pathname = String(path || '').split(/[?#]/)[0] || '/';
  return GUEST_ACCESSIBLE_PATHS.includes(pathname);
}

/**
 * 로그인 상태였던 계정을 벗어나는 전환(로그아웃·계정 전환)인지 판정한다.
 * 첫 인증 판정과 비로그인 → 로그인은 false 이므로 비로그인 때 만든 초안은 유지된다.
 */
export function isLeavingSignedInIdentity(previousUid: string | null | undefined, nextUid: string | null): boolean {
  return Boolean(previousUid) && previousUid !== nextUid;
}

/** 비로그인 때 만든 로컬 항목은 별도 키에 두어 계정 캐시를 읽거나 덮어쓰지 않는다. */
export function getIdentityScopedDeviceKey(baseKey: string, uid: string | null | undefined): string {
  return uid ? baseKey : `${baseKey}_guest`;
}

/** 저장된 항목이 우선이며, 비로그인 때 새로 만든 항목(id 기준)만 뒤에 붙인다. */
export function appendGuestItemsById<T extends { id: string }>(stored: T[], guest: T[]): T[] {
  const storedIds = new Set(stored.map((item) => item.id));
  return [...stored, ...guest.filter((item) => !storedIds.has(item.id))];
}
