// Session memory only. The host owns access and aborts each player independently.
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

  const lookup = async (code: string): Promise<string | null> => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const expired = new Promise<null>(resolve => {
      signal.addEventListener('abort', () => resolve(null), { once: true });
    });
    const run = async () => {
      const token = await getToken();
      if (signal.aborted || !token) return null;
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
    try {
      const id = await Promise.race([run().catch(() => null), expired]);
      if (id) remember(known, code, id);
      else if (!misses.has(code)) remember(misses, code, now() + FAILED_TTL_MS);
      return id;
    } finally {
      clearTimeout(timer);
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
    let request = pending.get(code);
    if (!request) {
      request = lookup(code);
      pending.set(code, request);
    }
    // One listener leaving must not cancel a lookup still needed by another player.
    return new Promise(resolve => {
      const leave = () => resolve(null);
      signal.addEventListener('abort', leave, { once: true });
      request.then(id => {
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
