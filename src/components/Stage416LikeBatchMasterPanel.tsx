import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { auth, functions, httpsCallable } from '../firebase';
import { normalizeStaffRole } from '../constants/adminPermissions';
import {
  USER_PROFILE_CACHE_EVENT, isUserProfileCacheStorageKey, readUserProfileCache,
} from '../lib/userProfileCache';
// Stage416 Master-only section: both settings are independent, not the
// Stage420 abuse/lock panel. Server checks Master on each get/set.
type Timing416 = {
  privateMinutes: number;
  publicMinutes: number;
  version: number;
  updatedAtMs: number;
};
const OPTIONS = [1, 3, 5, 10, 20] as const;
const DEFAULT: Timing416 = { privateMinutes: 5, publicMinutes: 5, version: 0, updatedAtMs: 0 };
const normalizeTiming416 = (answer: ({ ok: boolean } & Timing416)): Timing416 => {
  if (!answer.ok || !OPTIONS.includes(answer.privateMinutes as typeof OPTIONS[number]) ||
      !OPTIONS.includes(answer.publicMinutes as typeof OPTIONS[number]) ||
      !Number.isSafeInteger(answer.version)) throw new Error('INVALID_416_POLICY');
  return {
    privateMinutes: answer.privateMinutes,
    publicMinutes: answer.publicMinutes,
    version: answer.version,
    updatedAtMs: answer.updatedAtMs,
  };
};
const masterUid = (uid = auth.currentUser?.uid || '') => {
  return uid && normalizeStaffRole(readUserProfileCache(uid)) === 'master' ? uid : '';
};
export default function Stage416LikeBatchMasterPanel() {
  const [session, setSession] = useState(() => ({ uid: masterUid(), generation: 0 }));
  const current = useRef(session);
  useEffect(() => {
    const refresh = (observedUid = auth.currentUser?.uid || '') => {
      const uid = masterUid(observedUid);
      if (uid === current.current.uid) return;
      current.current = { uid, generation: current.current.generation + 1 };
      setSession(current.current);
    };
    const onCache = (event: Event) => {
      if ((event as CustomEvent<{ uid?: string }>).detail?.uid === auth.currentUser?.uid) refresh();
    };
    const onStorage = (event: StorageEvent) => {
      if (isUserProfileCacheStorageKey(event.key, auth.currentUser?.uid || '')) refresh();
    };
    const unsubscribe = onAuthStateChanged(auth, (user) => refresh(user?.uid || ''));
    window.addEventListener(USER_PROFILE_CACHE_EVENT, onCache as EventListener);
    window.addEventListener('storage', onStorage);
    refresh();
    return () => {
      unsubscribe();
      current.current = { uid: '', generation: current.current.generation + 1 };
      window.removeEventListener(USER_PROFILE_CACHE_EVENT, onCache as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  if (!session.uid || session.uid !== masterUid()) return null;
  return <MasterTimingSession key={session.generation} isCurrent={() =>
    current.current === session && masterUid() === session.uid
  } />;
}

function MasterTimingSession({ isCurrent }: { isCurrent: () => boolean }) {
  const [loaded, setLoaded] = useState<Timing416 | null>(null);
  const [draft, setDraft] = useState<Timing416>(DEFAULT);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const alive = useRef(false);
  const valid = () => alive.current && isCurrent();
  useEffect(() => {
    alive.current = true;
    const load = async () => {
      if (!valid()) return;
      try {
        const call = httpsCallable<{}, { ok: boolean } & Timing416>(
          functions, 'masterGetLikeBatchTiming416',
        );
        const answer = (await call({})).data;
        if (!valid()) return;
        const next = normalizeTiming416(answer);
        setLoaded(next);
        setDraft(next);
      } catch {
        if (valid()) setNotice('저장 주기 설정을 불러오지 못했습니다. 저장을 잠시 사용할 수 없습니다.');
      }
    };
    void load();
    return () => { alive.current = false; };
  }, []);
  const changed = !!loaded && loaded.publicMinutes !== draft.publicMinutes;
  const save = async () => {
    if (!valid() || busy || !changed || !loaded) return;
    const desiredPublicMinutes = draft.publicMinutes;
    setBusy(true);
    setNotice('');
    try {
      const getLatest = async () => {
        if (!valid()) throw new Error('STALE_MASTER_SESSION');
        const call = httpsCallable<{}, { ok: boolean } & Timing416>(
          functions, 'masterGetLikeBatchTiming416',
        );
        return normalizeTiming416((await call({})).data);
      };
      const setPublicMinutes = async (base: Timing416) => {
        if (!valid()) throw new Error('STALE_MASTER_SESSION');
        const call = httpsCallable<
          { privateMinutes: number; publicMinutes: number; expectedVersion: number },
          { ok: boolean } & Timing416
        >(functions, 'masterSetLikeBatchTiming416');
        return normalizeTiming416((await call({
          // privateMinutes is retained only for the dormant Stage416 private
          // diagnostic contract. The normal app410/app418 personal-like path
          // does not use this Master setting.
          privateMinutes: base.privateMinutes,
          publicMinutes: desiredPublicMinutes,
          expectedVersion: base.version,
        })).data);
      };

      let next: Timing416;
      try {
        next = await setPublicMinutes(loaded);
      } catch {
        // A stale Master revision should not force a page reload. Refresh once,
        // preserve the latest hidden private value, then retry only the public
        // cadence the Master actually selected.
        if (!valid()) return;
        const latest = await getLatest();
        if (!valid()) return;
        next = latest.publicMinutes === desiredPublicMinutes
          ? latest
          : await setPublicMinutes(latest);
      }
      if (!valid()) return;
      setLoaded(next);
      setDraft(next);
      setNotice('공개 집계 주기를 저장했습니다. 이미 열린 공동 집계 창은 기존 주기를 유지합니다.');
    } catch {
      if (valid()) setNotice('공개 집계 주기를 저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
    } finally { if (valid()) setBusy(false); }
  };
  const css = 'rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm font-bold text-[var(--text-primary)] disabled:opacity-50';
  return (
    <section className="rounded-3xl bg-[var(--bg-secondary)] p-5 md:p-6">
      <h3 className="text-sm font-black text-[var(--text-primary)]">좋아요 저장·공개 집계 주기</h3>
      <p className="mt-2 text-xs text-[var(--text-secondary)]">
        개인 좋아요 저장은 현재 검증된 기존 경로를 그대로 사용합니다.
        여기서는 모든 사용자에게 보이는 공개 좋아요 숫자의 공동 집계 주기만 설정합니다.
        설정 변경은 다음 새 공동 집계 창부터 적용됩니다.
      </p>
      <div className="mt-4 max-w-xl">
        <label className="flex flex-col gap-2 text-xs font-black text-[var(--text-primary)]">
          모든 사용자 공개숫자 공동 집계
          <select
            className={css}
            value={draft.publicMinutes}
            disabled={!loaded || busy}
            onChange={(event) => setDraft((value) => ({
              ...value, publicMinutes: Number(event.target.value),
            }))}
          >
            {OPTIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes}분</option>)}
          </select>
        </label>
      </div>
      <button type="button" onClick={() => void save()} disabled={!changed || busy}
        className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#BBA8CA] px-4 py-2 text-xs font-black text-[#1b161d] disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null} 주기 저장
      </button>
      {notice && <p className="mt-3 text-xs font-bold text-[var(--text-secondary)]">{notice}</p>}
    </section>
  );
}
