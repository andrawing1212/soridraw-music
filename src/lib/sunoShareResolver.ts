// Session memory only. The host owns access and aborts each player independently.
const MAX_STORED = 200;
const SONG_ID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const UNRESOLVED_TTL_MS = 5 * 60 * 1000;
const FAILED_TTL_MS = 30 * 1000;
const TIMEOUT_MS = 8000;
// 앱 실행 직후에는 App Check 준비가 늦을 수 있다. Worker 요청 제한과 따로, 상한을 두고 기다린다.
const AUTH_TIMEOUT_MS = 20 * 1000;

type Options = {
  parse: (value: string) => { original: string; frame: string | null } | null;
  endpoint: () => string;
  getToken: () => Promise<string>;
  fetchImpl?: typeof fetch;
  now?: () => number;
};

export function createSunoShareResolver({
  parse, endpoint, getToken,
  fetchImpl = (input, init) => fetch(input, init),
  now = () => Date.now(),
}: Options) {
  const known = new Map<string, string>();
  const misses = new Map<string, number>();
  const pending = new Map<string, Promise<string | null>>();

  function remember<T>(map: Map<string, T>, code: string, value: T) {
    if (map.size >= MAX_STORED) map.delete(map.keys().next().value!);
    map.set(code, value);
  }

  // 실패·시간 초과는 null. 상한을 넘겨 끝난 결과는 버린다.
  const within = async <T>(ms: number, work: (signal: AbortSignal) => Promise<T>): Promise<T | null> => {
    const controller = new AbortController();
    const expired = new Promise<null>(resolve => {
      controller.signal.addEventListener('abort', () => resolve(null), { once: true });
    });
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      return await Promise.race([new Promise<T>(resolve => resolve(work(controller.signal))).catch(() => null), expired]);
    } finally {
      clearTimeout(timer);
    }
  };

  const request = async (code: string, token: string, signal: AbortSignal): Promise<string | null> => {
    const response = await fetchImpl(endpoint() + '/v1/suno-share/' + code, {
      method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store',
      redirect: 'error', referrerPolicy: 'no-referrer',
      headers: { 'X-Firebase-AppCheck': token }, signal,
    });
    const data = response.ok ? await response.json() : null;
    if (data?.ok === true && typeof data.songId === 'string' && SONG_ID.test(data.songId)) {
      return data.songId as string;
    }
    if (!signal.aborted && response.status === 404) remember(misses, code, now() + UNRESOLVED_TTL_MS);
    return null;
  };

  const lookup = async (code: string): Promise<string | null> => {
    try {
      // 토큰이 없으면 링크를 확인한 적이 없으므로 실패로 기억하지 않는다. 다음 선택 때만 다시 시도한다.
      const token = await within(AUTH_TIMEOUT_MS, () => getToken());
      if (!token) return null;
      const id = await within(TIMEOUT_MS, signal => request(code, token, signal));
      if (id) remember(known, code, id);
      else if (!misses.has(code)) remember(misses, code, now() + FAILED_TTL_MS);
      return id;
    } finally {
      pending.delete(code);
    }
  };

  const resolve = async (value: string, signal: AbortSignal): Promise<string | null> => {
    const source = parse(value);
    if (signal.aborted || !source) return null;
    // 이미 정규 주소면 Worker 를 부르지 않는다.
    if (source.frame) return source.frame;
    const code = source.original.slice(source.original.lastIndexOf('/') + 1);
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(code)) return null;
    const cached = known.get(code);
    if (cached) return 'https://suno.com/embed/' + cached;
    if ((misses.get(code) ?? 0) > now()) return null;
    misses.delete(code);
    let shared = pending.get(code);
    if (!shared) {
      shared = lookup(code);
      pending.set(code, shared);
    }
    // One listener leaving must not cancel a lookup still needed by another player.
    return new Promise(resolve => {
      const leave = () => resolve(null);
      signal.addEventListener('abort', leave, { once: true });
      shared.then(id => {
        signal.removeEventListener('abort', leave);
        resolve(!signal.aborted && id ? 'https://suno.com/embed/' + id : null);
      });
    });
  };

  // 이미 확인한 주소만 즉시 읽는다. 토큰·Worker 호출이 없다.
  const peek = (value: string): string | null => {
    const source = parse(value);
    if (!source || source.frame) return source?.frame ?? null;
    const id = known.get(source.original.slice(source.original.lastIndexOf('/') + 1));
    return id ? 'https://suno.com/embed/' + id : null;
  };

  return Object.assign(resolve, { peek });
}
