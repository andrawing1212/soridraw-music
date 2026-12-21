import type { User } from 'firebase/auth';
import type { ExplorePublicProfile } from './exploreSocialService';

// #1603 마이뮤즈 기본 활성화: 첫 공개 전에는 Worker public_profiles 행이 없어 공개 프로필이 404다.
// 본인 uid 조회에 한해 이미 로드된 Firebase 사용자 객체(displayName)만으로 기본 프로필을 로컬에서 만든다.
// 서버 쓰기·캐시 저장·추가 읽기 없음. 이메일은 사용하지 않는다(닉네임 폴백도 이메일 접두어 금지).
export const isExploreProfileNotFoundError = (reason: unknown): boolean => {
  const message = reason instanceof Error ? reason.message : String(reason || '');
  return /찾을 수 없습니다/.test(message);
};

export const buildExploreDefaultOwnProfile = (
  user: Pick<User, 'uid' | 'displayName'>,
  counts?: Pick<ExplorePublicProfile, 'followerCount' | 'followingCount'> | null,
  existingHandle = '',
): ExplorePublicProfile => ({
  uid: user.uid,
  nickname: String(user.displayName || '').trim() || 'SORIDRAW 사용자',
  avatarUrl: '',
  backgroundUrl: '',
  bio: '',
  handle: String(existingHandle || '').trim().replace(/^@+/, ''),
  genres: [],
  socialLinks: { spotify: '', instagram: '', tiktok: '', youtube: '' },
  followerCount: counts?.followerCount ?? 0,
  followingCount: counts?.followingCount ?? 0,
  trackCount: 0,
});
