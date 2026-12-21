import type { User } from 'firebase/auth';
import type { ExplorePublicProfile } from './exploreSocialService';

// #1603 마이뮤즈 기본 활성화: 첫 공개 전에는 Worker public_profiles 행이 없어 공개 프로필이 404다.
// 본인 uid 조회에 한해 Firebase 계정 정보로 기본 프로필을 로컬에서만 만든다.
// 서버 쓰기·캐시 저장·추가 네트워크 요청 없음. 이메일 등 개인정보는 닉네임 폴백(이메일 앞부분)에만 사용하며 노출 필드로 넣지 않는다.
export const isExploreProfileNotFoundError = (reason: unknown): boolean => {
  const message = reason instanceof Error ? reason.message : String(reason || '');
  return /찾을 수 없습니다/.test(message);
};

export const buildExploreDefaultOwnProfile = (
  user: Pick<User, 'uid' | 'displayName' | 'email'>,
  counts?: Pick<ExplorePublicProfile, 'followerCount' | 'followingCount'> | null,
): ExplorePublicProfile => ({
  uid: user.uid,
  nickname: String(user.displayName || '').trim() || String(user.email || '').split('@')[0].trim() || 'SORIDRAW 사용자',
  avatarUrl: '',
  backgroundUrl: '',
  bio: '',
  handle: '',
  genres: [],
  socialLinks: { spotify: '', instagram: '', tiktok: '', youtube: '' },
  followerCount: counts?.followerCount ?? 0,
  followingCount: counts?.followingCount ?? 0,
  trackCount: 0,
});
