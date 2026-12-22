// #1603 닉네임 동기화(사진 하한과 별개 경로): 마이페이지(nickname_only)에서 바꾼 공개 닉네임이 마이뮤즈 first-view 캐시에 반영되지 않아
// 캐시 HIT이 옛 닉네임을 보이거나, 저장 전에 시작된 재검증 응답이 늦게 도착해 되돌리는 문제를 막는다.
// 닉네임에는 버전 토큰이 없으므로 '요청 시작 시각 < 저장 시각'인 응답만 저장값으로 보정한다(저장 후 시작된 응답은 서버 확정값이므로 그대로 신뢰).
type NicknameRow = { ownerNickname?: unknown; ownerUid?: string; [key: string]: unknown };
type FirstViewLike = { profile: { uid?: string; nickname?: string }; tracks: NicknameRow[] };

// 사진 하한(#2159)과 같은 패턴: UID별 최신 확정 닉네임 1개를 단조 시각 하한으로 기록한다. 새로고침 후에도 추천·최신·인기·검색·공개곡 카드의
// 옛 캐시/서버 사본(ownerNickname)이 되돌리지 못하도록 localStorage 1개 키에 최근 계정 최대 5개만 보관한다(전체 캐시 삭제·곡별 조회·폴링 없음).
// 서버 사본에는 버전이 없으므로: TTL(24h) 안에서는 하한을 표시하고, 저장 이후에 시작된 서버 확정 프로필 응답이 다른 닉네임이면(타기기 변경) 하한을 그 값으로 올린다.
const NICKNAME_PATCH_MAX = 5;
const NICKNAME_PATCH_TTL_MS = 24 * 60 * 60_000;
const NICKNAME_STORAGE_KEY = 'soridraw:own-nickname-floor:1603';
const NICKNAME_RAW_MAX_CHARS = 2048; // 복원 전 저장 문자열 크기 상한
const NICKNAME_UID_MAX = 128;
const NICKNAME_TEXT_MAX = 64; // 20자 정책 + 기존 21~40자 닉네임 보존 여유
type Patch = { nickname: string; at: number };
const patches = new Map<string, Patch>();
let hydrated = false;

const storage = (): Storage | null => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};
const validAt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= Date.now() + 86_400_000;
const hydrate = () => {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = storage()?.getItem(NICKNAME_STORAGE_KEY);
    if (!raw || raw.length > NICKNAME_RAW_MAX_CHARS) return;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
    let restored = 0;
    for (const [uid, p] of Object.entries(parsed as Record<string, Patch>)) {
      if (restored >= NICKNAME_PATCH_MAX) break;
      if (!uid || uid.length > NICKNAME_UID_MAX || !p || typeof p.nickname !== 'string') continue;
      const nickname = p.nickname.trim();
      if (!nickname || nickname.length > NICKNAME_TEXT_MAX || !validAt(p.at) || Date.now() - p.at > NICKNAME_PATCH_TTL_MS) continue;
      patches.set(uid, { nickname, at: p.at });
      restored += 1;
    }
  } catch { /* 손상된 값은 무시 */ }
};
const persist = () => {
  try { storage()?.setItem(NICKNAME_STORAGE_KEY, JSON.stringify(Object.fromEntries(patches))); } catch { /* 저장 불가 환경은 메모리만 */ }
};

export const registerOwnerNicknamePatch = (uid: string, nickname: string, at: number = Date.now()) => {
  const next = String(nickname || '').trim();
  if (!uid || !next || next.length > NICKNAME_TEXT_MAX) return;
  hydrate();
  const current = patches.get(uid);
  if (current && current.at > at) return; // 더 늦게 저장된 값 우선(단조 시각)
  patches.delete(uid);
  patches.set(uid, { nickname: next, at });
  while (patches.size > NICKNAME_PATCH_MAX) patches.delete(patches.keys().next().value as string);
  persist();
};

let seedUid = '';
/** 로그인한 본인 UID(보호키 시드 허용 대상). 다른 UID의 닉네임은 시드하지 않는다. */
export const setOwnerNicknameSeedUid = (uid: string) => { seedUid = String(uid || '').slice(0, NICKNAME_UID_MAX); };

/**
 * 보호키가 없을(처음 진입·TTL 만료) 때만 본인 서버 확정 닉네임으로 1회 시드. 기존 하한(더 새로운 저장/타기기 변경)은 절대 덮어쓰지 않는다(단조).
 * 입력은 이미 수신·캐시된 본인 공개 프로필 값뿐이며 추가 요청은 없다. 비어 있거나 길이/형식이 맞지 않으면 무시.
 */
export const seedOwnerNicknameFloor = (uid: string, nickname: unknown, at: number = Date.now()): boolean => {
  const next = typeof nickname === 'string' ? nickname.trim() : '';
  if (!uid || uid !== seedUid || !next || next.length > NICKNAME_TEXT_MAX) return false;
  if (liveFloor(uid)) return false;
  const now = Date.now();
  const seedAt = validAt(at) && at <= now && now - at < NICKNAME_PATCH_TTL_MS ? at : now;
  registerOwnerNicknamePatch(uid, next, seedAt);
  return true;
};

const liveFloor = (uid: string): Patch | null => {
  if (!uid) return null;
  hydrate();
  const patch = patches.get(uid);
  if (!patch) return null;
  if (Date.now() - patch.at > NICKNAME_PATCH_TTL_MS) { patches.delete(uid); persist(); return null; }
  return patch;
};

/** 같은 UID의 최신 확정 닉네임(하한)이 있으면 그 값, 없으면 들어온 값. 추천·최신·인기·검색·공개곡 카드 표시 보정용(곡별 조회 없음). */
export const resolveOwnerNicknameFloor = (uid: string, incoming: string | null | undefined): string => {
  const floor = liveFloor(uid);
  const value = String(incoming || '');
  return floor ? floor.nickname : value;
};

export const applyOwnerNicknameToFirstView = <T extends FirstViewLike>(data: T, uid: string, nickname: string): T => {
  const next = String(nickname || '').trim();
  if (!next || !uid || data.profile?.uid !== uid) return data;
  return {
    ...data,
    profile: { ...data.profile, nickname: next },
    tracks: data.tracks.map((track) => (!track?.ownerUid || track.ownerUid === uid) && 'ownerNickname' in track
      ? { ...track, ownerNickname: next }
      : track),
  };
};

/** requestStartedAt: 이 응답을 만든 요청이 시작된 시각. 저장 이전에 시작됐다면 저장한 닉네임으로 보정. */
export const preserveOwnerNicknameAfterPatch = <T extends FirstViewLike>(data: T, requestStartedAt: number): T => {
  const uid = String(data?.profile?.uid || '');
  const patch = liveFloor(uid);
  if (!patch) { seedOwnerNicknameFloor(uid, data.profile.nickname, requestStartedAt); return data; } // 서버 확정 응답으로 1회 시드
  if (data.profile.nickname === patch.nickname) return data;
  if (requestStartedAt >= patch.at) {
    // 저장 이후에 시작된 서버 확정 응답이 다른 닉네임 = 다른 기기에서 더 새로 바꾼 값 → 하한을 올려 표시 일관성 유지.
    registerOwnerNicknamePatch(uid, String(data.profile.nickname || ''), requestStartedAt);
    return data;
  }
  return applyOwnerNicknameToFirstView(data, uid, patch.nickname);
};

export const resetOwnerNicknamePatchesForTest = () => { seedUid = ''; patches.clear(); hydrated = true; try { storage()?.removeItem(NICKNAME_STORAGE_KEY); } catch { /* */ } };
