// 단축 링크 → 정규 embed 주소 확인의 클라이언트 쪽 절차 (#1604). import 없음(node 검사 가능).
// 같은 코드의 동시·반복 호출을 막고, 확인된 ID 는 이 기기에만 보관한다(서버·DB 쓰기 없음).

const STORAGE_KEY = 'soridraw_suno_share_v1';
const MAX_STORED = 200;
const SONG_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const UNRESOLVED_TTL_MS = 5 * 60 * 1000;
const FAILED_TTL_MS = 30 * 1000;
const TIMEOUT_MS = 8000;

type Options = {
  parse: (value: string) => { original: string; frame: string | null } | null;
  endpoint: () => string;
  getToken: () => Promise<string>;
  fetchImpl?: typeof fetch;
  storage?: () => Pick<Storage, 'getItem' | 'setItem'> | null;
  now?: () => number;
};

export function createSunoShareResolver({
  parse, endpoint, getToken,
  fetchImpl = (input, init) => fetch(input, init),
  storage = () => (typeof localStorage === 'undefined' ? null : localStorage),
  now = () => Date.now(),
}: Options) {
  const known = new Map<string, string>();
  const misses = new Map<string, number>();
  const pending = new Map<string, Promise<string | null>>();

  const readStored = (): Record<string, string> => {
    try {
      const value = JSON.parse(storage()?.getItem(STORAGE_KEY) || '{}');
      return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
    } catch { return {}; }
  };
  const writeStored = (code: string, id: string) => {
    try {
      const entries = Object.entries(readStored()).filter(([key]) => key !== code);
      entries.push([code, id]);
      storage()?.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries.slice(-MAX_STORED))));
    } catch { /* 저장 실패 시 이번 화면의 메모리 값만 쓴다. */ }
  };

  const lookup = async (code: string): Promise<string | null> => {
    const token = await getToken();
    if (!token) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetchImpl(`${endpoint()}/v1/suno-share/${code}`, {
        method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store',
        headers: { 'X-Firebase-AppCheck': token }, signal: controller.signal,
      });
      const data = response.ok ? await response.json() : null;
      const id = data?.ok === true && typeof data.songId === 'string' && SONG_ID.test(data.songId) ? data.songId : null;
      if (id) {
        known.set(code, id);
        writeStored(code, id);
      } else {
        misses.set(code, now() + (response.status === 404 ? UNRESOLVED_TTL_MS : FAILED_TTL_MS));
      }
      return id;
    } catch {
      misses.set(code, now() + FAILED_TTL_MS);
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  return async (value: string, signal: AbortSignal): Promise<string | null> => {
    const source = parse(value);
    if (signal.aborted || !source) return null;
    // 이미 정규 주소면 Worker 를 부르지 않는다.
    if (source.frame) return source.frame;
    const code = source.original.slice(source.original.lastIndexOf('/') + 1);
    const stored = known.get(code) ?? readStored()[code];
    let id = typeof stored === 'string' && SONG_ID.test(stored) ? stored : null;
    if (!id) {
      if ((misses.get(code) ?? 0) > now()) return null;
      let request = pending.get(code);
      if (!request) {
        // 닫기·곡 교체로 취소돼도 공유 요청은 끝까지 두고 결과만 버린다(재클릭 중복 호출 방지).
        request = lookup(code).catch(() => null).finally(() => pending.delete(code));
        pending.set(code, request);
      }
      id = await request;
    }
    return !signal.aborted && id ? 'https://suno.com/embed/' + id : null;
  };
}
