// #1603 닉네임: 마이뮤즈(전체 편집)에서 공개 닉네임을 바꾸면 D1만 바뀌고 계정 원본(users 문서·Auth displayName)은 그대로여서
// 마이페이지/헤더에 옛 닉네임이 남았다. 변경된 경우에만 users 문서 1회 쓰기 + Auth displayName을 맞춘다(추가 읽기·폴링 없음).
export type AccountNicknameWriters = {
  writeUsersDoc: (nickname: string) => Promise<void>;
  updateAuthDisplayName: (nickname: string) => Promise<void>;
};

export const syncAccountNicknameFromPublicSave = async (
  currentAccountNickname: string,
  nextNickname: string,
  writers: AccountNicknameWriters,
): Promise<'unchanged' | 'synced'> => {
  const next = String(nextNickname || '').trim();
  if (!next || next === String(currentAccountNickname || '').trim()) return 'unchanged';
  await writers.writeUsersDoc(next); // 실패는 호출부가 처리(공개 저장은 이미 성공)
  await writers.updateAuthDisplayName(next).catch(() => {});
  return 'synced';
};
