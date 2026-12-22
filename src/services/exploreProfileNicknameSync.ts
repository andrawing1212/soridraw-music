// #1603 닉네임 동기화(사진 하한과 별개 경로): 마이페이지(nickname_only)에서 바꾼 공개 닉네임이 마이뮤즈 first-view 캐시에 반영되지 않아
// 캐시 HIT이 옛 닉네임을 보이거나, 저장 전에 시작된 재검증 응답이 늦게 도착해 되돌리는 문제를 막는다.
// 닉네임에는 버전 토큰이 없으므로 '요청 시작 시각 < 저장 시각'인 응답만 저장값으로 보정한다(저장 후 시작된 응답은 서버 확정값이므로 그대로 신뢰).
type NicknameRow = { ownerNickname?: unknown; ownerUid?: string; [key: string]: unknown };
type FirstViewLike = { profile: { uid?: string; nickname?: string }; tracks: NicknameRow[] };

const NICKNAME_PATCH_MAX = 5;
const NICKNAME_PATCH_TTL_MS = 5 * 60_000;
const patches = new Map<string, { nickname: string; at: number }>();

export const registerOwnerNicknamePatch = (uid: string, nickname: string, at: number = Date.now()) => {
  const next = String(nickname || '').trim();
  if (!uid || !next) return;
  const current = patches.get(uid);
  if (current && current.at > at) return; // 더 늦게 저장된 값 우선(단조 시각)
  patches.delete(uid);
  patches.set(uid, { nickname: next, at });
  while (patches.size > NICKNAME_PATCH_MAX) patches.delete(patches.keys().next().value as string);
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
  const patch = patches.get(uid);
  if (!patch) return data;
  if (Date.now() - patch.at > NICKNAME_PATCH_TTL_MS) { patches.delete(uid); return data; }
  if (requestStartedAt >= patch.at || data.profile.nickname === patch.nickname) return data;
  return applyOwnerNicknameToFirstView(data, uid, patch.nickname);
};

export const resetOwnerNicknamePatchesForTest = () => patches.clear();
