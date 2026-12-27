// 공식 Suno 단축 주소(suno.com/s/<코드>)의 정규 곡 ID 확인 (#1604).
// 리다이렉트를 따라가지 않고 Location 의 곡 ID 만 돌려준다. 본문·음원 전달, DB·R2·KV 접근 없음.
// import 없는 독립 모듈: 운영 활성 번들에 정확 패치할 수 있게 유지한다.

const SHARE_CODE = /^[A-Za-z0-9_-]{1,128}$/;
// 경로 리터럴은 소문자만, UUID 는 대소문자를 허용한다.
const SONG_PATH = /^\/(?:song|embed)\/([a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12})\/?$/;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const HIT_TTL_MS = 24 * 60 * 60 * 1000;
const UNRESOLVED_TTL_MS = 5 * 60 * 1000;
const FAILED_TTL_MS = 30 * 1000;
const WINDOW_MS = 60 * 1000;
const PER_CLIENT_LOOKUPS = 20;
const TOTAL_LOOKUPS = 120;
const MAX_ENTRIES = 1000;
const TIMEOUT_MS = 5000;

const songIdFromLocation = (location, requestUrl) => {
  if (!location) return null;
  let url;
  try {
    url = new URL(location, requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  if (url.hostname !== 'suno.com') return null;
  return SONG_PATH.exec(url.pathname)?.[1].toLowerCase() ?? null;
};

// 캐시와 호출 제한은 isolate 메모리에만 있다(최선 노력). 새 저장소·바인딩을 만들지 않는다.
export const createSunoShareLookup = ({ fetchImpl = (...args) => fetch(...args), now = () => Date.now() } = {}) => {
  const cache = new Map();
  const counts = new Map();
  let windowStart = 0;
  let total = 0;

  const remember = (code, result, ttl) => {
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
    cache.set(code, { result, expiresAt: now() + ttl });
    return result;
  };

  const takeSlot = (clientKey) => {
    if (now() - windowStart >= WINDOW_MS) {
      windowStart = now();
      counts.clear();
      total = 0;
    }
    const used = counts.get(clientKey) || 0;
    if (used >= PER_CLIENT_LOOKUPS || total >= TOTAL_LOOKUPS) return false;
    counts.set(clientKey, used + 1);
    total += 1;
    return true;
  };

  return async (code, clientKey = '') => {
    if (!SHARE_CODE.test(code)) return { status: 400, body: { ok: false, code: 'SUNO_SHARE_INVALID' } };
    const cached = cache.get(code);
    if (cached && cached.expiresAt > now()) return cached.result;
    if (!takeSlot(clientKey)) return { status: 429, body: { ok: false, code: 'SUNO_SHARE_RATE_LIMITED' } };

    const unavailable = { status: 503, body: { ok: false, code: 'SUNO_SHARE_UNAVAILABLE' } };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const requestUrl = `https://suno.com/s/${code}`;
    try {
      const response = await fetchImpl(requestUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });
      void response.body?.cancel().catch(() => {});
      const songId = REDIRECTS.has(response.status)
        ? songIdFromLocation(response.headers.get('Location'), requestUrl)
        : null;
      if (songId) return remember(code, { status: 200, body: { ok: true, songId } }, HIT_TTL_MS);
      if (response.status === 403 || response.status === 429 || response.status >= 500) {
        return remember(code, unavailable, FAILED_TTL_MS);
      }
      return remember(code, { status: 404, body: { ok: false, code: 'SUNO_SHARE_UNRESOLVED' } }, UNRESOLVED_TTL_MS);
    } catch {
      return remember(code, unavailable, FAILED_TTL_MS);
    } finally {
      clearTimeout(timer);
    }
  };
};
