// #1603 MyPage basic(프로필 편집 팝업) 저장 계획.
// 아바타 PUT(/v1/me/profile-media/avatar)은 서버에서 행을 upsert하고 is_public=1로 공개 전환하는 부수효과가 있다.
// 따라서 공개 프로필이 확인되지 않은 계정(404: 미생성 또는 명시적 비공개 is_public=0)은 사진 업로드를 보내지 않는다.
export type BasicProfileSavePlan = {
  nicknameChanged: boolean;
  avatarChanged: boolean;
  publicNicknameWrite: boolean;
  avatarUpload: boolean;
};

export const planBasicProfileSave = (input: {
  hasPublicProfile: boolean;
  /** 신서버 계약(private-safe-098)이 이미 확인됐으면 미생성/비공개 계정도 사진 저장이 공개 전환하지 않는다. */
  privateSafeContract?: boolean;
  nicknameChanged: boolean;
  hasAvatarBlob: boolean;
}): BasicProfileSavePlan => {
  const avatarChanged = input.hasAvatarBlob && (input.hasPublicProfile || input.privateSafeContract === true);
  return {
    nicknameChanged: input.nicknameChanged,
    avatarChanged,
    publicNicknameWrite: input.nicknameChanged && input.hasPublicProfile,
    avatarUpload: avatarChanged,
  };
};
