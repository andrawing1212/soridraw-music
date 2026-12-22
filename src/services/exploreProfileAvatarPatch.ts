// #1603 사진 동기화: 마이페이지(basic) 사진 저장은 마이뮤즈 first-view 캐시를 갱신하지 않아,
// 마이뮤즈가 캐시 HIT('변경 없음 · Worker 0')로 옛 아바타를 그리고 ExplorePage가 그 옛 값으로 Auth photoURL을 되돌렸다.
// 저장 성공 직후 캐시의 프로필·곡 owner 아바타만 새 URL로 맞추는 순수 함수(서버 호출 없음).
type WithAvatar = { avatarUrl?: string; ownerAvatarUrl?: string; ownerUid?: string; [key: string]: unknown };

export const applyOwnerAvatarToFirstView = <T extends { profile: WithAvatar & { uid?: string }; tracks: WithAvatar[] }>(
  data: T,
  uid: string,
  avatarUrl: string,
): T => {
  const next = String(avatarUrl || '').trim();
  if (!next || !uid || data.profile?.uid !== uid) return data;
  return {
    ...data,
    profile: { ...data.profile, avatarUrl: next },
    tracks: data.tracks.map((track) => (!track?.ownerUid || track.ownerUid === uid) && 'ownerAvatarUrl' in track
      ? { ...track, ownerAvatarUrl: next }
      : track),
  };
};

// ── 저장(패치) 이후 늦게 도착한 옛 응답이 새 사진을 되돌리지 못하게 하는 보호 ──
// 서버 아바타 URL은 `?v=<저장시각>` 캐시버스터를 가진다. 패치한 URL보다 오래된(v가 같거나 작은) 응답의 아바타는 패치한 값으로 보존하고,
// 더 새로운 v(다른 기기에서 다시 바꾼 경우)는 그대로 받는다. v를 알 수 없으면(구 URL 등) 패치 값을 보존한다.
// 유효 버전 = 안전 정수 범위의 0 이상 값만. 비유한/과대(예: 1e999, 400자리 숫자)는 '버전 없음'(null)으로 취급한다.
const validVersion = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
const avatarVersion = (url: string): number | null => {
  const m = /[?&]v=(\d+)(?:[&#]|$)/.exec(String(url || ''));
  return m ? validVersion(Number(m[1])) : null;
};

// uid당 {url, v} 1개만 유지하는 단조 증가 하한(floor). 삭제하지 않으므로 서로 다른 조회 경로가 동시에 진행돼도 늦은 옛 응답이 되돌리지 못한다.
// 새로고침 후에도 옛 캐시(공개곡 카드 owner 아바타 등)가 되돌리지 못하도록 localStorage 1개 키에 최근 계정 최대 5개만 보관한다(전체 캐시 삭제·곡별 조회 없음).
const FLOOR_STORAGE_KEY = 'soridraw:own-avatar-floor:1603';
const FLOOR_MAX_ENTRIES = 5;
const FLOOR_RAW_MAX_CHARS = 4096; // 복원 전 저장 문자열 크기 상한
const FLOOR_UID_MAX = 128;
const FLOOR_URL_MAX = 512;
type Floor = { url: string; v: number | null };
const ownerAvatarFloor = new Map<string, Floor>();
let floorHydrated = false;

const storage = (): Storage | null => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};
const hydrateFloor = () => {
  if (floorHydrated) return;
  floorHydrated = true;
  try {
    const raw = storage()?.getItem(FLOOR_STORAGE_KEY);
    if (!raw || raw.length > FLOOR_RAW_MAX_CHARS) return; // 과대 값은 통째로 무시(신뢰하지 않음)
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      let restored = 0;
      for (const [uid, f] of Object.entries(parsed as Record<string, Floor>)) {
        if (restored >= FLOOR_MAX_ENTRIES) break; // 항목 수 상한
        if (!uid || uid.length > FLOOR_UID_MAX || !f || typeof f.url !== 'string' || !f.url || f.url.length > FLOOR_URL_MAX) continue;
        const v = validVersion(f.v) ?? avatarVersion(f.url);
        ownerAvatarFloor.set(uid, { url: f.url, v });
        restored += 1;
      }
    }
  } catch { /* 손상된 값은 무시 */ }
};
const setFloor = (uid: string, floor: Floor) => {
  ownerAvatarFloor.delete(uid);
  ownerAvatarFloor.set(uid, floor);
  while (ownerAvatarFloor.size > FLOOR_MAX_ENTRIES) ownerAvatarFloor.delete(ownerAvatarFloor.keys().next().value as string);
  try { storage()?.setItem(FLOOR_STORAGE_KEY, JSON.stringify(Object.fromEntries(ownerAvatarFloor))); } catch { /* 저장 불가 환경은 메모리만 */ }
};

export const registerOwnerAvatarPatch = (uid: string, avatarUrl: string) => {
  const url = String(avatarUrl || '').trim();
  if (!uid || !url) return;
  hydrateFloor();
  const v = avatarVersion(url);
  const current = ownerAvatarFloor.get(uid);
  // 단조 증가만: 기존 하한이 숫자 v일 때 새 값이 숫자가 아니거나(버전 없음) 더 작으면 기존 하한 유지(null로 덮어쓰기 금지).
  if (current && current.v !== null && (v === null || v < current.v)) return;
  setFloor(uid, { url, v });
};

/** 같은 UID의 최신 확정 사진(하한)보다 오래된/같은 v·빈 값이면 하한 URL, 더 큰 v면 하한을 올리고 그대로 반환. */
export const resolveOwnerAvatarFloorUrl = (uid: string, avatarUrl: string | null | undefined): string | null => {
  const incomingUrl = String(avatarUrl || '').trim();
  if (!uid) return incomingUrl || null;
  hydrateFloor();
  const floor = ownerAvatarFloor.get(uid);
  if (!floor || incomingUrl === floor.url) return incomingUrl || null;
  const incoming = avatarVersion(incomingUrl);
  // 숫자 하한이 없던(버전 없는 URL로 등록된) 상태는 버전 있는 응답으로 승격, 숫자 하한은 더 큰 v만 상승.
  if (incomingUrl && incoming !== null && (floor.v === null || incoming > floor.v)) {
    setFloor(uid, { url: incomingUrl, v: incoming });
    return incomingUrl;
  }
  return floor.url;
};

export const preserveOwnerAvatarAfterPatch = <T extends { profile: WithAvatar & { uid?: string }; tracks: WithAvatar[] }>(data: T): T => {
  const uid = String(data?.profile?.uid || '');
  const resolved = resolveOwnerAvatarFloorUrl(uid, String(data.profile.avatarUrl || ''));
  if (!uid || !resolved || resolved === data.profile.avatarUrl) return data;
  return applyOwnerAvatarToFirstView(data, uid, resolved);
};

export const resetOwnerAvatarPatchesForTest = () => { ownerAvatarFloor.clear(); floorHydrated = true; try { storage()?.removeItem(FLOOR_STORAGE_KEY); } catch { /* */ } };
