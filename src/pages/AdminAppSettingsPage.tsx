import { hasGeminiTrial, setGeminiTrial } from '../services/geminiAdminTrial';
import { DIAG_DEFAULT_OPTIONS, describeDiagReason, previewDiagnostic, runGeminiDiagnostic, type DiagOptions, type DiagRunResult } from '../services/geminiAdminDiagnostic';
import { armGeminiDiagCapture, isGeminiDiagCaptureArmed, readGeminiDiagCapture } from '../services/geminiAdminTrial';
import React, { useEffect, useMemo, useState } from 'react';
import { doc, getDoc, setDoc, serverTimestamp } from '../lib/firestoreMeasured';
import { Compass, FlaskConical, Heart, Home, Library, Loader2, ShieldAlert, SlidersHorizontal, User as UserIcon, Zap } from 'lucide-react';
import AdminPageLayout from '../components/AdminPageLayout';
import NotificationAdminSchedule from '../components/NotificationAdminSchedule';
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

// SORIDRAW_NAV_PERMISSION_ADMIN_953
export default function AdminAppSettingsPage() {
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
  const [trial, setTrial] = useState(() => hasGeminiTrial(auth.currentUser?.uid || ''));
  useEffect(() => {
    if (!trial) return;
    const timer = window.setInterval(() => {
      if (!hasGeminiTrial(auth.currentUser?.uid || '')) setTrial(false);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [trial]);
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
      title="앱 설정"
      description="상단 메뉴와 페이지 이용 범위를 한 번에 관리합니다."
    >
      <div className="space-y-5">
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

        <FeatureFlagPanel navigationSettings={savedSettings} navigationConfirmed={!isLoading && !navigationLoadFailed} />

        <NotificationAdminSchedule />

        <section className="rounded-3xl bg-[var(--bg-secondary)] px-5 py-4 md:px-6">
          <h3 className="text-sm font-black">Gemini 곡 생성 진단</h3>
          <p className="my-2 text-xs text-[var(--text-secondary)]">
            이 탭에서 10분 안에 Hydrogen, 3.8 또는 3.6 하나만 수동 선택해 생성하세요.
            다음 첫 요청의 서버 응답을 최대 150초 기다립니다. 새로고침하거나 한 번 사용하면 기본값으로 돌아갑니다.
            생성 시 API 할당량이 사용됩니다.
          </p>
          <button type="button" aria-pressed={trial} className="rounded-xl bg-[var(--button-bg,#333)] px-4 py-2 text-sm aria-pressed:bg-[#ffbb22] aria-pressed:text-black"
            onClick={() => {
              const uid = auth.currentUser?.uid || '';
              setGeminiTrial(uid, !hasGeminiTrial(uid));
              setTrial(hasGeminiTrial(uid));
            }}>
            {trial ? '진단 대기 중 · 기본값으로 복원' : '기본 대기시간 · 1회 연장하기'}
          </button>
        </section>

        <GeminiDiagnosticPanel />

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
    </AdminPageLayout>
  );
}

const DIAG_TOGGLES: Array<{ key: keyof DiagOptions; label: string; hint: string }> = [
  { key: 'thinkingLowest', label: '① 추론 최저 지원 수준', hint: 'ON: 요청 복제본의 thinkingConfig 최저/제거 + adminDiagThinking="lowest". 서버 적용 여부는 결과의 추론 수준(thinkingLevelSent)으로 확인하며, 서버가 적용하기 전에는 서버 쪽 효과가 없습니다.' },
  { key: 'promptMinimal', label: '② 사용자 지시(contents) 축약', hint: 'ON: 사용자 지시를 앞 400자로 축약' },
  { key: 'lyricRulesMinimal', label: '③ 가사 규칙 구간 제거', hint: 'ON: systemInstruction의 LYRIC 머리말 규칙 블록 제거(제거 글자 수 표시)' },
  { key: 'schemaMinimal', label: '④ JSON schema 최소', hint: 'ON: 필수(required) 구조만 남긴 최소 schema / OFF: 실제 schema 그대로' },
  { key: 'fullMinimal', label: '⑤ 완전 최소 요청', hint: 'ON: systemInstruction 전체를 짧은 대체문으로 교체하고 캡처의 장르·분위기·주제 값만 보존한 짧은 가사 요청으로 구성, responseSchema 제거(JSON 모드 유지), 추론 LOW. 보존 필드가 캡처에 없으면 실행 거부. 위 ①~④와 독립이며 기본 OFF.' },
];

function blockedResult(model: string, reason: string): DiagRunResult {
  return { state: 'blocked', reason, model, clientTotalMs: 0, httpStatus: null, ok: false, code: null, sizes: null, originalSizes: null, changes: [], requestedOptions: 0, serverDiag: null };
}

function GeminiDiagnosticPanel() {
  const uid = auth.currentUser?.uid || '';
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<DiagOptions>({ ...DIAG_DEFAULT_OPTIONS });
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<DiagRunResult | null>(null);
  const [, setTick] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  useEffect(() => {
    if (!open && !running) return;
    const timer = window.setInterval(() => setTick(v => v + 1), 1000);
    return () => window.clearInterval(timer);
  }, [open, running]);
  const armed = isGeminiDiagCaptureArmed(uid);
  const captured = readGeminiDiagCapture(uid);

  const run = async () => {
    if (running || !uid || !captured) return;
    // 실행 시점의 옵션을 한 번 고정(스냅샷)해 미리보기·전송에 같은 값을 쓴다.
    const chosen: DiagOptions = { ...options };
    const preview = previewDiagnostic(captured.json, captured.model, chosen);
    if (preview.ok === false) { setResult(blockedResult(captured.model, preview.reason)); return; }
    const summary = preview.changes.length
      ? `적용될 변경:\n- ${preview.changes.join('\n- ')}`
      : '적용될 변경: 없음 — 체크된 옵션이 없어 실제 요청과 동일하게 전송됩니다(완전 최소 요청 등을 쓰려면 취소 후 체크하세요).';
    if (!window.confirm(`무료 한도(모델별 하루 20회) 1회를 소비합니다.\n\n${summary}\n\n예상 전송 크기: ${preview.requestBytes}바이트 (원본 ${preview.originalRequestBytes}바이트), 지시문 ${preview.systemInstructionChars}자 (원본 ${preview.originalSystemInstructionChars}자)\n단일 호출이며 자동 재시도·후속 호출·곡 저장은 없습니다. 실행할까요?`)) return;
    setStartedAt(Date.now());
    setRunning(true);
    setResult(null);
    try {
      setResult(await runGeminiDiagnostic({ uid, options: chosen }));
    } finally {
      // 자동 복원: 실행 후 모든 옵션을 기본값으로 되돌린다.
      setOptions({ ...DIAG_DEFAULT_OPTIONS });
      setRunning(false);
    }
  };

  const d = result?.serverDiag || null;
  const ms = (v: number | null | undefined) => (v === null || v === undefined ? '-' : `${v}ms`);
  const rows: Array<[string, string]> = result?.state === 'done' ? [
    ['요청 크기', `실제 전송 요청 ${result.sizes?.requestBytes ?? '-'} bytes (원본 캡처 ${result.originalSizes?.requestBytes ?? '-'}) / 서버 adminDiag.requestBytes ${d?.requestBytes ?? '-'} bytes`],
    ['지시문 글자 수', `${result.sizes?.systemInstructionChars ?? '-'}자 (원본 ${result.originalSizes?.systemInstructionChars ?? '-'}자 / 서버 보고 ${d?.systemInstructionChars ?? '-'}자, 가사 규칙 제거 ${result.sizes?.removedRuleChars ?? 0}자)`],
    ['적용 여부', result.changes.length ? `적용됨(${result.requestedOptions}개 옵션 체크) — ${result.changes.join(' · ')}` : `미적용 — 체크된 옵션 ${result.requestedOptions}개, 변경 없음(실제 요청과 동일 전송). 옵션은 실행 후 기본값으로 복원되므로 재실행 시 다시 체크해야 합니다.`],
    ['추론 수준', d?.thinkingLevelSent ?? '-'],
    ['첫 바이트', ms(d?.firstByteMs)],
    ['첫 텍스트 delta', ms(d?.firstTextDeltaMs)],
    ['마지막 delta', ms(d?.lastTextDeltaMs)],
    ['terminal', ms(d?.terminalMs)],
    ['경과 시간(최종)', `클라이언트 ${(result.clientTotalMs / 1000).toFixed(1)}초`],
    ['총 시간', d?.totalMs != null ? `서버 ${d.totalMs}ms / 클라이언트 ${result.clientTotalMs}ms` : `클라이언트 ${result.clientTotalMs}ms`],
    ['이벤트 수', d?.events?.total != null ? `${d.events.total} (delta ${d.textDeltaCount ?? '-'}, 텍스트 ${d.textChars ?? '-'}자)` : '-'],
    ['토큰', d?.usage && Object.keys(d.usage).length ? Object.entries(d.usage).map(([k, v]) => `${k}=${v}`).join(', ') : '-'],
    ['결과 코드', `HTTP ${d?.httpStatus ?? result.httpStatus ?? '-'} / ${d?.outcome ?? (result.ok ? 'ok' : 'error')} / ${d?.code ?? result.code ?? '-'}`],
  ] : [];

  return (
    <section className="rounded-3xl bg-[var(--bg-secondary)] px-5 py-4 md:px-6">
      <button type="button" aria-expanded={open} onClick={() => setOpen(v => !v)} className="text-sm font-black">
        Gemini 진단(1회) {open ? '▲' : '▼'}
      </button>
      {open && (
        <div className="mt-3 space-y-3 text-xs text-[var(--text-secondary)]">
          <p>
            실제 곡 생성이 만든 요청 1건을 이 탭 메모리에 캡처(10분, 저장·로그 없음)한 뒤, 그 복제본에만 아래 변형을 적용해 단일 호출합니다.
            토글이 모두 OFF면 실제 요청과 동일합니다. 실행은 즉시 1회 소비되고 옵션은 기본값으로 복원되며, 실패해도 자동 재시도하지 않고 진단 응답은 곡으로 저장되지 않습니다.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={running}
              onClick={() => { armGeminiDiagCapture(uid, !armed); setResult(null); setTick(v => v + 1); }}
              className="rounded-xl bg-[var(--button-bg,#333)] px-3 py-1.5 aria-pressed:bg-[#ffbb22] aria-pressed:text-black" aria-pressed={armed}>
              {armed ? '캡처 대기 중 — 모델 1개를 수동 선택해 곡 생성 1회 (해제)' : '다음 실제 곡 생성 요청 캡처'}
            </button>
            <span>{captured ? `캡처됨: ${captured.model} / ${captured.json.length}자 (이 곡 생성 자체는 평소처럼 1회 호출됩니다)` : '캡처 없음'}</span>
          </div>
          <div className="space-y-2">
            {DIAG_TOGGLES.map(t => (
              <label key={t.key} className="flex items-start gap-2">
                <input type="checkbox" disabled={running} checked={options[t.key]}
                  onChange={e => setOptions(o => ({ ...o, [t.key]: e.target.checked }))} />
                <span><b>{t.label}</b> — {t.hint}</span>
              </label>
            ))}
            <label className="flex items-start gap-2">
              <input type="checkbox" checked disabled />
              <span><b>⑥ 후속 보정·번역 호출 없음</b> — 항상 단일 호출이며 후속 호출은 이 도구에서 실행하지 않습니다.</span>
            </label>
          </div>
          <button type="button" disabled={running || !captured} onClick={run}
            className="rounded-xl bg-[#ffbb22] px-4 py-2 text-sm font-bold text-black disabled:opacity-50">
            {running ? '진단 실행 중…' : '진단 1회 실행'}
          </button>
          {running && startedAt !== null && <p aria-live="off">경과 시간: {Math.floor((Date.now() - startedAt) / 1000)}초 (제한 시간은 변경되지 않음)</p>}
          {result?.state === 'blocked' && <p className="font-bold text-[#ffbb22]">실행되지 않음: {describeDiagReason(result.reason || "")}</p>}
          {result?.state === 'done' && (
            <div>
              <table className="w-full text-left"><tbody>
                {rows.map(([k, v]) => (<tr key={k}><th className="pr-3 py-0.5 font-bold">{k}</th><td>{v}</td></tr>))}
              </tbody></table>
              {!d && <p className="mt-1">서버가 adminDiag를 반환하지 않아 클라이언트 측정값(총 시간·HTTP 상태·오류 코드)만 표시합니다.</p>}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
