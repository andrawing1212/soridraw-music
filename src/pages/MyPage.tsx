// SORIDRAW_926_SESSION_PROFILE_STRUCTURE_CACHE
// SORIDRAW_API_SETTINGS_ENTRY_ZERO_SERVER_20260904
// SORIDRAW_892_CACHE_SYNC_VERSION_FOUNDATION
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { playPageFade } from '../lib/pageFade';
import { motion, PopupPresence } from '../lib/scaledMotion';
import { useLocation } from 'react-router-dom';
import { useNavigate } from '../lib/musicNoteLeaveGuard1603';
import StudioPageFrame from '../components/studio/StudioPageFrame';
import StudioLeftRail, { type StudioWorkspaceView } from '../components/studio/StudioLeftRail';
import './MyPage.css';
import { onAuthStateChanged, updateProfile, User } from 'firebase/auth';
import { doc, updateDoc } from '../lib/firestoreMeasured';
import {
 ArrowLeft,
 CheckCircle2,
 ChevronRight,
 Crown,
 Database,
 Key,
 Languages,
 Library,
 ListMusic,
 Lock,
 LogOut,
 Music,
 ShieldCheck,
 Sparkles,
 UserCircle2,
 WandSparkles,
 ArrowDown,
 Plus,
 X,
 XCircle,
} from 'lucide-react';
import { auth, db } from '../firebase';
import { AppUserInfo, UserRole } from '../types';
import {
  EMPTY_PERSONAL_CLICHE_DRAFT,
  addClicheTermsFromText,
  describeClicheAddResult,
  parsePersonalClicheTerms,
  reconcileClicheSnapshot,
  samePersonalCliche,
  type PersonalClicheDraft,
} from '../lib/personalClicheEdit';
import SunoApiSettingsPanel from '../components/SunoApiSettingsPanel';
import AnimationScaleSettings from '../components/AnimationScaleSettings';
import {
  type GeminiSelection,
  type GeminiFixedModel,
  isGeminiFixedModel,
  readGeminiSelection,
  readGeminiSelectionError,
  stageGeminiSelection,
  toggleGeminiSelectionModel,
  readGeminiModelLayout,
  writeGeminiModelLayout,
  flushGeminiSelection,
  requestGeminiSelectionVerification,
  GEMINI_SELECTION_EVENT,
} from '../services/geminiModelPreferences';

import { GEMINI_MANUAL_MODEL_MAX, isGeminiGeneralModelAvailable } from '../services/geminiModelAvailability';
import { geminiSelectionForOrder, moveGeminiModelInOrder, resolveGeminiModelOrder } from '../services/geminiModelOrder';
import { useLongPressReorder } from '../lib/useLongPressReorder';

const GEMINI_MANUAL_MODEL_OPTIONS = [
  { id: 'gemini-3.1-flash-lite', name: 'Gemini 3.1 Flash Lite', ready: true },
  { id: 'gemini-3.5-flash-lite', name: 'Gemini 3.5 Flash Lite', ready: true },
  { id: 'gemini-3.6-flash', name: 'Gemini 3.6 Flash', ready: true },
  { id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash', ready: true },
  { id: 'gemini-4-hydrogen', name: 'Gemini 4 Hydrogen', ready: true },
] as const;
import { USER_PROFILE_CACHE_EVENT, isUserProfileCacheStorageKey, readUserProfileCache } from '../lib/userProfileCache';
import { MENU_HELP_TIPS_STORAGE_KEY, readMenuHelpTipsEnabled, writeMenuHelpTipsEnabled } from '../lib/menuHelpPreference';
import { SORIDRAW_PROFILE_AVATAR_EVENT } from '../services/profileAvatarAuthority';
type ProfileEditTarget = { profile: ExplorePublicProfile; hasPublicProfile: boolean; publicNickname: string };
import { syncAccountNicknameFromPublicSave } from '../services/exploreAccountNicknameSync';
import { patchExplorePublicProfileFirstViewOwnerAvatar, patchExplorePublicProfileFirstViewOwnerNickname } from '../services/exploreProfileFirstViewService';
import ExploreProfileEditModal from '../components/explore/ExploreProfileEditModal';
import { getExplorePublicProfile, type ExplorePublicProfile } from '../services/exploreSocialService';

type FeatureState = boolean | 'partial';
type FeatureKey =
 | 'libraryDetail'
 | 'applyToNextSong'
 | 'playlist'
 | 'bilingualLyrics'
 | 'songStructureCustom'
 | 'vocalCharacterBuilder'
 | 'sectionCustomAdvanced'
 | 'storyboard'
 | 'colorSync'
 | 'advancedPromptOptions';

type PlanConfig = {
 label: string;
 badge: string;
 description: string;
 dailyGenerateLimit: number | null;
 features: Record<FeatureKey, FeatureState>;
};

const PLAN_CONFIG: Record<Exclude<UserRole, 'admin'> | 'admin', PlanConfig> = {
 free: {
 label: 'Free',
 badge: '기본 플랜',
 description: '개인 API 키 등록 후 기본 생성만 사용할 수 있습니다.',
 dailyGenerateLimit: 10,
 features: {
 libraryDetail: false,
 applyToNextSong: false,
 playlist: false,
 bilingualLyrics: false,
 songStructureCustom: false,
 vocalCharacterBuilder: false,
 sectionCustomAdvanced: false,
 storyboard: false,
 colorSync: false,
 advancedPromptOptions: false,
 },
 },
 basic: {
 label: 'Basic',
 badge: '편의 기능 플랜',
 description: '보관함, 라이브러리, 언어 생성 편의 기능을 사용할 수 있습니다.',
 dailyGenerateLimit: null,
 features: {
 libraryDetail: true,
 applyToNextSong: true,
 playlist: true,
 bilingualLyrics: true,
 songStructureCustom: 'partial',
 vocalCharacterBuilder: false,
 sectionCustomAdvanced: 'partial',
 storyboard: 'partial',
 colorSync: true,
 advancedPromptOptions: false,
 },
 },
 pro: {
 label: 'Pro',
 badge: '전체 기능 플랜',
 description: 'SORIDRAW의 고급 커스텀과 프로 작업 기능을 모두 사용할 수 있습니다.',
 dailyGenerateLimit: null,
 features: {
 libraryDetail: true,
 applyToNextSong: true,
 playlist: true,
 bilingualLyrics: true,
 songStructureCustom: true,
 vocalCharacterBuilder: true,
 sectionCustomAdvanced: true,
 storyboard: true,
 colorSync: true,
 advancedPromptOptions: true,
 },
 },
 admin: {
 label: 'Admin',
 badge: '관리자',
 description: '관리자 계정으로 모든 기능을 사용할 수 있습니다.',
 dailyGenerateLimit: null,
 features: {
 libraryDetail: true,
 applyToNextSong: true,
 playlist: true,
 bilingualLyrics: true,
 songStructureCustom: true,
 vocalCharacterBuilder: true,
 sectionCustomAdvanced: true,
 storyboard: true,
 colorSync: true,
 advancedPromptOptions: true,
 },
 },
};

const FEATURE_LABELS: Array<{ key: FeatureKey; label: string; description: string; icon: React.ElementType }> = [
 { key: 'libraryDetail', label: '보관함 상세보기', description: '프롬프트·가사·설정값 전체 확인', icon: Library },
 { key: 'applyToNextSong', label: '다음곡 적용', description: '저장곡 설정을 새 작업에 재사용', icon: WandSparkles },
 { key: 'playlist', label: '플레이리스트', description: '라이브러리 곡을 폴더처럼 관리', icon: ListMusic },
 { key: 'bilingualLyrics', label: '한글/영어 동시 생성', description: '가사 결과를 두 언어로 함께 제작', icon: Languages },
 { key: 'songStructureCustom', label: '곡구조 커스텀', description: '섹션 구조를 직접 설계', icon: Music },
 { key: 'vocalCharacterBuilder', label: '보컬 캐릭터 만들기', description: '보컬 성격·창법·표현감 세부 설정', icon: UserCircle2 },
 { key: 'sectionCustomAdvanced', label: '섹션 커스텀', description: '구간별 태그와 전개를 고급 조정', icon: Database },
 { key: 'storyboard', label: '스토리보드', description: '상황·관계·전개 버전을 설계', icon: Sparkles },
 { key: 'advancedPromptOptions', label: '고급 프롬프트 옵션', description: '프로 작업용 세부 생성 옵션', icon: Crown },
];

const normalizePlan = (role?: string | null, planName?: string | null): UserRole => {
 const raw = `${role || ''} ${planName || ''}`.toLowerCase();
 if (raw.includes('admin')) return 'admin';
 if (raw.includes('pro')) return 'pro';
 if (raw.includes('basic')) return 'basic';
 return 'free';
};

const formatDate = (value?: number | null) => {
 if (!value) return '-';
 const date = new Date(value);
 if (Number.isNaN(date.getTime())) return '-';
 return date.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });
};

const SUNO_API_KEY_REGISTERED_STORAGE_BASE = 'soridraw_suno_api_key_registered';

const scopedStorageKey = (base: string, uid?: string | null) => `${base}_${uid || 'guest'}`;

const getLocalApiStatus = (uid?: string | null) => {
 try {
 return localStorage.getItem(scopedStorageKey(SUNO_API_KEY_REGISTERED_STORAGE_BASE, uid)) === 'true';
 } catch {
 return false;
 }
};

const getRemainingCredits = (uid?: string | null) => {
 try {
 const raw = localStorage.getItem(scopedStorageKey('soridraw_suno_remaining_credits', uid)) || '';
 const value = raw.trim() === '' ? NaN : Number(raw);
 return Number.isFinite(value) && value >= 0 ? value : null;
 } catch {
 return null;
 }
};

function PersonalClicheChipInput({ label, placeholder, terms, input, resetKey, disabled, onInputChange, onChange }: {
 label: string;
 placeholder: string;
 terms: string[];
 input: string;
 resetKey: number;
 disabled?: boolean;
 onInputChange: (next: string) => void;
 onChange: (next: string[]) => void;
}) {
 const [notice, setNotice] = useState('');
 useEffect(() => { setNotice(''); }, [resetKey]);
 // 쉼표·줄바꿈 다중 입력 지원. 저장 전에는 화면 상태만 바꾸고 서버/저장소에는 쓰지 않는다.
 const addFromText = (text: string) => {
 const result = addClicheTermsFromText(text, terms);
 if (result.added.length) onChange(result.next);
 onInputChange('');
 const rejected = describeClicheAddResult(result);
 setNotice(rejected ? `${result.added.length ? `${result.added.length}개 추가됨. ` : ''}${rejected}` : '');
 };
 const addTerm = () => { if (input.trim()) addFromText(input); else onInputChange(''); };
 return (
 <div className="my-page-chip-field">
 <span className="text-xs font-black text-zinc-200">{label}</span>
 <div className="my-page-chip-add">
 <input
 value={input}
 placeholder={placeholder}
 disabled={disabled}
 aria-label={`${label} 단어 입력`}
 onChange={(event) => { onInputChange(event.target.value); if (notice) setNotice(''); }}
 onPaste={(event) => {
 const text = event.clipboardData?.getData('text') || '';
 if (!/[,\r\n]/.test(text)) return;
 event.preventDefault();
 addFromText(`${input},${text}`);
 }}
 onKeyDown={(event) => {
 if (event.key !== 'Enter') return;
 if (event.nativeEvent.isComposing || event.keyCode === 229) return;
 event.preventDefault();
 addTerm();
 }}
 />
 <button type="button" onClick={addTerm} disabled={disabled || !input.trim()} aria-label={`${label} 단어 추가`} title="추가">
 <Plus aria-hidden="true" />
 </button>
 </div>
 {notice && <p className="my-page-chip-notice" role="status">{notice}</p>}
 {terms.length > 0 && (
 <div className="my-page-chip-list">
 {terms.map((term) => (
 <button key={term} type="button" disabled={disabled} aria-label={`${term} 삭제`} onClick={() => onChange(terms.filter((item) => item !== term))}>
 <span>{term}</span><X aria-hidden="true" />
 </button>
 ))}
 </div>
 )}
 </div>
 );
}

function StatusPill({ active, label }: { active: boolean; label: string }) {
 return (
 <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-black ${active ? 'bg-[#323235] text-zinc-100 ' : 'bg-[#242426] text-white/56 '}`}>
 {active ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
 {label}
 </span>
 );
}

function FeatureBadge({ state }: { state: FeatureState }) {
 if (state === true) {
 return <span className="shrink-0 rounded-full bg-[#323235] px-2.5 py-1 text-[11px] font-black text-zinc-100">사용 가능</span>;
 }
 if (state === 'partial') {
 return <span className="shrink-0 rounded-full bg-[#323235] px-2.5 py-1 text-[11px] font-black text-zinc-200">일부 가능</span>;
 }
 return <span className="shrink-0 rounded-full bg-[#242426] px-2.5 py-1 text-[11px] font-black text-white/56">잠김</span>;
}

type MyPageProps = {
 isAdminUser?: boolean;
 recentHistory?: readonly unknown[];
 onOpenRecentSong?: (noticeId: string) => boolean;
 onSearch?: () => void;
 showExplore?: boolean;
 showMusicApi?: boolean;
 onLogout: () => Promise<void> | void;
};

export default function MyPage({ onLogout, isAdminUser, recentHistory, onOpenRecentSong, onSearch, showExplore, showMusicApi = true }: MyPageProps) {
 const navigate = useNavigate();
 const location = useLocation();
 const params = new URLSearchParams(location.search);
 const settings = params.get('tab') === 'settings' || params.get('section') === 'music-api' || params.get('section') === 'music-cliche';
 const selectTab = (nextSettings: boolean) => {
   if (settings === nextSettings) return;
   const next = new URLSearchParams(location.search);
   if (next.get('section') === 'music-api' || next.get('section') === 'music-cliche') next.delete('section');
   if (nextSettings) next.set('tab', 'settings');
   else next.delete('tab');
   navigate({ search: next.toString(), hash: location.hash }, { preventScrollReset: true });
 };
 // 마이페이지↔설정 탭이 실제로 바뀐 때만 본문을 페이드한다(탭 버튼 줄 제외, 페이지 첫 진입은 PageFade 담당).
 const tabLayoutRef = useRef<HTMLDivElement | null>(null);
 const shownSettingsRef = useRef(settings);
 useLayoutEffect(() => {
   if (shownSettingsRef.current === settings) return;
   shownSettingsRef.current = settings;
   if (tabLayoutRef.current) playPageFade([...tabLayoutRef.current.children].filter((child) => child.tagName !== 'NAV'));
 }, [settings]);
 const [apiFocus, setApiFocus] = useState(0);
 const handledApiFocusRef = React.useRef(0);
 const [clicheFocus, setClicheFocus] = useState(0);
 const handledClicheFocusRef = React.useRef(0);
 const [user, setUser] = useState<User | null>(auth.currentUser);
 const [profile, setProfile] = useState<AppUserInfo | null>(() => readUserProfileCache(auth.currentUser?.uid));
 const [isApiRegistered, setIsApiRegistered] = useState(() => getLocalApiStatus(auth.currentUser?.uid));
 const [remainingCredits, setRemainingCredits] = useState<number | null>(() => getRemainingCredits(auth.currentUser?.uid));
 // 프로필 카드: 마이뮤즈 프로필 편집 UI 재사용(사진+닉네임). draft는 모달 안에만 존재한다.
 const [profileEditTarget, setProfileEditTarget] = useState<ProfileEditTarget | null>(null);
 const [isOpeningProfileEdit, setIsOpeningProfileEdit] = useState(false);
 const [nicknameMessage, setNicknameMessage] = useState<string | null>(null);
 const [personalClicheDraft, setPersonalClicheDraft] = useState<PersonalClicheDraft>(EMPTY_PERSONAL_CLICHE_DRAFT);
 const [isSavingPersonalCliche, setIsSavingPersonalCliche] = useState(false);
 const [savedPersonalCliche, setSavedPersonalCliche] = useState<PersonalClicheDraft>(EMPTY_PERSONAL_CLICHE_DRAFT);
 const [personalClicheMessage, setPersonalClicheMessage] = useState<string | null>(null);
 const [personalClicheInputs, setPersonalClicheInputs] = useState({ hard: '', soft: '' });
 const [personalClicheResetKey, setPersonalClicheResetKey] = useState(0);
 const [personalClicheRemoteConflict, setPersonalClicheRemoteConflict] = useState(false);
 const personalClicheLastUidRef = React.useRef<string | null>(null);
 const personalClicheSyncRef = React.useRef<{ saved: PersonalClicheDraft; draft: PersonalClicheDraft; hasPendingInput: boolean; remoteConflict: boolean }>({
 saved: EMPTY_PERSONAL_CLICHE_DRAFT, draft: EMPTY_PERSONAL_CLICHE_DRAFT, hasPendingInput: false, remoteConflict: false,
 });
 const personalClicheConfirmOverwriteRef = React.useRef(false);
 const [geminiSelection, setGeminiSelection] = useState<GeminiSelection>(() => readGeminiSelection(auth.currentUser?.uid));
 const [geminiSelectionError, setGeminiSelectionError] = useState<string | null>(null);
 const {auto: autoModelFallback, models: fixedGeminiModels} = geminiSelection;
 const [geminiModelLayout, setGeminiModelLayout] = useState<string[] | null>(() => readGeminiModelLayout(auth.currentUser?.uid));
 const [dragPreviewOrder, setDragPreviewOrder] = useState<GeminiFixedModel[] | null>(null);
 const geminiModelOrder = useMemo(
  () => dragPreviewOrder || resolveGeminiModelOrder(geminiSelection, geminiModelLayout),
  [dragPreviewOrder, geminiSelection, geminiModelLayout],
 );
 const [menuHelpTipsEnabled, setMenuHelpTipsEnabled] = useState(() => readMenuHelpTipsEnabled());
 const [effectiveAvatarUrl, setEffectiveAvatarUrl] = useState(() => auth.currentUser?.photoURL || '');

 useEffect(() => {
 const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
 setUser(currentUser);
 setEffectiveAvatarUrl(currentUser?.photoURL || '');
 setIsApiRegistered(getLocalApiStatus(currentUser?.uid));
 setRemainingCredits(getRemainingCredits(currentUser?.uid));
 });
 return () => unsubscribe();
 }, []);

 useEffect(() => {
   if (!user?.uid) {
     setEffectiveAvatarUrl('');
     return;
   }
   const handleAvatarAuthority = (event: Event) => {
     const detail = (event as CustomEvent<{ uid?: string; url?: string }>).detail;
     if (!detail || detail.uid !== user.uid) return;
     setEffectiveAvatarUrl(String(detail.url || ''));
   };
   window.addEventListener(SORIDRAW_PROFILE_AVATAR_EVENT, handleAvatarAuthority as EventListener);
   return () => window.removeEventListener(SORIDRAW_PROFILE_AVATAR_EVENT, handleAvatarAuthority as EventListener);
 }, [user?.uid]);

 useEffect(() => {
 if (!user?.uid) {
 setProfile(null);
 return;
 }

 const uid = user.uid;
 const applyCachedProfile = () => {
 const cached = readUserProfileCache(uid);
 if (cached) setProfile(cached);
 };
 applyCachedProfile();

 const handleProfileCache = (event: Event) => {
 const detail = (event as CustomEvent<{ uid?: string; profile?: AppUserInfo }>).detail;
 if (!detail || detail.uid !== uid) return;
 if (detail.profile) setProfile(detail.profile);
 else applyCachedProfile();
 };
 const handleStorage = (event: StorageEvent) => {
 if (isUserProfileCacheStorageKey(event.key, uid)) applyCachedProfile();
 };

 window.addEventListener(USER_PROFILE_CACHE_EVENT, handleProfileCache as EventListener);
 window.addEventListener('storage', handleStorage);
 return () => {
 window.removeEventListener(USER_PROFILE_CACHE_EVENT, handleProfileCache as EventListener);
 window.removeEventListener('storage', handleStorage);
 };
 }, [user?.uid]);

 useEffect(() => {
 const uid = user?.uid;
 if (!uid) { setGeminiSelection(readGeminiSelection(null)); setGeminiSelectionError(null); return; }
 const sync = () => {
   setGeminiSelection(readGeminiSelection(uid));
   setGeminiSelectionError(readGeminiSelectionError(uid));
 };
 const onSelection = (event: Event) => {
   if ((event as CustomEvent<{uid?: string}>).detail?.uid === uid) sync();
 };
 const flush = () => { void flushGeminiSelection(uid); };
 const onVisibility = () => { if (document.visibilityState === 'hidden') flush(); };
 sync();
 window.addEventListener(GEMINI_SELECTION_EVENT, onSelection);
 window.addEventListener('pagehide', flush);
 document.addEventListener('visibilitychange', onVisibility);
 requestGeminiSelectionVerification(uid);
 return () => {
   window.removeEventListener(GEMINI_SELECTION_EVENT, onSelection);
   window.removeEventListener('pagehide', flush);
   document.removeEventListener('visibilitychange', onVisibility);
   flush();
 };
 }, [user?.uid]);

 useEffect(() => {
 const handleMenuHelpStorage = (event: StorageEvent) => {
 if (event.key === MENU_HELP_TIPS_STORAGE_KEY) setMenuHelpTipsEnabled(readMenuHelpTipsEnabled());
 };
 window.addEventListener('storage', handleMenuHelpStorage);
 return () => window.removeEventListener('storage', handleMenuHelpStorage);
 }, []);

 useEffect(() => {
 const refreshStatus = () => {
 setIsApiRegistered(getLocalApiStatus(user?.uid));
 setRemainingCredits(getRemainingCredits(user?.uid));
 };
 window.addEventListener('storage', refreshStatus);
 window.addEventListener('soridraw:suno-credits-updated', refreshStatus as EventListener);
 window.addEventListener('focus', refreshStatus);
 return () => {
 window.removeEventListener('storage', refreshStatus);
 window.removeEventListener('soridraw:suno-credits-updated', refreshStatus as EventListener);
 window.removeEventListener('focus', refreshStatus);
 };
 }, [user?.uid]);


 useEffect(() => {
 if (!user) return;
 const sectionParam = new URLSearchParams(location.search).get('section');
 if (sectionParam !== 'music-api' && sectionParam !== 'music-cliche') return;

 let timer: number | undefined;
 const scrollToMusicApiSection = () => {
 const target = document.getElementById(sectionParam === 'music-cliche' ? 'music-cliche-section' : 'music-api-credit-section');
 target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
 };

 const frameId = window.requestAnimationFrame(() => {
 timer = window.setTimeout(scrollToMusicApiSection, 80);
 });

 return () => {
   window.cancelAnimationFrame(frameId);
   window.clearTimeout(timer);
 };
 }, [location.search, user]);

 useEffect(() => {
 if (!settings) { setApiFocus(0); setClicheFocus(0); }
 }, [settings]);

 useEffect(() => {
 const stamp = (location.state as { apiSettingsFocus?: number } | null)?.apiSettingsFocus;
 if (!stamp || !user || !settings || handledApiFocusRef.current === stamp) return;
 let timer: number | undefined;
 const frameId = window.requestAnimationFrame(() => {
 timer = window.setTimeout(() => {
 if (handledApiFocusRef.current === stamp) return;
 handledApiFocusRef.current = stamp;
 setApiFocus((n) => n + 1);
 document.getElementById('music-api-credit-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
 // 새로고침·뒤로가기에서 재생되지 않도록 현재 history 항목의 스탬프를 제거
 const { apiSettingsFocus: _consumed, ...restState } = (location.state ?? {}) as Record<string, unknown>;
 navigate({ search: location.search, hash: location.hash }, { replace: true, state: restState, preventScrollReset: true });
 }, 80);
 });
 return () => {
 window.cancelAnimationFrame(frameId);
 window.clearTimeout(timer);
 };
 }, [location.key, location.state, user, settings]);

 useEffect(() => {
 const stamp = (location.state as { clicheSettingsFocus?: number } | null)?.clicheSettingsFocus;
 if (!stamp || !user || !settings || handledClicheFocusRef.current === stamp) return;
 let timer: number | undefined;
 const frameId = window.requestAnimationFrame(() => {
 timer = window.setTimeout(() => {
 if (handledClicheFocusRef.current === stamp) return;
 handledClicheFocusRef.current = stamp;
 setClicheFocus((n) => n + 1);
 document.getElementById('music-cliche-section')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
 // 새로고침·뒤로가기에서 재생되지 않도록 현재 history 항목의 스탬프를 제거
 const { clicheSettingsFocus: _consumed, ...restState } = (location.state ?? {}) as Record<string, unknown>;
 navigate({ search: location.search, hash: location.hash }, { replace: true, state: restState, preventScrollReset: true });
 }, 80);
 });
 return () => {
 window.cancelAnimationFrame(frameId);
 window.clearTimeout(timer);
 };
 }, [location.key, location.state, user, settings]);

 const planKey = useMemo(() => normalizePlan(profile?.role, profile?.planName), [profile?.role, profile?.planName]);
 const plan = PLAN_CONFIG[planKey];
 const generatedCount = profile?.songGeneratedCount || 0;
 const favoriteCount = profile?.favoriteCount || 0;
 const dailyLimitText = plan.dailyGenerateLimit === null ? '제한 없음' : `하루 ${plan.dailyGenerateLimit}회`;
 const displayNickname = useMemo(() => {
 const profileAny = profile as any;
 return String(profileAny?.nickname || profileAny?.displayName || user?.displayName || user?.email?.split('@')[0] || 'SORIDRAW User').trim();
 }, [profile, user?.displayName, user?.email]);

 useEffect(() => {
 // 계정이 바뀌면 열린 팝업(=draft)과 안내 문구를 폐기한다.
 setProfileEditTarget(null);
 setIsOpeningProfileEdit(false);
 setNicknameMessage(null);
 }, [user?.uid]);

 useEffect(() => {
 personalClicheSyncRef.current = {
 saved: savedPersonalCliche,
 draft: personalClicheDraft,
 hasPendingInput: Boolean(personalClicheInputs.hard.trim() || personalClicheInputs.soft.trim()),
 remoteConflict: personalClicheRemoteConflict,
 };
 });

 useEffect(() => {
 const guard = (profile as any)?.lyricClicheGuard || {};
 const remote: PersonalClicheDraft = {
 hardBanTerms: parsePersonalClicheTerms(guard.hardBanTerms),
 softBanTerms: parsePersonalClicheTerms(guard.softBanTerms),
 };
 const outcome = reconcileClicheSnapshot({ ...personalClicheSyncRef.current, uid: personalClicheLastUidRef.current }, user?.uid || null, remote);
 personalClicheLastUidRef.current = outcome.uid;
 setSavedPersonalCliche(outcome.saved);
 if (outcome.draftReplaced) setPersonalClicheDraft(outcome.draft);
 setPersonalClicheRemoteConflict(outcome.remoteConflict);
 personalClicheConfirmOverwriteRef.current = false;
 if (outcome.reset) {
 // 계정이 바뀌면 이전 계정의 draft·입력창·메시지가 섞이지 않게 모두 초기화한다.
 setPersonalClicheInputs({ hard: '', soft: '' });
 setPersonalClicheResetKey((key) => key + 1);
 setPersonalClicheMessage(null);
 } else if (outcome.remoteConflict) {
 setPersonalClicheMessage('다른 곳에서 개인 클리셰가 변경되었습니다. 지금 저장하면 그 변경을 덮어쓰며, 취소하면 최신 저장값으로 돌아갑니다.');
 }
 }, [user?.uid, profile?.lyricClicheGuard]);


 // 클릭 시 1회만 공개 프로필을 읽어 팝업에 넘긴다(polling/subscription 없음).
 const handleOpenProfileEdit = useCallback(async () => {
 if (!user?.uid || isOpeningProfileEdit) return;
 const uid = user.uid;
 setIsOpeningProfileEdit(true);
 setNicknameMessage(null);
 try {
 const accountNickname = displayNickname === 'SORIDRAW User' ? '' : displayNickname;
 let target: ProfileEditTarget;
 try {
 const publicProfile = await getExplorePublicProfile(uid);
 // 팝업 초기값은 마이페이지에 보이는 계정 닉네임. 공개 닉네임이 다르면 팝업이 안내한다.
 // 사진 미리보기는 마이페이지가 실제로 보여 주는 아바타 우선(HTTP 캐시된 옛 공개 프로필 응답이 편집창에 옛 사진을 보이던 문제 방지).
 target = { profile: { ...publicProfile, avatarUrl: effectiveAvatarUrl || publicProfile.avatarUrl, nickname: accountNickname || publicProfile.nickname }, hasPublicProfile: true, publicNickname: publicProfile.nickname };
 } catch (error) {
 // 공개 프로필이 없는(또는 비공개) 계정(404)은 공개 쪽 쓰기를 하지 않는다. 닉네임은 계정(users)에만 저장.
 if ((error as { status?: number })?.status !== 404) throw error;
 target = {
 profile: {
 uid, nickname: accountNickname, avatarUrl: effectiveAvatarUrl, backgroundUrl: '', bio: '', handle: '', genres: [],
 socialLinks: { spotify: '', instagram: '', tiktok: '', youtube: '' }, followerCount: 0, followingCount: 0, trackCount: 0,
 },
 hasPublicProfile: false,
 publicNickname: '',
 };
 }
 if (auth.currentUser?.uid !== uid) return;
 setProfileEditTarget(target);
 } catch (error) {
 console.error('profile edit open failed:', error);
 setNicknameMessage('프로필 정보를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
 } finally {
 setIsOpeningProfileEdit(false);
 }
 }, [displayNickname, effectiveAvatarUrl, isOpeningProfileEdit, user]);

 // 팝업 저장 후(실제로 바뀐 것이 있을 때만 호출됨): saved.nickname이 비어 있으면 닉네임 변경 없음(사진만).
 // 닉네임이 바뀐 경우에만 기존 users 문서(마이페이지·헤더 원본)와 Auth displayName을 갱신한다. 실패 시 throw → 팝업이 열린 채 재시도.
 const handleProfileEditSaved = useCallback(async (saved: ExplorePublicProfile, meta?: { avatarIsPublic?: boolean | null; avatarSaved?: boolean; publicNicknameSaved?: boolean }) => {
 const uid = user?.uid;
 if (!user || !uid || auth.currentUser?.uid !== uid) throw new Error('계정이 바뀌어 저장을 중단했습니다.');
 const nextNickname = String(saved.nickname || '').trim();
 // 공개 닉네임 캐시 패치는 팝업이 PATCH 성공 직후(onPublicNicknameSaved) 이미 수행. 여기서는 계정 원본만(바뀐 경우에만 1회, 마이뮤즈와 같은 공용 경로).
 try {
 await syncAccountNicknameFromPublicSave(displayNickname, nextNickname, {
 writeUsersDoc: async (nickname) => { await updateDoc(doc(db, 'users', uid), { nickname, displayName: nickname, updatedAt: Date.now() }); },
 updateAuthDisplayName: async (nickname) => { await updateProfile(user, { displayName: nickname }); },
 });
 } catch (error) {
 console.error('account nickname sync failed:', error);
 throw new Error('계정 닉네임 반영에 실패했습니다');
 }
 // 사진이 저장됐으면 마이뮤즈 first-view 캐시도 새 아바타로 맞춘다(옛 캐시가 Auth photoURL을 되돌리던 문제). 비공개 저장은 제외.
 if (meta?.avatarSaved && meta.avatarIsPublic !== false && saved.avatarUrl) {
 patchExplorePublicProfileFirstViewOwnerAvatar(uid, saved.handle || '', saved.avatarUrl);
 }
 // 사진이 비공개 프로필에 저장된 경우(신서버 isPublic=false) 공개로 표시하지 않고 안내한다.
 setNicknameMessage(meta?.avatarIsPublic === false ? '프로필이 저장되었습니다. 마이뮤즈 프로필은 아직 비공개라 사진은 공개 후 표시됩니다.' : '프로필이 저장되었습니다.');
 }, [displayNickname, user]);

 const handleSavePersonalCliche = useCallback(async () => {
 if (!user?.uid || isSavingPersonalCliche) return;
 const uid = user.uid;
 // 다른 곳에서 먼저 바뀐 값이 있으면 한 번 더 확인(무단 덮어쓰기 방지). 추가 서버 조회는 하지 않는다.
 if (personalClicheRemoteConflict && !personalClicheConfirmOverwriteRef.current) {
 personalClicheConfirmOverwriteRef.current = true;
 setPersonalClicheMessage('다른 곳에서 변경된 값이 있습니다. 저장하면 그 변경을 덮어씁니다. 계속하려면 저장을 한 번 더 누르세요.');
 return;
 }
 const hardBanTerms = parsePersonalClicheTerms(personalClicheDraft.hardBanTerms);
 const softBanTerms = parsePersonalClicheTerms(personalClicheDraft.softBanTerms);

 setIsSavingPersonalCliche(true);
 setPersonalClicheMessage(null);
 try {
 await updateDoc(doc(db, 'users', uid), {
 lyricClicheGuard: {
 hardBanTerms,
 softBanTerms,
 updatedAt: Date.now(),
 },
 updatedAt: Date.now(),
 });
 // 저장 중 계정이 바뀌었다면 새 계정 화면을 건드리지 않는다.
 if (personalClicheLastUidRef.current === uid) {
 const saved = { hardBanTerms, softBanTerms };
 setSavedPersonalCliche(saved);
 setPersonalClicheDraft(saved);
 setPersonalClicheRemoteConflict(false);
 personalClicheConfirmOverwriteRef.current = false;
 setPersonalClicheMessage('개인 클리셰 설정이 저장되었습니다.');
 }
 } catch (error) {
 console.error('personal cliche guard update failed:', error);
 // 실패 시 기존 저장값과 편집 중인 draft를 그대로 보존한다.
 if (personalClicheLastUidRef.current === uid) {
 setPersonalClicheMessage('개인 클리셰 설정 저장에 실패했습니다. 기존 저장값은 그대로이며 편집 내용은 유지됩니다. 잠시 후 다시 저장해 주세요.');
 }
 } finally {
 setIsSavingPersonalCliche(false);
 }
 }, [isSavingPersonalCliche, personalClicheDraft.hardBanTerms, personalClicheDraft.softBanTerms, personalClicheRemoteConflict, user?.uid]);

 const personalClicheHasPendingInput = Boolean(personalClicheInputs.hard.trim() || personalClicheInputs.soft.trim());
 const personalClicheDirty = !samePersonalCliche(personalClicheDraft, savedPersonalCliche);

 const handleCancelPersonalCliche = useCallback(() => {
 if (isSavingPersonalCliche) return;
 // 마지막 저장 상태로 draft와 양쪽 미추가 입력창 텍스트를 모두 되돌린다.
 setPersonalClicheDraft(savedPersonalCliche);
 setPersonalClicheInputs({ hard: '', soft: '' });
 setPersonalClicheResetKey((key) => key + 1);
 setPersonalClicheRemoteConflict(false);
 personalClicheConfirmOverwriteRef.current = false;
 setPersonalClicheMessage(null);
 }, [isSavingPersonalCliche, savedPersonalCliche]);

 const handleToggleAutoModelFallback = useCallback(() => {
 if (!user?.uid) return;
 const current = readGeminiSelection(user.uid);
 stageGeminiSelection(user.uid, {...current, auto: !current.auto});
 }, [user?.uid]);

 const handleSelectFixedGeminiModel = useCallback((value: string) => {
 if (!user?.uid || !isGeminiFixedModel(value)) return;
 const current = readGeminiSelection(user.uid);
 if (current.auto) return;
 const order = resolveGeminiModelOrder(current, readGeminiModelLayout(user.uid));
 // 활성 우선순위는 클릭 순서가 아니라 배치 순서. 마지막 활성 모델 해제 시 전체 해제 + 자동 ON을 한 번에 저장한다.
 stageGeminiSelection(user.uid, toggleGeminiSelectionModel(current, value, order));
 }, [user?.uid]);

 const commitGeminiModelOrder = useCallback((next: GeminiFixedModel[]) => {
 setDragPreviewOrder(null);
 if (!user?.uid) return;
 const current = readGeminiSelection(user.uid);
 if (current.auto) return;
 writeGeminiModelLayout(user.uid, next);
 setGeminiModelLayout(next);
 stageGeminiSelection(user.uid, geminiSelectionForOrder(current, next));
 }, [user?.uid]);

 const moveGeminiModelByKey = useCallback((model: GeminiFixedModel, delta: number) => {
 const from = geminiModelOrder.indexOf(model);
 const to = from + delta;
 if (autoModelFallback || from < 0 || to < 0 || to >= geminiModelOrder.length) return;
 commitGeminiModelOrder(moveGeminiModelInOrder(geminiModelOrder, from, to));
 }, [autoModelFallback, commitGeminiModelOrder, geminiModelOrder]);

 const geminiReorder = useLongPressReorder<GeminiFixedModel>({
 order: geminiModelOrder,
 enabled: !autoModelFallback,
 onPreview: setDragPreviewOrder,
 onCommit: commitGeminiModelOrder,
 });

 const handleToggleMenuHelpTips = useCallback(() => {
 const nextValue = !menuHelpTipsEnabled;
 setMenuHelpTipsEnabled(nextValue);
 writeMenuHelpTipsEnabled(nextValue);
 }, [menuHelpTipsEnabled]);

 const handleLogout = useCallback(async () => {
 if (user?.uid) void flushGeminiSelection(user.uid);
 await onLogout();
 }, [onLogout, user?.uid]);


 if (!user) {
 return (
 <div className="min-h-screen bg-[var(--sb-page,#0f0f10)] px-4 pt-20 pb-16 text-[var(--text-primary)]">
 <div className="mx-auto max-w-xl rounded-3xl bg-[var(--bg-secondary)] p-8 text-center shadow-2xl">
 <UserCircle2 className="mx-auto mb-4 h-10 w-10 text-zinc-200" />
 <h1 className="text-2xl font-black">로그인이 필요합니다</h1>
 <p className="mt-2 text-sm text-white/56">마이페이지는 로그인 후 사용할 수 있습니다.</p>
 <button onClick={() => navigate('/')} className="mt-6 rounded-2xl bg-[#323235] px-5 py-3 text-sm font-black text-zinc-200 hover:bg-[#424245] transition-all">
 홈으로 돌아가기
 </button>
 </div>
 </div>
 );
 }

 return (
 <StudioPageFrame workspaceView="my-page" lockViewport={false} rightRail={null} leftRail={
   <StudioLeftRail
     activeWorkspace={'my-page' as StudioWorkspaceView}
     recentHistory={recentHistory}
     onOpenRecentSong={onOpenRecentSong}
     onCreate={() => navigate('/studio')}
     onRecentSongs={() => navigate('/studio?view=recent')}
     onMusicNote={() => navigate('/history')}
     onLibrary={() => navigate('/suno-library')}
     onExplore={() => navigate('/explore')}
     showExplore={showExplore}
     onSearch={onSearch ?? (() => navigate('/'))}
     onApiSettings={() => navigate('/my-page?section=music-api', { state: { apiSettingsFocus: Date.now() } })}
     onClicheSettings={() => navigate('/my-page?section=music-cliche', { state: { clicheSettingsFocus: Date.now() } })}
     onLab={() => navigate('/lab')}
     onProfile={() => selectTab(false)}
     onPublicProfile={() => navigate(`/explore?profile=${encodeURIComponent(user.uid)}`)}
     onSettings={() => selectTab(true)}
     onAdmin={() => navigate('/admin/users')}
     showAdmin={isAdminUser}
     onLogout={handleLogout}
     profileName={displayNickname}
     profileEmail={user.email || profile?.email || ''}
     profilePhotoURL={effectiveAvatarUrl}
   />
 }>
 <div className="min-h-screen bg-[var(--sb-page,#0f0f10)] px-3 pt-20 pb-16 text-white sm:px-6">
 <div ref={tabLayoutRef} className={`@container mx-auto max-w-6xl space-y-5 ${settings ? 'my-page-settings' : ''}`}>
 <nav aria-label="내 계정" className="flex items-center justify-between gap-2">
 <div className="flex rounded-2xl bg-[#1a1a1c] p-1">
 {[{ label: '마이페이지', value: false }, { label: '설정', value: true }].map(({ label, value }) => (
   <button key={label} type="button" aria-pressed={settings === value}
     onClick={() => selectTab(value)}
     className="rounded-xl px-4 py-2.5 text-sm font-black text-[#9a9aa0] hover:text-white aria-pressed:bg-[#6b6b70] aria-pressed:text-white sm:px-7">
     {label}
   </button>
 ))}
 </div>
 <button
 onClick={() => navigate('/studio')}
 className="inline-flex items-center gap-2 rounded-2xl bg-[#29292a] px-4 py-2.5 text-sm font-black text-white/56 hover:bg-[var(--hover-bg)] transition-all"
 >
 <ArrowLeft className="w-4 h-4" /> Studio
 </button>
 </nav>
 <h1 className="sr-only">{settings ? '설정' : '마이페이지'}</h1>
 {!settings ? (
 <>
 <div className="grid gap-5 @4xl:grid-cols-2">
 <motion.section initial={false} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }} className="rounded-3xl bg-[#29292a] p-5">
 <h2 className="mb-5 text-lg font-black">프로필 카드</h2>
 <div className="flex items-start justify-between gap-4">
 <div className="flex items-center gap-4 min-w-0">
 <img src={effectiveAvatarUrl || 'https://picsum.photos/seed/soridraw-user/160/160'} alt="profile" referrerPolicy="no-referrer" className="h-16 w-16 rounded-3xl object-cover shadow-xl" />
 <div className="min-w-0 flex-1">
 <div className="flex flex-wrap items-center gap-2">
 <h2 className="truncate text-xl font-black">{displayNickname}</h2>
 <button
 type="button"
 onClick={() => void handleOpenProfileEdit()}
 disabled={isOpeningProfileEdit}
 className="shrink-0 rounded-full bg-[#242426] px-2.5 py-1 text-[11px] font-black text-zinc-200 transition-all hover:bg-[#323235] disabled:opacity-60"
 >
 {isOpeningProfileEdit ? '불러오는 중' : '프로필 편집'}
 </button>
 </div>
 <p className="truncate text-sm text-white/56">{user.email || profile?.email || '-'}</p>
 <p className="mt-1 text-xs text-white/56">가입일 {formatDate(profile?.createdAt)}</p>
 {nicknameMessage && <p className="mt-1 text-xs font-bold text-zinc-200">{nicknameMessage}</p>}
 </div>
 </div>
 </div>
 <h2 className="mt-6 text-lg font-black">활동 통계</h2>
 <div className="mt-3 grid grid-cols-3 gap-2">
 <div className="rounded-2xl bg-[#242426] p-2 text-center @lg:p-3">
 <p className="text-xs font-bold text-white/56">전체 생성</p>
 <p className="mt-2 break-all text-lg font-black @lg:text-2xl">{generatedCount.toLocaleString()}</p>
 </div>
 <div className="rounded-2xl bg-[#242426] p-2 text-center @lg:p-3">
 <p className="text-xs font-bold text-white/56">보관함</p>
 <p className="mt-2 break-all text-lg font-black @lg:text-2xl">{favoriteCount.toLocaleString()}</p>
 </div>
 <div className="rounded-2xl bg-[#242426] p-2 text-center @lg:p-3">
 <p className="text-xs font-bold text-white/56">생성 제한</p>
 <p className="mt-2 text-sm font-black text-zinc-200">{dailyLimitText}</p>
 </div>
 </div>
 </motion.section>
 <section className="rounded-3xl bg-[#29292a] p-5">
 <h2 className="mb-5 text-lg font-black">요금제 · 구독 및 결제 정보</h2>
 <div className="flex items-start justify-between gap-4">
 <div>
 <div className="inline-flex items-center gap-2 shrink-0 rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-black">
 <ShieldCheck className="w-3.5 h-3.5" /> {plan.badge}
 </div>
 <h2 className="mt-4 text-3xl font-black">{plan.label}</h2>
 <p className="mt-2 text-sm text-white/56 leading-relaxed">{plan.description}</p>
 </div>
 <Crown className="h-10 w-10 opacity-80" />
 </div>
 <div className="mt-6 grid gap-3">
 <div className="flex items-center justify-between rounded-2xl bg-[#242426] p-4">
 <span className="text-sm font-bold text-white/56">구독 상태</span>
 <span className="text-sm font-black">{profile?.paymentStatus === 'active' ? '활성' : '미연결'}</span>
 </div>
 <div className="flex items-center justify-between rounded-2xl bg-[#242426] p-4">
 <span className="text-sm font-bold text-white/56">만료/갱신일</span>
 <span className="text-sm font-black">{formatDate(profile?.planExpireAt || profile?.nextBillingAt)}</span>
 </div>
 </div>
 </section>
 </div>
 <motion.section initial={false} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }} className="rounded-3xl bg-[#29292a] p-5">
 <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
 <div>
 <h2 className="text-lg font-black">플랜별 기능 상태</h2>
 <p className="mt-1 text-sm text-white/56">현재 플랜 기준으로 사용할 수 있는 기능을 표시합니다.</p>
 </div>
 <span className="text-xs font-bold text-white/56">Free는 API 등록 후에도 일부 편의 기능이 잠깁니다.</span>
 </div>
 <div className="mt-5 grid gap-3 @2xl:grid-cols-2 @5xl:grid-cols-3">
 {FEATURE_LABELS.map((feature) => {
 const Icon = feature.icon;
 const state = plan.features[feature.key];
 return (
 <div key={feature.key} className={`rounded-2xl p-4 transition-all ${state ? ' bg-[#2e2e30]' : ' bg-[#242426]'}`}>
 <div className="flex items-start justify-between gap-3">
 <div className="flex items-start gap-3">
 <div className={`rounded-2xl p-2 ${state ? ' bg-[#323235] text-zinc-100' : ' bg-[#242426] text-white/56'}`}>
 <Icon className="w-4 h-4" />
 </div>
 <div>
 <p className="text-sm font-black">{feature.label}</p>
 <p className="mt-1 text-xs leading-relaxed text-white/56">{feature.description}</p>
 </div>
 </div>
 <FeatureBadge state={state} />
 </div>
 </div>
 );
 })}
 </div>
 </motion.section>
 <section className="flex items-center justify-between rounded-3xl bg-[#29292a] p-5">
 <h2 className="text-lg font-black">계정 관리</h2>
 <button type="button" onClick={handleLogout} className="flex items-center gap-2 rounded-xl bg-[#242426] px-4 py-3 text-sm font-bold hover:text-white">
 <LogOut className="h-4 w-4" /> 로그아웃
 </button>
 </section>
 </>
 ) : (
 <>
 <section className="rounded-3xl bg-[#29292a] p-5">
 <h2 className="my-page-section-title mb-4 text-lg font-black">앱 사용 환경</h2>
 <div className="flex flex-row items-center justify-between gap-4">
 <div className="min-w-0 max-w-3xl flex-1">
 <div className="flex items-start gap-2">
 <span className="my-page-dot mt-[7px]" aria-hidden="true" />
 <h3 className="text-sm font-black text-zinc-100">메뉴 설명 팁</h3>
 </div>
 <p className="mt-1 text-sm leading-relaxed text-white/56">
 Studio 페이지 안에서 메뉴와 버튼에 마우스를 올리면 도움말을 표시합니다. 다른 페이지에는 적용이 되지 않습니다.
 </p>
 </div>
 <button
 type="button"
 role="switch"
 aria-checked={menuHelpTipsEnabled}
 aria-label="메뉴 설명 팁"
 onClick={handleToggleMenuHelpTips}
 className={`my-page-switch relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${menuHelpTipsEnabled ? 'bg-[#f7f7f8]' : 'bg-white/[0.10]'}`}
 >
 <span
 className={`h-6 w-6 rounded-full shadow-sm transition-transform ${menuHelpTipsEnabled ? 'translate-x-6 bg-zinc-950' : 'translate-x-0 bg-zinc-300'}`}
 />
 </button>
 </div>
 </section>
 <AnimationScaleSettings />
 <div className="grid items-start gap-5 @4xl:grid-cols-2">
 <div id="music-api-credit-section" className={`scroll-mt-24 ${apiFocus ? (apiFocus % 2 ? "my-page-api-focus-a" : "my-page-api-focus-b") : ""}`} onAnimationEnd={(event) => { if (event.target === event.currentTarget) setApiFocus(0); }}>
 <SunoApiSettingsPanel
 className="my-page-api"
 showMusicApi={showMusicApi}
 googleGeminiApiKeyVersion={profile?.syncVersions?.googleGeminiApiKey ?? null}
 />
 </div>
 <motion.section
 initial={false}
 animate={{ opacity: 1, y: 0 }}
 transition={{ delay: 0.14 }}
 className="rounded-3xl bg-[#29292a] p-5"
 >
 <div className="flex flex-row items-center justify-between gap-4">
 <div className="min-w-0 max-w-3xl flex-1">
 <div className="flex items-center gap-2">
 <h2 className="my-page-section-title text-lg font-black text-white">AI 생성 설정</h2>
 </div>
 <div className="mt-4 flex items-start gap-2">
 <span className="my-page-dot mt-[7px]" aria-hidden="true" />
 <h3 className="text-sm font-black text-zinc-100">생성 모델 자동 전환</h3>
 </div>
 <p className="mt-1 text-sm leading-relaxed text-white/56">
 한도를 초과하거나 모델을 사용할 수 없을 때 다른 Gemini 모델로 전환합니다. 끄면 사용할 모델과 순서를 직접 정할 수 있습니다.
 </p>
 {geminiSelectionError && (
 <div role="alert" className="fixed bottom-6 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-xl bg-zinc-800 px-4 py-3 text-sm text-white shadow-xl">{geminiSelectionError}</div>
 )}
 </div>
 <button
 type="button"
 role="switch"
 aria-checked={autoModelFallback}
 aria-label="생성 모델 자동 전환"
 onClick={handleToggleAutoModelFallback}
 className={`my-page-switch relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${autoModelFallback ? 'bg-[#f7f7f8]' : 'bg-white/[0.10]'}`}
 >
 <span
 className={`h-6 w-6 rounded-full shadow-sm transition-transform ${autoModelFallback ? 'translate-x-6 bg-zinc-950' : 'translate-x-0 bg-zinc-300'}`}
 />
 </button>
 </div>
 <div className="mt-5">
 <p className="mb-1 min-h-5 text-sm font-bold leading-5 text-zinc-100">Gemini 모델 선택</p>
 <p className="mb-2 text-xs text-white/50">
 {autoModelFallback
 ? '자동 전환이 켜져 있어 모델은 자동으로 선택됩니다. 자동 전환을 끄면 모델을 선택하고 순서를 바꿀 수 있습니다.'
 : `최대 ${GEMINI_MANUAL_MODEL_MAX}개까지 선택할 수 있고, 항목을 길게 눌러 끌면 순서를 바꿀 수 있습니다. 활성 모델은 위에서부터 순서대로 사용됩니다.`}
 </p>
 <div className="grid gap-2" aria-label="Gemini 모델 배치 순서">
 {geminiModelOrder.map((id, position) => {
 const option = GEMINI_MANUAL_MODEL_OPTIONS.find((item) => item.id === id);
 if (!option) return null;
 const selected = !autoModelFallback && fixedGeminiModels.includes(option.id);
 const unavailable = !option.ready || !isGeminiGeneralModelAvailable(option.id);
 const selectionBlocked = autoModelFallback || unavailable || (!selected && fixedGeminiModels.length >= GEMINI_MANUAL_MODEL_MAX);
 const isDragging = geminiReorder.draggingId === option.id;
 const itemProps = geminiReorder.getItemProps(option.id);
 return (
 <div key={option.id} {...itemProps}
 data-gemini-model={option.id}
 className={`select-none rounded-xl border bg-[#1a1a1c] ${isDragging ? 'border-white/40 opacity-80 shadow-lg' : 'border-white/10'}`}
 style={isDragging ? { touchAction: 'none' } : undefined}
 >
 <div className={`flex items-center justify-between gap-3 px-3 py-3 text-left text-sm font-bold text-zinc-300 ${selectionBlocked && !selected ? 'opacity-40' : ''}`}>
 <span className="min-w-0 flex-1">{position + 1}. {option.name}</span>
 {unavailable && <span className="shrink-0 text-xs font-bold text-white/60">적용 불가</span>}
 <button type="button" role="switch"
 aria-checked={selected} aria-label={unavailable ? `${option.name} 적용 불가` : option.name}
 aria-disabled={selectionBlocked}
 disabled={autoModelFallback}
 onClick={() => { if (!geminiReorder.shouldSuppressClick(option.id)) handleSelectFixedGeminiModel(option.id); }}
 onKeyDown={(event) => {
 if (!event.altKey || autoModelFallback) return;
 if (event.key === 'ArrowUp') { event.preventDefault(); moveGeminiModelByKey(option.id, -1); }
 if (event.key === 'ArrowDown') { event.preventDefault(); moveGeminiModelByKey(option.id, 1); }
 }}
 className={`my-page-switch relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors disabled:cursor-not-allowed ${selected ? 'bg-[#f7f7f8]' : 'bg-white/[0.10]'}`}
 >
 <span aria-hidden="true" className={`h-6 w-6 rounded-full shadow-sm transition-transform ${selected ? 'translate-x-6 bg-zinc-950' : 'translate-x-0 bg-zinc-300'}`} />
 </button>
 </div>
 </div>
 );
 })}
 </div>
 <div className="mt-4 rounded-xl border border-white/10 bg-[#1a1a1c] p-3" aria-label="API 생성 적용 순서">
 <p className="text-sm font-black text-zinc-100">API 생성 적용 순서</p>
 {autoModelFallback ? (
 <p className="mt-2 text-xs leading-relaxed text-white/50">자동 전환이 켜져 있습니다. 모델은 자동 정책에 따라 선택됩니다.</p>
 ) : (
 <ol className="mt-2 flex flex-col">
 {fixedGeminiModels.length === 0 ? null : geminiModelOrder.filter((model) => fixedGeminiModels.includes(model)).map((model, index) => (
 <React.Fragment key={model}>
 {index > 0 && <li aria-hidden="true" className="flex h-6 w-5 items-center justify-center text-zinc-500"><ArrowDown className="h-4 w-4" /></li>}
 <li className={`flex items-start gap-2 text-sm font-bold leading-5 ${index === 0 ? 'text-[#ffbb22]' : 'text-zinc-200'}`}>
 <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-black ${index === 0 ? 'bg-[#ffbb22] text-black' : 'bg-[#f7f7f8] text-zinc-950'}`}>{index + 1}</span>
 <span className="min-w-0 break-words">{GEMINI_MANUAL_MODEL_OPTIONS.find(option => option.id === model)?.name || model}</span>
 </li>
 </React.Fragment>
 ))}
 </ol>
 )}
 <p className="mt-2 text-xs leading-relaxed text-white/50">1번이 실패시 다음 모델이 이어받아 생성을 진행합니다.</p>
 </div>
 </div>
 </motion.section>
 </div>
 <section id="music-cliche-section" className={`scroll-mt-24 rounded-3xl bg-[#29292a] p-5 ${clicheFocus ? (clicheFocus % 2 ? "my-page-api-focus-a" : "my-page-api-focus-b") : ""}`} onAnimationEnd={(event) => { if (event.target === event.currentTarget) setClicheFocus(0); }}>
 <h2 className="my-page-section-title mb-4 text-lg font-black">음악 제작 설정</h2>
 <div className="flex items-start gap-2">
 <span className="my-page-dot mt-2.5" aria-hidden="true" />
 <div>
 <h2 className="text-lg font-black text-white">개인 클리셰 관리</h2>
 <p className="mt-1 text-sm leading-relaxed text-white/58">
 생성된 가사에 자주 나오는 단어가 있다면 제외해 보세요. 쉼표(,)나 줄바꿈으로 여러 단어를 한 번에 붙여넣을 수도 있어요.
 </p>
 </div>
 </div>

 <div className="mt-5 grid gap-4 @2xl:grid-cols-2">
 <PersonalClicheChipInput
 label="Hard Ban - 강하게"
 placeholder="단어 입력 (예: 너라는 우주)"
 terms={personalClicheDraft.hardBanTerms}
 input={personalClicheInputs.hard}
 resetKey={personalClicheResetKey}
 onInputChange={(next) => setPersonalClicheInputs((prev) => ({ ...prev, hard: next }))}
 disabled={isSavingPersonalCliche}
 onChange={(next) => setPersonalClicheDraft((prev) => ({ ...prev, hardBanTerms: next }))}
 />
 <PersonalClicheChipInput
 label="Soft Ban - 약하게"
 placeholder="단어 입력 (예: 비)"
 terms={personalClicheDraft.softBanTerms}
 input={personalClicheInputs.soft}
 resetKey={personalClicheResetKey}
 onInputChange={(next) => setPersonalClicheInputs((prev) => ({ ...prev, soft: next }))}
 disabled={isSavingPersonalCliche}
 onChange={(next) => setPersonalClicheDraft((prev) => ({ ...prev, softBanTerms: next }))}
 />
 </div>

 <div className="mt-5 rounded-[22px] bg-[#1a1a1c] p-4">
 <p className="text-xs leading-relaxed text-white/55">
 Hard Ban은 가사에서 거의 금지됩니다. Soft Ban은 직접 선택한 주제에 따라 허용될 수 있습니다. (예: ‘사랑’을 저장했더라도 사랑을 주제로 선택하면 가사에 일부 반영될 수 있어요.)
 </p>
 </div>

 <div className="mt-5 flex flex-col gap-3 @lg:flex-row @lg:items-center @lg:justify-between">
 {personalClicheMessage ? (
 <p className="text-xs font-bold text-zinc-200">{personalClicheMessage}</p>
 ) : (
 <p className="text-xs text-white/40">저장 후 다음 생성부터 적용됩니다.</p>
 )}
 <div className="flex shrink-0 items-center gap-2">
 <button
 type="button"
 onClick={handleCancelPersonalCliche}
 disabled={isSavingPersonalCliche || !(personalClicheDirty || personalClicheHasPendingInput)}
 className="min-w-[104px] rounded-xl bg-[#424245] px-5 py-3 text-sm font-black text-[#f7f7f8] hover:brightness-110 disabled:opacity-50"
 >
 취소
 </button>
 <button
 type="button"
 onClick={handleSavePersonalCliche}
 disabled={isSavingPersonalCliche || !personalClicheDirty}
 className="min-w-[104px] rounded-xl bg-[#ffbb22] px-5 py-3 text-sm font-black text-black hover:brightness-110 disabled:opacity-50"
 >
 {isSavingPersonalCliche ? '저장중...' : '저장'}
 </button>
 </div>
 </div>
 </section>
 </>
 )}
 </div>
 </div>
 <PopupPresence>{profileEditTarget && user && profileEditTarget.profile.uid === user.uid && (
 <ExploreProfileEditModal
 key={user.uid}
 variant="basic"
 user={user}
 profile={profileEditTarget.profile}
 hasPublicProfile={profileEditTarget.hasPublicProfile}
 publicNickname={profileEditTarget.publicNickname}
 onClose={() => setProfileEditTarget(null)}
 onPublicNicknameSaved={(nickname) => patchExplorePublicProfileFirstViewOwnerNickname(user.uid, profileEditTarget.profile.handle || '', nickname)}
 onSaved={handleProfileEditSaved}
 />
 )}</PopupPresence>
 </StudioPageFrame>
 );
}
