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
const avatarVersion = (url: string): number | null => {
  const m = /[?&]v=(\d+)/.exec(String(url || ''));
  return m ? Number(m[1]) : null;
};

// uid당 {url, v} 1개만 유지하는 단조 증가 하한(floor). 삭제하지 않으므로 서로 다른 조회 경로가 동시에 진행돼도 늦은 옛 응답이 되돌리지 못한다.
const ownerAvatarFloor = new Map<string, { url: string; v: number | null }>();

export const registerOwnerAvatarPatch = (uid: string, avatarUrl: string) => {
  const url = String(avatarUrl || '').trim();
  if (!uid || !url) return;
  const v = avatarVersion(url);
  const current = ownerAvatarFloor.get(uid);
  if (current && current.v !== null && v !== null && v < current.v) return; // 감소 금지
  ownerAvatarFloor.set(uid, { url, v });
};

export const preserveOwnerAvatarAfterPatch = <T extends { profile: WithAvatar & { uid?: string }; tracks: WithAvatar[] }>(data: T): T => {
  const uid = String(data?.profile?.uid || '');
  const floor = ownerAvatarFloor.get(uid);
  if (!floor || data.profile.avatarUrl === floor.url) return data;
  const incoming = avatarVersion(String(data.profile.avatarUrl || ''));
  if (incoming !== null && floor.v !== null && incoming > floor.v) {
    ownerAvatarFloor.set(uid, { url: String(data.profile.avatarUrl), v: incoming }); // 하한만 상승, 기록은 유지
    return data;
  }
  return applyOwnerAvatarToFirstView(data, uid, floor.url);
};

export const resetOwnerAvatarPatchesForTest = () => ownerAvatarFloor.clear();
