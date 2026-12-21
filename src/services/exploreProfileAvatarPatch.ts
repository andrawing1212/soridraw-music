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
