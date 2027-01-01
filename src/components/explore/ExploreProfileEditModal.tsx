import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PopupLayer, PopupPresence, motion } from '../../lib/scaledMotion';
import { ImagePlus, Link2, Loader2, Pencil, Plus, RefreshCw, UserRound, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import { resolveExploreProfileMediaUrl } from '../../services/exploreProfileMediaUrl';
import {
  saveExplorePublicProfileUnified,
  updateExplorePublicProfile,
  updateExplorePublicNickname,
  isProfileMediaPrivateSafeContractSeen,
  uploadExploreProfileMedia,
  uploadExploreProfileMediaBatch,
  uploadExploreProfileMediaDetailed,
  type ExploreProfileDraft,
  type ExploreProfileMediaKind,
  type ExplorePublicProfile,
} from '../../services/exploreSocialService';
import { suggestExploreProfileGenres } from '../../services/exploreProfileGenreSuggestionService';
import { planBasicProfileSave } from '../../services/exploreProfileBasicSave';
import { syncSoridrawProfileAvatarAuthority } from '../../services/profileAvatarAuthority';
import ExploreImageCropModal from './ExploreImageCropModal';
// 마이페이지에서도 단독 사용되므로 모달/크롭 스타일을 직접 불러온다(ExplorePage 번들과는 같은 파일이라 중복되지 않음).
import './exploreSocial.css';
import './exploreProfileEdit.css';

type Props = {
  user: User;
  profile: ExplorePublicProfile;
  onClose: () => void;
  /** 공개 닉네임 서버 저장이 성공한 즉시(계정 쓰기·사진 업로드 이전) 호출 — 호스트가 first-view 캐시 패치·늦은 응답 보호를 바로 등록한다. */
  onPublicNicknameSaved?: (nickname: string) => void;
  onSaved: (profile: ExplorePublicProfile, meta?: { avatarIsPublic?: boolean | null; avatarSaved?: boolean; publicNicknameSaved?: boolean; nicknameChanged?: boolean }) => void | Promise<void>;
  /** basic: 마이페이지 프로필 카드용(사진+닉네임만). 숨긴 필드는 기존 값을 그대로 보낸다. */
  variant?: 'full' | 'basic';
  /** basic 전용: 공개 프로필이 아직 없으면 false(사진·공개 닉네임 쓰기 없음). */
  hasPublicProfile?: boolean;
  /** basic 전용: 현재 마이뮤즈 공개 닉네임(계정 닉네임과 다르면 안내). */
  publicNickname?: string;
};

type CropEditorState = {
  kind: ExploreProfileMediaKind;
  file: File;
} | null;

const genericNames = new Set(['SORIDRAW 사용자', 'SORIDRAW User', 'SORiDRAW', 'SORIDRAW']);
const PROFILE_NICKNAME_MAX_LENGTH = 20; // 마이페이지와 동일(공백 정리 후 .length 기준)
const PROFILE_GENRE_LIMIT_317 = 5;
const PROFILE_BIO_MAX_LENGTH_317 = 150;
const PROFILE_BIO_MAX_LINES_317 = 4;

const normalizeProfileBio317 = (value: string) => String(value || '')
  .replace(/\r\n?/g, '\n')
  .slice(0, PROFILE_BIO_MAX_LENGTH_317);

const suggestedNickname = (user: User, profile: ExplorePublicProfile) => {
  const current = String(profile.nickname || '').trim();
  if (current && !genericNames.has(current)) return current;
  return String(user.displayName || user.email?.split('@')[0] || current || 'SORIDRAW').trim();
};

const suggestedHandle = (user: User, profile: ExplorePublicProfile) => {
  if (profile.handle) return profile.handle.toLowerCase();
  const source = String(user.displayName || user.email?.split('@')[0] || profile.nickname || 'soridraw')
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 24);
  return source.length >= 3 ? source : `user${user.uid.slice(0, 8).toLowerCase()}`;
};

export default function ExploreProfileEditModal({ user, profile, onClose, onSaved, onPublicNicknameSaved, variant = 'full', hasPublicProfile = true, publicNickname = '' }: Props) {
  const basic = variant === 'basic';
  const initialNicknameRef = useRef(suggestedNickname(user, profile).trim().replace(/\s+/g, ' '));
  const basicDoneRef = useRef<{ publicNickname: string; avatarBlob: Blob | null; avatarUrl: string; avatarIsPublic: boolean | null }>({ publicNickname: '', avatarBlob: null, avatarUrl: '', avatarIsPublic: null });
  // 구서버 호환: 신서버 계약이 확인되기 전에는 공개 프로필이 없는 계정의 사진 저장을 막는다(렌더 시점 평가).
  const photoAllowed = !basic || hasPublicProfile || isProfileMediaPrivateSafeContractSeen();
  // 호스트 캐시 패치 콜백의 예외가 저장 실패로 오인되지 않게 격리한다(서버 저장은 이미 성공).
  const notifyPublicNickname = (nickname: string) => {
    try { onPublicNicknameSaved?.(nickname); } catch (notifyError) { console.warn('public nickname cache patch failed; save remains valid.', notifyError); }
  };
  // full 재저장 중복 방지(basicDoneRef 방식): 서버 성공 응답을 실제로 받은 단계만 기록하고, 같은 입력의 재저장에서 그 단계만 건너뛴다.
  // 예외(응답 유실·타임아웃·불확실)는 기록하지 않으므로 기존처럼 재전송된다(안전 우선).
  const fullDoneRef = useRef<{
    patch: { key: string; saved: ExplorePublicProfile } | null;
    unified: { key: string; avatar: Blob | null; background: Blob | null; saved: ExplorePublicProfile } | null;
    bg: { blob: Blob; url: string } | null;
    av: { blob: Blob; url: string } | null;
  }>({ patch: null, unified: null, bg: null, av: null });
  const [nicknameTouched, setNicknameTouched] = useState(false);
  // 계정 닉네임과 마이뮤즈 공개 닉네임이 다르면 안내하고, 사용자가 닉네임을 직접 만졌을 때만 공개 쪽도 맞춘다.
  const publicNicknameMismatch = basic && hasPublicProfile && Boolean(publicNickname)
    && publicNickname.trim().replace(/\s+/g, ' ') !== initialNicknameRef.current;
  const [draft, setDraft] = useState<ExploreProfileDraft>(() => ({
    nickname: suggestedNickname(user, profile),
    bio: normalizeProfileBio317(profile.bio || ''),
    handle: suggestedHandle(user, profile),
    genres: (profile.genres || []).slice(0, PROFILE_GENRE_LIMIT_317),
    spotifyUrl: profile.socialLinks?.spotify || '',
    instagramUrl: profile.socialLinks?.instagram || '',
    tiktokUrl: profile.socialLinks?.tiktok || '',
    youtubeUrl: profile.socialLinks?.youtube || '',
  }));
  const [genreInput, setGenreInput] = useState('');
  const [avatarBlob, setAvatarBlob] = useState<Blob | null>(null);
  const [backgroundBlob, setBackgroundBlob] = useState<Blob | null>(null);
  const [avatarPreview, setAvatarPreview] = useState(profile.avatarUrl || '');
  const [backgroundPreview, setBackgroundPreview] = useState(profile.backgroundUrl || '');
  const [cropEditor, setCropEditor] = useState<CropEditorState>(null);
  const [genreRefreshing, setGenreRefreshing] = useState(false);
  const [genreNotice, setGenreNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [handleValidationVisible, setHandleValidationVisible] = useState(false);
  const [error, setError] = useState('');
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const avatarPreviewRef = useRef(avatarPreview);
  const backgroundPreviewRef = useRef(backgroundPreview);

  useEffect(() => { avatarPreviewRef.current = avatarPreview; }, [avatarPreview]);
  useEffect(() => { backgroundPreviewRef.current = backgroundPreview; }, [backgroundPreview]);
  useEffect(() => () => {
    if (avatarPreviewRef.current.startsWith('blob:')) URL.revokeObjectURL(avatarPreviewRef.current);
    if (backgroundPreviewRef.current.startsWith('blob:')) URL.revokeObjectURL(backgroundPreviewRef.current);
  }, []);

  const handleValid = useMemo(() => /^[a-z0-9._]{3,24}$/.test(draft.handle) && !draft.handle.startsWith('.') && !draft.handle.endsWith('.') && !draft.handle.includes('..'), [draft.handle]);

  const selectImage = (file: File | undefined, kind: ExploreProfileMediaKind) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('이미지 파일만 선택할 수 있습니다.');
      return;
    }
    setError('');
    setCropEditor({ kind, file });
  };

  const applyEditedImage = (kind: ExploreProfileMediaKind, blob: Blob) => {
    const nextUrl = URL.createObjectURL(blob);
    if (kind === 'avatar') {
      if (avatarPreview.startsWith('blob:')) URL.revokeObjectURL(avatarPreview);
      setAvatarBlob(blob);
      setAvatarPreview(nextUrl);
    } else {
      if (backgroundPreview.startsWith('blob:')) URL.revokeObjectURL(backgroundPreview);
      setBackgroundBlob(blob);
      setBackgroundPreview(nextUrl);
    }
    setCropEditor(null);
  };

  const addGenre = () => {
    const value = genreInput.trim().slice(0, 20);
    if (!value || draft.genres.length >= PROFILE_GENRE_LIMIT_317) return;
    if (draft.genres.some((item) => item.toLowerCase() === value.toLowerCase())) {
      setGenreInput('');
      return;
    }
    setDraft((prev) => ({ ...prev, genres: [...prev.genres, value] }));
    setGenreInput('');
    setGenreNotice('');
    setError('');
  };

  const refreshGenres = async () => {
    if (genreRefreshing) return;
    setGenreRefreshing(true);
    setGenreNotice('');
    setError('');
    try {
      const result = await suggestExploreProfileGenres(user.uid);
      if (result.recentSongCount === 0) {
        setGenreNotice('최근 생성곡이 없어 자동 추천을 만들지 못했어요.');
        return;
      }
      if (result.genres.length === 0) {
        setGenreNotice(`최근 ${result.recentSongCount}곡에서 장르 정보를 찾지 못했어요.`);
        return;
      }
      setDraft((prev) => ({ ...prev, genres: result.genres.slice(0, PROFILE_GENRE_LIMIT_317) }));
      setGenreNotice(`최근 ${result.recentSongCount}곡 기준으로 대표 장르를 갱신했어요. 서버 읽기 ${result.firestoreReads}회.`);
    } catch (reason) {
      console.error('Explore profile genre refresh failed:', reason);
      setError(reason instanceof Error ? reason.message : '최근곡 장르를 불러오지 못했습니다.');
    } finally {
      setGenreRefreshing(false);
    }
  };

  const save = async () => {
    if (saving) return;
    const nickname = draft.nickname.trim().replace(/\s+/g, ' ');
    if (!nickname) {
      setError('닉네임을 입력해주세요.');
      return;
    }
    // 닉네임 20자 제한은 새로 바꾸는 경우에만 적용한다(기존 21~40자 닉네임은 그대로 보존).
    // basic은 팝업이 처음 보여준 닉네임 기준, full은 기존 공개 프로필 닉네임 기준.
    const openedNickname = basic ? initialNicknameRef.current : String(profile.nickname || '').trim().replace(/\s+/g, ' ');
    if (nickname !== openedNickname && nickname.length > PROFILE_NICKNAME_MAX_LENGTH) {
      setError(`닉네임은 ${PROFILE_NICKNAME_MAX_LENGTH}자 이내로 입력해주세요.`);
      return;
    }
    if (basic) {
      // basic: 전체 저장(PATCH 전체/통합 저장)을 쓰지 않는다 — 소개·배경·장르·SNS·핸들 덮어쓰기 방지.
      // 공개 닉네임 = 서버 부분수정 { mode:'nickname_only' }, 사진 = 아바타 전용 업로드, 계정 닉네임 = 호스트(onSaved).
      // 공개 프로필이 없는 계정(hasPublicProfile=false)은 공개 쪽 쓰기를 하지 않는다(비공개/미생성 프로필을 공개로 만들지 않기 위함).
      // 재동기화(이름은 그대로, 공개 닉네임만 맞추기)는 20자 이내일 때만 호출한다. 기존 긴 닉네임은 서버 20자 규칙(400)에 걸리므로 건너뛴다.
      const nicknameChanged = nickname !== openedNickname
        || (nicknameTouched && publicNicknameMismatch && nickname.length <= PROFILE_NICKNAME_MAX_LENGTH);
      const plan = planBasicProfileSave({ hasPublicProfile, privateSafeContract: isProfileMediaPrivateSafeContractSeen(), nicknameChanged, hasAvatarBlob: Boolean(avatarBlob) });
      const avatarChanged = plan.avatarChanged;
      if (!nicknameChanged && !avatarChanged) {
        onClose(); // 변경 없음: 요청·성공 문구 없이 닫는다.
        return;
      }
      setSaving(true);
      setError('');
      const done = basicDoneRef.current;
      try {
        let step = '';
        try {
          if (plan.publicNicknameWrite && done.publicNickname !== nickname) {
            step = '마이뮤즈 닉네임';
            await updateExplorePublicNickname(user, nickname);
            done.publicNickname = nickname;
            notifyPublicNickname(nickname); // 계정(users/Auth) 쓰기보다 먼저
          }
          if (plan.avatarUpload && avatarBlob && done.avatarBlob !== avatarBlob) {
            step = '프로필 사진';
            const uploaded = await uploadExploreProfileMediaDetailed(user, 'avatar', avatarBlob);
            done.avatarUrl = uploaded.url || profile.avatarUrl;
            done.avatarIsPublic = uploaded.isPublic;
            done.avatarBlob = avatarBlob;
            if (uploaded.contractMissing && !hasPublicProfile) {
              // 빌드 플래그로 해제했지만 서버 응답에 계약이 없다 = 구서버. 성공으로 처리하지 않고 경고·롤백 안내(이 세션은 다시 제한).
              setError('서버가 아직 비공개 보존 기능을 지원하지 않아 마이뮤즈 프로필이 공개 상태로 바뀌었을 수 있습니다. 마이뮤즈에서 공개 상태를 확인하고 필요하면 되돌려주세요. 관리자에게도 알려주세요.');
              return;
            }
            // 비공개 프로필의 아바타 URL은 공개 조회가 404라 헤더 아바타로 쓰면 깨진다 → 공개(또는 구서버 공개 계정)일 때만 동기화.
            if (uploaded.isPublic !== false) {
              try {
                await syncSoridrawProfileAvatarAuthority(user, done.avatarUrl);
              } catch (avatarSyncError) {
                console.warn('SORIDRAW profile avatar authority sync failed; avatar upload remains valid.', avatarSyncError);
              }
            }
          }
          step = '계정 닉네임';
          await onSaved({ ...profile, nickname: nicknameChanged ? nickname : '', // 빈 값 = 닉네임 변경 없음(호스트가 계정 닉네임을 건드리지 않음)
           avatarUrl: done.avatarUrl || profile.avatarUrl }, { avatarIsPublic: done.avatarIsPublic, avatarSaved: Boolean(done.avatarBlob), publicNicknameSaved: Boolean(done.publicNickname), nicknameChanged });
        } catch (reason) {
          const completed = [
            done.publicNickname ? '마이뮤즈 닉네임' : '',
            done.avatarBlob ? '프로필 사진' : '',
          ].filter(Boolean);
          const detail = reason instanceof Error && reason.message ? ` (${reason.message})` : '';
          console.error('Explore basic profile save failed:', reason);
          setError(completed.length
            ? `${completed.join('·')}은(는) 저장되었지만 ${step} 저장에 실패했습니다${detail}. 저장을 다시 누르면 실패한 부분만 다시 시도합니다.`
            : `${step} 저장에 실패했습니다${detail}. 기존 프로필은 그대로입니다. 다시 시도해주세요.`);
          return;
        }
        onClose();
      } finally {
        setSaving(false);
      }
      return;
    }
    if (!handleValid) {
      setHandleValidationVisible(true);
      setError('');
      return;
    }
    setHandleValidationVisible(false);

    const normalizedDraft = {
      nickname,
      bio: normalizeProfileBio317(draft.bio).trim(),
      handle: draft.handle.trim().replace(/^@+/, '').toLowerCase(),
      genres: draft.genres.map((value) => value.trim()).filter(Boolean).slice(0, PROFILE_GENRE_LIMIT_317),
      spotifyUrl: draft.spotifyUrl.trim(),
      instagramUrl: draft.instagramUrl.trim(),
      tiktokUrl: draft.tiktokUrl.trim(),
      youtubeUrl: draft.youtubeUrl.trim(),
    };
    const youtubeChanged252 = normalizedDraft.youtubeUrl !== String(profile.socialLinks?.youtube || '').trim();
    const profileFieldsChanged247 = normalizedDraft.nickname !== String(profile.nickname || '').trim().replace(/\s+/g, ' ')
      || normalizedDraft.bio !== String(profile.bio || '').trim()
      || normalizedDraft.handle !== String(profile.handle || '').trim().replace(/^@+/, '').toLowerCase()
      || JSON.stringify(normalizedDraft.genres) !== JSON.stringify((profile.genres || []).map((value) => String(value || '').trim()).filter(Boolean).slice(0, PROFILE_GENRE_LIMIT_317))
      || normalizedDraft.spotifyUrl !== String(profile.socialLinks?.spotify || '').trim()
      || normalizedDraft.instagramUrl !== String(profile.socialLinks?.instagram || '').trim()
      || normalizedDraft.tiktokUrl !== String(profile.socialLinks?.tiktok || '').trim()
      || youtubeChanged252;

    setSaving(true);
    setError('');
    try {
      // SORIDRAW_UNIFIED_PROFILE_SAVE_UI_252_20260930
      const hasProfileMedia252 = Boolean(avatarBlob || backgroundBlob);
      const useUnifiedProfileSave252 = profileFieldsChanged247 && hasProfileMedia252;
      const fullDone = fullDoneRef.current;
      const draftKey = JSON.stringify([normalizedDraft, youtubeChanged252]);
      // 닉네임이 실제로 바뀐 저장에서만 호스트에 알린다(20자 정책은 위에서 신규 변경에만 적용, 기존 21~40자는 미변경이면 그대로).
      const nicknameChangedFull = profileFieldsChanged247 && normalizedDraft.nickname !== openedNickname; // openedNickname = 위에서 공백 정규화한 기존 닉네임(중복 정규식 제거)
      let saved: ExplorePublicProfile;
      if (useUnifiedProfileSave252) {
        const u = fullDone.unified;
        if (u && u.key === draftKey && u.avatar === avatarBlob && u.background === backgroundBlob) {
          saved = u.saved; // 이미 성공 응답을 받은 통합 PUT은 재전송하지 않음
        } else {
          // 다른 입력으로 새 요청을 시도하는 순간 이전 성공 기록 폐기(성공·실패·불확실 모두): 기록은 '직전 시도와 같은 입력의 연속 재시도'에서만 유효.
          fullDone.unified = null;
          fullDone.patch = null;
          saved = await saveExplorePublicProfileUnified(
            user,
            normalizedDraft,
            { avatar: avatarBlob, background: backgroundBlob },
            { youtubeChanged: youtubeChanged252 },
          );
          fullDone.unified = { key: draftKey, avatar: avatarBlob, background: backgroundBlob, saved };
          if (nicknameChangedFull) notifyPublicNickname(saved.nickname || normalizedDraft.nickname);
        }
      } else if (profileFieldsChanged247) {
        if (fullDone.patch && fullDone.patch.key === draftKey) {
          saved = fullDone.patch.saved; // 이미 성공 응답을 받은 PATCH는 재전송하지 않음
        } else {
          fullDone.patch = null;
          fullDone.unified = null;
          saved = await updateExplorePublicProfile(user, normalizedDraft, { youtubeChanged: youtubeChanged252 });
          fullDone.patch = { key: draftKey, saved };
          if (nicknameChangedFull) notifyPublicNickname(saved.nickname || normalizedDraft.nickname);
        }
      } else {
        saved = profile;
      }

      let backgroundUrl = saved.backgroundUrl;
      let avatarUrl = saved.avatarUrl;
      if (!useUnifiedProfileSave252) {
        const bgDone = fullDone.bg && fullDone.bg.blob === backgroundBlob ? fullDone.bg : null;
        const avDone = fullDone.av && fullDone.av.blob === avatarBlob ? fullDone.av : null;
        if (bgDone) backgroundUrl = bgDone.url || backgroundUrl;
        if (avDone) avatarUrl = avDone.url || avatarUrl;
        const needBg = backgroundBlob && !bgDone ? backgroundBlob : null;
        const needAv = avatarBlob && !avDone ? avatarBlob : null;
        if (needBg) fullDone.bg = null; // 새 업로드 시도 시 해당 종류의 이전 성공 기록 폐기
        if (needAv) fullDone.av = null;
        if (needBg && needAv) {
          // SORIDRAW_PROFILE_MEDIA_BATCH_248_20260930
          const media = await uploadExploreProfileMediaBatch(user, {
            background: needBg,
            avatar: needAv,
          });
          backgroundUrl = media.backgroundUrl || backgroundUrl;
          avatarUrl = media.avatarUrl || avatarUrl;
          fullDone.bg = { blob: needBg, url: backgroundUrl };
          fullDone.av = { blob: needAv, url: avatarUrl };
        } else {
          if (needBg) { backgroundUrl = await uploadExploreProfileMedia(user, 'background', needBg); fullDone.bg = { blob: needBg, url: backgroundUrl }; }
          if (needAv) { avatarUrl = await uploadExploreProfileMedia(user, 'avatar', needAv); fullDone.av = { blob: needAv, url: avatarUrl }; }
        }
      }

      const refreshed: ExplorePublicProfile = {
        ...saved,
        backgroundUrl: backgroundUrl || saved.backgroundUrl,
        avatarUrl: avatarUrl || saved.avatarUrl,
      };
      try {
        await syncSoridrawProfileAvatarAuthority(user, refreshed.avatarUrl);
      } catch (avatarSyncError) {
        console.warn('SORIDRAW profile avatar authority sync failed; public profile save remains valid.', avatarSyncError);
      }
      await onSaved(refreshed, { nicknameChanged: nicknameChangedFull });
      onClose();
    } catch (reason) {
      console.error('Explore profile save failed:', reason);
      setError(reason instanceof Error ? reason.message : '프로필 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <PopupLayer className="soridraw-explore-profile-edit-overlay" role="presentation" onDismiss={() => { if (!saving && !cropEditor) onClose(); }}>
      <motion.section popup="noteDialog" className={`soridraw-explore-profile-edit-modal${basic ? ' is-basic' : ''}`} role="dialog" aria-modal="true" aria-labelledby="soridraw-profile-edit-title">
        <header className="soridraw-explore-profile-edit-header">
          <h2 id="soridraw-profile-edit-title">프로필 편집</h2>
          <button type="button" onClick={onClose} disabled={saving} aria-label="닫기"><X aria-hidden="true" /></button>
        </header>

        <div className="soridraw-explore-profile-edit-scroll">
          {!basic && <>
          <label className="soridraw-explore-profile-edit-label">배경 이미지</label>
          <button type="button" className="soridraw-explore-profile-background-picker" onClick={() => backgroundInputRef.current?.click()} disabled={saving}>
            {backgroundPreview ? <img src={resolveExploreProfileMediaUrl(backgroundPreview)} alt="" /> : <span><ImagePlus aria-hidden="true" /> 배경 이미지 선택</span>}
            <span className="soridraw-explore-profile-image-edit-badge"><Pencil aria-hidden="true" /></span>
          </button>
          <input ref={backgroundInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => {
            selectImage(event.target.files?.[0], 'background');
            event.currentTarget.value = '';
          }} />
          <p className="soridraw-explore-profile-edit-help">선택 후 위치 이동과 확대/축소를 조정하고 1600×600 WEBP로 저장합니다.</p>
          </>}

          <label className="soridraw-explore-profile-edit-label">프로필 사진</label>
          <button type="button" className="soridraw-explore-profile-avatar-picker" onClick={() => avatarInputRef.current?.click()} disabled={saving || !photoAllowed}>
            {avatarPreview ? <img src={resolveExploreProfileMediaUrl(avatarPreview)} alt="" /> : <UserRound aria-hidden="true" />}
            <span className="soridraw-explore-profile-image-edit-badge"><Pencil aria-hidden="true" /></span>
          </button>
          <input ref={avatarInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(event) => {
            selectImage(event.target.files?.[0], 'avatar');
            event.currentTarget.value = '';
          }} />
          <p className="soridraw-explore-profile-edit-help">선택 후 위치 이동과 확대/축소를 조정하고 512×512 WEBP로 저장합니다.</p>

          <label className="soridraw-explore-profile-edit-label" htmlFor="soridraw-profile-nickname">닉네임</label>
          <input id="soridraw-profile-nickname" type="text" inputMode="text" autoComplete="off" autoCapitalize="none" spellCheck={false} autoCorrect="off" className="soridraw-explore-profile-edit-input" value={draft.nickname} maxLength={PROFILE_NICKNAME_MAX_LENGTH} disabled={saving} onChange={(event) => { setNicknameTouched(true); setDraft((prev) => ({ ...prev, nickname: event.target.value })); }} />
          {basic && !hasPublicProfile && !photoAllowed && <p className="soridraw-explore-profile-edit-help" data-testid="no-public-profile-note">마이뮤즈 공개 프로필이 아직 없어 사진은 마이뮤즈에서 프로필을 만든 뒤 바꿀 수 있습니다. 닉네임은 계정에만 저장됩니다.</p>}
          {publicNicknameMismatch && <p className="soridraw-explore-profile-edit-help" data-testid="nickname-mismatch-note">마이뮤즈에는 &quot;{publicNickname}&quot;(으)로 표시되고 있습니다. {initialNicknameRef.current.length > PROFILE_NICKNAME_MAX_LENGTH
            ? `현재 닉네임이 ${PROFILE_NICKNAME_MAX_LENGTH}자를 넘어 그대로는 마이뮤즈에 맞출 수 없습니다. ${PROFILE_NICKNAME_MAX_LENGTH}자 이내의 새 닉네임으로 바꾸면 마이뮤즈에도 반영됩니다.`
            : '닉네임을 직접 수정해 저장하면 마이뮤즈에도 같은 이름으로 반영됩니다.'}</p>}

          {!basic && <>
          <label className="soridraw-explore-profile-edit-label" htmlFor="soridraw-profile-bio">소개</label>
          <div className="soridraw-explore-profile-edit-textarea-wrap">
            <textarea
              id="soridraw-profile-bio"
              value={draft.bio}
              maxLength={PROFILE_BIO_MAX_LENGTH_317}
              rows={PROFILE_BIO_MAX_LINES_317}
              onChange={(event) => {
                const nextBio = normalizeProfileBio317(event.currentTarget.value);
                setDraft((prev) => ({ ...prev, bio: nextBio }));
              }}
              placeholder="음악과 작업을 간단히 소개해보세요."
            />
            <span>{draft.bio.length}/{PROFILE_BIO_MAX_LENGTH_317}</span>
          </div>

          <label className="soridraw-explore-profile-edit-label" htmlFor="soridraw-profile-handle">고유 핸들</label>
          <div className={`soridraw-explore-profile-handle-wrap${handleValidationVisible && !handleValid ? ' is-invalid' : ''}`}>
            <span>@</span>
            <input
              id="soridraw-profile-handle"
              value={draft.handle}
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={handleValidationVisible && !handleValid}
              aria-describedby={handleValidationVisible && !handleValid ? 'soridraw-profile-handle-warning' : undefined}
              onChange={(event) => {
                const nextHandle = event.target.value;
                setDraft((prev) => ({ ...prev, handle: nextHandle }));
                if (/^[a-z0-9._]{3,24}$/.test(nextHandle) && !nextHandle.startsWith('.') && !nextHandle.endsWith('.') && !nextHandle.includes('..')) {
                  setHandleValidationVisible(false);
                }
              }}
            />
          </div>
          {handleValidationVisible && !handleValid && (
            <p id="soridraw-profile-handle-warning" className="soridraw-explore-profile-handle-warning" role="alert">
              영문 소문자, 숫자, 밑줄만 사용할 수 있으며 3~24자로 입력해주세요.
            </p>
          )}
          <p className="soridraw-explore-profile-edit-help">페이지를 구분하는 고유 이름입니다. 중복 확인은 저장할 때 한 번만 합니다.</p>

          <div className="soridraw-explore-profile-genre-heading">
            <label className="soridraw-explore-profile-edit-label">대표 장르 <span>{draft.genres.length}/{PROFILE_GENRE_LIMIT_317}</span></label>
            <button
              type="button"
              className="soridraw-explore-profile-genre-refresh"
              onClick={() => void refreshGenres()}
              disabled={genreRefreshing}
              aria-label="최근 10곡에서 대표 장르 새로고침"
              title="최근 10곡에서 대표 장르 새로고침"
            >
              {genreRefreshing ? <Loader2 className="soridraw-explore-spinner" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
            </button>
          </div>
          <div className="soridraw-explore-profile-genre-add">
            <input value={genreInput} maxLength={20} placeholder="장르 입력" onChange={(event) => setGenreInput(event.target.value)} onKeyDown={(event) => {
              if (event.key === 'Enter') { event.preventDefault(); addGenre(); }
            }} />
            <button
              type="button"
              className="soridraw-explore-profile-genre-plus"
              onClick={addGenre}
              disabled={!genreInput.trim() || draft.genres.length >= PROFILE_GENRE_LIMIT_317}
              aria-label="장르 추가"
              title="장르 추가"
            ><Plus aria-hidden="true" /></button>
          </div>
          <p className="soridraw-explore-profile-edit-help">직접 입력하거나 새로고침 버튼을 눌러 최근 10곡 기준으로 자동 추천합니다. 자동 조회는 버튼을 누를 때만 1회 실행됩니다.</p>
          {genreNotice && <div className="soridraw-explore-profile-genre-notice" role="status">{genreNotice}</div>}
          {draft.genres.length > 0 && <div className="soridraw-explore-profile-genre-chips">
            {draft.genres.map((genre) => <button key={genre} type="button" onClick={() => setDraft((prev) => ({ ...prev, genres: prev.genres.filter((item) => item !== genre) }))}>{genre}<X aria-hidden="true" /></button>)}
          </div>}

          <label className="soridraw-explore-profile-edit-label">소셜 링크</label>
          {([
            ['spotifyUrl', 'Spotify', 'https://open.spotify.com/...'],
            ['instagramUrl', 'Instagram', 'https://www.instagram.com/...'],
            ['tiktokUrl', 'TikTok', 'https://www.tiktok.com/@...'],
            ['youtubeUrl', 'YouTube', 'https://www.youtube.com/@...'],
          ] as const).map(([key, label, placeholder]) => (
            <div className="soridraw-explore-profile-social-input" key={key}>
              <Link2 aria-hidden="true" />
              <span>{label}</span>
              <input value={draft[key]} placeholder={placeholder} inputMode="url" onChange={(event) => setDraft((prev) => ({ ...prev, [key]: event.target.value }))} />
            </div>
          ))}

          </>}

          {error && <div className="soridraw-explore-profile-edit-error" role="alert">{error}</div>}
        </div>

        <footer className="soridraw-explore-profile-edit-footer">
          <button type="button" className="is-cancel" onClick={onClose} disabled={saving}>취소</button>
          <button type="button" className={`is-save${saving ? ' is-saving' : ''}`} onClick={() => void save()} disabled={saving || !draft.nickname.trim()}>
            {saving ? <><Loader2 className="soridraw-explore-spinner" aria-hidden="true" /> 저장 중</> : '저장'}
          </button>
        </footer>
      </motion.section>

      <PopupPresence>{cropEditor && (
        <ExploreImageCropModal
          file={cropEditor.file}
          kind={cropEditor.kind}
          onCancel={() => setCropEditor(null)}
          onApply={(blob) => applyEditedImage(cropEditor.kind, blob)}
        />
      )}</PopupPresence>
    </PopupLayer>
  );
}
