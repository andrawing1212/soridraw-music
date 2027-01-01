import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { doc, getDoc, setDoc, serverTimestamp } from '../lib/firestoreMeasured';
import { Compass, FlaskConical, Heart, Home, Library, Loader2, ShieldAlert, SlidersHorizontal, User as UserIcon, Zap } from 'lucide-react';
import AdminPageLayout from '../components/AdminPageLayout';
import NotificationAdminSchedule from '../components/NotificationAdminSchedule';
import MasterOperationsSettingsGroup from '../components/MasterOperationsSettingsGroup';
import FeatureFlagPanel from '../components/admin/FeatureFlagPanel';
import { auth, db, functions, httpsCallable } from '../firebase';
import { normalizeClicheTermList } from '../constants/lyricClicheGuard';
import { FIRESTORE_READ_CACHE_KEYS, FIRESTORE_READ_CACHE_TTL_MS, readFirestoreReadCache, writeFirestoreReadCache } from '../lib/firestoreReadCache';
import { readCacheDiagnosticsEnabled, readCacheDiagnosticsGloballyEnabled, readCacheDiagnosticsOwnerUid, setCacheDiagnosticsEnabled } from '../lib/cacheDiagnostics';

const SORIDRAW_898_CACHE_DIAGNOSTICS_LIVE_PANEL = true;
const SORIDRAW_897_CACHE_DIAGNOSTICS_ADMIN_SCOPE = true;
const SORIDRAW_897_CACHE_DIAGNOSTICS_OVERLAY = true;
import {
  getNavigationFirestorePayload,
  getNavigationMenuAccessMode,
  normalizeNavigationVisibilitySettings,
  setNavigationMenuAccessMode,
  type NavigationMenuAccessMode,
  type NavigationMenuKey,
  type NavigationVisibilitySettings,
  readStoredNavigationVisibilitySettings,
  writeStoredNavigationVisibilitySettings,
} from '../constants/navigationVisibility';

const NAVIGATION_VISIBILITY_DOC = doc(db, 'app_settings', 'navigation_visibility');
const LYRIC_CLICHE_GUARD_DOC = doc(db, 'app_settings', 'lyric_cliche_guard');

type LyricClicheDraft = {
  hardBanText: string;
  softBanText: string;
};

const DEFAULT_CLICHE_DRAFT: LyricClicheDraft = {
  hardBanText: '',
  softBanText: '',
};

const parseTerms = (value: string) => normalizeClicheTermList(value, 120);
const formatTerms = (value: unknown) => normalizeClicheTermList(value, 120).join('\n');

const ACCESS_OPTIONS: Array<{ mode: NavigationMenuAccessMode; label: string }> = [
  { mode: 'public', label: '전체공개' },
  { mode: 'admin', label: '관리자만' },
  { mode: 'hidden', label: '숨김' },
];

function AccessModeSelector({
  value,
  disabled,
  onChange,
}: {
  value: NavigationMenuAccessMode;
  disabled: boolean;
  onChange: (mode: NavigationMenuAccessMode) => void;
}) {
  return (
    <div className="grid w-full grid-cols-3 gap-1 rounded-2xl bg-black/20 p-1 sm:w-auto sm:min-w-[252px]">
      {ACCESS_OPTIONS.map((option) => {
        const active = value === option.mode;
        return (
          <button
            key={option.mode}
            type="button"
            onClick={() => onChange(option.mode)}
            disabled={disabled}
            aria-pressed={active}
            className={`rounded-xl px-3 py-2 text-[11px] font-black transition-all disabled:cursor-wait disabled:opacity-60 ${
              active
                ? 'bg-[#BBA8CA] text-[#1b161d] shadow-sm'
                : 'text-[var(--text-secondary)] hover:bg-white/[0.06] hover:text-[var(--text-primary)]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function SettingsGroupTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="px-1 pt-3 text-xs font-black text-[var(--text-secondary)] first:pt-0">{children}</h2>;
}

// SORIDRAW_NAV_PERMISSION_ADMIN_953
export default function AdminAppSettingsPage() {
  // 앱 설정의 하위 메뉴 세 경로가 이 컴포넌트를 함께 쓴다(#1604).
  const { pathname } = useLocation();
  const isUpdatesView = pathname === '/admin/updates';
  const isOperationsView = pathname === '/admin/operations';
  // 마스터 패널은 mount 되면 서버 설정을 읽으므로 운영·성능 설정을 처음 열 때 mount 하고 그 뒤에는 유지한다.
  const operationsVisited = useRef(false);
  if (isOperationsView) operationsVisited.current = true;
  const initialNavigationSettings = readStoredNavigationVisibilitySettings();
  const [savedSettings, setSavedSettings] = useState<NavigationVisibilitySettings>(initialNavigationSettings);
  const [draftSettings, setDraftSettings] = useState<NavigationVisibilitySettings>(initialNavigationSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [navigationLoadFailed, setNavigationLoadFailed] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [message, setMessage] = useState('');
  const [clicheDraft, setClicheDraft] = useState<LyricClicheDraft>(DEFAULT_CLICHE_DRAFT);
  const [isClicheLoading, setIsClicheLoading] = useState(true);
  const [clicheLoadFailed, setClicheLoadFailed] = useState(false);
  const [isSavingCliche, setIsSavingCliche] = useState(false);
  const [clicheMessage, setClicheMessage] = useState('');
  const [cacheDiagnosticsEnabled, setCacheDiagnosticsEnabledState] = useState(() => readCacheDiagnosticsEnabled(auth.currentUser?.uid || null));

  useEffect(() => {
    const uid = auth.currentUser?.uid || '';
    if (!uid) return;
    if (readCacheDiagnosticsGloballyEnabled() && !readCacheDiagnosticsOwnerUid()) {
      setCacheDiagnosticsEnabled(true, uid);
      setCacheDiagnosticsEnabledState(true);
    }
  }, []);

  const hasUnsavedNavigationChanges = useMemo(
    () => JSON.stringify(savedSettings) !== JSON.stringify(draftSettings),
    [draftSettings, savedSettings],
  );

  useEffect(() => {
    let isMounted = true;

    const loadSettings = async () => {
      const cached = readFirestoreReadCache<NavigationVisibilitySettings>(
        FIRESTORE_READ_CACHE_KEYS.navigationVisibility,
        FIRESTORE_READ_CACHE_TTL_MS.navigationVisibility,
      );
      if (cached?.data) {
        const nextSettings = normalizeNavigationVisibilitySettings(cached.data, readStoredNavigationVisibilitySettings());
        setSavedSettings(nextSettings);
        setDraftSettings(nextSettings);
        writeStoredNavigationVisibilitySettings(nextSettings);
        setIsLoading(false);
        return;
      }
      try {
        const snapshot = await getDoc(NAVIGATION_VISIBILITY_DOC);
        if (!isMounted) return;

        const data = snapshot.exists() ? snapshot.data() : null;
        const nextSettings = normalizeNavigationVisibilitySettings(data, readStoredNavigationVisibilitySettings());
        setSavedSettings(nextSettings);
        setDraftSettings(nextSettings);
        writeStoredNavigationVisibilitySettings(nextSettings);
        writeFirestoreReadCache(FIRESTORE_READ_CACHE_KEYS.navigationVisibility, nextSettings);
      } catch (error) {
        console.error('Failed to load app settings:', error);
        if (isMounted) {
          // Never replace the administrator's last explicit state with app defaults
          // merely because an update/session could not reach Firestore.
          setNavigationLoadFailed(true);
          const preservedSettings = readStoredNavigationVisibilitySettings();
          setSavedSettings(preservedSettings);
          setDraftSettings(preservedSettings);
          setMessage('서버 설정을 확인하지 못해 이 기기에 저장된 마지막 관리자 설정을 유지합니다.');
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadSettings();

    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    let isMounted = true;

    const loadClicheGuard = async () => {
      const cached = readFirestoreReadCache<{ hardBanTerms?: unknown; softBanTerms?: unknown }>(
        FIRESTORE_READ_CACHE_KEYS.lyricClicheGuard,
        FIRESTORE_READ_CACHE_TTL_MS.lyricClicheGuard,
      );
      if (cached?.data) {
        setClicheDraft({
          hardBanText: parseTerms(formatTerms(cached.data.hardBanTerms)).join('\n'),
          softBanText: parseTerms(formatTerms(cached.data.softBanTerms)).join('\n'),
        });
        setIsClicheLoading(false);
        return;
      }
      try {
        const snapshot = await getDoc(LYRIC_CLICHE_GUARD_DOC);
        if (!isMounted) return;
        const data = snapshot.exists() ? snapshot.data() : null;
        const nextClicheGuard = {
          hardBanTerms: parseTerms(formatTerms(data?.hardBanTerms)),
          softBanTerms: parseTerms(formatTerms(data?.softBanTerms)),
        };
        setClicheDraft({
          hardBanText: nextClicheGuard.hardBanTerms.join('\n'),
          softBanText: nextClicheGuard.softBanTerms.join('\n'),
        });
        writeFirestoreReadCache(FIRESTORE_READ_CACHE_KEYS.lyricClicheGuard, nextClicheGuard);
      } catch (error) {
        console.error('Failed to load lyric cliche guard settings:', error);
        if (isMounted) {
          setClicheLoadFailed(true);
          setClicheMessage('클리셰 설정을 불러오지 못했습니다. Firestore 권한을 확인해주세요.');
        }
      } finally {
        if (isMounted) setIsClicheLoading(false);
      }
    };

    loadClicheGuard();

    return () => {
      isMounted = false;
    };
  }, []);

  const updateMenuAccessMode = (key: NavigationMenuKey, mode: NavigationMenuAccessMode) => {
    setDraftSettings((current) => setNavigationMenuAccessMode(current, key, mode));
    setMessage('');
  };

  const saveNavigationSettings = async () => {
    if (isLoading || navigationLoadFailed || isSavingSettings || !hasUnsavedNavigationChanges) return;

    setIsSavingSettings(true);
    setMessage('');

    try {
      const saveNavigationVisibility = httpsCallable(functions, 'adminSetNavigationVisibility');
      await saveNavigationVisibility({
        settings: getNavigationFirestorePayload(draftSettings),
      });
      setSavedSettings(draftSettings);
      writeStoredNavigationVisibilitySettings(draftSettings);
      writeFirestoreReadCache(FIRESTORE_READ_CACHE_KEYS.navigationVisibility, draftSettings);
      window.dispatchEvent(new CustomEvent('soridraw:navigation-visibility-updated', {
        detail: draftSettings,
      }));
      setMessage('메뉴 설정을 한 번에 적용했습니다.');
    } catch (error) {
      console.error('Failed to save app settings:', error);
      setMessage('저장에 실패했습니다. 관리자 권한 또는 Firestore 규칙을 확인해주세요.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const saveClicheGuard = async () => {
    if (isClicheLoading || clicheLoadFailed || isSavingCliche) return;
    setIsSavingCliche(true);
    setClicheMessage('');
    try {
      const hardBanTerms = parseTerms(clicheDraft.hardBanText);
      const softBanTerms = parseTerms(clicheDraft.softBanText);
      await setDoc(
        LYRIC_CLICHE_GUARD_DOC,
        {
          hardBanTerms,
          softBanTerms,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      const nextClicheGuard = { hardBanTerms, softBanTerms };
      setClicheDraft({
        hardBanText: hardBanTerms.join('\n'),
        softBanText: softBanTerms.join('\n'),
      });
      writeFirestoreReadCache(FIRESTORE_READ_CACHE_KEYS.lyricClicheGuard, nextClicheGuard);
      window.dispatchEvent(new CustomEvent('soridraw:lyric-cliche-guard-updated', { detail: nextClicheGuard }));
      setClicheMessage('전체 클리셰 설정을 저장했습니다.');
    } catch (error) {
      console.error('Failed to save lyric cliche guard settings:', error);
      setClicheMessage('저장에 실패했습니다. 관리자 권한 또는 Firestore 규칙을 확인해주세요.');
    } finally {
      setIsSavingCliche(false);
    }
  };

  const menuRows: Array<{
    key: NavigationMenuKey;
    label: string;
    description: string;
    icon: React.ElementType;
  }> = [
    { key: 'home', label: '홈', description: '메인 홈 화면과 홈 메뉴를 관리합니다.', icon: Home },
    { key: 'explore', label: '익스플로어', description: '공개 음악 탐색과 크리에이터 화면을 관리합니다.', icon: Compass },
    { key: 'studio', label: '스튜디오', description: '가사·프롬프트 제작 화면을 관리합니다.', icon: Zap },
    { key: 'musicNote', label: '뮤직노트', description: '저장한 곡과 제작 데이터 관리 화면을 관리합니다.', icon: Heart },
    { key: 'library', label: '라이브러리', description: 'Music API 생성곡과 재생 목록 화면을 관리합니다.', icon: Library },
    { key: 'lab', label: '실험실', description: '실험 기능과 개발 중인 도구 화면을 관리합니다.', icon: FlaskConical },
    { key: 'myPage', label: '마이페이지', description: '회원정보·API·플랜·개인 설정 화면을 관리합니다.', icon: UserIcon },
  ];

  return (
    <AdminPageLayout
      title={isUpdatesView ? '업데이트 관리' : isOperationsView ? '운영·성능 설정' : '앱 설정'}
      description={isUpdatesView ? '새 기능·새 버전의 상태와 공개 범위를 관리합니다.' : isOperationsView ? '운영 주기, 화면 성능, 진단 표시를 관리합니다.' : '메뉴 이용 범위, 전체 클리셰, 알림을 관리합니다.'}
    >
      {/* 하위 탭의 내용을 함께 mount 하고 가리기만 한다: 탭을 오가도 편집값·읽기 횟수가 그대로다. */}
      <div data-testid="admin-app-settings" hidden={isUpdatesView || isOperationsView} className="space-y-5">
        <SettingsGroupTitle>메뉴·페이지 이용</SettingsGroupTitle>
        <div className="rounded-3xl bg-[var(--bg-secondary)] p-5 shadow-sm md:p-6">
          <div className="mb-5 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.05] text-[#BBA8CA]">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-black text-[var(--text-primary)]">상단 메뉴·페이지 이용 설정</h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                전체공개는 모든 회원, 관리자만은 관리자 계정만 이용할 수 있습니다. 숨김은 메뉴에서 제거되며 일반 회원의 직접 주소 진입도 차단됩니다.
              </p>
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {menuRows.map((item) => {
              const Icon = item.icon;
              const accessMode = getNavigationMenuAccessMode(draftSettings, item.key);
              return (
                <div key={item.key} className="flex flex-col gap-4 rounded-2xl bg-black/15 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-[#BBA8CA]">
                      <Icon className="h-[18px] w-[18px]" />
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-sm font-black text-[var(--text-primary)]">{item.label}</h4>
                      <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">{item.description}</p>
                    </div>
                  </div>
                  <AccessModeSelector
                    value={accessMode}
                    disabled={isLoading || navigationLoadFailed || isSavingSettings}
                    onChange={(mode) => updateMenuAccessMode(item.key, mode)}
                  />
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex flex-col gap-3 border-t border-white/[0.06] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              여러 메뉴를 변경해도 아래 버튼을 누를 때 Firestore 쓰기 1회로 저장됩니다.
            </p>
            <button
              type="button"
              onClick={saveNavigationSettings}
              disabled={isLoading || navigationLoadFailed || isSavingSettings || !hasUnsavedNavigationChanges}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#BBA8CA] px-5 py-3 text-sm font-black text-[#1b161d] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {isSavingSettings ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              설정 적용
            </button>
          </div>
        </div>

        <SettingsGroupTitle>콘텐츠</SettingsGroupTitle>
        <div className="rounded-3xl bg-[var(--bg-secondary)] p-5 shadow-sm md:p-6">
          <div className="flex flex-col gap-5">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/[0.05] text-[#BBA8CA]">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-black text-[var(--text-primary)]">전체 클리셰 관리</h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  모든 사용자에게 공통 적용됩니다. 한 줄에 하나씩 입력하고, HardBan은 거의 금지 / SoftBan은 사용자가 직접 고른 경우만 허용합니다.
                </p>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <label className="block">
                <span className="text-xs font-black text-[#D8A4A2]">HardBan · 전체 강한 금지</span>
                <textarea
                  value={clicheDraft.hardBanText}
                  onChange={(event) => setClicheDraft((prev) => ({ ...prev, hardBanText: event.target.value }))}
                  disabled={isClicheLoading || clicheLoadFailed || isSavingCliche}
                  placeholder={'미로\n궤도\n신기루'}
                  className="mt-2 h-44 w-full resize-y rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm font-bold text-white outline-none transition-all placeholder:text-white/20 focus:border-[#D8A4A2]/55 disabled:opacity-60"
                />
              </label>
              <label className="block">
                <span className="text-xs font-black text-[#BBA8CA]">SoftBan · 전체 조건부 회피</span>
                <textarea
                  value={clicheDraft.softBanText}
                  onChange={(event) => setClicheDraft((prev) => ({ ...prev, softBanText: event.target.value }))}
                  disabled={isClicheLoading || clicheLoadFailed || isSavingCliche}
                  placeholder={'비\n바람\n그림자'}
                  className="mt-2 h-44 w-full resize-y rounded-2xl border border-white/10 bg-black/20 px-4 py-3 text-sm font-bold text-white outline-none transition-all placeholder:text-white/20 focus:border-[#BBA8CA]/55 disabled:opacity-60"
                />
              </label>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                기본 내장 클리셰 목록은 유지되고, 여기 입력한 단어가 추가로 합쳐집니다.
              </p>
              <button
                type="button"
                onClick={saveClicheGuard}
                disabled={isClicheLoading || clicheLoadFailed || isSavingCliche}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#D8A4A2] px-5 py-3 text-sm font-black text-[#211615] transition-all hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
              >
                {isSavingCliche ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                전체 클리셰 저장
              </button>
            </div>
          </div>
        </div>

        <SettingsGroupTitle>알림</SettingsGroupTitle>
        <NotificationAdminSchedule />

        {clicheMessage && (
          <div className="rounded-2xl bg-white/[0.04] px-4 py-3 text-sm font-bold text-[#BBA8CA]">
            {clicheMessage}
          </div>
        )}

        {message && (
          <div className="rounded-2xl bg-white/[0.04] px-4 py-3 text-sm font-bold text-[#BBA8CA]">
            {message}
          </div>
        )}
      </div>
      <div data-testid="admin-operations" hidden={!isOperationsView} className="space-y-5">
        {operationsVisited.current && <MasterOperationsSettingsGroup />}

        <SettingsGroupTitle>진단</SettingsGroupTitle>

        <div className="flex items-center justify-between gap-4 rounded-3xl bg-[var(--bg-secondary)] px-5 py-4 shadow-sm md:px-6">
          <div className="min-w-0">
            <h3 className="text-sm font-black text-[var(--text-primary)]">캐시 진단 표시</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              각 화면 상단의 CACHE / SYNC와 실제 읽기·조회 횟수를 표시합니다. 이 설정은 이 기기에만 저장되며 서버 요청을 만들지 않습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !cacheDiagnosticsEnabled;
              setCacheDiagnosticsEnabledState(next);
              setCacheDiagnosticsEnabled(next, auth.currentUser?.uid || null);
            }}
            aria-pressed={cacheDiagnosticsEnabled}
            className={`shrink-0 rounded-xl px-4 py-2 text-xs font-black transition-all ${cacheDiagnosticsEnabled ? 'bg-[#BBA8CA] text-[#1b161d]' : 'bg-white/[0.055] text-[var(--text-secondary)] hover:bg-white/[0.09]'}`}
          >
            {cacheDiagnosticsEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
      <div data-testid="admin-updates" hidden={!isUpdatesView}>
        <FeatureFlagPanel navigationSettings={savedSettings} navigationConfirmed={!isLoading && !navigationLoadFailed} />
      </div>
    </AdminPageLayout>
  );
}
